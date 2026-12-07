#!/usr/bin/env tsx
/**
 * Bloopy release check — verify the stack before launch.
 *
 * Checks, in order:
 *   1. Required env vars are present (warnings for optional, errors for required).
 *   2. DB connectivity & schema presence.
 *   3. Claude API reachable (if ANTHROPIC_API_KEY set).
 *   4. Gemini configured (warning only).
 *   5. Vipps config + webhook secret present.
 *   6. 46elks (SMS) config present.
 *   7. Public assets exist (robots, sitemap, og-image, logo).
 *   8. dist/ build output (if present) is fresh & contains the landing index.html.
 *   9. Vitest suite passes.
 *
 * Exits with non-zero status on any hard failure. Soft warnings do not fail.
 *
 * Run:    npm run release:check
 * Env:    respect .env (loaded via dotenv).
 */

import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

type Status = "ok" | "warn" | "fail";

type Result = {
  name: string;
  status: Status;
  message: string;
  detail?: string;
};

const results: Result[] = [];
let hardFails = 0;

function record(r: Result) {
  results.push(r);
  if (r.status === "fail") hardFails++;
  const color = r.status === "ok" ? "\x1b[32m" : r.status === "warn" ? "\x1b[33m" : "\x1b[31m";
  const icon = r.status === "ok" ? "✓" : r.status === "warn" ? "⚠" : "✗";
  process.stdout.write(`  ${color}${icon}\x1b[0m  ${r.name.padEnd(34)} ${r.message}\n`);
  if (r.detail) process.stdout.write(`       \x1b[2m${r.detail}\x1b[0m\n`);
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function run(cmd: string, args: string[]): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout?.on("data", (d) => (out += d.toString()));
    child.stderr?.on("data", (d) => (out += d.toString()));
    child.on("close", (code) => resolve({ code: code ?? 1, out }));
  });
}

async function checkEnv() {
  process.stdout.write("\n\x1b[1m◆ env\x1b[0m\n");
  const required = [
    { key: "PUBLIC_BASE_URL", hint: "https://bloopy.no" },
    { key: "SERVER_BASE_URL", hint: "https://api.bloopy.no" },
  ];
  const optional: Array<{ key: string; warn: string; aliases?: string[] }> = [
    { key: "DATABASE_URL", warn: "DB features disabled — bruker in-memory store" },
    { key: "ANTHROPIC_API_KEY", warn: "Claude mockes — hilsener blir ikke personlige" },
    {
      key: "GOOGLE_API_KEY",
      aliases: ["GEMINI_API_KEY"],
      warn: "AI-bilder disabled — kortet viser fallback-illustrasjon",
    },
    { key: "VIPPS_CLIENT_ID", warn: "Vipps i mock-mode — produksjonsbetaling virker ikke" },
    { key: "VIPPS_CLIENT_SECRET", warn: "Vipps i mock-mode" },
    { key: "VIPPS_SUBSCRIPTION_KEY", warn: "Vipps i mock-mode" },
    { key: "VIPPS_MSN", warn: "Vipps i mock-mode" },
    { key: "VIPPS_WEBHOOK_SECRET", warn: "Webhook-verifisering disabled — aksepterer alle callbacks" },
    { key: "ELKS_API_USERNAME", warn: "SMS i mock-mode — ingen ekte levering" },
    { key: "ELKS_API_PASSWORD", warn: "SMS i mock-mode" },
    { key: "SENTRY_DSN", warn: "Ingen backend error-tracking" },
    { key: "VITE_SENTRY_DSN", warn: "Ingen frontend error-tracking" },
  ];

  for (const { key, hint } of required) {
    if (process.env[key]) record({ name: key, status: "ok", message: "satt" });
    else record({ name: key, status: "fail", message: "mangler", detail: `Forventet f.eks. ${hint}` });
  }
  for (const { key, warn, aliases } of optional) {
    const hit = process.env[key] ? key : aliases?.find((a) => process.env[a]);
    if (hit) {
      const msg = hit === key ? "satt" : `satt via alias ${hit}`;
      record({ name: key, status: "ok", message: msg });
    } else {
      record({ name: key, status: "warn", message: "ikke satt", detail: warn });
    }
  }
}

async function checkDb() {
  process.stdout.write("\n\x1b[1m◆ database\x1b[0m\n");
  if (!process.env.DATABASE_URL) {
    record({ name: "postgres connect", status: "warn", message: "DATABASE_URL ikke satt (in-memory)" });
    return;
  }
  try {
    const { db, hasDb, schema } = await import("../server/lib/db.js");
    if (!hasDb || !db) {
      record({ name: "postgres connect", status: "fail", message: "db klient ikke initialisert" });
      return;
    }
    const rows = await db.select().from(schema.orders).limit(1);
    record({ name: "postgres connect", status: "ok", message: `tilgjengelig (${rows.length} ordrer hentet i sanity read)` });
  } catch (err) {
    record({ name: "postgres connect", status: "fail", message: "kunne ikke snakke med DB", detail: String(err) });
  }
}

async function checkClaude() {
  process.stdout.write("\n\x1b[1m◆ Claude\x1b[0m\n");
  if (!process.env.ANTHROPIC_API_KEY) {
    record({ name: "anthropic api", status: "warn", message: "ingen key — mock-hilsener" });
    return;
  }
  try {
    const { generateGreeting } = await import("../server/lib/claude.js");
    const started = Date.now();
    const res = await generateGreeting({
      variant: "takk",
      relation: "venn",
      recipient_name: "Kari",
      keywords: ["tålmodig", "morsom", "alltid der"],
    });
    const ms = Date.now() - started;
    const wordCount = res.greeting.body_md.split(/\s+/).length;
    record({
      name: "claude generate",
      status: wordCount >= 40 ? "ok" : "warn",
      message: `${ms}ms, ${wordCount} ord, ${res.retries ?? 0} retries`,
      detail: `title="${res.greeting.title}"`,
    });
  } catch (err) {
    record({ name: "claude generate", status: "fail", message: "API-kall feilet", detail: String(err) });
  }
}

async function checkGemini() {
  process.stdout.write("\n\x1b[1m◆ Gemini (bildegenerering)\x1b[0m\n");
  try {
    const { isGeminiConfigured } = await import("../server/lib/geminiEnv.js");
    if (!isGeminiConfigured) {
      record({ name: "gemini configured", status: "warn", message: "ingen key — fallback" });
    } else {
      record({ name: "gemini configured", status: "ok", message: "key satt" });
    }
  } catch (err) {
    record({ name: "gemini configured", status: "fail", message: "import-feil", detail: String(err) });
  }
}

async function checkVipps() {
  process.stdout.write("\n\x1b[1m◆ Vipps\x1b[0m\n");
  try {
    const { isVippsConfigured } = await import("../server/lib/vipps.js");
    if (isVippsConfigured) {
      record({ name: "vipps configured", status: "ok", message: "credentials satt" });
      if (process.env.VIPPS_WEBHOOK_SECRET) {
        record({ name: "vipps webhook secret", status: "ok", message: "satt (signaturverifisering aktiv)" });
      } else {
        record({ name: "vipps webhook secret", status: "warn", message: "mangler — alle callbacks aksepteres" });
      }
    } else {
      record({ name: "vipps configured", status: "warn", message: "mock-mode" });
    }
  } catch (err) {
    record({ name: "vipps configured", status: "fail", message: "import-feil", detail: String(err) });
  }
}

async function checkSms() {
  process.stdout.write("\n\x1b[1m◆ SMS\x1b[0m\n");
  // Speiler isSmsConfigured i server/lib/sms.ts — begge må være satt.
  const keys = ["ELKS_API_USERNAME", "ELKS_API_PASSWORD"] as const;
  const missing = keys.filter((k) => !process.env[k]);
  if (missing.length === 0) {
    record({
      name: "46elks",
      status: "ok",
      message: `credentials satt (2/2), sender=${process.env.ELKS_SENDER ?? "Bloopy"}`,
    });
  } else {
    record({
      name: "46elks",
      status: "warn",
      message: `mock-mode (mangler ${missing.length}/2)`,
      detail: `Mangler: ${missing.join(", ")}`,
    });
  }
}

async function checkPublicAssets() {
  process.stdout.write("\n\x1b[1m◆ public assets\x1b[0m\n");
  const root = process.cwd();
  const files = [
    { p: path.join(root, "public/robots.txt"), required: true },
    { p: path.join(root, "public/sitemap.xml"), required: true },
    { p: path.join(root, "public/og-image.jpg"), required: true },
    { p: path.join(root, "public/bloopy_logo_v1.png"), required: true },
    { p: path.join(root, "index.html"), required: true },
  ];
  for (const f of files) {
    const exists = await fileExists(f.p);
    if (exists) record({ name: path.relative(root, f.p), status: "ok", message: "finnes" });
    else record({ name: path.relative(root, f.p), status: f.required ? "fail" : "warn", message: "mangler" });
  }

  try {
    const indexHtml = await fs.readFile(path.join(root, "index.html"), "utf8");
    const checks = [
      { name: "og:image meta", ok: /og:image/.test(indexHtml) },
      { name: "structured data (JSON-LD)", ok: /application\/ld\+json/.test(indexHtml) },
      { name: "canonical URL", ok: /rel="canonical"/.test(indexHtml) },
      { name: "price 19 kr", ok: /19\s*kr/.test(indexHtml) || /"price"\s*:\s*"19/.test(indexHtml) },
    ];
    for (const c of checks) {
      record({ name: `index.html ${c.name}`, status: c.ok ? "ok" : "warn", message: c.ok ? "ok" : "mangler" });
    }
  } catch {
    // handled above
  }
}

async function checkBuildArtifacts() {
  process.stdout.write("\n\x1b[1m◆ build artifacts\x1b[0m\n");
  const dist = path.join(process.cwd(), "dist");
  const distSrv = path.join(process.cwd(), "dist-server");
  const distOk = await fileExists(path.join(dist, "index.html"));
  const srvOk = await fileExists(path.join(distSrv, "index.js"));
  record({ name: "dist/index.html", status: distOk ? "ok" : "warn", message: distOk ? "bygget" : "kjør `npm run build`" });
  record({ name: "dist-server/index.js", status: srvOk ? "ok" : "warn", message: srvOk ? "bygget" : "kjør `npm run build`" });
}

async function checkTests() {
  process.stdout.write("\n\x1b[1m◆ tests\x1b[0m\n");
  const { code, out } = await run("npx", ["vitest", "run", "--reporter=dot"]);
  if (code === 0) {
    const m = out.match(/Tests\s+(\d+)\s+passed/);
    record({ name: "vitest", status: "ok", message: m ? `${m[1]} tester passerte` : "passerte" });
  } else {
    record({ name: "vitest", status: "fail", message: "feilet", detail: out.split("\n").slice(-15).join("\n") });
  }
}

const MOBILE_MODE = process.argv.includes("--mobile");

async function checkMobileEndpoint() {
  process.stdout.write("\n\x1b[1m◆ mobil: live endpoint\x1b[0m\n");
  const base = process.env.PUBLIC_BASE_URL;
  if (!base) {
    record({
      name: "PUBLIC_BASE_URL",
      status: "fail",
      message: "ikke satt",
      detail: "Kjør `npm run tunnel` først og sett PUBLIC_BASE_URL i .env.",
    });
    return;
  }
  if (!base.startsWith("https://")) {
    record({
      name: "HTTPS krav",
      status: "fail",
      message: "PUBLIC_BASE_URL er ikke HTTPS",
      detail: "Vipps og iOS Safari krever HTTPS for å laste SMS-lenken.",
    });
    return;
  }

  let healthz: Record<string, unknown> | null = null;
  try {
    const res = await fetch(new URL("/healthz", base).toString(), {
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      record({ name: "healthz", status: "fail", message: `HTTP ${res.status}` });
      return;
    }
    healthz = (await res.json()) as Record<string, unknown>;
    record({ name: "healthz", status: "ok", message: "nådd over tunnel" });
  } catch (err) {
    record({
      name: "healthz",
      status: "fail",
      message: "kunne ikke nå PUBLIC_BASE_URL utenfra",
      detail: String(err),
    });
    return;
  }

  const services = (healthz?.services as Record<string, boolean>) ?? {};
  for (const key of ["db", "claude", "gemini", "vipps", "sms"]) {
    const ok = Boolean(services[key]);
    record({
      name: `services.${key}`,
      status: ok ? "ok" : "warn",
      message: ok ? "true" : "false — ikke aktiv",
    });
  }
}

async function checkMobileOrderFlow() {
  process.stdout.write("\n\x1b[1m◆ mobil: order + image-generation\x1b[0m\n");
  const base = process.env.PUBLIC_BASE_URL;
  if (!base) return;

  const body = {
    variant: "takk",
    relation: "venn",
    recipient_name: "Kari",
    keywords: ["morgenkaffen", "dårlige vitser", "alltid på plass"],
  };

  let orderId: string;
  try {
    const res = await fetch(new URL("/api/orders", base).toString(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      record({
        name: "POST /api/orders",
        status: "fail",
        message: `HTTP ${res.status}`,
        detail: txt.slice(0, 200),
      });
      return;
    }
    const json = (await res.json()) as { order_id?: string };
    if (!json.order_id) {
      record({ name: "POST /api/orders", status: "fail", message: "ingen order_id i svar" });
      return;
    }
    orderId = json.order_id;
    record({ name: "POST /api/orders", status: "ok", message: `order_id=${orderId.slice(0, 8)}…` });
  } catch (err) {
    record({ name: "POST /api/orders", status: "fail", message: "feilet", detail: String(err) });
    return;
  }

  const deadline = Date.now() + 20_000;
  let last: string | undefined;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(
        new URL(`/api/orders/${orderId}/image-status`, base).toString(),
        { signal: AbortSignal.timeout(5_000) },
      );
      const j = (await res.json()) as { imageStatus?: string };
      last = j.imageStatus;
      if (last === "generated") {
        record({ name: "image generated", status: "ok", message: "innen 20 sek" });
        return;
      }
      if (last === "failed") {
        record({
          name: "image generated",
          status: "fail",
          message: "imageStatus=failed",
          detail: "Sjekk server-logg. Mangler GOOGLE_API_KEY, feil prompt, eller kvote-sprengt.",
        });
        return;
      }
    } catch (err) {
      record({ name: "image poll", status: "warn", message: "hickup", detail: String(err) });
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  record({
    name: "image generated",
    status: "warn",
    message: `timeout — sist sett: ${last ?? "pending"}`,
    detail: "Ikke blokker launch hvis du bare bruker fallback-illustrasjon; ellers ville være rødt.",
  });
}

async function main() {
  process.stdout.write("\x1b[1m\nBloopy release check\x1b[0m\n");
  process.stdout.write(
    MOBILE_MODE
      ? "\x1b[2mMobil-sub-sjekk: tunnel + ekte endepunkt + bilde-generering\x1b[0m\n"
      : "\x1b[2mSjekker stacken før launch …\x1b[0m\n",
  );

  if (MOBILE_MODE) {
    await checkEnv();
    await checkMobileEndpoint();
    await checkMobileOrderFlow();
  } else {
  await checkEnv();
  await checkDb();
  await checkClaude();
  await checkGemini();
  await checkVipps();
  await checkSms();
  await checkPublicAssets();
  await checkBuildArtifacts();
  await checkTests();
  }

  const okCount = results.filter((r) => r.status === "ok").length;
  const warnCount = results.filter((r) => r.status === "warn").length;

  process.stdout.write("\n\x1b[1m─── oppsummering ───\x1b[0m\n");
  process.stdout.write(`  \x1b[32m${okCount} ok\x1b[0m   \x1b[33m${warnCount} advarsler\x1b[0m   \x1b[31m${hardFails} feil\x1b[0m\n`);

  if (hardFails > 0) {
    process.stdout.write("\n\x1b[31mIkke launch-klar — fiks feilene over først.\x1b[0m\n");
    process.exit(1);
  }
  if (warnCount > 0) {
    process.stdout.write("\n\x1b[33mLaunch-klar med advarsler. Les gjennom listen og ta en bevisst avgjørelse.\x1b[0m\n");
  } else {
    process.stdout.write("\n\x1b[32mKlar til launch. Send en hilsen. 🎉\x1b[0m\n");
  }
  process.exit(0);
}

main().catch((err) => {
  process.stderr.write(`\nrelease-check crashed: ${err}\n`);
  process.exit(2);
});
