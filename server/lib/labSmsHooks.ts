/**
 * Ekstra SMS-hook-varianter (kun tekst før lenke) — ett Claude-kall, ingen Gemini.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod/v4";
import { logEvent, logWarn } from "./logger.js";
import type { Variant } from "./claude.js";
import { SMS_HOOK_PROMPT_IDS, SMS_HOOK_PROMPTS, type SmsHookPromptId } from "./labMatrix.js";

const MODEL = "claude-haiku-4-5";

const HookLineSchema = z.object({
  hook_style_id: z.string(),
  /** Ingen URL, ingen «Les her», ingen emoji-unntatt der instruksen sier det er ok. */
  sms_without_link: z.string().min(4).max(140),
});

const HooksOutSchema = z.object({
  variants: z.array(HookLineSchema).min(1).max(6),
});

export type GeneratedSmsHookLine = {
  hook_style_id: string;
  sms_without_link: string;
};

const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;

function stylesForCount(count: number): SmsHookPromptId[] {
  const n = Math.min(5, Math.max(1, count));
  return SMS_HOOK_PROMPT_IDS.slice(0, n) as SmsHookPromptId[];
}

export async function generateSmsHookVariants(input: {
  count: number;
  variant: Variant;
  relation: string;
  recipient_name: string;
  sender_name?: string;
  greeting_title: string;
  greeting_body_md: string;
}): Promise<GeneratedSmsHookLine[]> {
  const styles = stylesForCount(input.count);
  if (styles.length <= 1) {
    return [];
  }

  if (!client || process.env.BLOOPY_USE_MOCK_CLAUDE === "1") {
    return styles.map((id) => ({
      hook_style_id: id,
      sms_without_link: `Mock-SMS (${id}) til ${input.recipient_name.split(/\s+/)[0] ?? "deg"} — personlig hilsen venter`,
    }));
  }

  const styleBlock = styles
    .map((id) => `### ${id}\n${SMS_HOOK_PROMPTS[id]}`)
    .join("\n\n");

  const user = [
    `Du skriver korte SMS-forhåndsvisninger for tjenesten Bloopy (norsk bokmål).`,
    `Variant: ${input.variant}. Relasjon: ${input.relation}.`,
    `Mottaker (fornavn brukes naturlig): ${input.recipient_name}.`,
    input.sender_name?.trim() ? `Avsender (fornavn): ${input.sender_name.trim()}.` : "Ingen avsender-navn.",
    "",
    "## Hilsen (kontekst)",
    `Tittel: ${input.greeting_title}`,
    "",
    input.greeting_body_md.slice(0, 800),
    "",
    `Returner nøyaktig ${styles.length} varianter i JSON — én per stil-ID nedenfor, i samme rekkefølge som lista.`,
    "Hver sms_without_link:",
    "- maks ~130 tegn,",
    "- ingen URL og ingen «klikk her»,",
    "- skal fungere når vi legger til en kort lenke etterpå,",
    "- hook_style_id må matche ID-en fra lista.",
    "",
    "## Stiler",
    styleBlock,
  ].join("\n");

  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 900,
    temperature: 0.65,
    system:
      "Du returnerer strukturert JSON. Vær konsis. Unngå clickbait, cringe og feilstaving. Tilpass relasjon (kjæreste ≠ kollega).",
    messages: [{ role: "user", content: user }],
    output_config: { format: zodOutputFormat(HooksOutSchema as never) },
  });

  const parsed = response.parsed_output as z.infer<typeof HooksOutSchema> | null | undefined;
  if (!parsed?.variants?.length) {
    logWarn("lab_sms_hooks_parse_failed", { stopReason: response.stop_reason });
    return styles.map((id) => ({
      hook_style_id: id,
      sms_without_link: `Personlig hilsen til deg — vil du se den?`,
    }));
  }

  const byId = new Map(parsed.variants.map((v) => [v.hook_style_id, v.sms_without_link]));
  const ordered = styles.map((id) => ({
    hook_style_id: id,
    sms_without_link: (byId.get(id) ?? `Liten hilsen til deg — vil du åpne den?`).trim(),
  }));

  logEvent("lab_sms_hooks_ok", {
    variant: input.variant,
    count: ordered.length,
    tokensIn: response.usage.input_tokens,
    tokensOut: response.usage.output_tokens,
  });

  return ordered;
}
