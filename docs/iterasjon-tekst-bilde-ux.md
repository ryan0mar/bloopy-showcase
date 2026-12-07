# Iterasjon: tekst, bilde og UX

Når DB, tunnel og mobil-smoke fungerer, bruk denne sjekklisten for rask iterasjon.

## Server (prompter)

| Område | Fil |
|--------|-----|
| Hilsen / tone (Claude) | `server/lib/claude.ts` |
| Kortillustrasjon (Gemini) | `server/lib/gemini.ts` |
| Fallback når bilde nektes | `server/lib/imageFallback.ts` |

**Tips:** `BLOOPY_USE_MOCK_CLAUDE=1` sparer API-kreditt under ren UI-jobb. Bytt et stikkord eller øk `regenerate_attempt` for å omgå bilde-cache (`sendlove_image_cache`).

## Frontend (kopi og forhåndsvisning)

| Steg | Fil |
|------|-----|
| Relasjon | `src/routes/send/StepRelasjon.tsx` |
| Tone | `src/routes/send/StepTone.tsx` |
| Navn | `src/routes/send/StepHvem.tsx` |
| Stikkord | `src/routes/send/StepStikkord.tsx` |
| Forhåndsvisning | `src/routes/send/StepPreview.tsx` |
| SMS-mockup (mottakers perspektiv) | `src/components/RecipientPreview.tsx` |

## Kostnad

- `GEMINI_DAILY_BUDGET_NOK` i `.env` begrenser daglig bildegenerering (se `.env.example`).
