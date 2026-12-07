import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, hasDb, schema } from "./db.js";
import {
  generateCardImage,
  isGeminiConfigured,
  ImageGenerationRefusedError,
  type ImageStyle,
  type ImageVariant,
} from "./gemini.js";
import { fallbackImageFor } from "./imageFallback.js";
import { cardImageStore } from "./imageStore.js";
import { inMemoryOrders } from "../routes/orders.js";
import { logError, logEvent, logWarn } from "./logger.js";

const DAILY_BUDGET_NOK = Number(process.env.GEMINI_DAILY_BUDGET_NOK ?? 50);
const COST_PER_GENERATION_ORE = 30; // ~0.30 NOK estimat
const PREVIEW_RATE_PER_IP_PER_DAY = Number(process.env.PREVIEW_RATE_PER_IP_PER_DAY ?? 20);

export type ImageGenInput = {
  orderId: string;
  token: string;
  variant: ImageVariant;
  style: ImageStyle;
  recipientFirstName: string;
  relation: string;
  keywords: string[];
  intent?: string;
};

/** Today's spend, resets at midnight UTC. */
const dailySpend = { dateKey: dateKey(), ore: 0 };
/** Per-IP preview counts, resets at midnight UTC. */
const ipDailyCounts = new Map<string, { dateKey: string; count: number }>();
/** Currently in-flight jobs keyed by orderId so we don't duplicate. */
const inFlight = new Map<string, Promise<void>>();

function dateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function rollOverDaily(): void {
  const today = dateKey();
  if (dailySpend.dateKey !== today) {
    dailySpend.dateKey = today;
    dailySpend.ore = 0;
  }
}

export function budgetRemainingOre(): number {
  rollOverDaily();
  return DAILY_BUDGET_NOK * 100 - dailySpend.ore;
}

export function isBudgetExhausted(): boolean {
  return budgetRemainingOre() <= 0;
}

export function recordIpPreview(ip: string): { ok: boolean; remaining: number } {
  const today = dateKey();
  const cur = ipDailyCounts.get(ip);
  if (!cur || cur.dateKey !== today) {
    ipDailyCounts.set(ip, { dateKey: today, count: 1 });
    return { ok: true, remaining: PREVIEW_RATE_PER_IP_PER_DAY - 1 };
  }
  if (cur.count >= PREVIEW_RATE_PER_IP_PER_DAY) {
    return { ok: false, remaining: 0 };
  }
  cur.count += 1;
  return { ok: true, remaining: PREVIEW_RATE_PER_IP_PER_DAY - cur.count };
}

export function cacheKey(variant: ImageVariant, style: ImageStyle, keywords: string[], intent?: string): string {
  const normKw = [...keywords.map((k) => k.trim().toLowerCase())].sort().join("|");
  const normIntent = (intent ?? "").trim().toLowerCase().slice(0, 200);
  const raw = `${variant}::${style}::${normKw}::${normIntent}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

type CacheRow = { imagePath: string; altText: string | null; prompt: string | null; model: string | null };

/** In-memory fallback store when no DB configured. */
const memCache = new Map<string, CacheRow>();

async function lookupCache(key: string): Promise<CacheRow | null> {
  if (hasDb && db) {
    const [row] = await db
      .select({
        imagePath: schema.imageCache.imagePath,
        altText: schema.imageCache.altText,
        prompt: schema.imageCache.prompt,
        model: schema.imageCache.model,
      })
      .from(schema.imageCache)
      .where(eq(schema.imageCache.key, key))
      .limit(1);
    return row ?? null;
  }
  return memCache.get(key) ?? null;
}

async function storeCache(key: string, row: CacheRow): Promise<void> {
  if (hasDb && db) {
    await db
      .insert(schema.imageCache)
      .values({ key, imagePath: row.imagePath, altText: row.altText, prompt: row.prompt, model: row.model })
      .onConflictDoNothing({ target: schema.imageCache.key });
  } else {
    memCache.set(key, row);
  }
}

async function copyCachedImageToToken(cachedPath: string, _newToken: string): Promise<string> {
  // Cached images are stored under /cards/<cacheKey>.webp (or original token).
  // For simplicity we reuse the cached file path directly — greeting page renders by path, not token.
  // Only copy if the file is inaccessible via the stored path (defensive).
  const abs = path.join(process.cwd(), "public", cachedPath.replace(/^\//, ""));
  try {
    await fs.access(abs);
    return cachedPath;
  } catch {
    // Source gone — force a regenerate by returning empty
    return "";
  }
}

async function updateGreetingImage(
  orderId: string,
  patch: {
    imageStatus: "pending" | "generating" | "generated" | "failed";
    imagePath?: string;
    imageAltText?: string;
    imagePrompt?: string;
    imageModel?: string;
    imageGeneratedAt?: Date;
  },
): Promise<void> {
  if (hasDb && db) {
    const set: Record<string, unknown> = { imageStatus: patch.imageStatus };
    if (patch.imagePath != null) set.imagePath = patch.imagePath;
    if (patch.imageAltText != null) set.imageAltText = patch.imageAltText;
    if (patch.imagePrompt != null) set.imagePrompt = patch.imagePrompt;
    if (patch.imageModel != null) set.imageModel = patch.imageModel;
    if (patch.imageGeneratedAt != null) set.imageGeneratedAt = patch.imageGeneratedAt;
    await db.update(schema.greetings).set(set).where(eq(schema.greetings.orderId, orderId));
  } else {
    const mem = inMemoryOrders.get(orderId);
    if (mem) {
      mem.imageStatus = patch.imageStatus;
      if (patch.imagePath) mem.imagePath = patch.imagePath;
      if (patch.imageModel != null) mem.imageModel = patch.imageModel;
    }
  }
}

async function getCurrentImageStatus(orderId: string): Promise<string> {
  if (hasDb && db) {
    const [row] = await db
      .select({ status: schema.greetings.imageStatus })
      .from(schema.greetings)
      .where(eq(schema.greetings.orderId, orderId))
      .limit(1);
    return row?.status ?? "pending";
  }
  return inMemoryOrders.get(orderId)?.imageStatus ?? "pending";
}

/**
 * Bruk forhåndsgenerert fallback-bilde for denne varianten+stilen. Preview skal
 * aldri ende opp tomt — enten har vi ekte Gemini-bilde, eller vi sender en
 * pen kurert fallback. Markeres som "generated" sånn at UI tegner bildet.
 */
async function applyFallbackImage(input: ImageGenInput, reason: string): Promise<void> {
  const fallback = fallbackImageFor(input.variant, input.style);
  await updateGreetingImage(input.orderId, {
    imageStatus: "generated",
    imagePath: fallback.path,
    imageAltText: fallback.alt,
    imagePrompt: `fallback:${reason}`,
    imageModel: "fallback",
    imageGeneratedAt: new Date(),
  });
  logEvent("image_fallback_used", {
    orderId: input.orderId,
    variant: input.variant,
    style: input.style,
    reason,
    imagePath: fallback.path,
  });
}

/**
 * Main entry. Fire-and-forget — returns immediately, work runs in background.
 * Idempotent: if already generating/generated, no-ops. Safe to call many times.
 */
export function triggerImageGeneration(input: ImageGenInput): Promise<void> {
  if (!isGeminiConfigured) {
    // Ikke konfigurert — bruk fallback-galleri så preview alltid har et bilde
    void applyFallbackImage(input, "gemini_not_configured");
    return Promise.resolve();
  }

  const existing = inFlight.get(input.orderId);
  if (existing) return existing;

  const p = runGeneration(input).finally(() => inFlight.delete(input.orderId));
  inFlight.set(input.orderId, p);
  return p;
}

async function runGeneration(input: ImageGenInput): Promise<void> {
  const status = await getCurrentImageStatus(input.orderId);
  // Ikke returner på «generating»: etter server-restart er inFlight tom mens DB fortsatt
  // sier generating — da må vi fortsette ellers poller preview i det uendelige.
  if (status === "generated") return;

  try {
    await updateGreetingImage(input.orderId, { imageStatus: "generating" });
  } catch (err) {
    logError("image_generating_status_failed", {
      orderId: input.orderId,
      error: err instanceof Error ? err.message : String(err),
    });
    await applyFallbackImage(input, "db_update_failed");
    return;
  }

  const key = cacheKey(input.variant, input.style, input.keywords, input.intent);

  // 1. Cache lookup
  try {
    const cached = await lookupCache(key);
    if (cached) {
      const usablePath = await copyCachedImageToToken(cached.imagePath, input.token);
      if (usablePath) {
        await updateGreetingImage(input.orderId, {
          imageStatus: "generated",
          imagePath: usablePath,
          imageAltText: cached.altText ?? undefined,
          imagePrompt: cached.prompt ?? undefined,
          imageModel: cached.model ?? undefined,
          imageGeneratedAt: new Date(),
        });
        logEvent("image_cache_hit", { orderId: input.orderId, key, imagePath: usablePath });
        return;
      }
    }
  } catch (err) {
    logWarn("image_cache_lookup_failed", { orderId: input.orderId, error: String(err) });
    // Fall through and try to generate fresh
  }

  // 2. Budget kill-switch — bruk fallback så flyten ikke stopper
  if (isBudgetExhausted()) {
    logWarn("image_budget_exhausted", {
      orderId: input.orderId,
      dailyBudgetNok: DAILY_BUDGET_NOK,
      spentOre: dailySpend.ore,
    });
    await applyFallbackImage(input, "budget_exhausted");
    return;
  }

  // 3. Generate
  try {
    const result = await generateCardImage({
      variant: input.variant,
      style: input.style,
      recipientFirstName: input.recipientFirstName,
      relation: input.relation,
      keywords: input.keywords.slice(0, 3),
      intent: input.intent,
    });

    // Store under the cache key so future hits reuse the same file
    const imagePath = await cardImageStore.put(key, result.bytes, result.contentType);

    await storeCache(key, {
      imagePath,
      altText: result.altText,
      prompt: result.prompt,
      model: result.modelUsed,
    });

    await updateGreetingImage(input.orderId, {
      imageStatus: "generated",
      imagePath,
      imageAltText: result.altText,
      imagePrompt: result.prompt,
      imageModel: result.modelUsed,
      imageGeneratedAt: new Date(),
    });

    rollOverDaily();
    dailySpend.ore += COST_PER_GENERATION_ORE;

    logEvent("image_generated", {
      orderId: input.orderId,
      token: input.token,
      key,
      latencyMs: result.latencyMs,
      bytes: result.bytes.length,
      model: result.modelUsed,
      dailySpendOre: dailySpend.ore,
    });
  } catch (err) {
    const reason =
      err instanceof ImageGenerationRefusedError
        ? "refused"
        : (err as Error)?.name === "ImageGenerationTimeoutError"
        ? "timeout"
        : "error";
    const errMsg = err instanceof Error ? err.message : String(err);
    const quotaHint =
      /429|quota|RESOURCE_EXHAUSTED|free_tier/i.test(errMsg) &&
      "Gemini bilde-API: free tier har ofte «limit: 0» for bilde­modeller — aktiver fakturering i Google AI / Cloud Console, eller sett GEMINI_IMAGE_MODEL til en modell prosjektet ditt har kvote for.";
    logError("image_failed", {
      orderId: input.orderId,
      reason,
      error: errMsg,
      ...(quotaHint ? { hint: quotaHint } : {}),
    });
    // Fall tilbake til kurert bilde — bedre enn tom placeholder eller "failed"-state
    await applyFallbackImage(input, reason);
  }
}

/**
 * Start (eller gjenbruk pågående) bilde-job for ordre som fortsatt er pending/generating.
 * Kalles fra image-status-poll slik at restart / tapt inFlight ikke låser UI evig.
 */
export async function kickImageGenIfNeeded(orderId: string): Promise<void> {
  if (hasDb && db) {
    const [row] = await db
      .select({
        imageStatus: schema.greetings.imageStatus,
        token: schema.orders.token,
        variant: schema.orders.variant,
        relation: schema.orders.relation,
        recipientName: schema.orders.recipientName,
        keywords: schema.orders.keywords,
        intent: schema.orders.intent,
        style: schema.greetings.style,
      })
      .from(schema.orders)
      .innerJoin(schema.greetings, eq(schema.greetings.orderId, schema.orders.id))
      .where(eq(schema.orders.id, orderId))
      .limit(1);
    if (!row) return;
    const st = row.imageStatus ?? "pending";
    if (st !== "pending" && st !== "generating") return;
    const kw = Array.isArray(row.keywords) ? row.keywords : [];
    void triggerImageGeneration({
      orderId,
      token: row.token,
      variant: row.variant as ImageVariant,
      style: row.style as ImageStyle,
      recipientFirstName: row.recipientName.split(/\s+/)[0] ?? row.recipientName,
      relation: row.relation,
      keywords: kw.slice(0, 3),
      intent: row.intent ?? undefined,
    });
    return;
  }
  const mem = inMemoryOrders.get(orderId);
  if (!mem) return;
  const st = mem.imageStatus ?? "pending";
  if (st !== "pending" && st !== "generating") return;
  void triggerImageGeneration({
    orderId,
    token: mem.token,
    variant: mem.variant as ImageVariant,
    style: mem.greeting.style as ImageStyle,
    recipientFirstName: mem.recipientName.split(/\s+/)[0] ?? mem.recipientName,
    relation: mem.relation,
    keywords: mem.keywords.slice(0, 3),
    intent: mem.intent ?? undefined,
  });
}

export async function imageStatusForOrder(orderId: string): Promise<{
  imageStatus: "pending" | "generating" | "generated" | "failed";
  imagePath?: string;
  imageAltText?: string;
  /** `fallback` = statisk bilde (Gemini feilet / mangler); ellers modellnavn f.eks. gemini-… */
  imageModel?: string;
}> {
  let out: {
    imageStatus: "pending" | "generating" | "generated" | "failed";
    imagePath?: string;
    imageAltText?: string;
    imageModel?: string;
  };
  if (hasDb && db) {
    const [row] = await db
      .select({
        status: schema.greetings.imageStatus,
        imagePath: schema.greetings.imagePath,
        altText: schema.greetings.imageAltText,
        imageModel: schema.greetings.imageModel,
      })
      .from(schema.greetings)
      .where(eq(schema.greetings.orderId, orderId))
      .limit(1);
    if (!row) out = { imageStatus: "pending" };
    else
      out = {
        imageStatus: (row.status ?? "pending") as "pending" | "generating" | "generated" | "failed",
        imagePath: row.imagePath ?? undefined,
        imageAltText: row.altText ?? undefined,
        imageModel: row.imageModel ?? undefined,
      };
  } else {
    const mem = inMemoryOrders.get(orderId);
    if (!mem)
      out = { imageStatus: "pending" };
    else
      out = {
        imageStatus: (mem.imageStatus ?? "pending") as "pending" | "generating" | "generated" | "failed",
        imagePath: mem.imagePath,
        imageModel: mem.imageModel,
      };
  }

  if (out.imageStatus === "pending" || out.imageStatus === "generating") {
    void kickImageGenIfNeeded(orderId).catch((err) =>
      logWarn("image_gen_kick_failed", { orderId, error: String(err) }),
    );
  }
  return out;
}

export async function ensureImageForOrder(input: ImageGenInput, maxWaitMs = 15_000): Promise<void> {
  const status = await getCurrentImageStatus(input.orderId);
  if (status === "generated") return;
  // Kick off if not running, else reuse existing promise
  const p = triggerImageGeneration(input);
  await Promise.race([
    p,
    new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs)),
  ]);
}
