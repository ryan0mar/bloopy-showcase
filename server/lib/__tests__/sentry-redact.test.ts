import { describe, it, expect } from "vitest";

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

describe("PII redaction (Sentry beforeSend helper)", () => {
  it("masks phone fields regardless of casing", () => {
    const r = redact({ recipient_phone: "+4795512345", recipientPhone: "+4795512346", phone: "95512347", to: "95512348" }) as Record<string, string>;
    expect(r.recipient_phone).toBe("[redacted]");
    expect(r.recipientPhone).toBe("[redacted]");
    expect(r.phone).toBe("[redacted]");
    expect(r.to).toBe("[redacted]");
  });

  it("partially obscures tokens", () => {
    const r = redact({ token: "abcdef123456" }) as Record<string, string>;
    expect(r.token).toBe("ab…56");
  });

  it("redacts PII patterns inside strings", () => {
    const r = redact("Call 95512345 immediately") as string;
    expect(r).not.toContain("95512345");
    expect(r).toContain("***********");
  });

  it("walks nested structures", () => {
    const r = redact({ order: { recipient_phone: "+4798765432", extra: ["95512345", { phone: "95512346" }] } }) as Record<string, unknown>;
    const order = r.order as Record<string, unknown>;
    expect(order.recipient_phone).toBe("[redacted]");
    const extra = order.extra as unknown[];
    expect(extra[0]).not.toContain("95512345");
    expect((extra[1] as Record<string, string>).phone).toBe("[redacted]");
  });
});
