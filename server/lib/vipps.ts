const API_BASE = process.env.VIPPS_API_BASE ?? "https://apitest.vipps.no";
const CLIENT_ID = process.env.VIPPS_CLIENT_ID;
const CLIENT_SECRET = process.env.VIPPS_CLIENT_SECRET;
const SUBSCRIPTION_KEY = process.env.VIPPS_SUBSCRIPTION_KEY;
const MSN = process.env.VIPPS_MSN;

export const isVippsConfigured = Boolean(CLIENT_ID && CLIENT_SECRET && SUBSCRIPTION_KEY && MSN);

type TokenCache = { token: string; expiresAt: number };
let cachedToken: TokenCache | null = null;

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.token;
  const res = await fetch(`${API_BASE}/accesstoken/get`, {
    method: "POST",
    headers: {
      client_id: CLIENT_ID!,
      client_secret: CLIENT_SECRET!,
      "Ocp-Apim-Subscription-Key": SUBSCRIPTION_KEY!,
    },
  });
  if (!res.ok) throw new Error(`Vipps token failed: ${res.status} ${await res.text()}`);
  const body = (await res.json()) as { access_token: string; expires_in: string };
  const expiresInMs = Number(body.expires_in) * 1000;
  cachedToken = { token: body.access_token, expiresAt: Date.now() + expiresInMs };
  return body.access_token;
}

function defaultHeaders(token: string): Record<string, string> {
  return {
    authorization: `Bearer ${token}`,
    "Ocp-Apim-Subscription-Key": SUBSCRIPTION_KEY!,
    "Merchant-Serial-Number": MSN!,
    "Vipps-System-Name": "bloopy",
    "Vipps-System-Version": "0.1.0",
    "Vipps-System-Plugin-Name": "bloopy-web",
    "Vipps-System-Plugin-Version": "0.1.0",
    "content-type": "application/json",
    "Idempotency-Key": crypto.randomUUID(),
  };
}

export type CreatePaymentInput = {
  reference: string;
  amount_ore: number;
  returnUrl: string;
  description: string;
};

export type CreatePaymentResult = {
  redirectUrl: string;
  reference: string;
};

export async function createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
  const token = await getAccessToken();
  const res = await fetch(`${API_BASE}/epayment/v1/payments`, {
    method: "POST",
    headers: defaultHeaders(token),
    body: JSON.stringify({
      amount: { currency: "NOK", value: input.amount_ore },
      paymentMethod: { type: "WALLET" },
      reference: input.reference,
      returnUrl: input.returnUrl,
      userFlow: "WEB_REDIRECT",
      paymentDescription: input.description,
    }),
  });
  if (!res.ok) throw new Error(`Vipps create failed: ${res.status} ${await res.text()}`);
  const body = (await res.json()) as { redirectUrl: string; reference: string };
  return body;
}

export type PaymentState = "CREATED" | "AUTHORIZED" | "ABORTED" | "EXPIRED" | "TERMINATED";

export type PaymentStatus = {
  state: PaymentState;
  aggregate?: { authorizedAmount?: { value: number }; capturedAmount?: { value: number } };
};

export async function getPayment(reference: string): Promise<PaymentStatus> {
  const token = await getAccessToken();
  const res = await fetch(`${API_BASE}/epayment/v1/payments/${reference}`, {
    headers: defaultHeaders(token),
  });
  if (!res.ok) throw new Error(`Vipps get failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as PaymentStatus;
}

export async function capturePayment(reference: string, amount_ore: number): Promise<void> {
  const token = await getAccessToken();
  const res = await fetch(`${API_BASE}/epayment/v1/payments/${reference}/capture`, {
    method: "POST",
    headers: defaultHeaders(token),
    body: JSON.stringify({
      modificationAmount: { currency: "NOK", value: amount_ore },
    }),
  });
  if (!res.ok) throw new Error(`Vipps capture failed: ${res.status} ${await res.text()}`);
}
