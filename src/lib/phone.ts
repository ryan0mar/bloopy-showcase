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

export function formatNoPhoneDisplay(e164: string): string {
  const rest = e164.replace(/^\+47/, "");
  if (rest.length !== 8) return e164;
  return `+47 ${rest.slice(0, 3)} ${rest.slice(3, 5)} ${rest.slice(5)}`;
}
