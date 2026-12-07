import { Hono, type Context } from "hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, hasDb, schema } from "../lib/db.js";
import { generateGreeting, suggestDescriptors } from "../lib/claude.js";
import { generateToken, generateRedeemCode } from "../lib/tokens.js";
import { donationOreFor } from "../lib/charity.js";
import {
  triggerImageGeneration,
  imageStatusForOrder,
  recordIpPreview,
  budgetRemainingOre,
} from "../lib/imagePreview.js";
import type { ImageStyle, ImageVariant } from "../lib/gemini.js";
import { logError, logEvent, logWarn } from "../lib/logger.js";
import { serverCapture } from "../lib/posthog.js";
import { TREKK_MAX_CHARS, TREKK_MAX_WORDS, TREKK_MIN_CHARS } from "../lib/trekkLimits.js";

/** Postgres/drizzle legger ofte kode og melding i .cause — `String(err)` treffer da ikke våre mønstre. */
function formatPersistErr(err: unknown): string {
  const parts: string[] = [];
  const visit = (e: unknown, depth: number) => {
    if (depth > 8 || e == null) return;
    if (e instanceof Error) {
      parts.push(e.message);
      const ex = e as Error & {
        code?: string;
        detail?: string;
        column?: string;
        table?: string;
        cause?: unknown;
      };
      if (typeof ex.code === "string" && ex.code.length) parts.push(`code=${ex.code}`);
      if (typeof ex.detail === "string" && ex.detail.length) parts.push(ex.detail);
      if (typeof ex.column === "string" && ex.column.length) parts.push(`column=${ex.column}`);
      if (typeof ex.table === "string" && ex.table.length) parts.push(`table=${ex.table}`);
      if (ex.cause !== undefined && ex.cause !== null) visit(ex.cause, depth + 1);
    } else if (typeof e === "object") {
      try {
        parts.push(JSON.stringify(e));
      } catch {
        parts.push(String(e));
      }
    } else {
      parts.push(String(e));
    }
  };
  visit(err, 0);
  return parts.join(" | ");
}

function isLikelyDbSchemaMismatch(detail: string): boolean {
  if (/\b42703\b/.test(detail)) return true;
  if (/\b42P01\b/.test(detail)) return true;
  if (/column .+ does not exist/i.test(detail)) return true;
  if (/relation .+ does not exist/i.test(detail)) return true;
  if (/undefined column/i.test(detail)) return true;
  return false;
}

/** Kort frase / kompliment (én setning eller fragment — f.eks. «Din godhet smitter»). */
const trekkFrase = z
  .string()
  .trim()
  .min(TREKK_MIN_CHARS)
  .max(TREKK_MAX_CHARS)
  .refine((s) => {
    const words = s.split(/\s+/).filter(Boolean);
    return words.length >= 1 && words.length <= TREKK_MAX_WORDS;
  }, { message: `Hvert trekk må være 1–${TREKK_MAX_WORDS} ord (maks ${TREKK_MAX_CHARS} tegn)` });

const bodySchema = z.object({
  variant: z.enum([
    "takk",
    "romantic",
    "oppmuntring",
    "humor",
    "bursdagshilsen",
    "savner",
    "beklager",
    "kondolanse",
    "lykketil",
    "gratulerer",
    "godbedring",
  ]),
  relation: z.string().min(1).max(60),
  recipient_name: z.string().min(1).max(60),
  keywords: z.tuple([trekkFrase, trekkFrase, trekkFrase]),
  occasion_label: z.string().max(200).optional(),
  intent: z.string().max(500).optional(),
  sender_name: z.string().max(60).optional(),
  sender_email: z.string().email().max(120).optional(),
  regenerate_attempt: z.number().int().min(0).max(10).optional(),
});

const inspireBodySchema = z.object({
  relation: z.string().min(1).max(60),
  occasion_label: z.string().max(200).optional(),
  intent: z.string().min(4).max(500),
  recipient_name: z.string().max(60).optional(),
});

const patchGreetingSchema = z.object({
  title: z.string().min(2).max(80),
  body_md: z.string().min(40).max(1200),
});

export const ordersRoute = new Hono();

// Simple in-memory rate limiter: N requests per window per IP.
// TODO: swap for Redis-backed when we go multi-node.
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_WINDOW = 5;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function clientIp(c: Context): string {
  return (
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
    c.req.header("x-real-ip") ||
    "unknown"
  );
}

function takeRateSlot(ip: string): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt < now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { ok: true, retryAfterSec: 0 };
  }
  if (bucket.count >= RATE_MAX_PER_WINDOW) {
    return { ok: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  bucket.count += 1;
  return { ok: true, retryAfterSec: 0 };
}

const INSPIRE_WINDOW_MS = 60_000;
const INSPIRE_MAX_PER_WINDOW = 3;
const inspireBuckets = new Map<string, { count: number; resetAt: number }>();

function takeInspireSlot(ip: string): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const bucket = inspireBuckets.get(ip);
  if (!bucket || bucket.resetAt < now) {
    inspireBuckets.set(ip, { count: 1, resetAt: now + INSPIRE_WINDOW_MS });
    return { ok: true, retryAfterSec: 0 };
  }
  if (bucket.count >= INSPIRE_MAX_PER_WINDOW) {
    return { ok: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  bucket.count += 1;
  return { ok: true, retryAfterSec: 0 };
}

const inMemoryOrders = new Map<
  string,
  {
    id: string;
    token: string;
    amountOre: number;
    recipientName: string;
    recipientPhone: string;
    senderName?: string;
    status: string;
    variant: string;
    relation: string;
    keywords: string[];
    occasionLabel?: string | null;
    intent?: string | null;
    greeting: { title: string; body_md: string; style: string };
    imageStatus?: string;
    imagePath?: string;
    imageModel?: string;
    consentAcceptedAt?: Date;
    redeemCode?: string;
    charityOrg?: string;
    charityAmountOre?: number;
    senderPhone?: string | null;
    notifyOnOpen?: boolean;
    openNotifiedAt?: Date;
  }
>();

async function findByIdempotencyKey(key: string): Promise<string | null> {
  if (!hasDb || !db) return null;
  const [row] = await db
    .select({ orderId: schema.idempotencyKeys.orderId })
    .from(schema.idempotencyKeys)
    .where(eq(schema.idempotencyKeys.key, key))
    .limit(1);
  return row?.orderId ?? null;
}

async function recordIdempotencyKey(key: string, orderId: string): Promise<void> {
  if (!hasDb || !db) return;
  await db
    .insert(schema.idempotencyKeys)
    .values({ key, orderId })
    .onConflictDoNothing({ target: schema.idempotencyKeys.key });
}

/** POST /api/orders/inspire — tre forslag til komplimenter-felt (rate-limit 3/min/IP). */
ordersRoute.post("/inspire", async (c) => {
  const ip = clientIp(c);
  const slot = takeInspireSlot(ip);
  if (!slot.ok) {
    return c.json(
      {
        error: "rate_limited",
        message: "For mange inspirasjons-kall. Prøv igjen om et øyeblikk.",
        retry_after_seconds: slot.retryAfterSec,
      },
      429,
      { "Retry-After": String(slot.retryAfterSec) },
    );
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_json", message: "Forespørselen er ikke gyldig JSON." }, 400);
  }
  const parsed = inspireBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
  }
  try {
    const suggestions = await suggestDescriptors({
      relation: parsed.data.relation,
      occasion_label: parsed.data.occasion_label,
      intent: parsed.data.intent,
      recipient_name: parsed.data.recipient_name,
    });
    return c.json({ suggestions });
  } catch (err) {
    logError("inspire_failed", { error: String(err) });
    return c.json(
      { error: "inspire_failed", message: "Klarte ikke å foreslå trekk akkurat nå. Prøv igjen." },
      500,
    );
  }
});

ordersRoute.post("/", async (c) => {
  const ip = clientIp(c);
  const rate = takeRateSlot(ip);
  if (!rate.ok) {
    return c.json(
      {
        error: "rate_limited",
        message: "Du har laget mange hilsener på kort tid. Prøv igjen om et øyeblikk.",
        retry_after_seconds: rate.retryAfterSec,
      },
      429,
      { "Retry-After": String(rate.retryAfterSec) },
    );
  }

  // Per-IP preview-bilde-budsjett (skilles fra ordrerate over)
  const previewSlot = recordIpPreview(ip);
  if (!previewSlot.ok) {
    logWarn("preview_rate_limited", { ip });
    return c.json(
      {
        error: "preview_rate_limited",
        message: "Du har laget mange forhåndsvisninger i dag. Prøv igjen i morgen.",
      },
      429,
    );
  }

  // Optional Idempotency-Key header — klient sender UUID per form-submit.
  // Gjentatt POST med samme nøkkel returnerer samme ordre, uten å re-kjøre Claude.
  const idempotencyKey = c.req.header("idempotency-key") || c.req.header("Idempotency-Key");
  if (idempotencyKey && hasDb && db) {
    try {
      const existingOrderId = await findByIdempotencyKey(idempotencyKey);
      if (existingOrderId) {
        const existing = await fetchOrderById(existingOrderId);
        if (existing) {
          logEvent("order_idempotent_replay", { orderId: existingOrderId, idempotencyKey });
          return c.json(existing);
        }
      }
    } catch (err) {
      logWarn("idempotency_lookup_failed", { error: String(err), idempotencyKey });
    }
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_json", message: "Forespørselen er ikke gyldig JSON." }, 400);
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
  }

  let gen: Awaited<ReturnType<typeof generateGreeting>>;
  try {
    gen = await generateGreeting({
      variant: parsed.data.variant,
      relation: parsed.data.relation,
      recipient_name: parsed.data.recipient_name,
      keywords: parsed.data.keywords,
      occasion_label: parsed.data.occasion_label?.trim() || undefined,
      intent: parsed.data.intent?.trim() || undefined,
      regenerate_attempt: parsed.data.regenerate_attempt,
    });
  } catch (err) {
    const raw = String(err instanceof Error ? err.message : err);
    const low = raw.toLowerCase();
    logError("greeting_generation_failed", { error: raw, variant: parsed.data.variant });

    if (
      low.includes("credit balance") ||
      low.includes("too low to access") ||
      low.includes("billing") && low.includes("anthropic")
    ) {
      return c.json(
        {
          error: "llm_billing",
          message:
            "AI-leverandøren (Anthropic) sier at kontoen mangler kreditt. Legg inn kreditt på console.anthropic.com, eller kjør lokalt med BLOOPY_USE_MOCK_CLAUDE=1 i .env for demohilsen uten API-kall.",
        },
        503,
      );
    }
    if (low.includes("429") || low.includes("rate limit") || low.includes("overloaded")) {
      return c.json(
        {
          error: "llm_rate_limited",
          message: "AI-tjenesten er midlertidig opptatt. Prøv igjen om et øyeblikk.",
        },
        429,
      );
    }

    return c.json(
      {
        error: "generation_failed",
        message: "Vi klarte ikke å lage hilsenen akkurat nå. Prøv igjen om et øyeblikk.",
      },
      500,
    );
  }

  const token = generateToken();
  const id = crypto.randomUUID();
  const amountOre = 3900;
  const phonePlaceholder = "";
  const charityOrg = "rode_kors";
  const charityAmountOre = donationOreFor(amountOre);

  try {
    if (hasDb && db) {
      let redeemCode = "";
      let orderInserted = false;
      for (let attempt = 0; attempt < 40; attempt++) {
        redeemCode = generateRedeemCode(parsed.data.recipient_name, attempt > 28 ? 4 : 3);
        const [clash] = await db
          .select({ id: schema.orders.id })
          .from(schema.orders)
          .where(eq(schema.orders.redeemCode, redeemCode))
          .limit(1);
        if (clash) continue;
        try {
          await db.insert(schema.orders).values({
            id,
            token,
            variant: parsed.data.variant,
            relation: parsed.data.relation,
            recipientName: parsed.data.recipient_name,
            recipientPhone: phonePlaceholder,
            keywords: parsed.data.keywords,
            occasionLabel: parsed.data.occasion_label?.trim() || null,
            intent: parsed.data.intent?.trim() || null,
            senderName: parsed.data.sender_name ?? null,
            senderEmail: parsed.data.sender_email ?? null,
            amountOre,
            status: "generated",
            redeemCode,
            charityOrg,
            charityAmountOre,
          });
          orderInserted = true;
          break;
        } catch (err) {
          const msg = String(err);
          if (/unique|23505/i.test(msg)) continue;
          throw err;
        }
      }
      if (!orderInserted) {
        return c.json(
          {
            error: "redeem_code_failed",
            message: "Klarte ikke å lage unik kode. Prøv igjen om et øyeblikk.",
          },
          500,
        );
      }
      await db.insert(schema.greetings).values({
        orderId: id,
        title: gen.greeting.title,
        bodyMd: gen.greeting.body_md,
        style: gen.greeting.style,
        model: gen.model,
        tokensIn: gen.tokens_in ?? null,
        tokensOut: gen.tokens_out ?? null,
      });
      if (idempotencyKey) {
        try { await recordIdempotencyKey(idempotencyKey, id); } catch { /* non-fatal */ }
      }
    } else {
      inMemoryOrders.set(id, {
        id,
        token,
        amountOre,
        recipientName: parsed.data.recipient_name,
        recipientPhone: phonePlaceholder,
        senderName: parsed.data.sender_name,
        status: "generated",
        variant: parsed.data.variant,
        relation: parsed.data.relation,
        keywords: parsed.data.keywords,
        occasionLabel: parsed.data.occasion_label?.trim() || null,
        intent: parsed.data.intent?.trim() || null,
        greeting: gen.greeting,
        imageStatus: "pending",
        redeemCode: generateRedeemCode(parsed.data.recipient_name),
        charityOrg,
        charityAmountOre,
        notifyOnOpen: true,
      });
    }
  } catch (err) {
    const detail = formatPersistErr(err);
    logError("order_persist_failed", { error: detail, orderId: id });
    let message = "Noe gikk galt ved lagring av bestillingen. Prøv igjen.";
    if (isLikelyDbSchemaMismatch(detail)) {
      message =
        "Databasen mangler nye kolonner (f.eks. occasion_label / intent). Kjør «npm run db:migrate» med DATABASE_URL satt, eller i dev: «npm run db:push» (se drizzle/0005_richer_input.sql).";
    } else if (/permission denied|violates row-level security/i.test(detail)) {
      message =
        "Databasen avviste lagring (tilgang). Sjekk at DATABASE_URL er en rolle som kan skrive til tabellene (f.eks. service role), ikke kun anon.";
    }
    return c.json({ error: "persist_failed", message }, 500);
  }

  logEvent("order_created", {
    orderId: id,
    token,
    variant: parsed.data.variant,
    relation: parsed.data.relation,
    previewSlotsRemaining: previewSlot.remaining,
    budgetRemainingOre: budgetRemainingOre(),
  });

  const phDistinctId = c.req.header("x-posthog-distinct-id") ?? `server_${id}`;
  serverCapture(phDistinctId, "order_created", {
    order_id: id,
    variant: parsed.data.variant,
    relation: parsed.data.relation,
    regenerate_attempt: parsed.data.regenerate_attempt ?? 0,
    amount_ore: amountOre,
  });

  // Fire-and-forget: start AI-bildegenerering umiddelbart så det er klart i preview-steget
  void triggerImageGeneration({
    orderId: id,
    token,
    variant: parsed.data.variant as ImageVariant,
    style: gen.greeting.style as ImageStyle,
    recipientFirstName: parsed.data.recipient_name.split(" ")[0] ?? parsed.data.recipient_name,
    relation: parsed.data.relation,
    keywords: parsed.data.keywords,
    intent: parsed.data.intent?.trim() || undefined,
  });

  return c.json({
    order_id: id,
    token,
    amount_ore: amountOre,
    greeting: gen.greeting,
  });
});

type OrderResponse = {
  order_id: string;
  token: string;
  amount_ore: number;
  status: string;
  variant: string;
  relation: string;
  recipient_name: string;
  sender_name: string | null;
  keywords: string[];
  occasion_label: string | null;
  intent: string | null;
  greeting: { title: string; body_md: string; style: string };
};

async function fetchOrderById(id: string): Promise<OrderResponse | null> {
  if (hasDb && db) {
    const [order] = await db
      .select({
        id: schema.orders.id,
        token: schema.orders.token,
        amountOre: schema.orders.amountOre,
        variant: schema.orders.variant,
        relation: schema.orders.relation,
        recipientName: schema.orders.recipientName,
        senderName: schema.orders.senderName,
        keywords: schema.orders.keywords,
        occasionLabel: schema.orders.occasionLabel,
        intent: schema.orders.intent,
        status: schema.orders.status,
      })
      .from(schema.orders)
      .where(eq(schema.orders.id, id))
      .limit(1);

    if (!order) return null;

    const [greeting] = await db
      .select({
        title: schema.greetings.title,
        bodyMd: schema.greetings.bodyMd,
        userEditedTitle: schema.greetings.userEditedTitle,
        userEditedBodyMd: schema.greetings.userEditedBodyMd,
        style: schema.greetings.style,
      })
      .from(schema.greetings)
      .where(eq(schema.greetings.orderId, id))
      .limit(1);

    if (!greeting) return null;

    const titleOut = greeting.userEditedTitle?.trim() || greeting.title;
    const bodyOut = greeting.userEditedBodyMd?.trim() || greeting.bodyMd;

    return {
      order_id: order.id,
      token: order.token,
      amount_ore: order.amountOre,
      status: order.status,
      variant: order.variant,
      relation: order.relation,
      recipient_name: order.recipientName,
      sender_name: order.senderName,
      keywords: order.keywords,
      occasion_label: order.occasionLabel ?? null,
      intent: order.intent ?? null,
      greeting: {
        title: titleOut,
        body_md: bodyOut,
        style: greeting.style,
      },
    };
  }

  const mem = inMemoryOrders.get(id);
  if (!mem) return null;
  return {
    order_id: mem.id,
    token: mem.token,
    amount_ore: mem.amountOre,
    status: mem.status,
    variant: mem.variant,
    relation: mem.relation,
    recipient_name: mem.recipientName,
    sender_name: mem.senderName ?? null,
    keywords: mem.keywords,
    occasion_label: mem.occasionLabel ?? null,
    intent: mem.intent ?? null,
    greeting: mem.greeting,
  };
}

/**
 * Rute-rekkefølge: mer spesifikke paths før `/:id`, ellers kan RegExp-router feilmatche
 * (f.eks. `GET .../image-status` som ordre-id).
 */

/** GET /api/orders/by-code/:code — kode-innløsning på landing (ingen PII). */
ordersRoute.get("/by-code/:code", async (c) => {
  const raw = c.req.param("code");
  const code = raw.trim().replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z0-9]{3,8}-[A-Z0-9]{3,4}$/.test(code)) {
    return c.json({ error: "invalid_code", message: "Ugyldig kode." }, 400);
  }
  if (hasDb && db) {
    const [row] = await db
      .select({
        token: schema.orders.token,
        recipientName: schema.orders.recipientName,
        senderName: schema.orders.senderName,
        variant: schema.orders.variant,
        charityOrg: schema.orders.charityOrg,
        charityAmountOre: schema.orders.charityAmountOre,
      })
      .from(schema.orders)
      .where(eq(schema.orders.redeemCode, code))
      .limit(1);
    if (!row) return c.json({ error: "not_found" }, 404);
    return c.json({
      token: row.token,
      recipient_name: row.recipientName,
      sender_name: row.senderName,
      variant: row.variant,
      charity_org: row.charityOrg,
      charity_amount_ore: row.charityAmountOre,
    });
  }
  for (const o of inMemoryOrders.values()) {
    if (o.redeemCode?.toUpperCase() === code) {
      return c.json({
        token: o.token,
        recipient_name: o.recipientName,
        sender_name: o.senderName ?? null,
        variant: o.variant,
        charity_org: o.charityOrg ?? "rode_kors",
        charity_amount_ore: o.charityAmountOre ?? 200,
      });
    }
  }
  return c.json({ error: "not_found" }, 404);
});

/** GET /api/orders/by-token/:token — brukes av share-back-flyten i StepHvem. */
ordersRoute.get("/by-token/:token", async (c) => {
  const { token } = c.req.param();
  if (hasDb && db) {
    const [row] = await db
      .select({
        senderName: schema.orders.senderName,
        recipientName: schema.orders.recipientName,
        relation: schema.orders.relation,
        variant: schema.orders.variant,
      })
      .from(schema.orders)
      .where(eq(schema.orders.token, token))
      .limit(1);
    if (!row) return c.json({ error: "not_found" }, 404);
    return c.json({
      sender_name: row.senderName,
      recipient_name: row.recipientName,
      relation: row.relation,
      variant: row.variant,
    });
  }
  for (const o of inMemoryOrders.values()) {
    if (o.token === token) {
      return c.json({
        sender_name: o.senderName ?? null,
        recipient_name: o.recipientName,
        relation: o.relation,
        variant: o.variant,
      });
    }
  }
  return c.json({ error: "not_found" }, 404);
});

/** Preview-steg poller denne til imageStatus === 'generated'. */
ordersRoute.get("/:id/image-status", async (c) => {
  const { id } = c.req.param();
  const status = await imageStatusForOrder(id);
  return c.json(status);
});

/** PATCH /api/orders/:id/greeting?token=… — lagre brukerredigert tekst før betaling. */
ordersRoute.patch("/:id/greeting", async (c) => {
  const orderId = c.req.param("id")?.trim();
  const token = c.req.query("token")?.trim();
  if (!orderId || !token) {
    return c.json({ error: "bad_request", message: "Mangler ordre-id eller token." }, 400);
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_json", message: "Forespørselen er ikke gyldig JSON." }, 400);
  }
  const parsed = patchGreetingSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
  }

  const existing = await fetchOrderById(orderId);
  if (!existing || existing.token !== token) {
    return c.json({ error: "not_found", message: "Fant ikke ordren." }, 404);
  }
  if (existing.status !== "generated") {
    return c.json({ error: "locked", message: "Ordren kan ikke redigeres nå." }, 409);
  }

  const now = new Date();
  if (hasDb && db) {
    await db
      .update(schema.greetings)
      .set({
        title: parsed.data.title,
        bodyMd: parsed.data.body_md,
        userEditedTitle: parsed.data.title,
        userEditedBodyMd: parsed.data.body_md,
        userEditedAt: now,
      })
      .where(eq(schema.greetings.orderId, orderId));
  } else {
    const mem = inMemoryOrders.get(orderId);
    if (mem?.greeting) {
      mem.greeting = {
        ...mem.greeting,
        title: parsed.data.title,
        body_md: parsed.data.body_md,
      };
    }
  }

  const out = await fetchOrderById(orderId);
  if (!out) return c.json({ error: "not_found" }, 404);
  return c.json(out);
});

/**
 * GET /api/orders/:id — henter en eksisterende ordre + greeting.
 * Brukes av /send/preview/:orderId og /send/betal/:orderId for å være refresh-safe.
 * Stopper utlevering av PII (telefonnummer).
 */
ordersRoute.get("/:id", async (c) => {
  const { id } = c.req.param();
  const data = await fetchOrderById(id);
  if (!data) return c.json({ error: "not_found" }, 404);
  return c.json(data);
});

export { inMemoryOrders };
