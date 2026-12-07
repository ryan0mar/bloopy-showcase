import { logWarn } from "./logger.js";

type PaymentNotifyContext = {
  orderId: string;
  amountOre: number;
  charityAmountOre: number;
  recipientFirstName: string;
  variant: string;
};

/**
 * Valgfri varsling når betaling er bekreftet (før SMS).
 * Sett PAYMENT_NOTIFY_WEBHOOK_URL til Slack Incoming Webhook eller Discord webhook-URL.
 */
export function notifyPaymentReceived(ctx: PaymentNotifyContext): void {
  const url = process.env.PAYMENT_NOTIFY_WEBHOOK_URL?.trim();
  if (!url) return;

  const amountKr = (ctx.amountOre / 100).toFixed(0);
  const charityKr = (ctx.charityAmountOre / 100).toFixed(0);
  const text = [
    "💳 Ny Bloopy-betaling",
    `Ordre: ${ctx.orderId}`,
    `Beløp: ${amountKr} kr · ${charityKr} kr til Røde Kors`,
    `Mottaker: ${ctx.recipientFirstName || "(ukjent)"} · ${ctx.variant}`,
  ].join("\n");

  const body = buildWebhookBody(url, text, ctx);

  void fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch((err) => {
    logWarn("payment_notify_webhook_failed", { orderId: ctx.orderId, error: String(err) });
  });
}

function buildWebhookBody(url: string, text: string, ctx: PaymentNotifyContext): Record<string, unknown> {
  if (/discord(app)?\.com\/api\/webhooks/i.test(url)) {
    return { content: text };
  }
  if (url.includes("hooks.slack.com")) {
    return { text };
  }
  return {
    text,
    bloopy: {
      event: "payment_completed",
      order_id: ctx.orderId,
      amount_ore: ctx.amountOre,
      charity_amount_ore: ctx.charityAmountOre,
      variant: ctx.variant,
      recipient_first_name: ctx.recipientFirstName,
    },
  };
}
