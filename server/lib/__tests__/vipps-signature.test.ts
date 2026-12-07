import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { verifyVippsSignature } from "../../routes/pay.js";

function sign(body: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(body, "utf8").digest("base64");
}

describe("verifyVippsSignature", () => {
  const secret = "s3cret-test-key";
  const body = JSON.stringify({ reference: "abc-123", eventName: "AUTHORIZED" });

  it("accepts a valid HMAC-SHA256 base64 signature", () => {
    const sig = sign(body, secret);
    expect(verifyVippsSignature(body, sig, secret)).toBe(true);
  });

  it("rejects a signature signed with a different secret", () => {
    const sig = sign(body, "wrong-secret");
    expect(verifyVippsSignature(body, sig, secret)).toBe(false);
  });

  it("rejects when signature header is missing", () => {
    expect(verifyVippsSignature(body, undefined, secret)).toBe(false);
  });

  it("rejects when body has been tampered with", () => {
    const sig = sign(body, secret);
    const tampered = body.replace("abc-123", "abc-999");
    expect(verifyVippsSignature(tampered, sig, secret)).toBe(false);
  });

  it("rejects malformed signature strings", () => {
    expect(verifyVippsSignature(body, "not-base64!!", secret)).toBe(false);
    expect(verifyVippsSignature(body, "", secret)).toBe(false);
  });

  it("is length-stable (timing-safe path)", () => {
    const sig = sign(body, secret);
    const truncated = sig.slice(0, sig.length - 2);
    expect(verifyVippsSignature(body, truncated, secret)).toBe(false);
  });
});
