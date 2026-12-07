# Lokal iPhone-loop (tunnel)

Se også planen «Bloopy iterer mot lansering».

## Forutsetninger

- `npm run db:migrate` har kjørt grønt mot **Supabase pooler** (`DATABASE_URL` med `pooler.supabase.com`).
- `cloudflared` installert: `brew install cloudflared` (macOS).

## Steg

1. **Terminal A:** `npm run dev` (Vite + Hono).
2. **Terminal B:** `npm run tunnel` — vent til du ser `https://….trycloudflare.com`.
3. I **`.env`**, sett (samme URL begge steder):
   ```bash
   PUBLIC_BASE_URL=https://<navn>.trycloudflare.com
   SERVER_BASE_URL=https://<navn>.trycloudflare.com
   ```
4. **Restart Terminal A** slik at serveren leser oppdatert `PUBLIC_BASE_URL` / `SERVER_BASE_URL`.
5. På **iPhone:** åpne tunnel-URL i Safari og gå gjennom hele send-flyten (relasjon → tone → navn → stikkord → forhåndsvisning).
6. Bekreft i loggen til `npm run dev` at API-kall treffer.

Tunnel-URL endres ved hver `cloudflared`-start (quick tunnel). Oppdater `.env` på nytt når du restarter tunnel.

## Betaling / SMS i denne fasen

Uten Vipps- og 46elks-credentials kjører appen i **mock-mode** — perfekt for tekst, bilde og UX.
