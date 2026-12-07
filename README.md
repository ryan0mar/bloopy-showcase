# Bloopy – personlige ekort med AI, levert som SMS

Bloopy lager et personlig ekort ut fra tre stikkord om mottakeren. Claude skriver teksten, Gemini tegner et unikt bilde, og kortet sendes som SMS med en kode mottakeren åpner det med. Kortet koster 39 kr. Planen var at 10 % skulle gå til en veldedig organisasjon som avsenderen velger. Avtaler med organisasjonene var ikke inngått (`agreement_signed: false` i `server/lib/charity.ts`).

Jeg bygde Bloopy fra april til mai 2026. Dette repoet er koden, ryddet for publisering. Alle eksterne tjenester har en mock-modus, så hele flyten kan kjøres lokalt uten API-nøkler.

## Slik ser det ut

[![Hele flyten fra forside til åpnet kort](docs/bilder/bloopy_flyt.gif)](docs/bilder/bloopy_flyt.mp4)

*Opptak av hele flyten i mock-modus, spilt av med 1,8 × fart. Klikk for MP4.*

| Forside | Tre trekk ved mottakeren | Forhåndsvisning | Betaling | Mottakeren åpner kortet |
|---|---|---|---|---|
| ![Forside](docs/bilder/01_forside.png) | ![Beskriv](docs/bilder/03_beskriv.png) | ![Forhåndsvisning](docs/bilder/04_preview.png) | ![Betaling](docs/bilder/05_betal.png) | ![Åpnet kort](docs/bilder/08_mottaker_apnet.png) |

Bildene er tatt i mock-modus. Teksten er da en mal som fletter inn stikkordene, ikke en tekst fra Claude, og bildet øverst på kortet er en plassholder i stedet for en illustrasjon fra Gemini. Eksempler på ekte illustrasjoner ligger i [`public/cards/`](public/cards/).

## Flyten

1. **Start:** avsenderen velger hvem kortet er til, anledning og navn.
2. **Beskriv:** hva man vil formidle, og tre trekk ved mottakeren.
3. **Forhåndsvisning:** Claude skriver hilsenen, og Gemini lager bildet. Avsenderen kan redigere teksten eller be om en ny gratis.
4. **Betaling:** Vipps ePayment eller Stripe, med samtykke til SMS og valg av veldedig organisasjon.
5. **Levering:** 46elks sender en SMS med en kode. Mottakeren åpner kortet på en egen side med animasjon og kan sende et kort tilbake.

## Teknisk

| Del | Valg |
|---|---|
| Frontend | Vite, React og Tailwind CSS v4 |
| Backend | Hono (Node), Drizzle ORM med Postgres. Uten `DATABASE_URL` lagres alt i minnet. |
| Tekst | Anthropic Claude, med en mal som reserve |
| Bilde | Google Gemini 3.1 Flash Image, med kuraterte reservebilder og et daglig budsjett i NOK |
| Betaling | Vipps ePayment og Stripe, begge med mock |
| SMS | 46elks, med mock som logger meldingen |
| Drift | Dockerfile, Firebase Hosting og Cloud Run (se [`docs/deploy-firebase-supabase.md`](docs/deploy-firebase-supabase.md)) |
| Kvalitet | Typesjekk og 32 enhetstester i CI. Telefonnumre fjernes fra feilrapporter til Sentry (`server/lib/sentry.ts`). |
| Promptarbeid | En «lab» som kjører tekst- og bildeprompter i en matrise og vurderer tekstene med en språkmodell som dommer (`server/lib/labMatrix.ts`, `labJudge.ts`) |

**Et arkitekturvalg:** Bloopy ble bygget som en egen app og ikke på Tuli-plattformen (min backend i Go med kundeseparasjon). Plattformen hadde Stripe, men ikke Vipps eller SMS. Å legge de modulene og en kundemodell til i Go for ett enkelt produkt ville kostet mer enn det ga på kort sikt. Bloopy følger likevel de samme rutinene: versjonerte migreringer, `/healthz`, CI og fjerning av persondata fra logger. Se [`docs/BLOOPY_AND_TULI.md`](docs/BLOOPY_AND_TULI.md).

## Kjør lokalt

Krever Node 20 eller nyere.

```bash
npm ci
npm run dev        # Vite på 5173 og Hono på 8787
```

Åpne http://localhost:5173. Uten nøkler går alt i mock-modus:

- Betalingen hopper rett til kvitteringen.
- SMS-en skrives til terminalen.
- Kvitteringssiden viser lenken til kortet, som en QR-kode og en lenke.

```bash
npm test           # 32 enhetstester
npm run typecheck
```

Med nøkler i `.env` (se [`.env.example`](.env.example)) brukes de ekte tjenestene. Utviklerdokumentasjonen fra prosjektet ligger i [`docs/utvikling.md`](docs/utvikling.md).

## Om koden

- **Skrevet av:** meg, med AI-assistanse i Cursor og Claude Code.
- **Periode og omfang:** 18. april – 12. mai 2026, rundt 18 400 linjer TypeScript.
- **Hentet fra et privat repo og ryddet for publisering.** Hele historikken er ikke med. Endringer fra originalen:
  - Fjernet: interne driftsfiler (lanseringssjekkliste, oppsett av analyse og et skript for hemmeligheter i Fly).
  - Utvikler-README-en er flyttet til `docs/utvikling.md`.
  - **Rettet feil:** «Varsle meg når kortet åpnes» var slått på som standard. Steget der avsenderen fyller inn sitt eget nummer, ble fjernet da flyten ble kortet ned til tre steg. Dermed stoppet betalingen for nye brukere. Standardverdien er nå av (`src/routes/send/SendContext.tsx`).
- **Ikke med:** nøkler, kundedata, genererte kort fra brukere og testresultater fra laben.
- **Selskapet:** Bloopy ble levert av Tuli Technologies AS, som jeg eier.

## Lisens

Koden er lisensiert under [MIT](LICENSE). Illustrasjonene i `public/cards/` er generert med Google Gemini og følger med som eksempler.
