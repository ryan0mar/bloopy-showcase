# Deploy: Supabase (Postgres) + Firebase Hosting + Cloud Run

Bloopy er én Node-prosess (Hono) som serverer API, dynamiske kort (`/g/...`), genererte bilder (`/cards/...`) og Vite-SPA i produksjon. Denne guiden bruker **Supabase** som Postgres-vert og **Firebase Hosting** med **rewrites til Cloud Run** for backend — uten Firestore.

Se også [BLOOPY_AND_TULI.md](BLOOPY_AND_TULI.md) for forholdet til Tuli-plattformen.

## Forutsetninger

- [Google Cloud](https://console.cloud.google.com)-prosjekt knyttet til [Firebase](https://console.firebase.google.com) (samme prosjekt-ID).
- [Supabase](https://supabase.com)-prosjekt i **EU** (anbefalt for persondata).
- `gcloud` og `firebase` CLI (`npm i -g firebase-tools` eller `npx firebase-tools`).
- Docker lokalt eller Cloud Build for å bygge image fra [Dockerfile](../Dockerfile).

## 0. To typer Supabase-nøkler (viktig)

- **`DATABASE_URL`** (Postgres connection string, ofte pooler-port **6543**): brukes av **Hono + Drizzle** for ordrer, hilsener osv. Settes som server-miljø (`.env`, Cloud Run secrets) — **ikke** `VITE_*`.
- **`VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY`**: kun om du bruker **`@supabase/supabase-js` i React** (auth, storage, realtime). Bloopy krever dem **ikke** for kjøpflyten. Supabase-dashboardets «npm install + shadcn»-veiviser er generisk; dette repoet har **ikke** shadcn `components.json`, så `npx shadcn add @supabase/...` er ikke kjørt her uten egen shadcn-init.

## 1. Supabase (database)

1. Opprett prosjekt → **Settings → Database**.
2. For **serverless (Cloud Run)** bruk **Transaction pooler** (port **6543**, ofte host `aws-0-eu-central-1.pooler.supabase.com` e.l.) — se [Supabase: connect to Postgres](https://supabase.com/docs/guides/database/connecting-to-postgres).
3. Lim inn som `DATABASE_URL`. Inkluder SSL om driver krever det, f.eks. `?sslmode=require` (Dokumentasjon i Supabase-dashboardet oppdateres jevnlig — følg deres anbefalte query string).
4. **Skjema:** fra repo-roten (med `.env` som peker på Supabase):

   ```bash
   npm run db:push
   ```

   `drizzle-kit push` mot pooler kan i noen miljøer kreve **direct (session) connection** for migrasjoner; bruk da «direct»-URL fra Supabase for én-gangs `db:push`, og pooler i Cloud Run.

5. Verifiser: etter `npm run start` skal `curl -s "$BASE/healthz" | jq .services.db` være `true`.

## 2. Artifact Registry + Docker-image

Erstatt `PROJECT`, `REGION` (f.eks. `europe-north1` eller `europe-west1`) og repo-navn.

```bash
export PROJECT=ditt-gcp-prosjekt-id
export REGION=europe-north1
export AR_REPO=bloopy
export IMAGE=bloopy-api

gcloud auth configure-docker ${REGION}-docker.pkg.dev
gcloud artifacts repositories create ${AR_REPO} \
  --repository-format=docker --location=${REGION} \
  --description="Bloopy" 2>/dev/null || true

docker build -t ${REGION}-docker.pkg.dev/${PROJECT}/${AR_REPO}/${IMAGE}:latest .
docker push ${REGION}-docker.pkg.dev/${PROJECT}/${AR_REPO}/${IMAGE}:latest
```

## 3. Cloud Run (API + SPA i én tjeneste)

Cloud Run setter `PORT` automatisk — [server/index.ts](../server/index.ts) leser `process.env.PORT` og faller tilbake til `8787`.

**Miljøvariabler:** sett alle relevante fra [.env.example](../.env.example), minst:

- `NODE_ENV=production`
- `DATABASE_URL` (Supabase pooler)
- `PUBLIC_BASE_URL` og `SERVER_BASE_URL` — den **offentlige HTTPS-URL-en** brukerne og Vipps ser (typisk Firebase Hosting-domene etter steg 4, f.eks. `https://bloopy-xxxxx.web.app`).
- Vipps, 46elks, AI-nøkler etter behov.

**Eksempel deploy:**

```bash
gcloud run deploy bloopy \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --image="${REGION}-docker.pkg.dev/${PROJECT}/${AR_REPO}/${IMAGE}:latest" \
  --allow-unauthenticated \
  --memory=1Gi \
  --cpu=1 \
  --min-instances=0 \
  --set-env-vars="NODE_ENV=production,PUBLIC_BASE_URL=https://YOUR_HOSTING,SERVER_BASE_URL=https://YOUR_HOSTING"
```

Legg til resten av variabler med `--set-secrets` (Secret Manager) eller `--update-env-vars` når dere er fornøyd med flyten — **ikke** sjekk inn hemmeligheter i repo.

### Kortbilder på Cloud Run

[LocalDiskStore](../server/lib/imageStore.ts) skriver til `CARD_IMAGE_DIR` (Dockerfile: `/data/cards`). Uten volum **forsvinner** genererte filer ved ny deploy / ny instans. For MVP-test er det OK; før ordrevolum: koble **Cloud Storage** / Supabase Storage eller montert volum — se README runbook om lagring.

## 4. Firebase Hosting

1. Kopier [`.firebaserc.example`](../.firebaserc.example) til `.firebaserc` og sett riktig `default`-prosjekt.
2. I [firebase.json](../firebase.json): standard er `serviceId: "bloopy"` og `region: "europe-north1"` — endre til **eksakt** samme service- og region-navn som i steg 3. Firebase krever at Cloud Run ligger i **samme GCP-prosjekt** som Firebase-prosjektet.
3. Bygg frontend + server bundle inngår i Docker; for **Hosting** trengs kun statisk `dist/` på deploy-tidspunktet:

   ```bash
   npm run build
   ```

4. Deploy:

   ```bash
   npm run deploy:hosting
   ```

   Eller: `npx firebase-tools deploy --only hosting`.

**Slik fungerer routing:** Hosting serverer eksisterende filer under `dist/` først (JS/CSS, `index.html`, osv.). Alt som ikke matcher en fil (f.eks. `/send/hvem`, `/api/...`, `/g/...`) går via `rewrites` til Cloud Run — samme oppførsel som én opprinnelig server.

## 5. Vipps og URL-er

- I Vipps-portalen: **return URL** og **webhook** må bruke `https://` og samme host som `SERVER_BASE_URL` / det brukeren faktisk treffer (Firebase Hosting-domene når alt er koblet dit).
- `PUBLIC_BASE_URL` og `SERVER_BASE_URL` bør være **like** i dette oppsettet (én offentlig origo).

## 6. Eierskap og Tuli-forberedelse

- Dokumenter internt: **hvem eier** GCP-prosjekt, Firebase-prosjekt, Supabase-prosjekt og DNS.
- Behold **Drizzle-migrasjoner / `db push`-flyt** som sannhetskilde for skjema — da kan `DATABASE_URL` senere peke på annen Postgres (f.eks. plattform-levert) uten modellbytte.
- Når dere strammer inn mot Tuli: vurder felles **Secret Manager**, **objektlagring** og **observabilitet** — se [BLOOPY_AND_TULI.md](BLOOPY_AND_TULI.md).

## 7. Skalering etter markedsbekreftelse

- **Rate limit:** in-memory per Cloud Run-instans; ved mange instanser → vurder Redis (Memorystore) eller felles teller.
- **Vipps-webhook:** vurder `--min-instances=1` i region nær bruker for å redusere cold start.
- **Observabilitet:** Sentry er allerede støttet i appen; align med Tuli når dere har felles standard.

## Feilsøking

| Problem | Sjekk |
|--------|--------|
| `db: false` i healthz | `DATABASE_URL`, SSL/pooler, at `db:push` er kjørt mot samme database. |
| 404 på `/send/...` etter refresh | At `firebase.json` har catch-all `**` til Cloud Run **etter** mer spesifikke rewrites, og at `npm run build` er kjørt før `firebase deploy`. |
| Vipps redirect feil | `PUBLIC_BASE_URL` / `SERVER_BASE_URL` matcher portal + HTTPS. |
| Bilder forsvinner | Forventet uten varig volum — planlegg Storage. |
