# Supabase Postgres — bruk pooler (IPv4)

Supabase **direct**-host (`db.<project-ref>.supabase.co`, port **5432**) har ofte **kun AAAA (IPv6)**. På mange nett (f.eks. hjemme-Wi‑Fi uten IPv6-routing) får du `EHOSTUNREACH` på `npm run db:migrate` og ved ordre-persistens.

**Løsning:** bruk connection string fra **Project Settings → Database → Connection string** med **Transaction pooler** (eller Session pooler).

## Hva du ser i dashboard

- **Transaction pooler** — host inneholder `pooler.supabase.com`, port **6543**. Brukernavn er typisk `postgres.<project-ref>` (ikke bare `postgres`).
- **Session pooler** — samme host-familie, port **5432** — bruk hvis migrasjonen feiler på transaction mode (sjeldent).

Region i host (`aws-0-eu-west-1.pooler.supabase.com` osv.) må **matche prosjektets region** — kopier hele strengen fra Supabase, ikke gjett region.

## Sett i `.env`

```bash
DATABASE_URL=postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:6543/postgres
```

Legg til `?sslmode=require` hvis leverandøren krever det (Supabase viser ofte full streng med dette).

## Verifiser

```bash
npm run db:pooler-hint   # advarer hvis du fortsatt bruker direct-host
npm run db:migrate
```

Koden setter `dns.setDefaultResultOrder("ipv4first")` i `server/migrate.ts` og `server/lib/db.ts`, men det hjelper bare når det finnes en **IPv4**-record — direct-host uten A-record krever pooler uansett.
