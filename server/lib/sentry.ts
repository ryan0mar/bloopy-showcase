import * as Sentry from "@sentry/node";

const DSN = process.env.SENTRY_DSN;

const PII_PATTERN = /(\+?4[5-9]\d{7})|([2-9]\d{7})/g;

function redact(value: unknown): unknown {
  if (typeof value === "string") return value.replace(PII_PATTERN, "***********");
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === "recipient_phone" || k === "recipientPhone" || k === "phone" || k === "to") {
        out[k] = "[redacted]";
      } else if (k === "token") {
        const s = String(v ?? "");
        out[k] = s.length > 4 ? `${s.slice(0, 2)}…${s.slice(-2)}` : "[redacted]";
      } else {
        out[k] = redact(v);
      }
    }
    return out;
  }
  return value;
}

export function initServerSentry(): void {
  if (!DSN) return;
  Sentry.init({
    dsn: DSN,
    environment: process.env.NODE_ENV ?? "development",
    tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,
    beforeSend(event) {
      if (event.request?.data) event.request.data = redact(event.request.data);
      if (event.extra) event.extra = redact(event.extra) as Record<string, unknown>;
      if (event.user) {
        delete event.user.ip_address;
        delete event.user.email;
      }
      return event;
    },
  });
}

export const sentryEnabled = Boolean(DSN);
export { Sentry };
