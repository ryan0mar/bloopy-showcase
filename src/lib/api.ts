import { posthog } from "./analytics";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "/api";

/**
 * Kort-bilder ligger på API-serveren under `/cards/...`.
 * Når `VITE_API_BASE_URL` er absolutt (f.eks. `https://api.example.com/api`), må img-src
 * peke på samme origin som API-et — ellers blir relative `/cards/...`-URLer 404 på Vite-origin.
 */
export function resolveCardImageUrl(path: string | undefined | null): string | undefined {
  if (path == null || path.length === 0) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  const apiBase = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (apiBase && /^https?:\/\//i.test(apiBase)) {
    try {
      const u = new URL(apiBase);
      const p = path.startsWith("/") ? path : `/${path}`;
      return `${u.origin}${p}`;
    } catch {
      /* fallthrough */
    }
  }
  return path;
}

export type Variant =
  | "takk"
  | "romantic"
  | "oppmuntring"
  | "humor"
  | "bursdagshilsen"
  | "savner"
  | "beklager"
  | "kondolanse"
  | "lykketil"
  | "gratulerer"
  | "godbedring";

export type CreateOrderRequest = {
  variant: Variant;
  relation: string;
  recipient_name: string;
  keywords: [string, string, string];
  occasion_label?: string;
  intent?: string;
  sender_name?: string;
  sender_email?: string;
  regenerate_attempt?: number;
};

export type ImageStatus = {
  imageStatus: "pending" | "generating" | "generated" | "failed";
  imagePath?: string;
  imageAltText?: string;
  /** `fallback` når Gemini ikke brukes; ellers modellnavn. */
  imageModel?: string | null;
};

export type Greeting = {
  title: string;
  body_md: string;
  style: "warm" | "modern" | "festive";
};

export type CreateOrderResponse = {
  order_id: string;
  token: string;
  amount_ore: number;
  greeting: Greeting;
};

export type StartPaymentResponse = {
  redirect_url: string;
  mock?: boolean;
};

export type StripeStartPaymentResponse = {
  client_secret?: string | null;
  payment_intent_id?: string;
  status?: string;
  redirect_url?: string;
  mock?: boolean;
};

export type PaymentConfig = {
  payment_provider: "stripe" | "vipps" | "both";
  stripe_publishable_key: string | null;
  server_base_url: string | null;
};

/** Kastes fra postJson når HTTP ikke er OK — bruk .status og .serverMessage i UI. */
export class ApiHttpError extends Error {
  readonly status: number;
  readonly bodyText: string;
  readonly serverMessage: string;
  /** Relativ API-sti som feilet (f.eks. `/orders`). */
  readonly requestPath: string;

  constructor(path: string, status: number, bodyText: string, serverMessage: string) {
    super(serverMessage);
    this.name = "ApiHttpError";
    this.status = status;
    this.bodyText = bodyText;
    this.serverMessage = serverMessage;
    this.requestPath = path;
  }
}

async function postJson<T>(
  path: string,
  body: unknown,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(extraHeaders ?? {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    let serverMessage = text;
    try {
      const j = JSON.parse(text) as { message?: string };
      if (typeof j.message === "string" && j.message.trim()) serverMessage = j.message.trim();
    } catch {
      /* body er ikke JSON */
    }
    throw new ApiHttpError(path, res.status, text, serverMessage);
  }
  return res.json() as Promise<T>;
}

async function patchJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    let serverMessage = text;
    try {
      const j = JSON.parse(text) as { message?: string };
      if (typeof j.message === "string" && j.message.trim()) serverMessage = j.message.trim();
    } catch {
      /* body er ikke JSON */
    }
    throw new ApiHttpError(path, res.status, text, serverMessage);
  }
  return res.json() as Promise<T>;
}

function newIdempotencyKey(): string {
  // crypto.randomUUID available in modern browsers; fall back to Math.random-based
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createOrder(body: CreateOrderRequest, idempotencyKey?: string) {
  const phDistinctId = posthog.get_distinct_id?.();
  const phSessionId = posthog.get_session_id?.();
  return postJson<CreateOrderResponse>("/orders", body, {
    "idempotency-key": idempotencyKey ?? newIdempotencyKey(),
    ...(phDistinctId ? { "x-posthog-distinct-id": phDistinctId } : {}),
    ...(phSessionId ? { "x-posthog-session-id": phSessionId } : {}),
  });
}

export type InspireDescriptorsRequest = {
  relation: string;
  occasion_label?: string;
  intent: string;
  recipient_name?: string;
};

export type InspireDescriptorsResponse = {
  suggestions: [string, string, string];
};

export function inspireDescriptors(body: InspireDescriptorsRequest) {
  return postJson<InspireDescriptorsResponse>("/orders/inspire", body);
}

export type PaymentConsentBody = {
  sender_phone?: string;
  notify_on_open?: boolean;
  charity_org?: string;
  extra_donation_ore?: number;
};

export type CharityOrg = {
  slug: string;
  name: string;
  emoji: string;
  blurb: string;
  url: string;
  agreement_signed: boolean;
};

export async function fetchCharityOrgs(): Promise<CharityOrg[]> {
  const res = await fetch(`${API_BASE}/charity/orgs`);
  if (!res.ok) return [];
  return res.json();
}

export function startVippsPayment(
  orderId: string,
  recipientPhone: string,
  consent: boolean,
  extra?: PaymentConsentBody,
) {
  return postJson<StartPaymentResponse>(`/pay/vipps/${orderId}`, {
    recipient_phone: recipientPhone,
    consent,
    ...extra,
  });
}

export function createStripePaymentIntent(
  orderId: string,
  recipientPhone: string,
  consent: boolean,
  extra?: PaymentConsentBody,
) {
  return postJson<StripeStartPaymentResponse>(`/pay/stripe/${orderId}`, {
    recipient_phone: recipientPhone,
    consent,
    ...extra,
  });
}

export function confirmStripePayment(orderId: string, paymentIntentId?: string) {
  return postJson<{ status: string }>(`/pay/stripe/confirm/${orderId}`, {
    payment_intent_id: paymentIntentId,
  });
}

export async function fetchPaymentConfig(): Promise<PaymentConfig> {
  const res = await fetch(`${API_BASE}/config`);
  if (!res.ok) {
    throw new Error(`GET /config feilet (${res.status})`);
  }
  return (await res.json()) as PaymentConfig;
}

export type OrderDetails = {
  order_id: string;
  token: string;
  amount_ore: number;
  status: string;
  variant: Variant;
  relation: string;
  recipient_name: string;
  sender_name?: string | null;
  keywords: [string, string, string];
  occasion_label?: string | null;
  intent?: string | null;
  greeting: Greeting;
};

export function patchGreeting(
  orderId: string,
  token: string,
  body: { title: string; body_md: string },
): Promise<OrderDetails> {
  const q = new URLSearchParams({ token });
  return patchJson<OrderDetails>(
    `/orders/${encodeURIComponent(orderId)}/greeting?${q.toString()}`,
    body,
  );
}

export async function fetchOrder(orderId: string): Promise<OrderDetails> {
  const res = await fetch(`${API_BASE}/orders/${encodeURIComponent(orderId)}`);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GET /orders/${orderId} feilet (${res.status}): ${text}`);
  }
  try {
    return (await res.json()) as OrderDetails;
  } catch {
    throw new Error(`GET /orders/${orderId}: ugyldig JSON fra server`);
  }
}

export async function fetchImageStatus(orderId: string): Promise<ImageStatus> {
  try {
    const res = await fetch(`${API_BASE}/orders/${encodeURIComponent(orderId)}/image-status`);
    if (!res.ok) return { imageStatus: "pending" };
    return (await res.json()) as ImageStatus;
  } catch {
    return { imageStatus: "pending" };
  }
}

export type OrderByToken = {
  sender_name: string | null;
  recipient_name: string;
  relation: string;
  variant: Variant;
};

export type OrderByCode = {
  token: string;
  recipient_name: string;
  sender_name: string | null;
  variant: Variant;
  charity_org: string;
  charity_amount_ore: number;
};

export async function fetchOrderByCode(code: string): Promise<OrderByCode | null> {
  try {
    const enc = encodeURIComponent(code.trim());
    const res = await fetch(`${API_BASE}/orders/by-code/${enc}`);
    if (res.status === 404) return null;
    if (!res.ok) return null;
    return (await res.json()) as OrderByCode;
  } catch {
    return null;
  }
}

export type OrgStats = {
  slug: string;
  name: string;
  emoji: string;
  pledged_ore: number;
  transferred_ore: number;
  count: number;
};

export type CharityStats = {
  total_pledged_ore: number;
  total_transferred_ore: number;
  bloopy_count: number;
  /** Sum av charity_amount_ore for leveranser siste 7 døgn. */
  pledged_7d_ore: number;
  /** Antall fullførte sendinger siste 7 døgn. */
  bloopy_count_7d: number;
  agreement_signed: boolean;
  org_name: string;
  by_org?: OrgStats[];
};

export async function fetchCharityStats(): Promise<CharityStats | null> {
  try {
    const res = await fetch(`${API_BASE}/charity/stats`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as CharityStats;
  } catch {
    return null;
  }
}

export async function fetchOrderByToken(token: string): Promise<OrderByToken | null> {
  try {
    const res = await fetch(`${API_BASE}/orders/by-token/${token}`);
    if (!res.ok) return null;
    return (await res.json()) as OrderByToken;
  } catch {
    return null;
  }
}

export type Stats = {
  delivered_7d: number;
  opened_7d: number;
  last_delivered_minutes_ago: number | null;
};

export async function fetchStats(): Promise<Stats | null> {
  try {
    const res = await fetch(`${API_BASE}/stats`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as Stats;
  } catch {
    return null;
  }
}

/** Bloopy Lab — POST /api/lab/generate (kun når LAB_ENABLED=1 på serveren). */
export type LabGenerateRequest = {
  variant: Variant;
  relation: string;
  recipient_name: string;
  sender_name?: string;
  keywords: [string, string, string];
  style?: Greeting["style"];
  text_system_prompt_override?: string;
  image_prompt_override?: string;
  force_regenerate?: boolean;
  /** 1–5. >1 gir flere SMS-varianter (Claude, samme lenke). */
  sms_hook_count?: number;
  /** Ingen Gemini — kun tekst + SMS (matrix Stage E). */
  skip_image?: boolean;
};

/** Snapshot av skjema lagret sammen med en lab-kjøring. */
export type LabFormSnapshot = Pick<
  LabGenerateRequest,
  | "variant"
  | "relation"
  | "recipient_name"
  | "sender_name"
  | "keywords"
  | "style"
  | "text_system_prompt_override"
  | "image_prompt_override"
  | "force_regenerate"
>;

export type LabGreetingBlock = {
  title: string;
  body_md: string;
  style: string;
  model: string;
  tokens_in?: number;
  tokens_out?: number;
  latency_ms: number;
};

export type LabImageBlock = {
  url: string;
  prompt: string;
  model: string;
  latency_ms: number;
  bytes: number;
};

export type LabLinkPreview = {
  url: string;
  title: string;
  description: string;
};

export type LabGenerateSuccess = {
  greeting: LabGreetingBlock;
  image: LabImageBlock;
  sms_text: string;
  sms_variants?: { id: string; text: string }[];
  link_preview: LabLinkPreview;
  created_at: string;
  cache_hit?: boolean;
  warning?: string;
};

export type LabPartialPayload = {
  greeting: LabGreetingBlock;
  sms_text: string;
  sms_variants?: { id: string; text: string }[];
  link_preview: LabLinkPreview;
};

export type LabGenerateOutcome =
  | { ok: true; data: LabGenerateSuccess }
  | {
      ok: false;
      status: number;
      error: string;
      message?: string;
      partial?: LabPartialPayload;
    };

export async function labGenerate(body: LabGenerateRequest): Promise<LabGenerateOutcome> {
  const res = await fetch(`${API_BASE}/lab/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { ok: false, status: res.status, error: "invalid_json", message: text.slice(0, 200) };
  }
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: typeof json.error === "string" ? json.error : "request_failed",
      message: typeof json.message === "string" ? json.message : undefined,
      partial: json.partial as LabPartialPayload | undefined,
    };
  }
  return { ok: true, data: json as unknown as LabGenerateSuccess };
}

/** LLM-judge score (POST /api/lab/score). */
export type LabSmsHookScore = {
  hook_id: string;
  sms_clickability: number;
  rationale_nb: string;
};

export type LabScore = {
  text_emotional_impact: number;
  text_keyword_integration: number;
  text_clichefree: number;
  text_naturalness: number;
  image_emotional_match: number;
  image_distinctiveness: number;
  sms_hooks: LabSmsHookScore[];
  overall_send_likelihood: number;
  top_strength_nb: string;
  top_weakness_nb: string;
  recommended_prompt_change_nb: string;
};

export type LabScoreRequest = {
  notes?: string;
  variant: Variant;
  relation: string;
  recipient_name: string;
  sender_name?: string;
  keywords: [string, string, string];
  greeting: { title: string; body_md: string; style: string };
  image: { prompt: string; model: string; bytes: number };
  sms_variants: { id: string; text: string }[];
};

export async function labScore(body: LabScoreRequest): Promise<{ score: LabScore }> {
  return postJson<{ score: LabScore }>("/lab/score", body);
}

export type LabMatrixStage = "A" | "B" | "C" | "D" | "E" | "all";

export type LabMatrixCell = {
  cell_id: string;
  stage: string;
  variant: string;
  relation: string;
  keywords: [string, string, string];
  style?: string;
  sms_hook_count: number;
  skip_image: boolean;
  error?: string;
  greeting_title?: string;
  sms_text?: string;
  image_prompt?: string;
  image_bytes?: number;
  generate_snapshot?: Record<string, unknown>;
  score?: LabScore | null;
};

export type LabMatrixRun = {
  run_id: string;
  stage: string;
  status: "running" | "completed" | "failed" | "aborted_budget";
  total: number;
  done: number;
  log: string[];
  cells: LabMatrixCell[];
  error?: string;
  started_at: string;
  finished_at?: string;
  matrix_image_ore_spent?: number;
};

export async function labMatrixStart(body: {
  stage: LabMatrixStage;
  max_cost_ore?: number;
  force_regenerate?: boolean;
}): Promise<{ run_id: string; stage: string; max_cost_ore: number }> {
  return postJson("/lab/matrix", body);
}

export async function labMatrixResume(body: {
  run_id: string;
  max_cost_ore?: number;
  force_regenerate?: boolean;
  retry_failed?: boolean;
}): Promise<{ ok: boolean; run_id: string; resumed: boolean; max_cost_ore: number }> {
  return postJson("/lab/matrix/resume", body);
}

export async function labMatrixStatus(runId: string): Promise<LabMatrixRun> {
  const res = await fetch(`${API_BASE}/lab/matrix/${encodeURIComponent(runId)}`);
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`GET /lab/matrix/${runId}: ${res.status} ${t}`);
  }
  return res.json() as Promise<LabMatrixRun>;
}

export async function labMatrixReportMd(runId: string): Promise<string> {
  const res = await fetch(`${API_BASE}/lab/matrix/${encodeURIComponent(runId)}/report.md`);
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`GET report.md: ${res.status} ${t}`);
  }
  return res.text();
}
