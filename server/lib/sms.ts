// SMS-utsending via 46elks (https://46elks.com).
// API-dok: https://api.46elks.com  — POST /a1/sms, form-encoded body, Basic Auth.
// `to` må være E.164 (normalizeNoPhone returnerer +47XXXXXXXX).
// `from` kan enten være et E.164-nummer ELLER en alfanumerisk sender-ID
// (1–11 tegn, start med bokstav). Uten oppsett → mock (SMS logges kun til stdout).

const API_USERNAME = process.env.ELKS_API_USERNAME;
const API_PASSWORD = process.env.ELKS_API_PASSWORD;
const SENDER = process.env.ELKS_SENDER ?? "Bloopy";
const API_BASE = process.env.ELKS_API_BASE ?? "https://api.46elks.com";

export const isSmsConfigured = Boolean(API_USERNAME && API_PASSWORD);

export type SendSmsInput = {
  to: string;
  text: string;
};

export async function sendSms(input: SendSmsInput): Promise<{ id?: string }> {
  if (!isSmsConfigured) {
    console.log(`[sms:mock] to=${input.to} text=${input.text}`);
    return { id: `mock-${Date.now()}` };
  }

  const auth = Buffer.from(`${API_USERNAME}:${API_PASSWORD}`).toString("base64");
  const body = new URLSearchParams({
    from: SENDER,
    to: input.to,
    message: input.text,
  });

  const res = await fetch(`${API_BASE}/a1/sms`, {
    method: "POST",
    headers: {
      authorization: `Basic ${auth}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`46elks SMS failed: ${res.status} ${await res.text()}`);
  }
  const data = (await res.json()) as { id?: string };
  return { id: data.id };
}
