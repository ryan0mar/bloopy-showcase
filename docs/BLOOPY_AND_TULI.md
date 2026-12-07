# Bloopy i lys av Tuli-plattformen

Dette dokumentet fester et **rammevedtak** for hvordan Bloopy (dette repoet) forholder seg til **Tuli-plattformen** (modulær Go-monolitt, multi-tenant, REST API — eget repo i organisasjonen). Teksten er ment for arkitektur- og roadmap-diskusjon — ikke som daglig utviklerguide.

## Hva Tuli-plattformen er

Tuli er en **multi-tenant** backend med tydelig modell:

- **Modulær monolitt** (Go): én deploybar enhet, modulgrenser, event-bus, SQL-migrasjoner.
- **Tenant-isolasjon**: plattformdata er `tenant_id`-scoped; klienter bruker API og TypeScript-klient, ikke direkte database.
- **Moduler** inkluderer bl.a. auth, commerce, subscription (Stripe), storage, analytics, SEO.

Plattformens regel for klienter: **plattformen eier** infrastruktur som auth, standardisert betaling og lagring der det er aktuelt; **klienten eier** UI og produktspesifikk logikk.

## Hva Bloopy er i denne modellen

Bloopy er en **egen produktapplikasjon** (Vite + Hono + Postgres/Drizzle) med integrasjoner som i dag **ikke** leveres av Tuli som ferdige moduler: **Vipps ePayment**, **46elks SMS**, Anthropic Claude og Google Gemini for innhold.

Dette samsvarer med Tulis beskrivelse av at klienter integrerer uavhengig og vedlikeholder egne repoer. Bloopy er en **førsteklient** med egen stack, ikke en feil i forhold til plattformen.

## Bevisst avvik (ikke teknisk gjeld i seg selv)

| Område | Tuli | Bloopy | Begrunnelse |
|--------|------|--------|-------------|
| Betaling | Stripe (commerce/subscription) | Vipps | Produkt og marked i Norge |
| SMS | Ikke standardmodul i plattformoversikten | 46elks | API-basert SMS (Sverige/EØS) |
| Multi-tenant | Påkrevd for plattformtabeller | Enkelt produkt uten `tenant_id` på ordrer | Bloopy er én merkevare |
| Genererte kortbilder | storage-modul kan brukes av klienter | Lokalt volum / `public/cards` (konfigurerbart) | Enkel MVP; objektlagring kan komme senere |

**Konklusjon:** Vi **presser ikke** Bloopy inn i Tuli Go-kodebasen utelukkende for å samle repoer. Kostnaden (nye Vipps/SMS-moduler i Go, tenant-modell for ett produkt) er høy sammenliknet med nytte på kort sikt.

## Anbefalt linje (organisasjon og drift)

Uten å endre Bloopy-produktarkitektur bør vi speile samme **disiplin** som Tuli der det er billig:

1. **Migrasjoner:** Versjonerte SQL-filer (Drizzle under `drizzle/`), ingen prod-manuelle endringer uten migrasjon.
2. **Helse:** `/healthz` med tjenesteflags; `npm run release:check` før release.
3. **Personvern:** Samme selskap (Tuli Technologies AS); samtykke før SMS og PII-redaksjon i feilrapportering skal holdes like strengt som på plattformen.
4. **CI:** GitHub Actions kjører `typecheck` og `vitest` på `main` og PR (se `.github/workflows/ci.yml`).

## Valgfrie fremtidige integrasjoner

- **Analytics:** Felles øverst ved å sende hendelser til Tulis analytics-API med egen tenant/slug, eller behold PostHog kun for Bloopy.
- **Lagring:** Bytte fra lokalt filsystem til Tulis storage-API hvis dere trenger sentral CDN og felles backup.

**Anbefales ikke** uten sterkt behov: speile Bloopy-salg inn i Tuli commerce med Stripe parallelt med Vipps — det gir to betalingskjeder for samme produkt.

## Risiko å huske

Operativ kompetanse må vedlikeholdes for **både** Tulis stack (Stripe, plattform-DR, osv.) og Bloopy (Vipps, 46elks, tunnel, Fly). Det er en bevisst kostnad ved å ha en egen norsk produktlinje.

## Oppsummering

- Behold Bloopy som **frittstående repo** med Norge-spesifikk stack.
- Speil **plattform-disiplin** der det er enkelt: migrasjoner, CI, helse, PII, juridisk konsistens.
- Vurder **lys integrasjon** (analytics/storage) når kravet er reelt, ikke som standardforutsetning for lansering.
