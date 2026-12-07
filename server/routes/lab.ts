/**
 * Bloopy Lab — internt iterasjons-API (ingen ordre i DB, ingen Vipps, ingen SMS).
 * Monteres kun fra server/index.ts når LAB_ENABLED=1.
 */
import crypto from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";
import { generateGreeting, type Variant } from "../lib/claude.js";
import { generateCardImage, isGeminiConfigured, type ImageStyle, type ImageVariant } from "../lib/gemini.js";
import { logError, logEvent, logWarn } from "../lib/logger.js";
import { scoreLabCell, type LabJudgeResult } from "../lib/labJudge.js";
import {
  ALL_VARIANTS,
  buildStageACells,
  buildStageBCells,
  buildStageCCells,
  buildStageDCells,
  buildStageECells,
  computeTopFromStageB,
  type LabMatrixCellSpec,
  type LabMatrixStageId,
} from "../lib/labMatrix.js";
import { buildReportHtml, buildReportMarkdown, type ReportMatrixCell } from "../lib/labReport.js";
import { generateSmsHookVariants } from "../lib/labSmsHooks.js";
import { generateRedeemCode } from "../lib/tokens.js";

const LAB_DAILY_BUDGET_ORE = Number(process.env.LAB_DAILY_BUDGET_ORE ?? 5000);
const LAB_IMAGE_COST_ORE = 30;
const LAB_IMAGE_DIR = resolve(process.cwd(), process.env.LAB_IMAGE_DIR?.trim() || "lab-images");
const LAB_RUNS_DIR = resolve(process.cwd(), "lab-runs");

const ettStikkord = z
  .string()
  .trim()
  .min(2)
  .max(32)
  .refine((s) => !/\s/.test(s), { message: "Hvert stikkord må være ett ord uten mellomrom" });

const VARIANT_ENUM = z.enum([
  "takk",
  "romantic",
  "oppmuntring",
  "humor",
  "bursdagshilsen",
  "savner",
  "beklager",
  "kondolanse",
  "lykketil",
  "gratulerer",
  "godbedring",
]);

const labBodySchema = z.object({
  variant: VARIANT_ENUM,
  relation: z.string().min(1).max(60),
  recipient_name: z.string().min(1).max(60),
  sender_name: z.string().max(60).optional(),
  keywords: z.tuple([ettStikkord, ettStikkord, ettStikkord]),
  style: z.enum(["warm", "modern", "festive"]).optional(),
  text_system_prompt_override: z.string().max(50_000).optional(),
  image_prompt_override: z.string().max(50_000).optional(),
  force_regenerate: z.boolean().optional(),
  sms_hook_count: z.number().int().min(1).max(5).optional(),
  skip_image: z.boolean().optional(),
});

type LabCacheValue = {
  greeting: {
    title: string;
    body_md: string;
    style: string;
    model: string;
    tokens_in?: number;
    tokens_out?: number;
    latency_ms: number;
  };
  image: {
    url: string;
    prompt: string;
    model: string;
    latency_ms: number;
    bytes: number;
  };
  sms_text: string;
  /** Flere full SMS-linjer (med lenke) når sms_hook_count > 1. */
  sms_variants?: { id: string; text: string }[];
  link_preview: { url: string; title: string; description: string };
  created_at: string;
};

const labCache = new Map<string, LabCacheValue>();

const labDaily = { dateKey: "", ore: 0 };

function labDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function rollLabDaily(): void {
  const d = labDateKey();
  if (labDaily.dateKey !== d) {
    labDaily.dateKey = d;
    labDaily.ore = 0;
  }
}

function labBudgetRemainingOre(): number {
  rollLabDaily();
  return LAB_DAILY_BUDGET_ORE - labDaily.ore;
}

function recordLabImageSpend(): void {
  rollLabDaily();
  labDaily.ore += LAB_IMAGE_COST_ORE;
}

function cacheKeyFromBody(parsed: z.infer<typeof labBodySchema>): string {
  const stable = {
    variant: parsed.variant,
    relation: parsed.relation,
    recipient_name: parsed.recipient_name,
    sender_name: parsed.sender_name ?? null,
    keywords: parsed.keywords,
    style: parsed.style ?? null,
    text_system_prompt_override: parsed.text_system_prompt_override ?? null,
    image_prompt_override: parsed.image_prompt_override ?? null,
    sms_hook_count: parsed.sms_hook_count ?? 1,
    skip_image: parsed.skip_image ?? false,
  };
  return crypto.createHash("sha256").update(JSON.stringify(stable)).digest("hex");
}

type LabGenOk = { ok: true; data: LabCacheValue; cache_hit: boolean; key: string };
type LabGenErr = {
  ok: false;
  status: number;
  error: string;
  message?: string;
  partial?: {
    greeting: LabCacheValue["greeting"];
    sms_text: string;
    sms_variants?: { id: string; text: string }[];
    link_preview: LabCacheValue["link_preview"];
  };
};

async function executeLabGenerate(data: z.infer<typeof labBodySchema>, ip: string): Promise<LabGenOk | LabGenErr> {
  const smsHookCount = data.sms_hook_count ?? 1;
  const skipImage = data.skip_image ?? false;

  const publicBase = process.env.PUBLIC_BASE_URL ?? "http://localhost:5173";
  const key = cacheKeyFromBody(data);
  // Lab bruker tokens med "lab"-prefiks for å skille testkort fra ekte ordrer.
  // Vi viser kort URL-form (uten /g/) i SMS-strenger så prod og lab matcher visuelt.
  const pseudoToken = `lab${key.slice(0, 10)}`;
  const baseHost = publicBase.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const link = `${baseHost}/${pseudoToken}`;
  const labRedeemExample = generateRedeemCode(data.recipient_name);

  const tGreet0 = Date.now();
  let greetResult: Awaited<ReturnType<typeof generateGreeting>>;
  try {
    greetResult = await generateGreeting({
      variant: data.variant as Variant,
      relation: data.relation,
      recipient_name: data.recipient_name,
      keywords: data.keywords,
      regenerate_attempt: 0,
      systemPromptOverride: data.text_system_prompt_override,
      forcedStyle: data.style,
    });
  } catch (err) {
    logError("lab_greeting_failed", { error: String(err), ip });
    return { ok: false, status: 500, error: "greeting_failed", message: String(err) };
  }
  const greetLatency = Date.now() - tGreet0;
  const g = greetResult.greeting;
  const style = (data.style ?? g.style) as ImageStyle;

  const recipientFirst = data.recipient_name?.trim().split(/\s+/)[0];
  const hookLine =
    recipientFirst != null && recipientFirst.length > 0
      ? `${recipientFirst}, noen har bloopet deg 💌`
      : `Du har blitt blooped 💌`;
  const defaultSms = `${hookLine}\n\nNoen tenkte på deg i dag.\nSe hvem det er:\n\nÅpne hilsenen på ${baseHost}\nKode: ${labRedeemExample}\n\nPersonen støttet samtidig Røde Kors ❤️\n\nBloopy 🐻\n🌷 Tuli Technologies AS · Org.nr 937 343 922`;

  let smsVariants: { id: string; text: string }[] | undefined;
  let smsText = defaultSms;

  if (smsHookCount > 1) {
    try {
      const hooks = await generateSmsHookVariants({
        count: smsHookCount,
        variant: data.variant as Variant,
        relation: data.relation,
        recipient_name: data.recipient_name,
        sender_name: data.sender_name,
        greeting_title: g.title,
        greeting_body_md: g.body_md,
      });
      smsVariants = hooks.map((h) => ({
        id: h.hook_style_id,
        text: `${h.sms_without_link.trim()} ${link}`.trim(),
      }));
      if (smsVariants.length > 0) {
        smsText = smsVariants[0]!.text;
      }
    } catch (err) {
      logWarn("lab_sms_hooks_failed", { error: String(err) });
      smsVariants = undefined;
      smsText = defaultSms;
    }
  }

  const senderFirst = data.sender_name?.trim().split(/\s+/)[0];
  const linkPreview = {
    url: link,
    title: g.title,
    description: `En hilsen til ${data.recipient_name.split(/\s+/)[0] ?? data.recipient_name} fra ${senderFirst ?? "avsender"}`,
  };

  const greetingPayload = {
    title: g.title,
    body_md: g.body_md,
    style: g.style,
    model: greetResult.model,
    tokens_in: greetResult.tokens_in,
    tokens_out: greetResult.tokens_out,
    latency_ms: greetLatency,
  };

  const partialBase = (): LabGenErr["partial"] => ({
    greeting: greetingPayload,
    sms_text: smsText,
    sms_variants: smsVariants,
    link_preview: linkPreview,
  });

  if (skipImage || !isGeminiConfigured) {
    const out: LabCacheValue = {
      greeting: greetingPayload,
      image: {
        url: "",
        prompt: "",
        model: skipImage ? "skipped" : "none",
        latency_ms: 0,
        bytes: 0,
      },
      sms_text: smsText,
      sms_variants: smsVariants,
      link_preview: linkPreview,
      created_at: new Date().toISOString(),
    };
    labCache.set(key, out);
    logEvent(skipImage ? "lab_generate_skip_image" : "lab_generate_no_gemini", { variant: data.variant, ip });
    return {
      ok: true,
      data: out,
      cache_hit: false,
      key,
    };
  }

  if (labBudgetRemainingOre() < LAB_IMAGE_COST_ORE) {
    logWarn("lab_budget_exhausted", { ip, budgetOre: LAB_DAILY_BUDGET_ORE });
    return {
      ok: false,
      status: 429,
      error: "lab_budget_exhausted",
      message: `Lab-daglig budsjett (${LAB_DAILY_BUDGET_ORE} øre) er brukt opp. Prøv i morgen eller øk LAB_DAILY_BUDGET_ORE.`,
      partial: partialBase(),
    };
  }

  let imgResult: Awaited<ReturnType<typeof generateCardImage>>;
  try {
    imgResult = await generateCardImage({
      variant: data.variant as ImageVariant,
      style,
      recipientFirstName: data.recipient_name.split(/\s+/)[0] ?? data.recipient_name,
      relation: data.relation,
      keywords: data.keywords.slice(0, 3),
      promptOverride: data.image_prompt_override,
    });
  } catch (err) {
    logError("lab_image_failed", { error: String(err), ip });
    return {
      ok: false,
      status: 500,
      error: "image_failed",
      message: String(err),
      partial: partialBase(),
    };
  }

  recordLabImageSpend();

  await mkdir(LAB_IMAGE_DIR, { recursive: true });
  const absPath = join(LAB_IMAGE_DIR, `${key}.webp`);
  await writeFile(absPath, imgResult.bytes);

  const imageUrl = `/api/lab/image/${key}`;

  const out: LabCacheValue = {
    greeting: greetingPayload,
    image: {
      url: imageUrl,
      prompt: imgResult.prompt,
      model: imgResult.modelUsed,
      latency_ms: imgResult.latencyMs,
      bytes: imgResult.bytes.length,
    },
    sms_text: smsText,
    sms_variants: smsVariants,
    link_preview: linkPreview,
    created_at: new Date().toISOString(),
  };

  labCache.set(key, out);
  logEvent("lab_generate_ok", {
    variant: data.variant,
    ip,
    imageBytes: imgResult.bytes.length,
    labBudgetRemainingOre: labBudgetRemainingOre(),
  });

  return { ok: true, data: out, cache_hit: false, key };
}

const scoreBodySchema = z.object({
  notes: z.string().max(4000).optional(),
  variant: VARIANT_ENUM,
  relation: z.string().min(1).max(80),
  recipient_name: z.string().min(1).max(80),
  sender_name: z.string().max(80).optional(),
  keywords: z.tuple([z.string(), z.string(), z.string()]),
  greeting: z.object({
    title: z.string(),
    body_md: z.string(),
    style: z.string(),
  }),
  image: z.object({
    prompt: z.string(),
    model: z.string(),
    bytes: z.number().int().min(0),
  }),
  sms_variants: z
    .array(
      z.object({
        id: z.string(),
        text: z.string().min(1).max(500),
      }),
    )
    .min(1)
    .max(8),
});

const matrixBodySchema = z.object({
  stage: z.enum(["A", "B", "C", "D", "E", "all"]),
  max_cost_ore: z.number().int().min(30).max(1_000_000).optional(),
  force_regenerate: z.boolean().optional(),
});

const matrixResumeSchema = z.object({
  run_id: z.string().min(4).max(80),
  max_cost_ore: z.number().int().min(30).max(1_000_000).optional(),
  force_regenerate: z.boolean().optional(),
  /** Fjern feilede celler fra run og kjør dem på nytt. */
  retry_failed: z.boolean().optional(),
});

export type MatrixRunCell = {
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
  score?: LabJudgeResult | null;
};

export type MatrixRunState = {
  run_id: string;
  stage: string;
  status: "running" | "completed" | "failed" | "aborted_budget";
  total: number;
  done: number;
  log: string[];
  cells: MatrixRunCell[];
  error?: string;
  started_at: string;
  finished_at?: string;
  matrix_image_ore_spent?: number;
};

const matrixRuns = new Map<string, MatrixRunState>();
/** Hindrer to samtidige resume/start-jobber for samme run_id (minne). */
const matrixRunLocks = new Set<string>();

function ensureTop4(top: ReturnType<typeof computeTopFromStageB>): ReturnType<typeof computeTopFromStageB> {
  const tv = [...top.topVariants];
  for (const v of ALL_VARIANTS) {
    if (tv.length >= 4) break;
    if (!tv.includes(v)) {
      tv.push(v);
      if (!top.bestStyleByVariant[v]) top.bestStyleByVariant[v] = "warm";
    }
  }
  return { topVariants: tv.slice(0, 4), bestStyleByVariant: top.bestStyleByVariant };
}

async function persistMatrixRun(runId: string, state: MatrixRunState) {
  const dir = join(LAB_RUNS_DIR, runId);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "cells.json"), JSON.stringify(state, null, 2), "utf8");
}

async function writeMatrixReports(runId: string, state: MatrixRunState) {
  const dir = join(LAB_RUNS_DIR, runId);
  const reportCells: ReportMatrixCell[] = state.cells.map((c) => ({
    cell_id: c.cell_id,
    stage: c.stage,
    variant: c.variant,
    relation: c.relation,
    keywords: c.keywords,
    style: c.style,
    sms_hook_count: c.sms_hook_count,
    skip_image: c.skip_image,
    error: c.error,
    greeting_title: c.greeting_title,
    sms_text: c.sms_text,
    image_prompt: c.image_prompt,
    image_bytes: c.image_bytes,
    score: c.score ?? null,
  }));
  const md = buildReportMarkdown(reportCells, { run_id: runId, finished_at: state.finished_at });
  const html = buildReportHtml(md, reportCells);
  await writeFile(join(dir, "report.md"), md, "utf8");
  await writeFile(join(dir, "report.html"), html, "utf8");
}

async function readMatrixRunFromDisk(runId: string): Promise<MatrixRunState | null> {
  try {
    const raw = await readFile(join(LAB_RUNS_DIR, runId, "cells.json"), "utf8");
    return JSON.parse(raw) as MatrixRunState;
  } catch {
    return null;
  }
}

function specToBody(
  spec: LabMatrixCellSpec,
  force: boolean,
): z.infer<typeof labBodySchema> {
  return {
    variant: spec.variant,
    relation: spec.relation,
    recipient_name: spec.recipient_name,
    sender_name: spec.sender_name,
    keywords: spec.keywords,
    style: spec.style,
    sms_hook_count: spec.sms_hook_count,
    skip_image: spec.skip_image,
    force_regenerate: force,
  };
}

async function scoreCellFromGenerate(
  spec: LabMatrixCellSpec,
  data: LabCacheValue,
  notes?: string,
): Promise<LabJudgeResult> {
  const smsList =
    data.sms_variants && data.sms_variants.length > 0
      ? data.sms_variants
      : [{ id: "default", text: data.sms_text }];
  return scoreLabCell({
    variant: spec.variant as Variant,
    relation: spec.relation,
    recipient_name: spec.recipient_name,
    sender_name: spec.sender_name,
    keywords: spec.keywords,
    greeting_title: data.greeting.title,
    greeting_body_md: data.greeting.body_md,
    greeting_style: data.greeting.style,
    image_prompt: data.image.prompt,
    image_model: data.image.model,
    image_bytes: data.image.bytes,
    sms_variants: smsList,
    notes,
  });
}

/** Legg til celler i pågående run. Returnerer false ved budsjett-stopp. */
async function appendMatrixSpecs(
  runId: string,
  specs: LabMatrixCellSpec[],
  maxCostOre: number,
  forceRegenerate: boolean,
  ip: string,
): Promise<boolean> {
  const state = matrixRuns.get(runId);
  if (!state) return false;

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]!;
    const idx = state.cells.length + 1;
    state.log.push(`Celle ${idx}/${state.total}: ${spec.cell_id}`);
    state.done = state.cells.length;
    await persistMatrixRun(runId, state);

    const needsImage = !spec.skip_image && isGeminiConfigured;
    if (needsImage) {
      if (labBudgetRemainingOre() < LAB_IMAGE_COST_ORE) {
        state.status = "aborted_budget";
        state.error = "Lab-daglig bildebudsjett tomt.";
        state.finished_at = new Date().toISOString();
        state.log.push(state.error);
        await persistMatrixRun(runId, state);
        await writeMatrixReports(runId, state);
        return false;
      }
      const spent = state.matrix_image_ore_spent ?? 0;
      if (spent + LAB_IMAGE_COST_ORE > maxCostOre) {
        state.status = "aborted_budget";
        state.error = `Run avbrutt: max_cost_ore (${maxCostOre}) ville overskrides.`;
        state.finished_at = new Date().toISOString();
        state.log.push(state.error);
        await persistMatrixRun(runId, state);
        await writeMatrixReports(runId, state);
        return false;
      }
    }

    const body = specToBody(spec, forceRegenerate);
    const key = cacheKeyFromBody(body);
    if (!forceRegenerate && labCache.has(key)) {
      const cached = labCache.get(key)!;
      const cell: MatrixRunCell = {
        cell_id: spec.cell_id,
        stage: spec.stage,
        variant: spec.variant,
        relation: spec.relation,
        keywords: spec.keywords,
        style: spec.style,
        sms_hook_count: spec.sms_hook_count,
        skip_image: spec.skip_image,
        greeting_title: cached.greeting.title,
        sms_text: cached.sms_text,
        image_prompt: cached.image.prompt,
        image_bytes: cached.image.bytes,
        generate_snapshot: { cache_hit: true },
      };
      try {
        cell.score = await scoreCellFromGenerate(spec, cached);
      } catch (e) {
        cell.error = `score: ${String(e)}`;
      }
      state.cells.push(cell);
      state.done = state.cells.length;
      await persistMatrixRun(runId, state);
      continue;
    }

    const gen = await executeLabGenerate(body, ip);
    if (!gen.ok) {
      const cell: MatrixRunCell = {
        cell_id: spec.cell_id,
        stage: spec.stage,
        variant: spec.variant,
        relation: spec.relation,
        keywords: spec.keywords,
        style: spec.style,
        sms_hook_count: spec.sms_hook_count,
        skip_image: spec.skip_image,
        error: gen.message ?? gen.error,
      };
      if (gen.partial) {
        cell.greeting_title = gen.partial.greeting.title;
        cell.sms_text = gen.partial.sms_text;
        cell.image_bytes = 0;
        try {
          const tmp: LabCacheValue = {
            greeting: gen.partial.greeting,
            image: { url: "", prompt: "", model: "none", latency_ms: 0, bytes: 0 },
            sms_text: gen.partial.sms_text,
            sms_variants: gen.partial.sms_variants,
            link_preview: gen.partial.link_preview,
            created_at: new Date().toISOString(),
          };
          cell.score = await scoreCellFromGenerate(spec, tmp);
        } catch {
          /* ignore */
        }
      }
      state.cells.push(cell);
      state.done = state.cells.length;
      state.log.push(`Feil: ${cell.error}`);
      await persistMatrixRun(runId, state);
      continue;
    }

    if (needsImage && !gen.cache_hit) {
      state.matrix_image_ore_spent = (state.matrix_image_ore_spent ?? 0) + LAB_IMAGE_COST_ORE;
    }

    const d = gen.data;
    const cell: MatrixRunCell = {
      cell_id: spec.cell_id,
      stage: spec.stage,
      variant: spec.variant,
      relation: spec.relation,
      keywords: spec.keywords,
      style: spec.style,
      sms_hook_count: spec.sms_hook_count,
      skip_image: spec.skip_image,
      greeting_title: d.greeting.title,
      sms_text: d.sms_text,
      image_prompt: d.image.prompt,
      image_bytes: d.image.bytes,
      generate_snapshot: { cache_hit: gen.cache_hit },
    };
    try {
      cell.score = await scoreCellFromGenerate(spec, d);
    } catch (e) {
      cell.error = `score: ${String(e)}`;
    }
    state.cells.push(cell);
    state.done = state.cells.length;
    await persistMatrixRun(runId, state);
  }

  return true;
}

const MATRIX_ALL_TOTAL = 11 + 33 + 20 + 24 + 8;

/**
 * Hvilke matrix-celler som gjenstår, i riktig rekkefølge.
 * Ved retry_failed muteres state.cells (feilede rader fjernes).
 */
function collectRemainingSpecs(state: MatrixRunState, retryFailed: boolean): LabMatrixCellSpec[] {
  if (retryFailed) {
    state.cells = state.cells.filter((c) => !c.error);
  }
  const done = new Set(state.cells.map((c) => c.cell_id));

  if (state.stage === "all") {
    const out: LabMatrixCellSpec[] = [];
    const a = buildStageACells();
    const b = buildStageBCells();
    for (const s of a) {
      if (!done.has(s.cell_id)) out.push(s);
    }
    for (const s of b) {
      if (!done.has(s.cell_id)) out.push(s);
    }
    const aComplete = a.every((s) => done.has(s.cell_id));
    const bComplete = b.every((s) => done.has(s.cell_id));
    if (!aComplete || !bComplete) {
      return out;
    }
    const top = ensureTop4(
      computeTopFromStageB(
        state.cells
          .filter((c) => c.stage === "B")
          .map((c) => ({
            variant: c.variant as Variant,
            style: c.style,
            score: c.score ?? null,
          })),
      ),
    );
    for (const s of buildStageCCells(top)) {
      if (!done.has(s.cell_id)) out.push(s);
    }
    for (const s of buildStageDCells(top)) {
      if (!done.has(s.cell_id)) out.push(s);
    }
    for (const s of buildStageECells(top)) {
      if (!done.has(s.cell_id)) out.push(s);
    }
    return out;
  }

  const st = state.stage as LabMatrixStageId;
  let specs: LabMatrixCellSpec[] = [];
  if (st === "A") specs = buildStageACells();
  else if (st === "B") specs = buildStageBCells();
  else {
    const top = ensureTop4(computeTopFromStageB([]));
    if (st === "C") specs = buildStageCCells(top);
    else if (st === "D") specs = buildStageDCells(top);
    else specs = buildStageECells(top);
  }
  return specs.filter((s) => !done.has(s.cell_id));
}

async function finalizeMatrixRunSuccess(runId: string, logLine: string) {
  const fin = matrixRuns.get(runId);
  if (!fin) return;
  if (fin.status === "aborted_budget") return;
  fin.status = "completed";
  fin.finished_at = new Date().toISOString();
  fin.done = fin.cells.length;
  fin.log.push(logLine);
  matrixRuns.set(runId, fin);
  await persistMatrixRun(runId, fin);
  await writeMatrixReports(runId, fin);
}

async function resumeMatrixRun(
  runId: string,
  maxCostOre: number,
  forceRegenerate: boolean,
  retryFailed: boolean,
  ip: string,
) {
  try {
    const state = (await readMatrixRunFromDisk(runId)) ?? matrixRuns.get(runId);
    if (!state) {
      logWarn("lab_matrix_resume_not_found", { runId });
      return;
    }
    if (state.status === "failed" || state.status === "aborted_budget") {
      state.status = "running";
      state.error = undefined;
      state.finished_at = undefined;
    } else {
      state.status = "running";
    }
    state.log.push(
      `Gjenopptatt: retry_failed=${retryFailed}, max_cost_ore=${maxCostOre}, force_regenerate=${forceRegenerate}`,
    );
    matrixRuns.set(runId, state);

    const remaining = collectRemainingSpecs(state, retryFailed);
    await persistMatrixRun(runId, state);

    if (remaining.length === 0) {
      await finalizeMatrixRunSuccess(runId, "Ingen celler gjenstår — markert ferdig.");
      return;
    }

    const ok = await appendMatrixSpecs(runId, remaining, maxCostOre, forceRegenerate, ip);
    const fin = matrixRuns.get(runId);
    if (!fin) return;
    if (ok && fin.status === "running") {
      await finalizeMatrixRunSuccess(
        runId,
        fin.stage === "all" ? "Stage all ferdig (gjenopptak)." : "Ferdig (gjenopptak).",
      );
    }
  } catch (e) {
    const st = matrixRuns.get(runId);
    if (st) {
      st.status = "failed";
      st.error = String(e);
      st.finished_at = new Date().toISOString();
      await persistMatrixRun(runId, st);
    }
    logError("lab_matrix_resume_failed", { runId, error: String(e) });
  }
}

async function startMatrixRun(
  runId: string,
  stage: z.infer<typeof matrixBodySchema>["stage"],
  maxCostOre: number,
  forceRegenerate: boolean,
  ip: string,
) {
  let specs: LabMatrixCellSpec[] = [];
  let total = 0;

  if (stage === "A") {
    specs = buildStageACells();
    total = specs.length;
  } else if (stage === "B") {
    specs = buildStageBCells();
    total = specs.length;
  } else if (stage === "C" || stage === "D" || stage === "E") {
    const top = ensureTop4(computeTopFromStageB([]));
    if (stage === "C") specs = buildStageCCells(top);
    else if (stage === "D") specs = buildStageDCells(top);
    else specs = buildStageECells(top);
    total = specs.length;
  } else if (stage === "all") {
    specs = [];
    total = MATRIX_ALL_TOTAL;
  }

  const state: MatrixRunState = {
    run_id: runId,
    stage,
    status: "running",
    total,
    done: 0,
    log: [`Startet stage=${stage}, celler=${total}, max_cost_ore=${maxCostOre}`],
    cells: [],
    started_at: new Date().toISOString(),
    matrix_image_ore_spent: 0,
  };
  matrixRuns.set(runId, state);
  await persistMatrixRun(runId, state);

  try {
    if (stage === "all") {
      if (!(await appendMatrixSpecs(runId, buildStageACells(), maxCostOre, forceRegenerate, ip))) return;
      if (!(await appendMatrixSpecs(runId, buildStageBCells(), maxCostOre, forceRegenerate, ip))) return;

      const st = matrixRuns.get(runId)!;
      const top = ensureTop4(
        computeTopFromStageB(
          st.cells
            .filter((c) => c.stage === "B")
            .map((c) => ({
              variant: c.variant as Variant,
              style: c.style,
              score: c.score ?? null,
            })),
        ),
      );

      if (!(await appendMatrixSpecs(runId, buildStageCCells(top), maxCostOre, forceRegenerate, ip))) return;
      if (!(await appendMatrixSpecs(runId, buildStageDCells(top), maxCostOre, forceRegenerate, ip))) return;
      if (!(await appendMatrixSpecs(runId, buildStageECells(top), maxCostOre, forceRegenerate, ip))) return;

      const fin = matrixRuns.get(runId)!;
      fin.status = "completed";
      fin.finished_at = new Date().toISOString();
      fin.done = fin.cells.length;
      fin.log.push("Stage all ferdig.");
      matrixRuns.set(runId, fin);
      await persistMatrixRun(runId, fin);
      await writeMatrixReports(runId, fin);
      return;
    }

    const ok = await appendMatrixSpecs(runId, specs, maxCostOre, forceRegenerate, ip);
    const fin = matrixRuns.get(runId);
    if (!fin) return;
    if (ok && fin.status === "running") {
      fin.status = "completed";
      fin.finished_at = new Date().toISOString();
      fin.done = fin.cells.length;
      fin.log.push("Ferdig.");
      matrixRuns.set(runId, fin);
      await persistMatrixRun(runId, fin);
      await writeMatrixReports(runId, fin);
    }
  } catch (e) {
    const st = matrixRuns.get(runId);
    if (st) {
      st.status = "failed";
      st.error = String(e);
      st.finished_at = new Date().toISOString();
      await persistMatrixRun(runId, st);
    }
    logError("lab_matrix_failed", { runId, error: String(e) });
  }
}

export const labRoute = new Hono();

labRoute.get("/image/:hash", async (c) => {
  const hash = c.req.param("hash");
  if (!/^[a-f0-9]{64}$/.test(hash)) return c.body(null, 400);
  const abs = join(LAB_IMAGE_DIR, `${hash}.webp`);
  try {
    const bytes = await readFile(abs);
    c.header("Content-Type", "image/webp");
    c.header("Cache-Control", "public, max-age=31536000, immutable");
    return c.body(bytes);
  } catch {
    return c.body(null, 404);
  }
});

labRoute.post("/generate", async (c) => {
  const ip =
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || c.req.header("x-real-ip") || "unknown";

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_json" }, 400);
  }

  const parsed = labBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "validation_failed", issues: parsed.error.flatten() }, 400);
  }

  const data = parsed.data;
  const key = cacheKeyFromBody(data);
  if (!data.force_regenerate && labCache.has(key)) {
    logEvent("lab_cache_hit", { key: key.slice(0, 16), ip });
    return c.json({ ...labCache.get(key)!, cache_hit: true });
  }

  const result = await executeLabGenerate(data, ip);
  if (!result.ok) {
    if (result.partial) {
      return c.json(
        {
          error: result.error,
          message: result.message,
          partial: result.partial,
        },
        result.status as ContentfulStatusCode,
      );
    }
    return c.json(
      { error: result.error, message: result.message },
      result.status as ContentfulStatusCode,
    );
  }

  const { data: out, cache_hit } = result;
  if (!isGeminiConfigured && !(data.skip_image ?? false)) {
    return c.json({ ...out, cache_hit, warning: "Gemini ikke konfigurert — ingen bilde generert." });
  }
  return c.json({ ...out, cache_hit });
});

labRoute.post("/score", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_json" }, 400);
  }
  const parsed = scoreBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "validation_failed", issues: parsed.error.flatten() }, 400);
  }
  try {
    const score = await scoreLabCell({
      variant: parsed.data.variant as Variant,
      relation: parsed.data.relation,
      recipient_name: parsed.data.recipient_name,
      sender_name: parsed.data.sender_name,
      keywords: parsed.data.keywords,
      greeting_title: parsed.data.greeting.title,
      greeting_body_md: parsed.data.greeting.body_md,
      greeting_style: parsed.data.greeting.style,
      image_prompt: parsed.data.image.prompt,
      image_model: parsed.data.image.model,
      image_bytes: parsed.data.image.bytes,
      sms_variants: parsed.data.sms_variants,
      notes: parsed.data.notes,
    });
    logEvent("lab_score_ok", { variant: parsed.data.variant });
    return c.json({ score });
  } catch (e) {
    logError("lab_score_failed", { error: String(e) });
    return c.json({ error: "score_failed", message: String(e) }, 500);
  }
});

labRoute.post("/matrix", async (c) => {
  const ip =
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || c.req.header("x-real-ip") || "unknown";
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_json" }, 400);
  }
  const parsed = matrixBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "validation_failed", issues: parsed.error.flatten() }, 400);
  }

  const runId = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
  const maxCost = parsed.data.max_cost_ore ?? LAB_DAILY_BUDGET_ORE;

  void startMatrixRun(runId, parsed.data.stage, maxCost, parsed.data.force_regenerate ?? false, ip);

  return c.json({ run_id: runId, stage: parsed.data.stage, max_cost_ore: maxCost });
});

labRoute.post("/matrix/resume", async (c) => {
  const ip =
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || c.req.header("x-real-ip") || "unknown";
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_json" }, 400);
  }
  const parsed = matrixResumeSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "validation_failed", issues: parsed.error.flatten() }, 400);
  }

  const runId = parsed.data.run_id;
  if (runId.includes("..") || runId.includes("/")) return c.json({ error: "bad_run_id" }, 400);

  if (matrixRunLocks.has(runId)) {
    return c.json({ error: "resume_in_progress", message: "Denne kjøringen gjenopptas allerede." }, 409);
  }

  const onDisk = await readMatrixRunFromDisk(runId);
  if (!onDisk) {
    return c.json({ error: "not_found", message: `Fant ikke lab-runs/${runId}/cells.json` }, 404);
  }

  const maxCost = parsed.data.max_cost_ore ?? LAB_DAILY_BUDGET_ORE;
  matrixRunLocks.add(runId);
  void resumeMatrixRun(
    runId,
    maxCost,
    parsed.data.force_regenerate ?? false,
    parsed.data.retry_failed ?? false,
    ip,
  ).finally(() => {
    matrixRunLocks.delete(runId);
  });

  return c.json({
    ok: true,
    run_id: runId,
    resumed: true,
    max_cost_ore: maxCost,
  });
});

labRoute.get("/matrix/:runId", async (c) => {
  const runId = c.req.param("runId");
  if (!runId || runId.includes("..") || runId.includes("/")) return c.json({ error: "bad_run_id" }, 400);
  let state = matrixRuns.get(runId);
  if (!state) {
    const fromDisk = await readMatrixRunFromDisk(runId);
    if (fromDisk) {
      matrixRuns.set(runId, fromDisk);
      state = fromDisk;
    }
  }
  if (!state) return c.json({ error: "not_found" }, 404);
  return c.json(state);
});

labRoute.get("/matrix/:runId/report.md", async (c) => {
  const runId = c.req.param("runId");
  if (!runId || runId.includes("..")) return c.body(null, 400);
  try {
    const md = await readFile(join(LAB_RUNS_DIR, runId, "report.md"), "utf8");
    c.header("Content-Type", "text/markdown; charset=utf-8");
    return c.body(md);
  } catch {
    return c.body(null, 404);
  }
});

labRoute.get("/matrix/:runId/report.html", async (c) => {
  const runId = c.req.param("runId");
  if (!runId || runId.includes("..")) return c.body(null, 400);
  try {
    const html = await readFile(join(LAB_RUNS_DIR, runId, "report.html"), "utf8");
    c.header("Content-Type", "text/html; charset=utf-8");
    return c.body(html);
  } catch {
    return c.body(null, 404);
  }
});
