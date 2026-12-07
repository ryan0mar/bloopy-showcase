import crypto from "node:crypto";
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { db, hasDb, schema } from "../lib/db.js";
import { isVippsConfigured, createPayment, getPayment, capturePayment } from "../lib/vipps.js";
import {
  createStripePaymentIntent,
  getStripePaymentIntent,
  isStripeConfigured,
  parseStripeWebhookEvent,
  verifyStripeSignature,
} from "../lib/stripe.js";
import { sendSms } from "../lib/sms.js";
import { generateRedeemCode } from "../lib/tokens.js";
import { ensureImageForOrder } from "../lib/imagePreview.js";
import type { ImageStyle, ImageVariant } from "../lib/gemini.js";
import { inMemoryOrders } from "./orders.js";
import { logError, logEvent, logWarn } from "../lib/logger.js";
import { notifyPaymentReceived } from "../lib/paymentNotify.js";
import { serverCapture } from "../lib/posthog.js";
import { isCharitySlug } from "../lib/charity.js";

const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL ?? "http://localhost:5173";
const SERVER_BASE_URL = process.env.SERVER_BASE_URL ?? "http://localhost:8787";
const VIPPS_WEBHOOK_SECRET = process.env.VIPPS_WEBHOOK_SECRET;
const VIPPS_FORCE_MOCK = process.env.VIPPS_FORCE_MOCK === "1";
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET;

export const payRoute = new Hono();

type OrderRow = {
  id: string;
  token: string;
  amountOre: number;
  recipientPhone: string;
  recipientName: string;
  senderName: string | null;
  variant: string;
  relation: string;
  keywords: string[];
  intent: string | null;
  status: string;
  stripePaymentIntentId: string | null;
  redeemCode: string | null;
  charityOrg: string;
  charityAmountOre: number;
  senderPhone: string | null;
  notifyOnOpen: boolean;
  openNotifiedAt: Date | null;
};

async function loadOrder(id: string): Promise<OrderRow | null> {
  if (hasDb && db) {
    const [row] = await db
      .select({
        id: schema.orders.id,
        token: schema.orders.token,
        amountOre: schema.orders.amountOre,
        recipientPhone: schema.orders.recipientPhone,
        recipientName: schema.orders.recipientName,
        senderName: schema.orders.senderName,
        status: schema.orders.status,
        variant: schema.orders.variant,
        relation: schema.orders.relation,
        keywords: schema.orders.keywords,
        intent: schema.orders.intent,
        stripePaymentIntentId: schema.orders.stripePaymentIntentId,
        redeemCode: schema.orders.redeemCode,
        charityOrg: schema.orders.charityOrg,
        charityAmountOre: schema.orders.charityAmountOre,
        senderPhone: schema.orders.senderPhone,
        notifyOnOpen: schema.orders.notifyOnOpen,
        openNotifiedAt: schema.orders.openNotifiedAt,
      })
      .from(schema.orders)
      .where(eq(schema.orders.id, id))
      .limit(1);
    return row ?? null;
  }
  const mem = inMemoryOrders.get(id);
  if (!mem) return null;
  return {
    id: mem.id,
    token: mem.token,
    amountOre: mem.amountOre,
    recipientPhone: mem.recipientPhone,
    recipientName: mem.recipientName ?? "",
    senderName: mem.senderName ?? null,
    status: mem.status,
    variant: mem.variant ?? "takk",
    relation: mem.relation ?? "",
    keywords: mem.keywords ?? [],
    intent: mem.intent ?? null,
    stripePaymentIntentId: null,
    redeemCode: mem.redeemCode ?? null,
    charityOrg: mem.charityOrg ?? "rode_kors",
    charityAmountOre: mem.charityAmountOre ?? 200,
    senderPhone: mem.senderPhone ?? null,
    notifyOnOpen: mem.notifyOnOpen !== false,
    openNotifiedAt: mem.openNotifiedAt ?? null,
  };
}

async function ensureRedeemCodeOnOrder(order: OrderRow): Promise<string> {
  if (order.redeemCode) return order.redeemCode;
  if (!hasDb || !db) {
    const mem = inMemoryOrders.get(order.id);
    const code = mem?.redeemCode ?? generateRedeemCode(order.recipientName);
    if (mem) mem.redeemCode = code;
    return code;
  }
  for (let attempt = 0; attempt < 40; attempt++) {
    const code = generateRedeemCode(order.recipientName, attempt > 28 ? 4 : 3);
    const [clash] = await db
      .select({ id: schema.orders.id })
      .from(schema.orders)
      .where(eq(schema.orders.redeemCode, code))
      .limit(1);
    if (clash) continue;
    await db.update(schema.orders).set({ redeemCode: code }).where(eq(schema.orders.id, order.id));
    return code;
  }
  logError("redeem_ensure_failed", { orderId: order.id });
  return generateRedeemCode(order.recipientName, 5);
}

async function loadGreetingStyle(orderId: string): Promise<ImageStyle> {
  if (hasDb && db) {
    const [row] = await db
      .select({ style: schema.greetings.style })
      .from(schema.greetings)
      .where(eq(schema.greetings.orderId, orderId))
      .limit(1);
    return (row?.style as ImageStyle) ?? "warm";
  }
  const mem = inMemoryOrders.get(orderId);
  return (mem?.greeting.style as ImageStyle) ?? "warm";
}

async function updateOrderStatus(
  id: string,
  patch: { status?: string; paidAt?: Date; deliveredAt?: Date; vippsReference?: string; stripePaymentIntentId?: string },
): Promise<void> {
  if (hasDb && db) {
    const set: Record<string, unknown> = {};
    if (patch.status) set.status = patch.status;
    if (patch.paidAt) set.paidAt = patch.paidAt;
    if (patch.deliveredAt) set.deliveredAt = patch.deliveredAt;
    if (patch.vippsReference) set.vippsReference = patch.vippsReference;
    if (patch.stripePaymentIntentId) set.stripePaymentIntentId = patch.stripePaymentIntentId;
    if (Object.keys(set).length === 0) return;
    await db.update(schema.orders).set(set).where(eq(schema.orders.id, id));
  } else {
    const mem = inMemoryOrders.get(id);
    if (mem && patch.status) mem.status = patch.status;
  }
}

async function persistRecipientPhoneAndConsent(
  orderId: string,
  body: {
    recipient_phone?: string;
    consent?: boolean;
    sender_phone?: string;
    notify_on_open?: boolean;
  },
): Promise<{ ok: true } | { ok: false; response: Response }> {
  if (!body.consent) {
    return {
      ok: false,
      response: new Response(
        JSON.stringify({
          error: "consent_required",
          message: "Du må bekrefte at mottakeren er OK med å få en SMS fra deg før vi kan sende.",
        }),
        { status: 400, headers: { "content-type": "application/json" } },
      ),
    };
  }

  const notifyOnOpen = body.notify_on_open !== false;
  const { normalizeNoPhone } = await import("../lib/tokens.js");
  let senderNormalized: string | null = null;
  if (notifyOnOpen) {
    if (!body.sender_phone?.trim()) {
      return {
        ok: false,
        response: new Response(
          JSON.stringify({
            error: "sender_phone_required",
            message:
              "Vi trenger ditt mobilnummer for å varsle deg når mottakeren åpner kortet. Slå av varselet under hvis du ikke vil dele nummeret.",
          }),
          { status: 400, headers: { "content-type": "application/json" } },
        ),
      };
    }
    const s = normalizeNoPhone(body.sender_phone);
    if (!s) {
      return {
        ok: false,
        response: new Response(
          JSON.stringify({
            error: "invalid_sender_phone",
            message: "Ugyldig avsender-telefon. Bruk norsk 8-sifret mobilnummer.",
          }),
          { status: 400, headers: { "content-type": "application/json" } },
        ),
      };
    }
    senderNormalized = s;
  }

  const consentAcceptedAt = new Date();
  if (body.recipient_phone) {
    const normalized = normalizeNoPhone(body.recipient_phone);
    if (!normalized) {
      return {
        ok: false,
        response: new Response(
          JSON.stringify({
            error: "invalid_phone",
            message: "Ugyldig mobilnummer. Skriv et norsk 8-sifret nummer.",
          }),
          { status: 400, headers: { "content-type": "application/json" } },
        ),
      };
    }
    if (hasDb && db) {
      await db
        .update(schema.orders)
        .set({
          recipientPhone: normalized,
          consentAcceptedAt,
          senderPhone: notifyOnOpen ? senderNormalized : null,
          notifyOnOpen,
        })
        .where(eq(schema.orders.id, orderId));
    } else {
      const mem = inMemoryOrders.get(orderId);
      if (mem) {
        mem.recipientPhone = normalized;
        mem.consentAcceptedAt = consentAcceptedAt;
        mem.senderPhone = notifyOnOpen ? senderNormalized : null;
        mem.notifyOnOpen = notifyOnOpen;
      }
    }
  } else if (hasDb && db) {
    await db
      .update(schema.orders)
      .set({
        consentAcceptedAt,
        senderPhone: notifyOnOpen ? senderNormalized : null,
        notifyOnOpen,
      })
      .where(eq(schema.orders.id, orderId));
  } else {
    const mem = inMemoryOrders.get(orderId);
    if (mem) {
      mem.consentAcceptedAt = consentAcceptedAt;
      mem.senderPhone = notifyOnOpen ? senderNormalized : null;
      mem.notifyOnOpen = notifyOnOpen;
    }
  }

  logEvent("consent_accepted", { orderId, at: consentAcceptedAt.toISOString() });
  return { ok: true };
}

async function applyCharityChoice(
  orderId: string,
  charityOrg: string | undefined,
  extraDonationOre: number,
): Promise<void> {
  const slug = charityOrg && isCharitySlug(charityOrg) ? charityOrg : null;
  if (!slug && extraDonationOre === 0) return;
  if (hasDb && db) {
    const set: Record<string, unknown> = {};
    if (slug) set.charityOrg = slug;
    if (extraDonationOre > 0) {
      const [cur] = await db
        .select({ charityAmountOre: schema.orders.charityAmountOre, amountOre: schema.orders.amountOre })
        .from(schema.orders)
        .where(eq(schema.orders.id, orderId))
        .limit(1);
      if (cur) {
        set.charityAmountOre = cur.charityAmountOre + extraDonationOre;
        set.amountOre = cur.amountOre + extraDonationOre;
      }
    }
    if (Object.keys(set).length > 0) {
      await db.update(schema.orders).set(set).where(eq(schema.orders.id, orderId));
    }
  } else {
    const mem = inMemoryOrders.get(orderId);
    if (mem) {
      if (slug) mem.charityOrg = slug;
      if (extraDonationOre > 0) {
        mem.charityAmountOre = (mem.charityAmountOre ?? 0) + extraDonationOre;
        mem.amountOre = (mem.amountOre ?? 3900) + extraDonationOre;
      }
    }
  }
}

export async function completeOrder(orderId: string): Promise<{ delivered: boolean; alreadyDelivered: boolean }> {
  const order = await loadOrder(orderId);
  if (!order) return { delivered: false, alreadyDelivered: false };
  if (order.status === "delivered") return { delivered: true, alreadyDelivered: true };

  await updateOrderStatus(orderId, { status: "paid", paidAt: new Date() });

  notifyPaymentReceived({
    orderId: order.id,
    amountOre: order.amountOre,
    charityAmountOre: order.charityAmountOre,
    recipientFirstName: order.recipientName?.trim().split(/\s+/)[0] ?? "",
    variant: order.variant,
  });

  // Image is normally already generated in preview step — wait briefly if not.
  const style = await loadGreetingStyle(orderId);
  await ensureImageForOrder(
    {
      orderId: order.id,
      token: order.token,
      variant: order.variant as ImageVariant,
      style,
      recipientFirstName: order.recipientName.split(" ")[0] ?? order.recipientName,
      relation: order.relation,
      keywords: order.keywords,
      intent: order.intent?.trim() || undefined,
    },
    8_000,
  );

  const baseHost = PUBLIC_BASE_URL.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const recipientFirstName =
    order.recipientName?.trim().split(/\s+/)[0]?.trim() || null;
  const redeemCode = await ensureRedeemCodeOnOrder(order);
  const hookLine = recipientFirstName
    ? `${recipientFirstName}, noen har bloopet deg 💌`
    : `Du har blitt blooped 💌`;
  const smsText = `${hookLine}\n\nNoen tenkte på deg i dag.\nSe hvem det er:\n\nÅpne ekortet på ${baseHost}\nKode: ${redeemCode}\n\nPersonen støttet samtidig Røde Kors ❤️\n\nBloopy 🐻\n🌷 Tuli Technologies AS · Org.nr 937 343 922`;
  const serverDistinctId = `order_${order.id}`;
  try {
    await sendSms({ to: order.recipientPhone, text: smsText });
    await updateOrderStatus(orderId, { status: "delivered", deliveredAt: new Date() });
    logEvent("order_delivered", { orderId: order.id, token: order.token });
    serverCapture(serverDistinctId, "payment_completed", {
      order_id: order.id,
      variant: order.variant,
      amount_ore: order.amountOre,
      revenue_nok: order.amountOre / 100,
      charity_org: order.charityOrg,
      charity_amount_ore: order.charityAmountOre,
      payment_method: order.stripePaymentIntentId ? "stripe" : "vipps",
    });
    return { delivered: true, alreadyDelivered: false };
  } catch (err) {
    logError("sms_send_failed", { orderId: order.id, error: String(err) });
    serverCapture(serverDistinctId, "sms_delivery_failed", {
      order_id: order.id,
      error: String(err),
    });
    return { delivered: false, alreadyDelivered: false };
  }
}

payRoute.post("/vipps/:orderId", async (c) => {
  const { orderId } = c.req.param();
  const order = await loadOrder(orderId);
  if (!order) return c.json({ error: "not_found" }, 404);
  if (order.status === "paid" || order.status === "delivered") {
    return c.json({ error: "already_paid" }, 409);
  }

  let body: {
    recipient_phone?: string;
    consent?: boolean;
    sender_phone?: string;
    notify_on_open?: boolean;
    charity_org?: string;
    extra_donation_ore?: number;
  } = {};
  try { body = await c.req.json(); } catch { /* no body is fine */ }
  const persisted = await persistRecipientPhoneAndConsent(orderId, body);
  if (!persisted.ok) return persisted.response;

  const extraDonationOre = Math.max(0, Math.round(Number(body.extra_donation_ore ?? 0)));
  await applyCharityChoice(orderId, body.charity_org, extraDonationOre);
  const freshOrder = await loadOrder(orderId);
  if (!freshOrder) return c.json({ error: "not_found" }, 404);

  const returnUrl = `${SERVER_BASE_URL}/api/pay/vipps/return?reference=${freshOrder.id}`;

  if (!isVippsConfigured || VIPPS_FORCE_MOCK) {
    const mockRedirect = `${SERVER_BASE_URL}/api/pay/vipps/mock-return?reference=${freshOrder.id}`;
    await updateOrderStatus(freshOrder.id, { status: "payment_started", vippsReference: freshOrder.id });
    logEvent("payment_mock_started", {
      orderId: freshOrder.id,
      reason: !isVippsConfigured ? "vipps_not_configured" : "vipps_force_mock",
    });
    return c.json({ redirect_url: mockRedirect, mock: true });
  }

  try {
    const payment = await createPayment({
      reference: freshOrder.id,
      amount_ore: freshOrder.amountOre,
      returnUrl,
      description: "Bloopy digitalt ekort",
    });
    await updateOrderStatus(freshOrder.id, { status: "payment_started", vippsReference: payment.reference });
    logEvent("payment_started", { orderId: freshOrder.id, reference: payment.reference });
    serverCapture(`order_${freshOrder.id}`, "payment_started", {
      order_id: freshOrder.id,
      payment_method: "vipps",
      amount_ore: freshOrder.amountOre,
      variant: freshOrder.variant,
      charity_org: freshOrder.charityOrg,
      extra_donation_ore: extraDonationOre,
    });
    return c.json({ redirect_url: payment.redirectUrl });
  } catch (err) {
    logError("payment_start_failed", { orderId: order.id, error: String(err) });
    return c.json(
      {
        error: "payment_unavailable",
        message:
          "Vipps er midlertidig utilgjengelig i dette miljøet. Sett VIPPS_FORCE_MOCK=1 for test, eller sjekk Vipps-credentials.",
      },
      503,
    );
  }
});

payRoute.get("/vipps/return", async (c) => {
  const ref = c.req.query("reference");
  if (!ref) return c.redirect(`${PUBLIC_BASE_URL}/`);

  let state: string | null = null;
  try {
    const status = await getPayment(ref);
    state = status.state;
    if (status.state === "AUTHORIZED") {
      const order = await loadOrder(ref);
      await capturePayment(ref, order?.amountOre ?? 1900);
      await completeOrder(ref);
    }
  } catch (err) {
    logError("vipps_return_error", { reference: ref, error: String(err) });
  }

  if (state === "ABORTED" || state === "EXPIRED" || state === "TERMINATED") {
    return c.redirect(`${PUBLIC_BASE_URL}/send/betal/${ref}?payment=${state.toLowerCase()}`);
  }
  return c.redirect(`${PUBLIC_BASE_URL}/suksess?order=${ref}`);
});

payRoute.post("/stripe/:orderId", async (c) => {
  const { orderId } = c.req.param();
  const order = await loadOrder(orderId);
  if (!order) return c.json({ error: "not_found" }, 404);
  if (order.status === "paid" || order.status === "delivered") {
    return c.json({ error: "already_paid" }, 409);
  }

  let body: {
    recipient_phone?: string;
    consent?: boolean;
    sender_phone?: string;
    notify_on_open?: boolean;
    charity_org?: string;
    extra_donation_ore?: number;
  } = {};
  try { body = await c.req.json(); } catch { /* no body is fine */ }
  const persisted = await persistRecipientPhoneAndConsent(orderId, body);
  if (!persisted.ok) return persisted.response;

  const extraDonationOre = Math.max(0, Math.round(Number(body.extra_donation_ore ?? 0)));
  await applyCharityChoice(orderId, body.charity_org, extraDonationOre);
  const freshOrder = await loadOrder(orderId);
  if (!freshOrder) return c.json({ error: "not_found" }, 404);

  if (!isStripeConfigured) {
    const mockRedirect = `${SERVER_BASE_URL}/api/pay/stripe/mock-return?orderId=${freshOrder.id}`;
    await updateOrderStatus(freshOrder.id, { status: "payment_started" });
    logEvent("payment_mock_started", { orderId: freshOrder.id, reason: "stripe_not_configured" });
    return c.json({ redirect_url: mockRedirect, mock: true });
  }

  try {
    const payment = await createStripePaymentIntent({
      reference: freshOrder.id,
      amount_ore: freshOrder.amountOre,
      description: "Bloopy digitalt ekort",
    });
    await updateOrderStatus(freshOrder.id, {
      status: "payment_started",
      stripePaymentIntentId: payment.id,
    });
    logEvent("stripe_payment_started", { orderId: freshOrder.id, paymentIntentId: payment.id });
    serverCapture(`order_${freshOrder.id}`, "payment_started", {
      order_id: freshOrder.id,
      payment_method: "stripe",
      amount_ore: freshOrder.amountOre,
      variant: freshOrder.variant,
      charity_org: freshOrder.charityOrg,
      extra_donation_ore: extraDonationOre,
    });
    return c.json({
      client_secret: payment.clientSecret,
      payment_intent_id: payment.id,
      status: payment.status,
    });
  } catch (err) {
    logError("stripe_payment_start_failed", { orderId: order.id, error: String(err) });
    return c.json(
      {
        error: "payment_unavailable",
        message: "Stripe er midlertidig utilgjengelig. Sjekk STRIPE_SECRET_KEY og webhook-oppsett.",
      },
      503,
    );
  }
});

payRoute.post("/stripe/confirm/:orderId", async (c) => {
  const { orderId } = c.req.param();
  const order = await loadOrder(orderId);
  if (!order) return c.json({ error: "not_found" }, 404);
  if (order.status === "delivered") return c.json({ status: "succeeded", already: true });

  let body: { payment_intent_id?: string } = {};
  try { body = await c.req.json(); } catch { /* no body */ }
  const paymentIntentId = body.payment_intent_id ?? order.stripePaymentIntentId ?? undefined;
  if (!paymentIntentId) {
    return c.json({ error: "missing_payment_intent", message: "Manglende payment_intent_id." }, 400);
  }

  try {
    const paymentIntent = await getStripePaymentIntent(paymentIntentId);
    await updateOrderStatus(orderId, { stripePaymentIntentId: paymentIntent.id });
    if (paymentIntent.status === "succeeded") {
      await completeOrder(orderId);
      return c.json({ status: "succeeded" });
    }
    return c.json({ status: paymentIntent.status });
  } catch (err) {
    logError("stripe_payment_confirm_failed", { orderId, error: String(err) });
    return c.json({ error: "confirm_failed" }, 500);
  }
});

payRoute.get("/stripe/return", async (c) => {
  const paymentIntentId = c.req.query("payment_intent");
  const orderIdFromQuery = c.req.query("orderId");
  if (!paymentIntentId && !orderIdFromQuery) return c.redirect(`${PUBLIC_BASE_URL}/`);

  try {
    if (paymentIntentId) {
      const paymentIntent = await getStripePaymentIntent(paymentIntentId);
      const orderId = paymentIntent.metadata.order_id ?? orderIdFromQuery ?? "";
      if (orderId && paymentIntent.status === "succeeded") {
        await updateOrderStatus(orderId, { stripePaymentIntentId: paymentIntent.id });
        await completeOrder(orderId);
        return c.redirect(`${PUBLIC_BASE_URL}/suksess?order=${orderId}`);
      }
      if (orderId) {
        return c.redirect(`${PUBLIC_BASE_URL}/send/betal/${orderId}?payment=${paymentIntent.status}`);
      }
    }
    if (orderIdFromQuery) {
      return c.redirect(`${PUBLIC_BASE_URL}/send/betal/${orderIdFromQuery}?payment=processing`);
    }
  } catch (err) {
    logError("stripe_return_error", { paymentIntentId, orderId: orderIdFromQuery, error: String(err) });
  }
  return c.redirect(`${PUBLIC_BASE_URL}/`);
});

/**
 * Vipps webhook (server-to-server). Idempotent — completeOrder skips if already delivered.
 * Verifies HMAC signature against VIPPS_WEBHOOK_SECRET when configured.
 * Configure in Vipps portal: POST {SERVER_BASE_URL}/api/pay/vipps/webhook
 */
export function verifyVippsSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  if (!signatureHeader) return false;
  const h = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("base64");
  try {
    const expected = Buffer.from(h);
    const got = Buffer.from(signatureHeader);
    if (expected.length !== got.length) return false;
    return crypto.timingSafeEqual(expected, got);
  } catch {
    return false;
  }
}

payRoute.post("/vipps/webhook", async (c) => {
  const rawBody = await c.req.text();
  const signature = c.req.header("x-vipps-signature") ?? c.req.header("x-ms-signature") ?? undefined;

  if (VIPPS_WEBHOOK_SECRET) {
    if (!verifyVippsSignature(rawBody, signature, VIPPS_WEBHOOK_SECRET)) {
      logWarn("vipps_webhook_invalid_signature", { signaturePresent: Boolean(signature) });
      return c.json({ error: "invalid_signature" }, 401);
    }
  }

  let body: { reference?: string; eventName?: string; success?: boolean } = {};
  try { body = rawBody ? JSON.parse(rawBody) : {}; } catch { /* heartbeat */ }

  const ref = body.reference;
  if (!ref) return c.json({ ok: true });

  try {
    const status = await getPayment(ref);
    if (status.state === "AUTHORIZED") {
      const order = await loadOrder(ref);
      if (!order) return c.json({ ok: true });
      if (order.status === "delivered") return c.json({ ok: true, already: true });
      await capturePayment(ref, order.amountOre);
      const result = await completeOrder(ref);
      logEvent("vipps_webhook_processed", { reference: ref, delivered: result.delivered, alreadyDelivered: result.alreadyDelivered });
      serverCapture(`order_${ref}`, "vipps_webhook_received", { reference: ref, delivered: result.delivered });
    }
  } catch (err) {
    logError("vipps_webhook_error", { reference: ref, error: String(err) });
    return c.json({ ok: false, error: "processing_failed" }, 500);
  }
  return c.json({ ok: true });
});

payRoute.post("/stripe/webhook", async (c) => {
  const rawBody = await c.req.text();
  const signature = c.req.header("stripe-signature") ?? undefined;

  let event: any = null;

  if (STRIPE_WEBHOOK_SECRET) {
    if (!verifyStripeSignature(rawBody, signature, STRIPE_WEBHOOK_SECRET)) {
      logWarn("stripe_webhook_invalid_signature", { signaturePresent: Boolean(signature) });
      return c.json({ error: "invalid_signature" }, 401);
    }
    try {
      event = parseStripeWebhookEvent(rawBody, signature, STRIPE_WEBHOOK_SECRET);
    } catch (err) {
      logError("stripe_webhook_parse_failed", { error: String(err) });
      return c.json({ ok: false, error: "invalid_event" }, 400);
    }
  } else {
    try {
      event = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      return c.json({ ok: true });
    }
  }

  if (!event) return c.json({ ok: true });
  if (event.type !== "payment_intent.succeeded") return c.json({ ok: true });

  const paymentIntentId = event?.data?.object?.id as string | undefined;
  const orderId = event?.data?.object?.metadata?.order_id as string | undefined;
  if (!orderId) return c.json({ ok: true });

  try {
    if (paymentIntentId) {
      await updateOrderStatus(orderId, { stripePaymentIntentId: paymentIntentId });
    }
    const result = await completeOrder(orderId);
    logEvent("stripe_webhook_processed", {
      orderId,
      paymentIntentId,
      delivered: result.delivered,
      alreadyDelivered: result.alreadyDelivered,
    });
    serverCapture(`order_${orderId}`, "stripe_webhook_received", {
      order_id: orderId,
      payment_intent_id: paymentIntentId,
      delivered: result.delivered,
    });
    return c.json({ ok: true });
  } catch (err) {
    logError("stripe_webhook_error", { orderId, paymentIntentId, error: String(err) });
    return c.json({ ok: false, error: "processing_failed" }, 500);
  }
});

payRoute.get("/stripe/mock-return", async (c) => {
  const orderId = c.req.query("orderId");
  if (!orderId) return c.redirect(`${PUBLIC_BASE_URL}/`);
  await completeOrder(orderId);
  const order = await loadOrder(orderId);
  const token = order?.token ?? "";
  return c.redirect(`${PUBLIC_BASE_URL}/suksess?order=${orderId}&token=${token}&dev=1`);
});

payRoute.get("/vipps/mock-return", async (c) => {
  const ref = c.req.query("reference");
  if (!ref) return c.redirect(`${PUBLIC_BASE_URL}/`);
  await completeOrder(ref);
  const order = await loadOrder(ref);
  const token = order?.token ?? "";
  return c.redirect(`${PUBLIC_BASE_URL}/suksess?order=${ref}&token=${token}&dev=1`);
});
