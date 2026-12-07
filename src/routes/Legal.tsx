import { Link } from "react-router";

const COMPANY = "Tuli Technologies AS";
const ORG = "937 343 922";
const EMAIL = "hei@tuli.no";
const BRAND = "Bloopy";

function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-12">
      <Link to="/" className="text-sm text-ink-500 hover:text-ink-700 transition">← Tilbake</Link>
      <h1 className="mt-4 font-display text-3xl font-normal text-ink-900 tracking-[-0.025em]">{title}</h1>
      <p className="mt-1 text-sm text-ink-500">
        {BRAND} er en tjeneste levert av {COMPANY} · Org.nr. {ORG}
      </p>
      <div className="prose prose-sm mt-8 max-w-none text-ink-700 [&_h2]:mt-8 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-ink-900 [&_h2]:uppercase [&_h2]:tracking-wider [&_h2]:text-xs [&_p]:mt-3 [&_li]:mt-1 [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-ink-900">
        {children}
      </div>
    </div>
  );
}

export function Terms() {
  return (
    <Page title="Kjøpsvilkår">
      <p className="text-ink-500 text-sm">Sist oppdatert: april 2026</p>

      <h2>Om tjenesten</h2>
      <p>
        {BRAND} er en digital tjeneste som lar deg lage og sende personlige, AI-genererte eKort til noen du
        bryr deg om — levert som SMS-lenke direkte til mottakerens mobiltelefon.
        Tjenesten eies og drives av {COMPANY}, org.nr. {ORG}, Norge.
      </p>
      <p>
        Kontakt: <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
      </p>

      <h2>Pris og betaling</h2>
      <p>
        Prisen er <strong>kr 19,– inkl. mva</strong> per eKort. Betalingen er en engangsbetaling — ingen abonnement,
        ingen fornyelse, ingen skjulte kostnader. Du betaler kun for det eKortet du faktisk sender.
      </p>
      <p>
        Betaling skjer via <strong>Vipps</strong> (Vipps MobilePay AS, org.nr. 918 713 867). Betalingen trekkes
        umiddelbart ved bekreftelse. Kvittering sendes ikke separat — betalingen bekreftes i Vipps-appen din.
      </p>

      <h2>Levering</h2>
      <p>
        Mottakeren mottar en SMS med en personlig lenke innen 30 sekunder etter at betalingen er bekreftet.
        SMS sendes til det nummeret du oppgir ved betaling. Det er ditt ansvar å kontrollere at nummeret er korrekt.
      </p>
      <p>
        Dersom levering feiler (f.eks. ugyldig nummer, teknisk feil eller SMS-blokkering), kontakt{" "}
        <a href={`mailto:${EMAIL}`}>{EMAIL}</a> med ordrenummeret ditt. Vi refunderer fullt ut dersom
        eKortet ikke ble levert.
      </p>

      <h2>Angrerett</h2>
      <p>
        Etter angrerettloven § 22 bokstav m faller angreretten bort for digital innholdsleveranse som
        leveres umiddelbart, forutsatt at du på forhånd har samtykket til dette og erkjenner at angreretten
        dermed faller bort.
      </p>
      <p>
        Ved betaling samtykker du til at tjenesten leveres umiddelbart etter bekreftelse, og du erkjenner at
        angreretten faller bort idet SMS-en sendes til mottakeren.
      </p>
      <p>
        Dersom du ombestemmer deg <em>før</em> SMS-utsending, kontakt <a href={`mailto:${EMAIL}`}>{EMAIL}</a>{" "}
        umiddelbart med ordrenummeret — vi gjør vårt beste for å stoppe leveransen.
      </p>

      <h2>AI-generert innhold</h2>
      <p>
        Ekortets tekst og illustrasjon genereres av kunstig intelligens (Anthropic Claude og Google Gemini)
        basert utelukkende på stikkordene og informasjonen du oppgir. {COMPANY} er ikke ansvarlig for
        innhold som er basert på misvisende, støtende eller ulovlige stikkord fra bruker.
      </p>
      <p>
        Du er ansvarlig for at bruken av tjenesten er lovlig og respektfull overfor mottakeren.
        Vi forbeholder oss retten til å avvise bestillinger vi vurderer som støtende, hatefulle eller
        i strid med norsk lov.
      </p>

      <h2>Klage og reklamasjon</h2>
      <p>
        Klager og reklamasjoner sendes til <a href={`mailto:${EMAIL}`}>{EMAIL}</a> med ordrenummer i emnefeltet.
        Vi behandler henvendelser innen 2 virkedager. Er du ikke fornøyd med vår behandling, kan du bringe
        saken inn for <a href="https://www.forbrukertilsynet.no" target="_blank" rel="noopener noreferrer">Forbrukertilsynet</a>{" "}
        eller <a href="https://www.forbrukerradet.no" target="_blank" rel="noopener noreferrer">Forbrukerrådet</a>.
      </p>

      <h2>Gjeldende lov og verneting</h2>
      <p>
        Norsk rett gjelder for disse vilkårene. Tvister søkes løst i minnelighet. Kan partene ikke bli enige,
        er Oslo tingrett verneting.
      </p>

      <h2>Kontaktinformasjon</h2>
      <p>
        {COMPANY}<br />
        Org.nr.: {ORG}<br />
        E-post: <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
      </p>
    </Page>
  );
}

export function Privacy() {
  return (
    <Page title="Personvernerklæring">
      <p className="text-ink-500 text-sm">Sist oppdatert: april 2026</p>

      <p>
        {COMPANY} (org.nr. {ORG}) er behandlingsansvarlig for personopplysninger som behandles i
        forbindelse med tjenesten {BRAND}. Vi behandler personopplysninger i tråd med GDPR og
        personopplysningsloven.
      </p>
      <p>
        Kontaktpunkt for personvern: <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
      </p>

      <h2>Hva vi samler inn og hvorfor</h2>
      <p>Vi samler kun inn det vi trenger for å levere tjenesten:</p>
      <ul>
        <li><strong>Mottakers fornavn og mobilnummer</strong> — for å personalisere ekortet og sende SMS. Hjemmelsgrunnlag: avtale (GDPR art. 6 nr. 1 b).</li>
        <li><strong>Relasjon og tre stikkord</strong> — for å generere personlig innhold. Sendes til AI-leverandør (se under). Hjemmelsgrunnlag: avtale.</li>
        <li><strong>Avsenders navn</strong> (valgfritt) — vises som signatur på kortet. Hjemmelsgrunnlag: samtykke gjennom utfylling.</li>
        <li><strong>Vipps-betalingsreferanse</strong> — for transaksjons­dokumentasjon og eventuell refusjon. Hjemmelsgrunnlag: rettslig forpliktelse (bokføringsloven).</li>
        <li><strong>Åpningstidspunkt</strong> (anonym IP, user-agent) — for statistikk. Ingen kobling til enkeltpersoner. Hjemmelsgrunnlag: berettiget interesse.</li>
      </ul>
      <p>Vi samler ikke inn e-postadresse, personnummer, betalingskortopplysninger eller andre sensitive data.</p>

      <h2>Lagringstid</h2>
      <ul>
        <li>Mottakers mobilnummer slettes automatisk <strong>90 dager</strong> etter utsending.</li>
        <li>Stikkord, relasjon og generert innhold slettes etter <strong>90 dager</strong>.</li>
        <li>Betalingsdokumentasjon beholdes i <strong>5 år</strong> etter bokføringsloven § 13.</li>
        <li>Anonymiserte brukstall kan beholdes på ubestemt tid.</li>
      </ul>

      <h2>Dine rettigheter</h2>
      <p>Du har følgende rettigheter etter GDPR:</p>
      <ul>
        <li><strong>Innsyn</strong> — du kan be om en kopi av opplysningene vi har om deg.</li>
        <li><strong>Retting</strong> — du kan be oss rette uriktige opplysninger.</li>
        <li><strong>Sletting</strong> — du kan be oss slette dine opplysninger, med mindre vi har rettslig plikt til å beholde dem.</li>
        <li><strong>Begrensning</strong> — du kan be oss begrense behandlingen i visse tilfeller.</li>
        <li><strong>Dataportabilitet</strong> — du kan be om opplysningene i et maskinlesbart format.</li>
        <li><strong>Klage</strong> — du kan klage til{" "}
          <a href="https://www.datatilsynet.no" target="_blank" rel="noopener noreferrer">Datatilsynet</a>.
        </li>
      </ul>
      <p>Send forespørsler til <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. Vi svarer innen 30 dager.</p>

      <h2>Tredjeparter og databehandlere</h2>
      <p>
        Følgende leverandører behandler eller får tilgang til personopplysninger i forbindelse med tjenesten.
        Der det er påkrevd har vi inngått databehandleravtale (art. 28 GDPR).
      </p>
      <ul>
        <li>
          <strong>Vipps MobilePay AS</strong> (Norge) — betalingsformidling.{" "}
          <a href="https://vipps.no/vilkar/personvern/" target="_blank" rel="noopener noreferrer">Personvernerklæring</a>.
        </li>
        <li>
          <strong>Anthropic</strong> (USA) — generering av ekortets tekst via Claude AI.
          Kun stikkord, fornavn og relasjon overføres — aldri telefonnummer eller e-post.
          Databehandleravtale er inngått. Overføring skjer på grunnlag av EU-godkjente standardklausuler (SCCs).
        </li>
        <li>
          <strong>Google LLC</strong> (USA) — generering av illustrasjon via Gemini Image API.
          Kun tekstlig kontekst overføres — aldri personidentifiserende opplysninger.
          Databehandleravtale er inngått. Overføring skjer på grunnlag av SCCs.
        </li>
        <li>
          <strong>46elks AB</strong> (Sverige/EØS) — SMS-utsending.
          Mottakers mobilnummer og meldingstekst overføres for leveranse.{" "}
          <a href="https://46elks.com/gdpr" target="_blank" rel="noopener noreferrer">
            Personvern og behandlingsgrunnlag hos 46elks
          </a>
          .
        </li>
      </ul>
      <p>
        Vi selger aldri personopplysninger til tredjeparter og bruker dem ikke til markedsføring.
      </p>

      <h2>Informasjonskapsler (cookies)</h2>
      <p>
        Vi bruker ingen tredjeparts sporings-cookies. Dersom vi benytter anonymisert analyse (f.eks. PostHog),
        skjer dette uten kobling til enkeltpersoner og krever ikke samtykke etter ekomloven.
      </p>

      <h2>Kontaktinformasjon</h2>
      <p>
        {COMPANY}<br />
        Org.nr.: {ORG}<br />
        E-post: <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
      </p>
    </Page>
  );
}
