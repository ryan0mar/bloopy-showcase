import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod/v4";
import { logEvent, logWarn } from "./logger.js";
import { TREKK_MAX_CHARS, TREKK_MAX_WORDS } from "./trekkLimits.js";

const MODEL = "claude-haiku-4-5";

export const GreetingSchema = z.object({
  title: z.string().min(2).max(80).describe("Kort, varm tittel. Maks 6 ord."),
  body_md: z
    .string()
    .min(40)
    .max(1200)
    .describe("60–120 ord. Markdown tillatt (ingen overskrifter). Norsk bokmål."),
  style: z.enum(["warm", "modern", "festive"]).describe("Visuell stemning for hilsenen."),
});

export type Greeting = z.infer<typeof GreetingSchema>;

const SuggestDescriptorsSchema = z.object({
  suggestions: z.tuple([
    z.string().min(2).max(TREKK_MAX_CHARS),
    z.string().min(2).max(TREKK_MAX_CHARS),
    z.string().min(2).max(TREKK_MAX_CHARS),
  ]),
});

export type SuggestDescriptorsInput = {
  relation: string;
  occasion_label?: string;
  intent: string;
  recipient_name?: string;
};

function clipDescriptorPhrase(s: string): string {
  const w = s.trim().split(/\s+/).filter(Boolean);
  let out = w.slice(0, TREKK_MAX_WORDS).join(" ");
  if (out.length > TREKK_MAX_CHARS) out = out.slice(0, TREKK_MAX_CHARS).trimEnd();
  return out;
}

/**
 * Tre korte trekk-forslag til komplimenter-steget (lav kostnad, Haiku).
 */
export async function suggestDescriptors(input: SuggestDescriptorsInput): Promise<[string, string, string]> {
  const intent = input.intent?.trim();
  if (!intent || intent.length < 4) {
    return ["varm og tilstede", "gjør hverdagen lysere", "tålmodig med alt"];
  }
  if (!client || process.env.BLOOPY_USE_MOCK_CLAUDE === "1") {
    return ["varm og tilstede", "gjør hverdagen lysere", "tålmodig med alt"];
  }
  const user = [
    `Relasjon: ${input.relation}`,
    input.occasion_label?.trim() ? `Anledning: ${input.occasion_label.trim()}` : "",
    `Intensjon: ${intent}`,
    input.recipient_name?.trim() ? `Mottakers fornavn: ${input.recipient_name.trim()}` : "",
    "",
    `Foreslå nøyaktig tre korte fraser på norsk bokmål (gjerne 2–${TREKK_MAX_WORDS} ord hver, maks ${TREKK_MAX_CHARS} tegn) som positive trekk ved mottakeren.`,
    "Frasene skal passe til intensjonen, men ikke gjenta den ordrett. Ingen punktum til slutt i hver frase.",
  ]
    .filter(Boolean)
    .join("\n");

  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 500,
    temperature: 0.85,
    system:
      "Du hjelper med Bloopy-hilsener. Svar kun med strukturert JSON som matcher skjemaet (feltet suggestions: tre strenger).",
    messages: [{ role: "user", content: user }],
    output_config: { format: zodOutputFormat(SuggestDescriptorsSchema as never) },
  });
  const parsed = response.parsed_output as z.infer<typeof SuggestDescriptorsSchema> | null | undefined;
  if (!parsed?.suggestions) {
    throw new Error("Klarte ikke å foreslå trekk");
  }
  return parsed.suggestions.map((s) => clipDescriptorPhrase(s)) as [string, string, string];
}

export type Variant =
  | "takk"
  | "romantic"
  | "oppmuntring"
  | "humor"
  | "bursdagshilsen"
  | "savner"
  | "beklager"
  | "kondolanse"
  | "lykketil"
  | "gratulerer"
  | "godbedring";

export type GenerateInput = {
  variant: Variant;
  relation: string;
  recipient_name: string;
  keywords: string[];
  /** Fritekst-anledning ved siden av variant (valgfritt). */
  occasion_label?: string;
  /** Hva avsenderen vil formidle (valgfritt). */
  intent?: string;
  /** 0 for første generering, 1+ for "Lag ny" på preview. Brukes til å bytte tone/vinkel. */
  regenerate_attempt?: number;
  /** Lab: overstyr hele system-prompten (prod bruker buildSystemPrompt når tom). */
  systemPromptOverride?: string;
  /** Lab: overstyr output-style etter generering (f.eks. teste bilde-stil uavhengig av Claude-valg). */
  forcedStyle?: Greeting["style"];
};

type GenerateResult = {
  greeting: Greeting;
  model: string;
  tokens_in?: number;
  tokens_out?: number;
  retries?: number;
};

const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;

const VARIANT_INSTRUCTIONS: Record<Variant, string> = {
  takk: [
    "Skriv en varm, personlig takk-hilsen til en venn eller familiemedlem.",
    "Tonen skal være oppriktig og jordnær — ikke sentimental eller klissete.",
    "Hvert stikkord skal konkretiseres til en liten hverdagsscene eller et minne (ikke bare nevnes i bisetning). F.eks. om stikkordet er 'tålmodig med gutta' — beskriv et øyeblikk der mottakeren faktisk var tålmodig, ikke bare ordet tålmodig.",
    "Style: 'warm'.",
  ].join(" "),
  romantic: [
    "Skriv en romantisk hilsen til partneren. Direkte og personlig, ikke overdrevet poetisk.",
    "Referer til de konkrete stikkordene med bilder og situasjoner, ikke abstrakt kjærlighetsprosa.",
    "Style: 'modern'.",
  ].join(" "),
  oppmuntring: [
    "Skriv en oppmuntring til noen som går gjennom en tøff tid.",
    "Vær konkret og støttende, ikke moralsk eller løsningsorientert. Ikke minimer følelser.",
    "Hvert stikkord skal kobles til en konkret situasjon, ikke brukes abstrakt. Hvis stikkordet er 'jobbintervjuet' — nevne hvordan det føles, ikke bare at det eksisterer. Bygg bilder, ikke påstander.",
    "Style: 'warm'.",
  ].join(" "),
  humor: [
    "Skriv en morsom, litt fleipete hilsen — men aldri slem eller nedlatende.",
    "Bruk stikkordene på en overraskende, selvironisk eller absurd måte. Finn en vri.",
    "Tonen er varm humør, ikke stand-up. Avslutt gjerne med noe litt rørende.",
    "Style: 'festive'.",
  ].join(" "),
  bursdagshilsen: [
    "Skriv en personlig bursdagshilsen — ikke en generisk 'gratulerer med dagen'.",
    "Fremhev noe spesifikt fra stikkordene som gjør mottakeren unik.",
    "Tone: varm og feststemt, som en god toast — ikke for formell, ikke sentimental.",
    "Style: 'festive'.",
  ].join(" "),
  savner: [
    "Skriv en hilsen til noen du savner — kan være en som har flyttet, er langt unna, eller bare ikke ses nok.",
    "Tonen er lun og litt nostalgisk, ikke trist. Referer til stikkordene med en konkret situasjon eller minne.",
    "Style: 'warm'.",
  ].join(" "),
  beklager: [
    "Skriv en oppriktig unnskyldning til noen du har såret eller skuffet.",
    "Ta ansvar uten bortforklaring. Ingen 'hvis du følte det sånn'. Vis forståelse og konkret vilje til å gjøre det bedre.",
    "Knytt stikkordene til konkrete hendelser, ikke abstrakte løfter.",
    "Style: 'warm'.",
  ].join(" "),
  kondolanse: [
    "Skriv en varm kondolansehilsen ved tap.",
    "Vær varsom, enkel og menneskelig. Ikke kom med klisjeer eller lettvinte forklaringer.",
    "Bruk stikkordene som konkrete minner/egenskaper som hedrer personen eller støtter mottakeren.",
    "Style: 'warm'.",
  ].join(" "),
  lykketil: [
    "Skriv en personlig lykke til-hilsen før noe viktig (intervju, eksamen, operasjon, flytting osv.).",
    "Kombiner ro og energi: bygg trygghet og fremdrift uten press.",
    "Knytt stikkordene til konkrete styrker eller forberedelser.",
    "Style: 'modern'.",
  ].join(" "),
  gratulerer: [
    "Skriv en personlig gratulasjon for en milepæl (ny jobb, forlovelse, baby, prestasjon osv.).",
    "Feir konkret hva mottakeren har fått til, ikke generisk jubel.",
    "Bruk stikkordene som levende detaljer i feiringen.",
    "Style: 'festive'.",
  ].join(" "),
  godbedring: [
    "Skriv en god bedring-hilsen til noen som er syk eller tappet for krefter.",
    "Vær omsorgsfull og beroligende. Ingen pekefinger, ingen medisinske råd.",
    "La stikkordene bli små trøstende bilder eller minner.",
    "Style: 'warm'.",
  ].join(" "),
};

/**
 * Few-shot: to håndkuraterte eksempler per variant som demonstrerer tone, lengde
 * og hvordan stikkord er vevd konkret inn. Disse er kritiske for humor og
 * bursdagshilsen der Claude ellers lander for flatt eller for ironisk.
 */
const FEWSHOTS: Record<Variant, string[]> = {
  takk: [
    `Stikkord: "hører alltid etter", "tålmodig med gutta", "de varme middagene".
→ title: "Takk, Line"
body_md: "Line, du hører faktisk etter. Ikke den der nikke-måten, men ordentlig.\\n\\nMed gutta er du tålmodig på dager der jeg hadde gitt opp for lenge siden. Og rundt middagsbordet ditt blir folk sittende lenger enn de hadde tenkt, uten at du gjør noe stort nummer av det.\\n\\nTakk for det. Si fra hvis du trenger noe tilbake."`,
    `Stikkord: "alltid klar for en prat", "lån av bilen", "dårlig humor på tekst".
→ title: "Du, mamma"
body_md: "Mamma, skal si det før jeg glemmer det igjen.\\n\\nDu tar telefonen sent, og du sier ja til bil før jeg er ferdig å spørre. Humoren din på tekst er fortsatt så dårlig at mandagene blir levelige.\\n\\nKom innom når du vil. Jeg lager kaffe."`,
  ],
  romantic: [
    `Stikkord: "laget kaffe i morges", "dust når du er trøtt", "hånden min i din".
→ title: "Deg og meg"
body_md: "Du laget kaffe i morges før jeg var helt våken, og det var liksom hele dagen i den ene koppen.\\n\\nDu blir en skikkelig dust når du er trøtt, sier ting uten filter og ler av feil ting. Jeg elsker det. Om natten legger du hånden i min uten at vi avtaler det, og da vet jeg at vi er oss.\\n\\nKom hjem med det du pleier å glemme i lomma."`,
    `Stikkord: "sang i bilen", "surpomp på morgenen", "skuldrene mine".
→ title: "Ingrid"
body_md: "Ingrid, sang i bilen med deg er fortsatt det fineste jeg vet, selv om du ikke kan én tekst riktig.\\n\\nDu er en ordentlig surpomp på morgenen, og jeg har lært å snakke til deg først etter kopp to. Om kvelden legger du hodet på skuldrene mine, og da blir alt det andre småtteri.\\n\\nJeg velger deg. Igjen."`,
  ],
  oppmuntring: [
    `Stikkord: "den vanskelige samtalen", "faren din", "ikke sov i natt".
→ title: "Jeg er her"
body_md: "Jeg tenker på deg i natt.\\n\\nDen vanskelige samtalen du tok i dag — den var tyngre enn noen kommer til å se utenfra. Og det med faren din gjør ikke ting lettere akkurat nå. Det er lov å ikke sove i natt. Det er lov å ikke være okei på noen dager.\\n\\nDu trenger ikke ha svar. Bare pust. Jeg er her hvis du ringer, og jeg er her hvis du ikke gjør det."`,
    `Stikkord: "jobbintervjuet", "nervene dine", "uansett resultat".
→ title: "Du har allerede fikset det"
body_md: "Jobbintervjuet i morgen — jeg skjønner at det dunker litt i hodet ditt nå.\\n\\nNervene dine er bare kroppen som sier at dette betyr noe for deg. Det er faktisk fint. Du har forberedt deg så grundig at det nesten er urettferdig for de andre.\\n\\nUansett resultat: du har allerede gjort den vanskelige biten, som er å tørre å prøve. Jeg er heia-laget ditt. Sov godt."`,
  ],
  humor: [
    `Stikkord: "snorker som en motorsag", "dårlig på planter", "alltid for sen".
→ title: "Kristin, vi må snakke"
body_md: "Kristin, vi må snakke.\\n\\nDu snorker som en motorsag i oktober, og jeg har mistenkt deg for å skremme unna rådyr om natten. Du er også mistenkelig dårlig på planter — de dør så fort at jeg tror de hopper i bøtta frivillig.\\n\\nOg ja, du er alltid for sen. Hver gang. Det er ikke lenger et problem, det er en personlighetstrekk.\\n\\nMen fint at du finnes. Uansett. 🙃"`,
    `Stikkord: "klossete i kjøkkenet", "dårlig på kart", "for høy stemme".
→ title: "Anders, altså"
body_md: "Greit, Anders. Én gang i året får jeg lov til å si dette.\\n\\nDu er klossete på kjøkkenet på et nivå som burde være vitenskapelig dokumentert — gaffel havner på gulvet, egg på taket, og ingen forstår fysikken. Du finner heller ikke fram noe sted: sist brukte du GPS for å komme deg til badet, og du har fremdeles ikke klart å lande på rett etasje på jobben.\\n\\nStemmen din hører vi før vi ser deg. Tre kvartaler unna. Det er din egen radiokanal.\\n\\nTakk for at du er her likevel. Du er vår egen lille katastrofe. 💛"`,
  ],
  bursdagshilsen: [
    `Stikkord: "lydbøker om natten", "alltid førstemann", "den skrullete latteren".
→ title: "Gratulerer, Erik!"
body_md: "Erik — i dag er det din tur.\\n\\nLydbøker om natten er en litt rar vane, men det er sånt som gjør deg til deg. Du er alltid førstemann: på hytta, til festen, til å hjelpe når noen har knekt noe. Det er sjeldent, og det er en gave for oss rundt deg.\\n\\nOg latteren din — den skrullete, litt for høye — er lyden av alle de gode dagene vi har hatt sammen.\\n\\nHa en dag som ligner litt på deg selv: varm, uventet, litt for mye. 🎂"`,
    `Stikkord: "turer i skogen", "for sterk kaffe", "sure kommentarer".
→ title: "Da er det Olas dag"
body_md: "Ola, gratulerer med dagen.\\n\\nDu tar de lange turene i skogen på en måte ingen andre gidder — alene, i all slags vær, med en tanke om at det må være sunt. Det er respekt. Og kaffen din er fortsatt for sterk for mennesker født etter 1970.\\n\\nDe sure kommentarene dine har jeg begynt å holde av. De er din versjon av "glad i deg", og jeg har skjønt koden nå.\\n\\nDagen din i dag skal være litt bedre enn du hadde planlagt. 🎉"`,
  ],
  savner: [
    `Stikkord: "morgenkaffen på kjøkkenet", "latteren i gangen", "du som lagde planer".
→ title: "Tenker på deg"
body_md: "Morgenkaffen på kjøkkenet er for stille. Jeg hørte ikke hvor mye lyd du lagde før du dro.\\n\\nGangen uten latteren din høres feil ut. Planene du pleide å dra i gang, de henger i lufta når ingen tar dem.\\n\\nRing når du kan, uansett klokke. 💛"`,
    `Stikkord: "fredagspilsen", "dårlige ideer etter midnatt", "din stemme på telefon".
→ title: "Savner deg, faktisk"
body_md: "Jeg tenkte nettopp på fredagspilsen.\\n\\nDen vi hadde sammen hver uke — ingenting spesielt, bare to stoler og litt prat. Og alle de dårlige ideene etter midnatt som alltid virket geniale i øyeblikket. Jeg har noen nye, men det er ingen å teste dem på.\\n\\nDin stemme på telefon er det jeg savner mest. Ring når du kan. Uansett time."`,
  ],
  beklager: [
    `Stikkord: "glemte bursdagen", "svarte kort", "du fortjente bedre".
→ title: "Unnskyld"
body_md: "Jeg glemte bursdagen din, og det var skikkelig dårlig av meg.\\n\\nJeg svarte kort da du tok det opp, og det gjorde bare vondt verre. Du fortjente bedre enn den reaksjonen fra meg.\\n\\nJeg prøver ikke å forklare det bort. Jeg vil heller gjøre det riktig: ta ansvar, møte deg ordentlig og vise med handling at jeg tar deg på alvor.\\n\\nBeklager. Oppriktig."`,
    `Stikkord: "avlyste i siste liten", "du sto klar", "jeg skjønner at du ble skuffet".
→ title: "Jeg skylder deg en ordentlig beklagelse"
body_md: "Jeg avlyste i siste liten, og du sto faktisk klar.\\n\\nJeg skjønner godt at du ble skuffet — det hadde jeg også blitt. Det var respektløst av meg å håndtere det sånn.\\n\\nJeg vil gjøre opp for det på en skikkelig måte, ikke bare med ord. Hvis du vil, setter vi en ny plan som jeg holder, punktum.\\n\\nBeklager."`,
  ],
  kondolanse: [
    `Stikkord: "hans rolige stemme", "alltid kaffe på kanna", "døra sto åpen".
→ title: "Jeg tenker på deg"
body_md: "Jeg tenker på deg og familien nå.\\n\\nJeg husker den rolige stemmen hans, hvordan det alltid sto kaffe på kanna, og at døra hans aldri føltes stengt. Det var en egen varme der.\\n\\nJeg vet at ord ikke kan lette alt, men du skal vite at du ikke står alene i dette. Jeg er her — stille, praktisk, hva enn du trenger."`,
    `Stikkord: "smilet hennes", "hagen hennes", "alltid tid til en prat".
→ title: "Varme tanker til deg"
body_md: "Varme tanker til deg i en tung tid.\\n\\nSmilet hennes, hagen hennes, og måten hun alltid hadde tid til en prat på — det er sånne ting som blir igjen hos oss.\\n\\nHvis det hjelper med selskap, stillhet eller bare noen som ordner det praktiske en dag, så stiller jeg. Jeg tenker på deg."`,
  ],
  lykketil: [
    `Stikkord: "jobbintervju kl 10", "du er godt forberedt", "rolig pust".
→ title: "Dette klarer du"
body_md: "I morgen klokka 10 gjelder det.\\n\\nDu er godt forberedt, og det merkes på måten du snakker om dette på. Når nervene kommer, prøv rolig pust og hold fokus på det du faktisk kan — som er mye.\\n\\nDu trenger ikke være perfekt. Du trenger bare å være deg, tydelig og til stede. Heier på deg hele veien."`,
    `Stikkord: "eksamen fredag", "du har øvd jevnt", "ett spørsmål av gangen".
→ title: "Lykke til på fredag"
body_md: "Nå er det snart eksamen fredag.\\n\\nDu har øvd jevnt over tid, og det gir en trygghet du kanskje ikke kjenner helt ennå. Ta ett spørsmål av gangen, og ikke la ett vanskelig punkt stjele resten av dagen.\\n\\nDu er klarere enn du tror. Jeg heier høyt fra sidelinja."`,
  ],
  gratulerer: [
    `Stikkord: "ny jobb", "du tok sjansen", "stolt av deg".
→ title: "Gratulerer med ny jobb!"
body_md: "Gratulerer med ny jobb!\\n\\nDu tok sjansen når det faktisk gjaldt, og det står det respekt av. Jeg vet hvor mye arbeid som ligger bak dette, ikke bare den siste uka, men over lang tid.\\n\\nSkikkelig stolt av deg. Håper du tar inn øyeblikket — dette fortjener en ordentlig feiring."`,
    `Stikkord: "forlovelsen", "ring på fingeren", "endelig kunne vi juble".
→ title: "For en nyhet!"
body_md: "For en nyhet — gratulerer med forlovelsen!\\n\\nRing på fingeren, brede smil og den følelsen av at noe stort lander akkurat riktig. Endelig kunne vi juble sammen uten å holde tilbake.\\n\\nDette er så fint å få være vitne til. Skåler for dere og alt som kommer."`,
  ],
  godbedring: [
    `Stikkord: "feber i flere dager", "sov litt nå", "jeg fikser middag".
→ title: "God bedring 💛"
body_md: "God bedring, du.\\n\\nFeber i flere dager tapper mer enn man tror, så nå er det lov å senke skuldrene helt. Sov litt nå, og la kroppen få jobbe i fred.\\n\\nJeg fikser middag og ordner det praktiske i dag, så du slipper å tenke på noe annet enn å bli bedre. Jeg er her."`,
    `Stikkord: "hoste som ikke gir seg", "teppet og te", "ta tiden tilbake".
→ title: "Ta vare på deg selv nå"
body_md: "Den hosten som ikke gir seg er slitsom, jeg vet.\\n\\nFinn teppet og te, og la dagen være rolig uten dårlig samvittighet. Du trenger ikke prestere akkurat nå — bare ta tiden tilbake i små biter.\\n\\nSender varme tanker og heier på bedring, én rolig time av gangen."`,
  ],
};

const BASE_SYSTEM = [
  "Du skriver korte, personlige digitale hilsener på norsk bokmål for tjenesten Bloopy.",
  "Det skal lyde som en ekte tekstmelding fra et menneske — ikke et hallmark-kort.",
  "",
  "Regler:",
  "- 60–120 ord i bodyen.",
  "- Hvert kompliment/trekk (stikkord) skal vises som en konkret scene som speiler avsenderens intensjon — ikke listes opp som bullet points.",
  "- Viktigste regel: MENINGEN i hvert stikkord skal drive sin egen lille scene — et bilde, en replikk, et konkret minne eller en hverdagssituasjon. Les gjerne høyt mens du skriver — det skal flyte som naturlig norsk.",
  "- Du trenger IKKE å stamme inn stikkord-frasen ordrett. Verb-isér den, bøy den, bygg scenen rundt den. Hvis stikkordet er 'trøster meg etter dårlige dager', er det bedre å skrive «du har holdt meg oppe gjennom alt det stygge» enn å klistre inn frasen i en fremmed setning.",
  "- Én scene per stikkord. Ikke pakk alle stikkord i samme setning.",
  "- Bruk mottakerens fornavn naturlig én eller to ganger.",
  "- Unngå klisjeer: 'du er solen i mitt liv', 'ord strekker ikke til', 'verdens beste'.",
  "- Ikke inkluder 'fra [avsender]' eller signatur.",
  "- Ikke bruk emojis i bodyen (bortsett fra én valgfri til slutt).",
  "- Unngå overskrifter og lister med mindre stikkordene ber om det.",
  "- Tittelen skal være kort og menneskelig, ikke 'Til min kjære Ingrid'.",
  "",
  "Anti-LLM-tone (skal ikke høres som ChatGPT):",
  "- Ikke start med meta-åpning: unngå fraser som «jeg ville bare», «jeg tenkte jeg bare skulle», «noen ganger står man og», «akkurat nå tenker jeg på deg», «det er rart nå». Begynn heller midt i en scene eller en konkret observasjon.",
  "- Unngå forklarende formelen «ikke bare X — det er Y» og «på en måte [ingen/få] andre …» og «det er ikke en selvfølge».",
  "- Maks én tankestrek (—) i hele bodyen. Bruk komma og punktum ellers.",
  "- Ikke stabel flere adjektiv på samme substantiv (f.eks. «varm, uventet fin og …»). Ett adjektiv holder.",
  "- Unngå avslutningsklisjeer som «du fortjener å høre det oftere», «bare fortsett å være her», «du gjør hverdagen min lettere/bedre», «du er den du er», «du gjør meg til et bedre menneske».",
  "- Tone: voksen venn over kaffe (30–40), ikke livscoach eller wellness-podcast. Litt brodd eller skjev humor der det passer.",
  "",
  "NEGATIVT EKSEMPEL (ikke gjør dette):",
  'Stikkord: "trøster meg etter dårlige dager".',
  "✗ «Du er Trøster meg etter dårlige dager på en måte som ærlig talt…»",
  "→ Her er stikkordet klistret rå inn, setningen bryter sammen.",
  "",
  "KORREKT (gjør dette):",
  "✓ «Du trøster meg etter dårlige dager uten å gjøre nummer av det. Du setter deg i sofaen, sier lite, og plutselig puster jeg igjen.»",
  "→ Samme mening, men nå er det en scene uten meta-åpning og uten «på en måte ingen andre»-formelen.",
].join("\n");

/** Temperaturkalibrering per variant — humor/bursdag trenger mer spennvidde. */
const TEMPERATURE_BY_VARIANT: Record<Variant, number> = {
  takk: 0.7,
  romantic: 0.75,
  oppmuntring: 0.6,
  humor: 0.9,
  bursdagshilsen: 0.9,
  savner: 0.65,
  beklager: 0.55,
  kondolanse: 0.45,
  lykketil: 0.7,
  gratulerer: 0.85,
  godbedring: 0.6,
};

function buildSystemPrompt(variant: Variant): string {
  const examples = FEWSHOTS[variant].map((ex) => `EKSEMPEL:\n${ex}`).join("\n\n");
  return [
    BASE_SYSTEM,
    "",
    VARIANT_INSTRUCTIONS[variant],
    "",
    "Her er to eksempler som demonstrerer riktig tone, lengde og stikkord-integrasjon:",
    "",
    examples,
    "",
    "Skriv nå en tilsvarende hilsen for stikkordene brukeren gir.",
    "",
    "Før du svarer: les bodyen én gang. Hvis den begynner med en meta-åpning («jeg ville bare», «noen ganger», «det er rart nå», «akkurat nå tenker jeg»), har mer enn én tankestrek (—), eller inneholder en forbudt formel eller avslutningsklisje fra listen over, skriv om i samme svar. Ikke kommenter dette, returner bare det forbedrede JSON-objektet.",
  ].join("\n");
}

function buildUserPrompt(input: GenerateInput, reminder?: string): string {
  const keywordLines = input.keywords.map(
    (k, i) => `Trekk ${i + 1}: "${k}" — bygg en egen liten scene/bilde/minne rundt dette.`,
  );
  const occasionLine = input.occasion_label?.trim()
    ? `Anledning (egne ord fra avsender): ${input.occasion_label.trim()}`
    : "";
  const intentLine = input.intent?.trim()
    ? `Intensjon (det avsenderen vil formidle): ${input.intent.trim()}`
    : "";
  const parts = [
    `Mottakerens fornavn: ${input.recipient_name}`,
    `Relasjon: ${input.relation}`,
    ...(occasionLine ? [occasionLine] : []),
    ...(intentLine ? [intentLine] : []),
    "",
    "Tre beskrivende trekk / komplimenter (hvert skal få sin egen scene — ikke pakk dem i én setning):",
    "Frasene er brukerens frie valg — utvid hver til et levende bilde, replikk eller minne som bærer meningen og intensjonen.",
    ...keywordLines,
    "",
    "Meningen i hvert trekk skal komme fram — men du står fritt til å bøye/verb-isere det så setningen flyter naturlig. Ikke klistre frasen rå inn hvis den bryter språket.",
  ];
  const n = input.regenerate_attempt ?? 0;
  if (n > 0) {
    parts.push(
      "",
      `Dette er forsøk nummer ${n + 1}. Forrige versjon eksisterer allerede — finn en helt annen vinkel:`,
      "- Bytt startsetning og åpningsbilde.",
      "- Velg en annen situasjon/minne for stikkordene.",
      "- Hvis forrige var alvorlig, prøv lettere tone og motsatt.",
    );
  }
  if (reminder) {
    parts.push("", `Viktig: ${reminder}`);
  }
  return parts.join("\n");
}

/**
 * Sanity-check: er stikkordets *mening* dekket i bodyen?
 *
 * Vi bryr oss om at scenen er der, ikke at frasen står ordrett. Tidligere
 * krevde vi ordrett substring-match (som ledet til klønete "Du er Trøster meg
 * på en måte..."-setninger). Nå:
 *
 *  - Enkeltord: godtas som substring via 6-tegns stemming (fanger bøyning).
 *  - Flerords-fraser: godtas hvis MINST ETT hoved-ord (len > 2, ikke stopp-ord)
 *    er til stede — da har AI-en sannsynligvis bygget scenen rundt stikkordet.
 *    Dette gir Claude romslighet til å verb-isere og omskrive uten å feile.
 *
 * Brukes kun til *logging / advarsel*, ikke lenger som retry-blokker (retry
 * gjøres kun ved hard modell-feil).
 */
const STOPORD = new Set([
  "og", "i", "av", "på", "til", "for", "som", "er", "en", "et", "den", "det",
  "de", "med", "men", "om", "hun", "han", "du", "jeg", "vi", "dere", "min",
  "din", "sin", "hans", "hennes", "vår", "fra", "så", "da", "ved", "meg",
  "deg", "seg", "oss", "skal", "har", "var", "ble", "blir", "kan", "vil",
]);

export function findMissingKeywords(body: string, keywords: string[]): string[] {
  const lower = body.toLowerCase();
  return keywords.filter((k) => {
    const token = k.trim().toLowerCase();
    if (!token) return false;

    const words = token.split(/\s+/).filter(Boolean);

    if (words.length <= 1) {
      const stem = token.length > 6 ? token.slice(0, 6) : token;
      return !lower.includes(stem);
    }

    // Flerords-frase.
    // 1) Hele frasen ordrett → åpenbart OK.
    if (lower.includes(token)) return false;

    // 2) Ellers: minst ETT hoved-ord må være til stede (med stemming).
    //    Dette lar Claude parafrasere scener naturlig.
    const hovedord = words.filter((w) => w.length > 2 && !STOPORD.has(w));
    if (hovedord.length === 0) {
      // Ingen hoved-ord igjen etter stopp-filter — fall tilbake til substring.
      return !lower.includes(token);
    }
    const hit = hovedord.some((w) => {
      const stem = w.length > 6 ? w.slice(0, 6) : w;
      return lower.includes(stem);
    });
    return !hit;
  });
}

export async function generateGreeting(input: GenerateInput): Promise<GenerateResult> {
  if (!client) return mockGreeting(input);
  // Tving demohilsen uten API-kall (f.eks. tom Anthropic-kreditt i dev). Sett BLOOPY_USE_MOCK_CLAUDE=1 i .env.
  if (process.env.BLOOPY_USE_MOCK_CLAUDE === "1") return mockGreeting(input);

  const system = input.systemPromptOverride?.trim() || buildSystemPrompt(input.variant);
  const temperature = TEMPERATURE_BY_VARIANT[input.variant] ?? 0.75;

  const runOnce = async (reminder?: string) => {
    const userPrompt = buildUserPrompt(input, reminder);
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 2000,
      temperature,
      system,
      messages: [{ role: "user", content: userPrompt }],
      // SDK 0.90.0 zod helper ships v3 type defs but v4 runtime; runtime still accepts v4 schemas.
      output_config: { format: zodOutputFormat(GreetingSchema as never) },
    });
    const parsed = response.parsed_output as Greeting | null | undefined;
    if (!parsed) {
      throw new Error(`Claude returnerte ikke gyldig JSON (stop_reason=${response.stop_reason})`);
    }
    return {
      greeting: parsed,
      tokens_in: response.usage.input_tokens,
      tokens_out: response.usage.output_tokens,
    };
  };

  let retries = 0;
  let current = await runOnce();
  let missing = findMissingKeywords(current.greeting.body_md, input.keywords);

  // Myk retry: hvis meningen til et stikkord ikke er der i det hele tatt,
  // gi modellen én sjanse til med vennlig scene-reminder (ikke krav om ordrett).
  if (missing.length > 0) {
    retries = 1;
    logWarn("greeting_missing_keyword_meaning", {
      variant: input.variant,
      missing,
      regenerateAttempt: input.regenerate_attempt ?? 0,
    });
    const reminder = [
      `Stikkordet/frasen ${missing.map((m) => `"${m}"`).join(", ")} mangler som scene i teksten.`,
      "Bygg en liten hverdagsscene eller et bilde der meningen tydelig kommer fram.",
      "Du trenger ikke skrive frasen ordrett — verb-isér gjerne (f.eks. 'trøster meg etter dårlige dager' → 'du har trøstet meg gjennom alt det stygge').",
      "Det viktige er at leseren ser scenen, ikke at ordene står ordrett.",
    ].join(" ");
    try {
      current = await runOnce(reminder);
      missing = findMissingKeywords(current.greeting.body_md, input.keywords);
      if (missing.length > 0) {
        // Behold varsel for observabilitet, men ikke retry videre — vi har
        // allerede en god tekst og risikerer bare forverring ved flere forsøk.
        logWarn("greeting_missing_keyword_final", {
          variant: input.variant,
          missing,
          note: "accepted as best effort",
        });
      }
    } catch (err) {
      logWarn("greeting_retry_failed", { error: String(err) });
    }
  }

  logEvent("greeting_generated", {
    variant: input.variant,
    temperature,
    regenerateAttempt: input.regenerate_attempt ?? 0,
    retries,
    missingKeywordsAfter: missing,
    tokensIn: current.tokens_in,
    tokensOut: current.tokens_out,
  });

  const greetingOut =
    input.forcedStyle != null ? { ...current.greeting, style: input.forcedStyle } : current.greeting;

  return {
    greeting: greetingOut,
    model: MODEL,
    tokens_in: current.tokens_in,
    tokens_out: current.tokens_out,
    retries,
  };
}

function mockGreeting(input: GenerateInput): GenerateResult {
  const [k1, k2, k3] = input.keywords;
  const n = input.regenerate_attempt ?? 0;
  const variant = n % 2 === 0 ? "A" : "B";
  const mocks: Record<Variant, Greeting> = {
    takk: variant === "A" ? {
      title: `Tusen takk, ${input.recipient_name}`,
      body_md: `${input.recipient_name}, ${k1} slår meg hver gang jeg trenger det. ${k2} tar jeg ikke for gitt lenger. ${k3} er sånt jeg merker i kroppen, ikke bare i hodet.\n\nTakk for at du gidder. Si fra hvis du vil ha middag en kveld, jeg står for regninga.`,
      style: "warm",
    } : {
      title: `Bare så du vet det, ${input.recipient_name}`,
      body_md: `${input.recipient_name}, i går sto jeg med hånda i oppvasken og tenkte på deg.\n\n${k1} merker jeg når ting renker. ${k2} har redda flere kvelder enn du tror. ${k3} er helt ditt, og det funker.\n\nKom innom når du har lyst. Jeg setter på kaffe.`,
      style: "warm",
    },
    romantic: {
      title: `Til deg, ${input.recipient_name}`,
      body_md: `${input.recipient_name}, ${k1} er det første jeg legger merke til når vi krangler og når vi ikke gjør det. ${k2} har blitt en vane jeg liker. ${k3} trenger ingen forklaring.\n\nTa med deg det du har på hjertet, så finner vi ut av resten. 💛`,
      style: "modern",
    },
    oppmuntring: {
      title: `Du har dette, ${input.recipient_name}`,
      body_md: `${input.recipient_name}, jeg vet det er tungt akkurat nå.\n\nJeg har sett hvor ${k1} du er, selv når du ikke tror det selv. Jeg har sett hvordan du er ${k2}, og hvordan du fortsatt klarer å være ${k3} gjennom alt. Det er imponerende.\n\nDu trenger ikke ha svarene. Du trenger bare å puste, ett steg om gangen. Jeg er her.`,
      style: "warm",
    },
    humor: {
      title: `Hei på deg, ${input.recipient_name} 😄`,
      body_md: `${input.recipient_name}. Vi trenger å snakke.\n\nDu er ${k1} på et nivå som nesten er urettferdig for resten av oss. ${k2}? Hvem gjør det? Du. Selvsagt.\n\nOg ${k3}: jeg nekter å si at det er imponerende, for da må jeg innrømme at du er bedre enn meg. Det er du. Men det sier jeg ikke.\n\nBra du finnes. Uansett. 🙃`,
      style: "festive",
    },
    bursdagshilsen: {
      title: `Gratulerer, ${input.recipient_name}!`,
      body_md: `${input.recipient_name}, i dag er det din tur til å bli feiret.\n\nFå er ${k1} på den måten du er. ${k2} tar du med deg inn i rommet uten å spørre om lov. ${k3} er helt ditt, og det merkes.\n\nHa en dag med litt mer støy og litt mindre planlegging enn vanlig. 🎂`,
      style: "festive",
    },
    savner: {
      title: `Tenker på deg, ${input.recipient_name}`,
      body_md: `${input.recipient_name}, huset er annerledes uten deg.\n\nJeg merker ${k1} i små ting. ${k2} mangler der det pleide å være liv. ${k3} dukker opp i hodet uten at jeg har bedt om det.\n\nRing når du kan. 💛`,
      style: "warm",
    },
    beklager: {
      title: `Unnskyld, ${input.recipient_name}`,
      body_md: `${input.recipient_name}, jeg vil si dette ordentlig.\n\nJeg ser at jeg ikke var ${k1} slik du trengte, og at måten jeg håndterte ${k2} på gjorde ting verre. Du fortjente bedre, spesielt rundt ${k3}.\n\nJeg prøver ikke å forklare det bort. Jeg vil ta ansvar, rydde opp og vise i handling at jeg har forstått. Beklager.`,
      style: "warm",
    },
    kondolanse: {
      title: `Tenker på deg, ${input.recipient_name}`,
      body_md: `${input.recipient_name}, jeg sender varme tanker til deg nå.\n\nJeg tenker på ${k1}, på ${k2}, og på hvordan ${k3} fortsatt lever i minnene deres.\n\nJeg vet at ord ikke kan løse sorgen, men du skal vite at du ikke står alene. Jeg er her, på den måten du trenger.`,
      style: "warm",
    },
    lykketil: {
      title: `Lykke til, ${input.recipient_name}!`,
      body_md: `${input.recipient_name}, dette klarer du.\n\nDu har forberedt deg med ${k1}, du har vist ${k2}, og du har allerede bevist med ${k3} at du tåler press.\n\nTa ett steg av gangen, pust rolig, og stol på det du kan. Heier på deg hele veien.`,
      style: "modern",
    },
    gratulerer: {
      title: `Gratulerer, ${input.recipient_name}!`,
      body_md: `${input.recipient_name}, for en milepæl!\n\nDet du har fått til med ${k1}, måten du sto i ${k2}, og innsatsen rundt ${k3} gjør dette ekstra fortjent.\n\nSkikkelig imponert og glad på dine vegne. Håper du feirer dette ordentlig — det fortjener du.`,
      style: "festive",
    },
    godbedring: {
      title: `God bedring, ${input.recipient_name}`,
      body_md: `${input.recipient_name}, sender en varm tanke til deg i dag.\n\nTa det rolig med ${k1}, finn litt ro i ${k2}, og gi deg selv tid til ${k3} uten dårlig samvittighet.\n\nDu trenger ikke stresse nå. Bare bli bedre i ditt tempo — jeg heier på deg.`,
      style: "warm",
    },
  };
  const g = mocks[input.variant];
  const greetingOut = input.forcedStyle != null ? { ...g, style: input.forcedStyle } : g;
  return { greeting: greetingOut, model: "mock-haiku" };
}
