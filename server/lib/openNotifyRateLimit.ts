/** Enkel per-telefon døgn-grense for åpnings-varsler (anti-missbruk). */

const WINDOW_MS = 86_400_000;
const MAX_PER_WINDOW = 5;
const buckets = new Map<string, { count: number; resetAt: number }>();

export function takeOpenNotifySlot(e164Phone: string): boolean {
  const key = e164Phone.trim();
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (b.count >= MAX_PER_WINDOW) return false;
  b.count += 1;
  return true;
}
