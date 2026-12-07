/**
 * Strukturerte JSON-logger. Én linje per event → trivialt å shippe til Datadog/Axiom senere.
 * PII-redaksjon: mobilnumre og tokens maskeres automatisk.
 */

type LogLevel = "info" | "warn" | "error";

type LogFields = Record<string, unknown>;

const PII_KEYS = new Set([
  "recipient_phone",
  "recipientPhone",
  "phone",
  "to",
]);

const TOKEN_KEYS = new Set(["token"]);

function maskPhone(v: unknown): string {
  const s = typeof v === "string" ? v : String(v ?? "");
  if (!s) return "";
  const digits = s.replace(/\D/g, "");
  if (digits.length < 4) return "***";
  return `${digits.slice(0, 2)}***${digits.slice(-2)}`;
}

function maskToken(v: unknown): string {
  const s = typeof v === "string" ? v : String(v ?? "");
  if (s.length <= 4) return "****";
  return `${s.slice(0, 2)}…${s.slice(-2)}`;
}

function redact(obj: LogFields): LogFields {
  const out: LogFields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (PII_KEYS.has(k)) out[k] = maskPhone(v);
    else if (TOKEN_KEYS.has(k)) out[k] = maskToken(v);
    else if (v instanceof Error) out[k] = { name: v.name, message: v.message };
    else out[k] = v;
  }
  return out;
}

function write(level: LogLevel, event: string, fields?: LogFields): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(fields ? redact(fields) : {}),
  };
  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export function logEvent(event: string, fields?: LogFields): void {
  write("info", event, fields);
}

export function logWarn(event: string, fields?: LogFields): void {
  write("warn", event, fields);
}

export function logError(event: string, fields?: LogFields): void {
  write("error", event, fields);
}
