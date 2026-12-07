import { randomBytes } from "node:crypto";

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

/** Uten visuelt forvirrende tegn (0/O, 1/I/L). */
const REDEEM_SUFFIX_ALPHABET = "BCDFGHJKMNPQRTVWXYZ23456789";

export function generateToken(len = 10): string {
  const bytes = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

/**
 * Første ord av mottakers navn, ASCII, store bokstaver, maks 8 tegn, min 3 (padd med X).
 * Brukes som prefiks i innløsningskode f.eks. MARIA-K9X.
 */
export function normalizeNameForCode(raw: string): string {
  const first = raw.trim().split(/\s+/)[0] ?? "";
  let s = first
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/æ/gi, "A")
    .replace(/ø/gi, "O")
    .replace(/å/gi, "A")
    .replace(/ä/gi, "A")
    .replace(/ö/gi, "O")
    .replace(/ü/gi, "U")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase();
  if (s.length === 0) s = "XXX";
  if (s.length > 8) s = s.slice(0, 8);
  while (s.length < 3) s += "X";
  return s;
}

function randomSuffix(len: number): string {
  const bytes = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += REDEEM_SUFFIX_ALPHABET[bytes[i] % REDEEM_SUFFIX_ALPHABET.length];
  return out;
}

export function generateRedeemCode(recipientName: string, suffixLen = 3): string {
  return `${normalizeNameForCode(recipientName)}-${randomSuffix(suffixLen)}`;
}

export function normalizeNoPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  let rest = digits;
  if (rest.startsWith("+47")) rest = rest.slice(3);
  else if (rest.startsWith("0047")) rest = rest.slice(4);
  else if (rest.startsWith("+")) return null;
  if (rest.length !== 8) return null;
  if (!/^[49]/.test(rest)) return null;
  return `+47${rest}`;
}
