# Bloopy

Send et AI-generert ekort via SMS — morsom, rørende eller kjærlig tekst + et unikt bilde laget med Gemini 3.1 Flash Image ("nano banana 2"). Betalt med Vipps, sendt via 46elks.

## Stack

- **Frontend**: Vite + React + Tailwind CSS v4
- **Backend**: Hono (Node) med Drizzle ORM (Postgres)
- **AI**: Anthropic Claude (tekst) + Google Gemini 3.1 Flash Image (bilde)
- **Betaling**: Vipps ePayment
- **SMS**: 46elks

**Repo / npm:** prosjektet heter `bloopy` i `package.json`. Den lokale mappen kan fortsatt hete `sendlove` — det betyr ikke noe for kjøring. **Postgres-tabeller** i databasen beholder navnene `sendlove_*` (historisk); endring av dem krever egen migrasjon. Se kommentar øverst i [`server/db/schema.ts`](../server/db/schema.ts).

Alle eksterne tjenester har mock-fallbacks, så appen fungerer uten ett eneste API-nøkkel-oppsett.

### Arkitektur og Tuli-plattformen

Bloopy leveres av **Tuli Technologies AS** men kjører som egen applikasjon (Vipps, SMS, eget repo) — ikke innlemmet i Tulis Go-plattform. Beslutningsgrunnlag og bevisst avvik fra plattformmønstre er dokumentert i [docs/BLOOPY_AND_TULI.md](BLOOPY_AND_TULI.md).

## Kom i gang

```bash
npm install
cp .env.example .env         # allerede gjort hvis du fulgte plan
npm run dev                  # starter Vite (5173) + Hono (8787)
```

Åpne [http://localhost:5173](http://localhost:5173).

Uten `DATABASE_URL` kjører serveren med in-memory-lagring — ordrer forsvinner ved restart, men alle flyter fungerer for lokal test.

## Deploy (Supabase + Firebase Hosting + Cloud Run)

Oppskrift for Postgres på **Supabase**, container på **Cloud Run** og statisk/SPA-ruting via **Firebase Hosting**: [docs/deploy-firebase-supabase.md](deploy-firebase-supabase.md). Kopier [`.firebaserc.example`](../.firebaserc.example) til `.firebaserc`, juster [firebase.json](../firebase.json) om service/region avviker fra `bloopy` / `europe-north1`, deretter `npm run deploy:hosting` (krever `npm run build` først — inkludert i scriptet).

## Mobil-test — full ende-til-ende på iPhone før launch

**Mock (Vipps/SMS av):** hurtig tunnel + iPhone — [docs/lokal-mobil-test.md](lokal-mobil-test.md). **Iterasjon** (prompter/kopi): [docs/iterasjon-tekst-bilde-ux.md](iterasjon-tekst-bilde-ux.md). **Postgres pooler:** [docs/supabase-database-url.md](supabase-database-url.md).

**Korteste sjekkliste:** [docs/E2E-VIPPS-SMS.md](E2E-VIPPS-SMS.md) + `npm run e2e:prereqs` (valgfritt `--verify` når tunnel-URL er satt).

Dette er oppskriften som gir deg den *ekte* opplevelsen: stikkord → Claude-hilsen → Gemini-bilde → Vipps-test-betaling → SMS på egen mobil → åpne kort.

### 0. Forutsetninger

- En Mac med `npm run dev` kjørende (Vite 5173 proxier `/api`, `/g`, `/cards`, `/healthz` til Hono 8787).
- `cloudflared` installert: `brew install cloudflared`.
- Telefonen du vil teste på (helst egen iPhone + en Android om mulig).

### 1. Start tunnelen

```bash
npm run tunnel
```

Scriptet starter `cloudflared tunnel --url http://localhost:5173` og printer noe sånt som `https://random-words.trycloudflare.com`. La terminalen stå åpen.

### 2. Oppdater `.env`

```
PUBLIC_BASE_URL=https://random-words.trycloudflare.com
SERVER_BASE_URL=https://random-words.trycloudflare.com
```

Begge peker på **samme** Vite-URL siden Vite proxier `/api`, `/g`, `/cards` og `/healthz` videre til Hono. Restart `npm run dev` så Hono leser nye verdier.

### 3. Sett alle nøkler

Se `.env.example` for full liste. Minimum for ekte ende-til-ende:

| Komponent | Env | Hvor |
|-----------|-----|------|
| Claude | `ANTHROPIC_API_KEY` | console.anthropic.com |
| Gemini | `GOOGLE_API_KEY` (eller `GEMINI_API_KEY`) | aistudio.google.com/apikey |
| Vipps test | `VIPPS_CLIENT_ID`, `VIPPS_CLIENT_SECRET`, `VIPPS_SUBSCRIPTION_KEY`, `VIPPS_MSN` | portal.vipps.no → ePayment test |
| Vipps webhook | `VIPPS_WEBHOOK_SECRET` | portal.vipps.no (anbefalt, ikke kritisk) |
| 46elks | `ELKS_API_USERNAME`, `ELKS_API_PASSWORD` (+ ev. `ELKS_SENDER`) | 46elks.com → sign up → API credentials |
| DB | `DATABASE_URL` | neon.tech gratis tier |
| Sentry (valgfritt) | `SENTRY_DSN`, `VITE_SENTRY_DSN` | sentry.io |

### 4. Registrer tunnel-URL i Vipps-portalen

- `returnUrl`-host: sett til tunnel-URL.
- (Valgfritt) webhook: `POST {tunnel}/api/pay/vipps/webhook`.

### 5. Kjør mobil-sjekkliste-scriptet

```bash
npm run release:check -- --mobile
```

Dette hitter `{PUBLIC_BASE_URL}/healthz`, verifiserer at URL'en er HTTPS og nåbar utenfra, lager en test-ordre og poller `/api/orders/:id/image-status` til bildet enten er `generated` eller `failed`.

### 6. Test flyten på iPhone

1. Åpne tunnel-URL på telefonen.
2. `Gjør noen glad` → velg variant → stikkord → preview.
3. Sjekk at AI-bildet vises i preview (hvis `failed`, les det tydelige feilfeltet).
4. Legg inn **ditt eget** mobilnummer i PhoneGate.
5. `Send med Vipps` → Vipps test-app → autoriser.
6. Lander på `/suksess`.
7. **Motta ekte SMS** innen ~30 sek. Trykk lenken → se hilsenen med AI-bildet.

### Launch-blockere som må gå grønt

- [ ] `/healthz` viser alle services `true` (ikke bare `ok`).
- [ ] `npm run release:check -- --mobile` exit 0.
- [ ] Full flyt gjennomført på én iPhone (helst også Android).
- [ ] SMS-lenken åpner kortet på mobilen med AI-bilde synlig.
- [ ] iMessage-preview i landing-hero ser korrekt ut (blå bobler, Bloopy-header, lenke-preview).
- [ ] `VIPPS_WEBHOOK_SECRET` er satt i prod.

### Vanlige feil

| Symptom | Sjekk |
|---------|-------|
| Bildet vises aldri | `/healthz` → `services.gemini: true`, ellers mangler `GOOGLE_API_KEY`. |
| SMS kommer aldri | `services.sms: true`, `ELKS_API_USERNAME` og `ELKS_API_PASSWORD` satt. |
| Vipps-return går til feil side | `SERVER_BASE_URL`/`PUBLIC_BASE_URL` må være HTTPS og matche det som er registrert i Vipps-portalen. |
| 401 invalid_signature på webhook | `VIPPS_WEBHOOK_SECRET` stemmer ikke med portalen. |

---

## Lokal test (uten Vipps / SMS)

Alle eksterne integrasjoner er mock'et, men du vil teste den ekte opplevelsen på din egen iPhone. Løsning: eksponer `localhost:5173` over en Cloudflare Quick Tunnel — null signup, null kostnad.

### 1. Installer `cloudflared`

```bash
brew install cloudflared
```

(På Linux/Windows: se [cloudflared installation docs](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/).)

### 2. Start appen

```bash
npm run dev
```

### 3. Start tunnelen i en ny terminal

```bash
cloudflared tunnel --url http://localhost:5173
```

Etter noen sekunder får du en URL ala `https://random-words-here.trycloudflare.com`. Kopier den.

### 4. Oppdater `.env` med tunnel-URL'en

```
PUBLIC_BASE_URL=https://random-words-here.trycloudflare.com
SERVER_BASE_URL=https://random-words-here.trycloudflare.com
```

Restart `npm run dev` slik at Hono leser ny `PUBLIC_BASE_URL`.

### 5. Åpne på iPhone

Skriv inn tunnel-URL'en på mobilen. Gå gjennom flyten:

1. Velg variant (Kjæresten, Vennen, …)
2. Fyll inn skjemaet → "Se forhåndsvisning"
3. Legg inn ditt eget mobilnummer i PhoneGate
4. "Send med Vipps" → mock-betaling
5. Lander på `/suksess?order=…&token=…&dev=1`
6. **Dev-banneret øverst viser en QR-kode og lenke til hilsenen** (siden SMS er mock-et og faktisk telefon aldri får lenken). Skann QR-en, eller trykk lenken.
7. Åpne konvolutten → typewriter-tekst + konfetti.

### Merk

- Quick tunnels får ny URL ved hver restart av `cloudflared`. Dette er OK for deg lokalt, men *ikke del URL'en med venner* — den dør.
- Vil du ha fast URL: opprett en [navngitt Cloudflare-tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/get-started/create-remote-tunnel/) (gratis, krever Cloudflare-konto) med et eget subdomene.
- `?dev=1`-banneret vises bare når mock-betalingsflyten er i bruk. Produksjonsflyt setter ikke `dev=1`.

## AI-nøkler (valgfritt)

- **Claude**: [console.anthropic.com](https://console.anthropic.com) → ny konto får $5 gratis. Sett `ANTHROPIC_API_KEY`.
- **Gemini 3.1 Flash Image**: [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → gratis under preview. Sett `GOOGLE_API_KEY`.

Uten nøkler får du mock-tekst og SVG-fallback i stedet for AI-illustrasjon.

## Scripts

- `npm run dev` — Vite + Hono concurrently
- `npm run e2e:prereqs` — sjekker at `.env` er klar for mobil-E2E (Vipps + 46elks + AI + HTTPS); `--verify` kaller også `/healthz`
- `npm run release:check:mobile` — tunnel + ekte endepunkt + POST ordre + bilde-poll
- `npm run build` — bygger frontend og typechecker server
- `npm run deploy:hosting` — `npm run build` + Firebase Hosting (se [docs/deploy-firebase-supabase.md](deploy-firebase-supabase.md))
- `npm run db:generate` — lag Drizzle-migrasjon
- `npm run db:push` — push skjema til `DATABASE_URL`
- `npm run images:examples` — generer AI-eksempelbilder (krever `GOOGLE_API_KEY`)
- `npm run start` — kjør bygget server i produksjonsmodus

---

## Produksjonsklargjøring — runbook

Alle integrasjoner er ferdig kodet. Dette er oppskriften for å koble på ekte tjenester og verifisere at hele flyten fungerer før lansering. Rekkefølgen er viktig: DB først, deretter Vipps, deretter SMS.

Status for alle tilkoblinger vises alltid på `/healthz`:

```bash
curl -s http://localhost:8787/healthz | jq
# { "ok": true, "services": { "db": true, "vipps": true, "sms": true, ... } }
```

### 1. Postgres (Neon eller Supabase)

**Neon**

1. Opprett konto på [neon.tech](https://neon.tech) (gratis tier, velg Frankfurt/EU-region).
2. Ny prosjekt → kopier `DATABASE_URL` (pooled connection string).
3. I `.env`:

   ```
   DATABASE_URL=postgresql://user:pass@ep-xxx.eu-central-1.aws.neon.tech/neondb
   ```

**Supabase** (samme Drizzle-skjema; anbefalt transaction pooler for Cloud Run)

1. Opprett prosjekt på [supabase.com](https://supabase.com) (EU-region om mulig).
2. Kopier `DATABASE_URL` fra dashboard (se merknader i [.env.example](../.env.example)).
3. Full deploy-flyt mot Firebase/GCP: [docs/deploy-firebase-supabase.md](deploy-firebase-supabase.md).

**Felles**

4. Push skjema:

   ```bash
   npm run db:push
   ```

5. Verifiser — `curl -s localhost:8787/healthz | jq .services.db` skal returnere `true`. Lag én test-ordre via UI og sjekk raden i database-dashboardet.

### 2. Vipps testmerchant

1. Signup på [portal.vipps.no](https://portal.vipps.no) → fyll ut merchant-info (Tuli Technologies AS, org.nr. 937 343 922).
2. Be om tilgang til **ePayment API → test**. Hent ut:
   - `VIPPS_CLIENT_ID`, `VIPPS_CLIENT_SECRET`, `VIPPS_SUBSCRIPTION_KEY`, `VIPPS_MSN`
3. Sett i `.env` (behold `VIPPS_API_BASE=https://apitest.vipps.no`).
4. Vipps krever https. Kjør cloudflared for både frontend og backend:

   ```bash
   cloudflared tunnel --url http://localhost:5173   # gir https://abc.trycloudflare.com — bruk som PUBLIC_BASE_URL
   cloudflared tunnel --url http://localhost:8787   # gir https://xyz.trycloudflare.com — bruk som SERVER_BASE_URL
   ```

5. (Valgfritt, anbefalt for produksjon:) Konfigurer webhook i Vipps portal:

   - Metode: `POST`
   - URL: `{SERVER_BASE_URL}/api/pay/vipps/webhook`
   - Hendelse: `payment.authorized.v1`

6. Test med Vipps testapp (lastes ned via Vipps-portalen). Bruk test-MSISDN fra Vipps-dokumentasjonen.

### 3. 46elks SMS

1. Opprett konto på [46elks](https://46elks.com) → verifiser e-post + last opp ev. bedriftsinfo.
2. Gå inn i dashbordet → **API credentials** → kopiér API username + API password.
3. Be support om **Sender ID**-godkjenning for `Bloopy` til norske operatører (`help@46elks.com`). Alternativt: kjøp et norsk nummer og bruk det som `from`. Uten godkjenning kan avsender bli erstattet av operatøren.
4. (Valgfritt, anbefalt) Slå på [Sender ID Protection](https://46elks.com/products/senderid-protection) for å hindre spoofing.
5. Sett i `.env`:
   ```
   ELKS_API_USERNAME=...
   ELKS_API_PASSWORD=...
   ELKS_SENDER=Bloopy   # eller +47xxxxxxxx om dere bruker nummer
   ```
6. Verifiser `/healthz` → `services.sms: true`.
7. Lag en test-ordre med ditt eget mobilnummer — mottar du SMS innen 30 sekunder?

### 4. End-to-end release check

Sjekkliste før første ekte salg:

- [ ] `/healthz` viser `db: true, vipps: true, sms: true, gemini: true, claude: true`
- [ ] Gjennomfør ett ekte kjøp fra iPhone:
  - [ ] Hero-CTA → `/send/hvem`
  - [ ] Carousel-klikk → deeplink `/send/hvem?variant=…&relation=…` → auto-hopp til stikkord
  - [ ] Preview laster greeting-tekst fra Claude
  - [ ] "Lag ny" genererer ny variant — betaler ingenting
  - [ ] Betal med Vipps testapp → redirect til `/suksess`
  - [ ] Motta ekte SMS innen 30 sekunder
  - [ ] Åpne SMS-lenken → konvolutt, typewriter-tekst, AI-bilde vises, konfetti
- [ ] Neon-dashboard viser raden med `status=delivered`, `paid_at` og `delivered_at` satt, `greetings.image_status=generated`
- [ ] Vipps-portal viser betaling som captured
- [ ] **Edge-tester:**
  - [ ] Avbryt i Vipps → redirect tilbake til `/send/betal/:id?payment=aborted` med feilmelding. Ordre forblir `payment_started`, ikke `delivered`.
  - [ ] Trykk return-URL to ganger → andre gang er idempotent (completeOrder skipper hvis allerede `delivered`).
  - [ ] Kall `POST /api/pay/vipps/webhook` etter authorize → idempotent
- [ ] Rate limit: 6 hilsener fra samme IP innen 60 sek → 6. får 429

### Rotasjon av hemmeligheter

Alle hemmeligheter ligger som miljøvariabler og kan rulleres uten kodeendring:

- Vipps: ny `CLIENT_SECRET` via portal → oppdater `.env` → restart
- Anthropic/Google: generer ny nøkkel i konsoll, slett gammel
- 46elks: roter API-passord i dashbordet og oppdater `ELKS_API_PASSWORD`
- Postgres: Neon har "roll password" i dashbordet

**Logg aldri hemmeligheter eller fullt mobilnummer.** Serveren logger kun `orderId`, `reference` og feilmeldinger.
