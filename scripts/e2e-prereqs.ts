#!/usr/bin/env tsx
/**
 * Sjekker at .env er klar for full mobil-E2E: Vipps test + 46elks + AI + HTTPS tunnel-URL.
 * Kjør etter du har fylt .env og satt PUBLIC_BASE_URL / SERVER_BASE_URL til samme trycloudflare-URL.
 *
 *   npm run e2e:prereqs
 *   npm run e2e:prereqs -- --verify   # kjør også GET /healthz mot PUBLIC_BASE_URL (krever nett)
 */
import "dotenv/config";
import { spawnSync } from "node:child_process";

const RED = "\x1b[31m";
const GRN = "\x1b[32m";
const YLW = "\x1b[33m";
const DIM = "\x1b[2m";
const RST = "\x1b[0m";

function ok(name: string, pass: boolean, detail?: string) {
  const icon = pass ? `${GRN}✓${RST}` : `${RED}✗${RST}`;
  console.log(`  ${icon}  ${name}${detail ? ` ${DIM}${detail}${RST}` : ""}`);
  return pass;
}

function warnLine(msg: string) {
  console.log(`  ${YLW}⚠${RST}  ${msg}`);
}

async function main() {
  const verify = process.argv.includes("--verify");
  console.log("\n\x1b[1mBloopy — E2E-forutsetninger (Vipps + SMS + AI)\x1b[0m\n");

  let all = true;

  const cloudflared = spawnSync("which", ["cloudflared"], { encoding: "utf8" });
  const hasCf = cloudflared.status === 0;
  ok("cloudflared installert", hasCf, hasCf ? "" : "brew install cloudflared");
  if (!hasCf) all = false;

  const pub = process.env.PUBLIC_BASE_URL?.trim() ?? "";
  const srv = process.env.SERVER_BASE_URL?.trim() ?? "";

  if (!pub) {
    all = ok("PUBLIC_BASE_URL satt", false, "mangler") && all;
  } else {
    const https = pub.startsWith("https://");
    all = ok("PUBLIC_BASE_URL er HTTPS", https, pub.slice(0, 48)) && all;
    if (!srv) {
      all = ok("SERVER_BASE_URL satt", false, "mangler") && all;
    } else {
      const srvHttps = srv.startsWith("https://");
      all = ok("SERVER_BASE_URL er HTTPS", srvHttps, srv.slice(0, 48)) && all;
      const same = pub === srv;
      all = ok("PUBLIC_BASE_URL === SERVER_BASE_URL (anbefalt)", same, same ? "samme tunnel-URL" : "ulik — SMS-lenke og API kan miste hverandre") && all;
    }
  }

  const vippsKeys = [
    "VIPPS_CLIENT_ID",
    "VIPPS_CLIENT_SECRET",
    "VIPPS_SUBSCRIPTION_KEY",
    "VIPPS_MSN",
  ] as const;
  for (const k of vippsKeys) {
    const v = Boolean(process.env[k]?.trim());
    all = ok(`Vipps: ${k}`, v) && all;
  }
  const apiBase = process.env.VIPPS_API_BASE?.trim() || "https://apitest.vipps.no";
  if (!apiBase.includes("apitest")) {
    warnLine(`VIPPS_API_BASE=${apiBase} — for første E2E-test bruk vanligvis apitest.vipps.no`);
  }

  const elksU = Boolean(process.env.ELKS_API_USERNAME?.trim());
  const elksP = Boolean(process.env.ELKS_API_PASSWORD?.trim());
  all = ok("46elks: ELKS_API_USERNAME", elksU) && all;
  all = ok("46elks: ELKS_API_PASSWORD", elksP) && all;
  const sender = process.env.ELKS_SENDER?.trim() || "Bloopy";
  ok("46elks: ELKS_SENDER", true, sender);

  const anth = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const gem = Boolean(process.env.GOOGLE_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim());
  all = ok("ANTHROPIC_API_KEY (ekte hilsen)", anth) && all;
  all = ok("GOOGLE_API_KEY eller GEMINI_API_KEY (ekte bilde)", gem) && all;

  const db = Boolean(process.env.DATABASE_URL?.trim());
  if (!db) warnLine("DATABASE_URL ikke satt — flyten funker med in-memory, men ordrer forsvinner ved restart.");

  if (!process.env.VIPPS_WEBHOOK_SECRET?.trim()) {
    warnLine("VIPPS_WEBHOOK_SECRET tom — OK for tunnel-test; sett før prod.");
  }

  console.log(`\n${DIM}Neste steg: Terminal A \`npm run dev\`, Terminal B \`npm run tunnel\`, oppdater .env med URL, restart dev, Vipps-portal, deretter \`npm run release:check -- --mobile\`. Se docs/E2E-VIPPS-SMS.md${RST}\n`);

  if (verify && pub.startsWith("https://")) {
    console.log("\x1b[1m◆ GET /healthz\x1b[0m\n");
    try {
      const url = new URL("/healthz", pub).toString();
      const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      const body = (await res.json()) as { services?: Record<string, boolean> };
      ok(`HTTP ${res.status}`, res.ok);
      if (body.services) {
        for (const [k, v] of Object.entries(body.services)) {
          ok(`services.${k}`, Boolean(v));
        }
      }
    } catch (e) {
      ok("healthz nådd", false, String(e));
      all = false;
    }
  } else if (verify) {
    warnLine("--verify hoppet over: PUBLIC_BASE_URL må være https://…");
  }

  if (!all) {
    console.log(`${RED}Ikke klar — fiks punktene over, restart \`npm run dev\`, prøv igjen.${RST}\n`);
    process.exit(1);
  }
  console.log(`${GRN}Alle obligatoriske punkt er på plass. Kjør \`npm run release:check -- --mobile\` med dev+tunnel i gang.${RST}\n`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
