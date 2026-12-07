// MUST be first — loads .env (with override in dev) before any downstream
// module reads process.env at import time.
import "./env.js";
import { initServerSentry } from "./lib/sentry.js";
initServerSentry();

import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { serve } from "@hono/node-server";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { ordersRoute } from "./routes/orders.js";
import { payRoute } from "./routes/pay.js";
import { greetingRoute, greetingPageHandler } from "./routes/greeting.js";
import { statsRoute } from "./routes/stats.js";
import { charityRoute } from "./routes/charity.js";
import { labRoute } from "./routes/lab.js";
import { adminRoute } from "./routes/admin.js";
import { hasDb } from "./lib/db.js";
import { isVippsConfigured } from "./lib/vipps.js";
import { isStripeConfigured } from "./lib/stripe.js";
import { isSmsConfigured } from "./lib/sms.js";
import { isGeminiConfigured } from "./lib/geminiEnv.js";
import { cardImageStore } from "./lib/imageStore.js";

function buildApiCorsOrigins(): string | string[] {
  const base = process.env.PUBLIC_BASE_URL?.trim().replace(/\/$/, "") ?? "";
  if (!base || base === "*") return "*";
  const origins = new Set<string>([base]);
  if (!base.includes("://www.")) {
    try {
      const u = new URL(base.startsWith("http") ? base : `https://${base}`);
      origins.add(`${u.protocol}//www.${u.hostname}`);
    } catch {
      /* ignore */
    }
  }
  return [...origins];
}

const app = new Hono();
app.use("*", logger());
app.use("/api/*", cors({ origin: buildApiCorsOrigins() }));
const runtimeCardDir = process.env.CARD_IMAGE_DIR?.trim() || null;
const requestedPaymentProvider = (process.env.PAYMENT_PROVIDER ?? "").trim().toLowerCase();
const paymentProvider =
  requestedPaymentProvider === "stripe" ||
  requestedPaymentProvider === "vipps" ||
  requestedPaymentProvider === "both"
    ? requestedPaymentProvider
    : isStripeConfigured ? "stripe" : "vipps";

app.get("/api/config", (c) => {
  return c.json({
    payment_provider: paymentProvider,
    stripe_publishable_key: process.env.VITE_STRIPE_PUBLISHABLE_KEY ?? null,
    server_base_url: process.env.SERVER_BASE_URL ?? null,
  });
});

app.get("/healthz", (c) => {
  // Eksponer *hvilke* env-navn som er satt (som boolean) — aldri verdien.
  // Gir rask, trygg diagnose når man tester via tunnel fra mobil.
  const envFlags = {
    DATABASE_URL: Boolean(process.env.DATABASE_URL),
    ANTHROPIC_API_KEY: Boolean(process.env.ANTHROPIC_API_KEY),
    GOOGLE_API_KEY: Boolean(process.env.GOOGLE_API_KEY),
    GEMINI_API_KEY: Boolean(process.env.GEMINI_API_KEY),
    VIPPS_CLIENT_ID: Boolean(process.env.VIPPS_CLIENT_ID),
    VIPPS_CLIENT_SECRET: Boolean(process.env.VIPPS_CLIENT_SECRET),
    VIPPS_SUBSCRIPTION_KEY: Boolean(process.env.VIPPS_SUBSCRIPTION_KEY),
    VIPPS_MSN: Boolean(process.env.VIPPS_MSN),
    VIPPS_WEBHOOK_SECRET: Boolean(process.env.VIPPS_WEBHOOK_SECRET),
    STRIPE_SECRET_KEY: Boolean(process.env.STRIPE_SECRET_KEY),
    STRIPE_WEBHOOK_SECRET: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
    VITE_STRIPE_PUBLISHABLE_KEY: Boolean(process.env.VITE_STRIPE_PUBLISHABLE_KEY),
    ELKS_API_USERNAME: Boolean(process.env.ELKS_API_USERNAME),
    ELKS_API_PASSWORD: Boolean(process.env.ELKS_API_PASSWORD),
    SENTRY_DSN: Boolean(process.env.SENTRY_DSN),
    PUBLIC_BASE_URL: Boolean(process.env.PUBLIC_BASE_URL),
    SERVER_BASE_URL: Boolean(process.env.SERVER_BASE_URL),
  };

  return c.json({
    ok: true,
    env: process.env.NODE_ENV ?? "development",
    services: {
      db: hasDb,
      vipps: isVippsConfigured,
      stripe: isStripeConfigured,
      sms: isSmsConfigured,
      gemini: isGeminiConfigured,
      claude: Boolean(process.env.ANTHROPIC_API_KEY),
    },
    env_flags: envFlags,
    public_base_url: process.env.PUBLIC_BASE_URL ?? null,
    server_base_url: process.env.SERVER_BASE_URL ?? null,
  });
});

// Dev: hitting the backend root (8787) redirects to Vite — landing lives on 5173.
if (process.env.NODE_ENV !== "production") {
  app.get("/", (c) => {
    const devFrontend = process.env.VITE_DEV_URL ?? "http://localhost:5173";
    return c.redirect(devFrontend, 302);
  });
}

function mimeForImage(pathname: string): string {
  const ext = extname(pathname).toLowerCase();
  if (ext === ".webp") return "image/webp";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".gif") return "image/gif";
  if (ext === ".svg") return "image/svg+xml";
  return "application/octet-stream";
}

// Serve static assets from public/ + runtime CARD_IMAGE_DIR (card images, confetti, etc.)
app.use("/cards/*", async (c, next) => {
  if (runtimeCardDir) {
    const relPath = c.req.path.replace(/^\/cards\//, "");
    const absPath = resolve(runtimeCardDir, relPath);
    try {
      const bytes = await readFile(absPath);
      c.header("Content-Type", mimeForImage(absPath));
      c.header("Cache-Control", "public, max-age=31536000, immutable");
      return c.body(bytes);
    } catch {
      // Fall through to packaged /public cards (fallback gallery, etc.)
    }
  }
  await next();
  if (c.res.status === 200) {
    c.res.headers.set("Cache-Control", "public, max-age=31536000, immutable");
  }
});
// Serve packaged fallback cards from public/cards/** when runtime mount misses.
app.use("/cards/*", serveStatic({ root: "./public" }));
// I dev peker Vite-byggets /assets hit når man treffer Hono direkte; i prod kommer bundles fra dist/.
app.use(
  "/assets/*",
  serveStatic({
    root: process.env.NODE_ENV === "production" ? "./dist" : "./public",
  }),
);

app.route("/api/admin", adminRoute);
app.route("/api/orders", ordersRoute);
app.route("/api/pay", payRoute);
app.route("/api/stats", statsRoute);
app.route("/api/charity", charityRoute);
if (process.env.LAB_ENABLED === "1") {
  app.route("/api/lab", labRoute);
}
app.route("/g", greetingRoute);

/**
 * Kort URL-form: bloopy.no/abc123 (10-tegns token) tjener samme greeting-HTML som /g/:token.
 * Dette gir mottakeren en kortere, mer minimalistisk lenke i SMS. Vi beholder /g/-prefix
 * for bakoverkompatibilitet med tidligere sendte SMS-er, men alle nye lenker bruker kort form.
 *
 * Token-formatet (se generateToken i lib/tokens.ts) er alltid 10 tegn fra alfabetet
 * `abcdefghijkmnpqrstuvwxyz23456789` — mer permissive regex her er ufarlig fordi vi
 * faller gjennom til SPA-fallback hvis tokenet ikke finnes i DB.
 */
const SHORT_TOKEN_RE = /^[a-z0-9]{10}$/;
app.get("/:token", async (c, next) => {
  const t = c.req.param("token");
  if (!SHORT_TOKEN_RE.test(t)) return next();
  return greetingPageHandler(c);
});

// Produksjon: Vite SPA + statiske filer fra dist (robots.txt, og-image, …). Ukjente GET-ruter → index.html.
if (process.env.NODE_ENV === "production") {
  let indexHtml: string | null = null;
  const spaFallback = async () => {
    indexHtml ??= await readFile(join(process.cwd(), "dist", "index.html"), "utf-8");
    return indexHtml;
  };
  app.use("*", async (c, next) => {
    if (c.req.method !== "GET" && c.req.method !== "HEAD") return next();
    const p = c.req.path;
    if (
      p.startsWith("/api") ||
      p.startsWith("/g") ||
      p.startsWith("/cards") ||
      p === "/healthz"
    ) {
      return next();
    }
    // @ts-expect-error — `next` er typet som void, men Hono krever returnert `Response` her.
    return serveStatic({ root: "./dist" })(c, async () => c.html(await spaFallback(), 200));
  });
}

const port = Number(process.env.PORT ?? 8787);
/** Fly.io / Docker: må lytte på alle grensesnitt — ikke kun localhost. */
const hostname = process.env.HOST?.trim() || "0.0.0.0";

// Verifiser at card-image-mappen er skrivbar FØR vi begynner å ta imot trafikk.
// Fanger EACCES / missing dir-problemer tidlig, ikke når første ordre treffer.
cardImageStore
  .ensureWritable()
  .catch((err) => console.warn("[imageStore] write-probe failed:", err));

console.log(`[bloopy-server] starter på ${hostname}:${port} …`);

const server = serve({ fetch: app.fetch, port, hostname }, () => {
  console.log(`bloopy-server klar på http://${hostname}:${port}`);
});

server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `[bloopy-server] Port ${port} er allerede i bruk. Stopp den andre prosessen (f.eks. gammel «npm run dev») eller kjør med PORT=8788.`,
    );
  } else {
    console.error("[bloopy-server] listen-feil:", err.message);
  }
  process.exit(1);
});
