/**
 * LLM-as-judge for Lab matrix-rapporter. Ren tekst — teller ikke på LAB-bildebudsjett.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod/v4";
import { logEvent, logWarn } from "./logger.js";
import type { Variant } from "./claude.js";

const MODEL = "claude-haiku-4-5";

const SmsHookScoreSchema = z.object({
  hook_id: z.string(),
  sms_clickability: z.number().int().min(1).max(10),
  rationale_nb: z.string().max(400),
});

export const LabJudgeResultSchema = z.object({
  text_emotional_impact: z.number().int().min(1).max(10),
  text_keyword_integration: z.number().int().min(1).max(10),
  text_clichefree: z.number().int().min(1).max(10),
  text_naturalness: z.number().int().min(1).max(10),
  /** Basert på bilde-prompt + tittel/stil (vi sender ikke selve pikseldata). */
  image_emotional_match: z.number().int().min(1).max(10),
  image_distinctiveness: z.number().int().min(1).max(10),
  sms_hooks: z.array(SmsHookScoreSchema).min(1).max(8),
  overall_send_likelihood: z.number().int().min(1).max(10),
  top_strength_nb: z.string().max(600),
  top_weakness_nb: z.string().max(600),
  recommended_prompt_change_nb: z.string().max(1200),
});

export type LabJudgeResult = z.infer<typeof LabJudgeResultSchema>;

export type LabJudgeInput = {
  variant: Variant;
  relation: string;
  recipient_name: string;
  sender_name?: string;
  keywords: [string, string, string];
  greeting_title: string;
  greeting_body_md: string;
  greeting_style: string;
  image_prompt: string;
  image_model: string;
  image_bytes: number;
  /** Full SMS-linjer med lenke (én eller flere varianter). */
  sms_variants: { id: string; text: string }[];
  notes?: string;
};

const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;

const JUDGE_SYSTEM = [
  "Du er en senior norsk produkt- og innholdsstrateg for en digital hilsen-tjeneste (Bloopy).",
  "Du skal score én generert «celle» objektivt og konservativt — bruk hele skalaen 1–10 der det er berettiget.",
  "",
  "Tekst:",
  "- emotional_impact: treffer tonen følelsesmessig uten å være klissete?",
  "- keyword_integration: er stikkordene vevd inn som konkrete scener (ikke bare nevnt)?",
  "- clichefree: unngår klisjeer («verdens beste», «ord strekker ikke til», osv.)?",
  "- naturalness: flyter norsk bokmål som en ekte melding?",
  "",
  "Bilde (kun ut fra image_prompt + metadata — du ser ikke pikslene):",
  "- emotional_match: passer prompt-stemningen til variant + hilsen?",
  "- distinctiveness: virker motivet spesifikt nok vs generisk stock?",
  "",
  "SMS / lenke-klikk:",
  "For hver sms-variant: sms_clickability = sannsynlighet for at en typisk norsk mottaker trykker lenken.",
  "Kriterier: (a) menneskelig, ikke spam, (b) nysgjerrighet uten clickbait, (c) ingen cringe/feil, (d) trygg/legit ved siden av lenken, (e) passende for relasjon.",
  "Rationale skal være på norsk bokmål, én kort setning.",
  "",
  "overall_send_likelihood: «Ville en typisk nordmann sendt dette som er?» (1–10).",
  "",
  "Til slutt: top_strength, top_weakness, recommended_prompt_change — alle på norsk bokmål, konkrete og handlingsrettede.",
  "",
  "sms_hooks: Én rad per inndata-SMS-variant — bruk nøyaktig samme hook_id som i inndata (id=...).",
].join("\n");

function buildUserMessage(input: LabJudgeInput): string {
  const smsBlock = input.sms_variants.map((s) => `id=${s.id}\n${s.text}`).join("\n\n---\n\n");
  return [
    `variant: ${input.variant}`,
    `relasjon: ${input.relation}`,
    `mottaker: ${input.recipient_name}`,
    `avsender: ${input.sender_name ?? "(ingen)"}`,
    `stikkord: ${input.keywords.join(", ")}`,
    "",
    "## Hilsen — tittel",
    input.greeting_title,
    "",
    "## Hilsen — brødtekst (markdown)",
    input.greeting_body_md,
    "",
    "## Hilsen — style",
    input.greeting_style,
    "",
    "## Bilde — modell / bytes",
    `${input.image_model} · ${input.image_bytes} bytes`,
    "",
    "## Bilde — prompt (full)",
    input.image_prompt || "(ingen / ikke generert)",
    "",
    "## SMS-varianter (med lenke)",
    smsBlock,
    input.notes?.trim() ? `\n## Notater fra tester\n${input.notes.trim()}` : "",
  ].join("\n");
}

export async function scoreLabCell(input: LabJudgeInput): Promise<LabJudgeResult> {
  if (!client || process.env.BLOOPY_USE_MOCK_CLAUDE === "1") {
    return mockJudge(input);
  }

  const user = buildUserMessage(input);
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 2500,
    temperature: 0.2,
    system: JUDGE_SYSTEM,
    messages: [{ role: "user", content: user }],
    output_config: { format: zodOutputFormat(LabJudgeResultSchema as never) },
  });

  const parsed = response.parsed_output as LabJudgeResult | null | undefined;
  if (!parsed) {
    logWarn("lab_judge_parse_failed", { stopReason: response.stop_reason });
    return mockJudge(input);
  }

  logEvent("lab_judge_ok", {
    variant: input.variant,
    overall: parsed.overall_send_likelihood,
    tokensIn: response.usage.input_tokens,
    tokensOut: response.usage.output_tokens,
  });

  return parsed;
}

function mockJudge(input: LabJudgeInput): LabJudgeResult {
  const base = 6 + (input.variant.length % 3);
  const hooks = input.sms_variants.map((h, i) => ({
    hook_id: h.id,
    sms_clickability: Math.min(10, 5 + ((i + base) % 4)),
    rationale_nb: "Mock-score — sett ANTHROPIC_API_KEY og fjern BLOOPY_USE_MOCK_CLAUDE for ekte vurdering.",
  }));
  return {
    text_emotional_impact: base,
    text_keyword_integration: base,
    text_clichefree: 7,
    text_naturalness: 7,
    image_emotional_match: input.image_bytes > 0 ? 7 : 4,
    image_distinctiveness: input.image_bytes > 0 ? 6 : 3,
    sms_hooks: hooks,
    overall_send_likelihood: base,
    top_strength_nb: "Mock: strukturert output.",
    top_weakness_nb: "Mock: ingen ekte modell.",
    recommended_prompt_change_nb: "Aktiver ekte Claude-judge for anbefalinger.",
  };
}
