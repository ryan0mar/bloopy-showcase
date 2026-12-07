import { describe, it, expect } from "vitest";
import Stripe from "stripe";
import { verifyStripeSignature } from "../../lib/stripe.js";

describe("verifyStripeSignature", () => {
  const body = JSON.stringify({ id: "evt_123", type: "payment_intent.succeeded", data: { object: { id: "pi_123" } } });
  const secret = "whsec_test_secret";

  function sign(payload: string): string {
    return Stripe.webhooks.generateTestHeaderString({ payload, secret });
  }

  it("accepts a valid stripe signature", () => {
    const header = sign(body);
    expect(verifyStripeSignature(body, header, secret)).toBe(true);
  });

  it("rejects missing header", () => {
    expect(verifyStripeSignature(body, undefined, secret)).toBe(false);
  });

  it("rejects wrong secret", () => {
    const header = sign(body);
    expect(verifyStripeSignature(body, header, "whsec_wrong")).toBe(false);
  });

  it("rejects tampered payload", () => {
    const header = sign(body);
    const tampered = body.replace("pi_123", "pi_999");
    expect(verifyStripeSignature(tampered, header, secret)).toBe(false);
  });
});
