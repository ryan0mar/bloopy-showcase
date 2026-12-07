# Internasjonalisering — fra Norge til verden

Plan for å rulle Bloopy ut til Sverige og Danmark, og deretter resten av
verden. Lokalt språk og lokale betalingsmetoder er kjernen — et
hilsen-produkt på «litt-svensk-norsk» selger ikke i Stockholm.

> **Status per 2026-05-07:** Norge live på `bloopy.no` (NOK, Vipps + Stripe,
> 46elks SMS, alfanumerisk avsender «Bloopy», bokmål).

---

## 0 · Hvorfor «rich link preview» ikke kommer i iMessage

Før vi planlegger nye markeder: en avklaring fra dagens testing.

iMessage viser **rich preview** kun når avsenderen er en kontakt eller
en iMessage-bruker. Vanlig SMS (grønn boble) fra **alfanumerisk avsender**
(«Bloopy») får aldri preview — Apple blokkerer auto-fetch som
anti-phishing-tiltak.

Dette gjelder alle SMS-leverandører (46elks, Sveve, LINK, Twilio osv.) og
kan ikke kodes vekk fra avsendersiden. Tre alternativer:

1. **Aksepter det.** Flow-en når mottaker klikker er allerede god.
2. **Send fra ekte telefonnummer** istedenfor «Bloopy». Kan øke
   preview-yield, men ikke garantert. Krever leid avsender-nummer hos
   46elks.
3. **WhatsApp Business API** via Twilio. Gir rich preview konsekvent.
   Krever Meta Business-godkjenning. Norge har ~70 % WhatsApp-
   penetrasjon, høyere i SE og DK.

Anbefaling: kjør «aksepter» for nå, vurder WhatsApp som premium-spor
etter Sprint 2.

---

## 1 · Sprint 1 — Skandinavisk grunnmur (1–2 uker)

### 1.1 Lokalisering (i18n)

| Lokalitet | Hvor lagres | Format |
|---|---|---|
| Frontend (React) | `src/i18n/{nb,sv,da}.ts` | flat key→string-map, ingen runtime-deps |
| Server (greeting + SMS) | `server/lib/i18n.ts` | samme key-map, ren TS |
| Claude-prompts | `server/lib/promptLocale.ts` | per-språk prompt-templates |

Vi unngår `i18next`/`react-intl` for nå — det er overkill for ~150
strenger og legger til bundle-størrelse. En enkel `t(key, lang)`-helper
holder.

**Språk-deteksjon:**

```ts
// server/lib/locale.ts
const COUNTRY_TO_LOCALE = {
  "+47": "nb", // Norge → bokmål
  "+46": "sv", // Sverige → svensk
  "+45": "da", // Danmark → dansk
} as const;

export function localeFromPhone(e164: string): "nb" | "sv" | "da" {
  // E.164: +47 900 00 000
  if (e164.startsWith("+46")) return "sv";
  if (e164.startsWith("+45")) return "da";
  return "nb"; // default
}
```

**SMS-tekster (per språk):**

```
nb: Du har blitt blooped 💌
    Noen tenkte på deg i dag, {navn}.
    Åpne hilsenen her: {link}
    — Tuli Technologies AS 🌷

sv: Du har blivit blooped 💌
    Någon tänkte på dig idag, {navn}.
    Öppna hälsningen här: {link}
    — Tuli Technologies AS 🌷

da: Du er blevet blooped 💌
    Nogen tænkte på dig i dag, {navn}.
    Åbn hilsenen her: {link}
    — Tuli Technologies AS 🌷
```

**Greeting-generering (Claude):**
Utvid `server/lib/claude.ts` med `lang`-parameter (default `nb`). System-
prompten må inneholde eksempler på lokal tonalitet — svensk er
gjennomgående mer formell og direkte enn norsk; dansk er ofte mer ironisk
og kort.

### 1.2 Telefonnummer-validering

Dagens `normalizeNoPhone(raw)` i `server/lib/tokens.ts` støtter kun +47.
Erstatt med:

```ts
export type Locale = "nb" | "sv" | "da";

export function normalizeNordicPhone(
  raw: string,
  defaultLocale: Locale = "nb",
): { e164: string; locale: Locale } | null {
  // …håndter +47, +46, +45 og lokale formater (047, 0046, 0045)
}
```

Validering per land:
- **NO (+47):** 8 siffer, starter med 4 eller 9 (mobil)
- **SE (+46):** 9 siffer etter +46, starter med 7 (mobil)
- **DK (+45):** 8 siffer, starter med 2/3/4/5/6 (mobil)

### 1.3 Frontend-router

UI-språk styres av:
1. URL-parameter (`?lang=sv`) — overstyrer alt
2. Mottakers `+land-prefix` etter at avsender skriver det inn
3. Browser `navigator.language` som første gjetning på landing

Avsender-flyten endrer seg ikke layout-messig — bare strenger.

### 1.4 Domener (mid-sprint)

**Anbefaling: eget domene per land** — best for lokal tillit og SEO.

| Domene | Status | Pris/år |
|---|---|---|
| `bloopy.no` | Eier | (allerede betalt) |
| `bloopy.se` | **Skaff nå** | ~120 SEK/år (Loopia, One.com) |
| `bloopy.dk` | **Skaff nå** | ~80 DKK/år (DK Hostmaster) |
| `bloopy.com` | Hold tilbake | ~150 USD/år (premium-domene) |

`bloopy.com` blir senere nav for global ekspansjon.

På Fly: kjør én `fly app` med tre `[[http_service.checks]]` /
multi-domain-cert. SE/DK ruter via samme infrastruktur, men
`PUBLIC_BASE_URL` velges per request basert på `Host`-header.

### 1.5 Akseptansekriterier Sprint 1

- [ ] Avsender med `+46`-nummer i mottakerfelt → all UI på svensk
- [ ] Avsender med `+45` → dansk
- [ ] SMS sendt til svensk nummer mottas på svensk
- [ ] Claude-genererte hilsener i SE er på svensk, ikke norsk-svensk
- [ ] Greeting-side på `bloopy.se/abc123` har OG-meta og UI på svensk
- [ ] `bloopy.no` fortsetter å fungere uendret

---

## 2 · Sprint 2 — Lokale betalingsmetoder (2–3 uker)

| Land | Lokal | Kort | Wallet |
|---|---|---|---|
| NO | Vipps ✅ | Stripe NOK ✅ | Apple/Google Pay ✅ |
| SE | **Swish** | Stripe SEK | Apple/Google Pay |
| DK | **MobilePay** | Stripe DKK | Apple/Google Pay |

Stripe har innebygd støtte for Swish (`pm_swish`) og MobilePay
(`pm_mobilepay`). Aktivering:

1. Stripe Dashboard → Settings → Payment methods → aktivér Swish + MobilePay
2. `server/lib/stripe.ts` — utvid `createStripePaymentIntent` med
   `payment_method_types: ["card", "swish", "mobilepay"]` per locale
3. `StripePaymentForm.tsx` — la `PaymentElement` automatisk plukke ut
   tilgjengelige metoder per Stripe-konto

**Pris-strategi:**

| Land | Pris | Begrunnelse |
|---|---|---|
| NO | 19 NOK | dagens |
| SE | 19 SEK | psykologisk pris, ~17,50 NOK |
| DK | 13 DKK | psykologisk pris, ~17 NOK |

Lagre `amount_ore` (eller `amount_minor` for å være locale-agnostisk) +
`currency` på ordre. Trenger DB-migrasjon (`ALTER TABLE … ADD currency`).

---

## 3 · Sprint 3 — WhatsApp Business (vurder)

For mottakere med WhatsApp (alle tre markeder >70 %):

- Twilio WhatsApp Business API
- Premium «WhatsApp-levering» som opt-in i flow
- Gir ekte rich preview med kort-bilde i WhatsApp-tråden

**Krever:**
- Meta Business-verifisering (Tuli Technologies AS)
- Forhåndsgodkjente meldingsmaler (template messages)
- Ekstra leverandørkost (~0,30 NOK per WA-melding mot ~0,30 NOK per SMS)

**Anbefaling:** Hopp over hvis ROI ikke er tydelig før Sprint 4.

---

## 4 · Sprint 4 — Rest of world

Når Skandinavia er stabil:

1. **SMS-leverandør:** Bytt fra 46elks til **Twilio**. Twilio dekker 200+
   land og har bedre throughput. 46elks kan fortsatt brukes i Norden
   pga. lavere pris, men trenger fallback.
2. **Locale-deteksjon:** Utvid `localeFromPhone` med ISO-mapping for alle
   E.164-prefiks → språk (basert på offisielle hovedspråk per land).
3. **Språk-utrulling:** Engelsk som universal fallback. Legg til
   markedsspesifikke språk basert på etterspørsel (DE, FI, NL, FR …).
4. **Domene-strategi:** `bloopy.com` som hovedhub, `?country=xx`-
   ruting eller geografisk DNS.
5. **Stripe:** automatisk valuta-konvertering basert på Stripe-konto-
   country. Apple/Google Pay funker globalt.

---

## 5 · Database-migrasjoner kreves

```sql
-- 0003_locale_support.sql
ALTER TABLE sendlove_orders ADD COLUMN locale TEXT NOT NULL DEFAULT 'nb';
ALTER TABLE sendlove_orders ADD COLUMN currency TEXT NOT NULL DEFAULT 'nok';
ALTER TABLE sendlove_orders ADD COLUMN sender_country TEXT;

-- For greetings:
ALTER TABLE sendlove_greetings ADD COLUMN lang TEXT NOT NULL DEFAULT 'nb';
```

`amount_ore` heter fortsatt `_ore`, men feltet representerer
«smallest unit of currency» (øre/öre/cent). Endre kommentar i schema,
ikke navn — for mye kode peker på `amountOre`.

---

## 6 · Estimat og avhengigheter

| Sprint | Estimat | Avhenger av |
|---|---|---|
| 1 — Lokalisering | 1–2 uker | Domener bestilt (kan parallelliseres) |
| 2 — Betalinger | 2–3 uker | Stripe-konto må ha SE+DK (manuelt onboard) |
| 3 — WhatsApp | 2 uker | Meta Business-godkjenning (3–6 uker venting) |
| 4 — Global | 4+ uker | Sprint 1+2 stabile i prod |

---

## 7 · Hva vi *ikke* gjør i denne planen

- **Ikke** EU/EØS GDPR-utvidelser nå — vi er allerede dekket av norsk
  personvernlov og bruker tjenester (Stripe, Supabase) som er GDPR-
  kompatible.
- **Ikke** lokalisering av legal-sider (vilkår, personvern) i Sprint 1.
  Tuli Technologies AS er norsk selskap; vi henviser til norsk
  kjøpslov for alle markeder inntil omsetning rettferdiggjør juridisk
  oppsett per land.
- **Ikke** lokal kundestøtte — `hei@tuli.no` fungerer på engelsk +
  skandinaviske språk.
