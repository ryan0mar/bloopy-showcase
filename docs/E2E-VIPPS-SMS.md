# Full E2E-test: Vipps + 46elks-SMS på iPhone (lav friksjon)

Mål: **preview med AI → Vipps test → ekte SMS → åpne kort** via én tunnel-URL.  
Landing med «ekte» produktbilder gjøres **etter** denne flyten er godkjent.

## 0. Kontoer (én gang)

| Leverandør | Hva du trenger |
|--------------|----------------|
| **Vipps** | [portal.vipps.no](https://portal.vipps.no) → ePayment **test** → `VIPPS_CLIENT_ID`, `VIPPS_CLIENT_SECRET`, `VIPPS_SUBSCRIPTION_KEY`, `VIPPS_MSN`. Behold `VIPPS_API_BASE=https://apitest.vipps.no` i `.env`. |
| **46elks** | [46elks.com](https://46elks.com) → API username + password i dashbordet. `ELKS_SENDER` må være godkjent for norske mottakere (alfa-navn eller +47-nummer etter avtale med 46elks). |
| **AI** | `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY` (eller `GEMINI_API_KEY`). |
| **DB (anbefalt)** | [Neon](https://neon.tech) `DATABASE_URL` — ordrer overlever restart. |

## 1. Verktøy

```bash
brew install cloudflared   # hvis ikke allerede installert
npm install
```

## 2. Sjekk `.env` før du starter (valgfritt)

```bash
npm run e2e:prereqs
```

Fyll inn manglende variabler fra [../.env.example](../.env.example). Kjør med nettverkssjekk når tunnel-URL er satt:

```bash
npm run e2e:prereqs -- --verify
```

## 3. Start app + tunnel

**Terminal A** (la stå):

```bash
npm run dev
```

**Terminal B**:

```bash
npm run tunnel
```

Kopier `https://….trycloudflare.com` når den vises (ny URL hver gang du restarter tunnel).

## 4. Oppdater `.env` (kritisk)

Sett **samme** URL på begge — Vite proxier API til Hono, så alt går via port 5173:

```env
PUBLIC_BASE_URL=https://din-url.trycloudflare.com
SERVER_BASE_URL=https://din-url.trycloudflare.com
```

Legg inn Vipps-, 46elks- og AI-nøkler som i `.env.example`. **Restart** Terminal A (`npm run dev`) slik at serveren leser ny `.env`.

## 5. Vipps-portal

- Tillat **return** mot host som matcher tunnel-URL.
- Faktisk retur i appen: `{SERVER_BASE_URL}/api/pay/vipps/return` (altså `https://din-url.trycloudflare.com/api/pay/vipps/return` når begge base-URL-er er tunnelen).
- Webhook `POST …/api/pay/vipps/webhook` kan komme etterpå; `VIPPS_WEBHOOK_SECRET` anbefales før prod.

## 6. Automatisk verifisering

Med tunnel + `npm run dev` i gang:

```bash
curl -sS "$(grep ^PUBLIC_BASE_URL= .env | cut -d= -f2-)/healthz" | head -c 500
# eller manuelt: åpne https://…/healthz i nettleser

npm run release:check -- --mobile
```

`release:check:mobile` krever HTTPS på `PUBLIC_BASE_URL` og treffer ekte endepunkt utenfra.

## 7. Manuell test på iPhone

1. Åpne tunnel-URL i Safari.
2. Gå gjennom send-flyten til preview (tekst + bilde).
3. **Eget** mobilnummer i PhoneGate + samtykke.
4. Betal med **Vipps test-app**.
5. Bekreft SMS og at lenken åpner kortet (`/g/…`).

## Vanlige feil

| Problem | Sjekk |
|---------|--------|
| Vipps return feiler | `PUBLIC_BASE_URL` og `SERVER_BASE_URL` identiske og HTTPS; portal host oppdatert. |
| Ingen SMS | `/healthz` → `sms: false`; `ELKS_*`; avsender godkjent for +47. |
| Ny tunnel | Oppdater **både** `.env` og Vipps-portal hver gang URL endres. |

## Etter godkjent produkt

Oppdater landing med ekte visninger: [IntentHero.tsx](../src/components/IntentHero.tsx), [HowItWorks.tsx](../src/components/HowItWorks.tsx), [CardShowcaseCarousel.tsx](../src/components/CardShowcaseCarousel.tsx).

Se også [utvikling.md](utvikling.md) (Mobil-test).
