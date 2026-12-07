import { describe, it, expect } from "vitest";
import { cacheKey } from "../imagePreview.js";

describe("cacheKey (content-addressable hash)", () => {
  it("returns a stable hash for the same inputs", () => {
    const a = cacheKey("takk", "warm", ["kaffe", "mandag", "smil"]);
    const b = cacheKey("takk", "warm", ["kaffe", "mandag", "smil"]);
    expect(a).toBe(b);
    expect(a).toMatch(/^[a-f0-9]{16}$/);
  });

  it("is order-insensitive for keywords", () => {
    const a = cacheKey("takk", "warm", ["kaffe", "mandag", "smil"]);
    const b = cacheKey("takk", "warm", ["smil", "kaffe", "mandag"]);
    expect(a).toBe(b);
  });

  it("is case-insensitive and trims whitespace", () => {
    const a = cacheKey("takk", "warm", ["Kaffe", "MANDAG", " smil "]);
    const b = cacheKey("takk", "warm", ["kaffe", "mandag", "smil"]);
    expect(a).toBe(b);
  });

  it("changes when variant changes", () => {
    const a = cacheKey("takk", "warm", ["a", "b", "c"]);
    const b = cacheKey("romantic", "warm", ["a", "b", "c"]);
    expect(a).not.toBe(b);
  });

  it("changes when style changes", () => {
    const a = cacheKey("takk", "warm", ["a", "b", "c"]);
    const b = cacheKey("takk", "modern", ["a", "b", "c"]);
    expect(a).not.toBe(b);
  });
});
