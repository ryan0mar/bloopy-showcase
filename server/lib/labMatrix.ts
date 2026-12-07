/**
 * Matrix-spesifikasjoner for Lab batch / CLI — delt mellom server og dokumentasjon.
 */
import type { Variant } from "./claude.js";
import type { ImageStyle } from "./gemini.js";

export const ALL_VARIANTS: readonly Variant[] = [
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
] as const;

/** Plan: Mamma, Kjæresten, Venn, Kollega, Crush */
export const RELATION_ARCHETYPES = ["Mamma", "Kjæresten", "Venn", "Kollega", "Crush"] as const;

export type RelationArchetype = (typeof RELATION_ARCHETYPES)[number];

export type KeywordArchetype = "spesifikk" | "abstrakt" | "humoristisk";

export const KEYWORD_ARCHETYPES: Record<Variant, Record<KeywordArchetype, [string, string, string]>> = {
  takk: {
    spesifikk: ["latter", "kaffe", "tålmodig"],
    abstrakt: ["støttende", "raus", "trygg"],
    humoristisk: ["snorker", "sengevarmer", "kaffespiller"],
  },
  romantic: {
    spesifikk: ["morgenkaffe", "hånden", "fredagsvin"],
    abstrakt: ["nærhet", "rolig", "hjem"],
    humoristisk: ["surpomp", "GPS-feil", "dårlig sang"],
  },
  oppmuntring: {
    spesifikk: ["intervjuet", "søvnløs", "gåtur"],
    abstrakt: ["mot", "styrke", "tid"],
    humoristisk: ["panikkpizza", "koffein", "kaosdag"],
  },
  humor: {
    spesifikk: ["klesskap", "taco", "selfie"],
    abstrakt: ["kaos", "glede", "vri"],
    humoristisk: ["snorking", "plantemorder", "forsinket"],
  },
  bursdagshilsen: {
    spesifikk: ["kake", "gave", "fest"],
    abstrakt: ["feiring", "glede", "år"],
    humoristisk: ["alder", "ballong", "dårlig dans"],
  },
  savner: {
    spesifikk: ["telefon", "kaffe", "gangen"],
    abstrakt: ["nærhet", "stillhet", "minne"],
    humoristisk: ["tom kjøleskap", "dårlige vitser", "din latter"],
  },
  beklager: {
    spesifikk: ["melding", "møte", "glemte"],
    abstrakt: ["ansvar", "respekt", "tid"],
    humoristisk: ["kaosdag", "notifikasjon", "autopilot"],
  },
  kondolanse: {
    spesifikk: ["minne", "varme", "familie"],
    abstrakt: ["sorg", "fred", "omsorg"],
    humoristisk: ["latter", "kaffe", "stillferd"],
  },
  lykketil: {
    spesifikk: ["eksamen", "presentasjon", "reise"],
    abstrakt: ["fokus", "ro", "mål"],
    humoristisk: ["nervene", "heldighetstrøye", "siste øving"],
  },
  gratulerer: {
    spesifikk: ["jobb", "ring", "fest"],
    abstrakt: ["stolthet", "ny start", "glede"],
    humoristisk: ["kork", "talen", "dårlig dans"],
  },
  godbedring: {
    spesifikk: ["teppe", "hoste", "søvn"],
    abstrakt: ["hvile", "bedring", "omsorg"],
    humoristisk: ["serier", "isbit", "sjokolade"],
  },
};

/** Korte instruksjoner til SMS-hook-generering (ikke ferdige malstrenger). */
export const SMS_HOOK_PROMPT_IDS = [
  "neutral_curious",
  "from_friend",
  "intrigue_no_emoji",
  "direct_emotional",
  "playful",
] as const;

export type SmsHookPromptId = (typeof SMS_HOOK_PROMPT_IDS)[number];

export const SMS_HOOK_PROMPTS: Record<SmsHookPromptId, string> = {
  neutral_curious:
    "Nysgjerrig, rolig, uten emoji. Én kort setning som inviterer til å åpne lenken — som en ekte melding.",
  from_friend:
    "Lun vennlig tone, som om du sender fra telefonen din. Én setning, maks én enkel emoji tillatt.",
  intrigue_no_emoji:
    "Skap mild nysgjerrighet uten clickbait og uten emoji. Seriøst, trygt, menneskelig.",
  direct_emotional:
    "Direkte og varm — si at det er personlig, uten å overdrive. Kort og troverdig.",
  playful:
    "Litt leken, men fortsatt voksen og respektfull. Ikke sarkasme som kan misforstås.",
};

export const MATRIX_STYLES: readonly ImageStyle[] = ["warm", "modern", "festive"] as const;

/** To relasjoner for stage D/E — variert, ikke romantisk begge. */
export const RELATIONS_FOR_DE: readonly [RelationArchetype, RelationArchetype] = ["Venn", "Kollega"];

export type LabMatrixStageId = "A" | "B" | "C" | "D" | "E";

export type LabMatrixCellSpec = {
  cell_id: string;
  stage: LabMatrixStageId;
  variant: Variant;
  relation: string;
  recipient_name: string;
  sender_name?: string;
  keywords: [string, string, string];
  style?: ImageStyle;
  sms_hook_count: number;
  skip_image: boolean;
};

const RECIPIENT = "Kari";
const SENDER = "Ola";

function cid(stage: LabMatrixStageId, parts: string[]): string {
  return `${stage}_${parts.join("_")}`.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 120);
}

/** Stage A — 11 varianter × én default-akse. */
export function buildStageACells(): LabMatrixCellSpec[] {
  const rel = RELATION_ARCHETYPES[2]; // Venn
  return ALL_VARIANTS.map((variant) => ({
    cell_id: cid("A", [variant]),
    stage: "A",
    variant,
    relation: rel,
    recipient_name: RECIPIENT,
    sender_name: SENDER,
    keywords: KEYWORD_ARCHETYPES[variant].spesifikk,
    style: undefined,
    sms_hook_count: 1,
    skip_image: false,
  }));
}

/** Stage B — 11 × 3 styles. */
export function buildStageBCells(): LabMatrixCellSpec[] {
  const rel = RELATION_ARCHETYPES[2];
  const out: LabMatrixCellSpec[] = [];
  for (const variant of ALL_VARIANTS) {
    for (const style of MATRIX_STYLES) {
      out.push({
        cell_id: cid("B", [variant, style]),
        stage: "B",
        variant,
        relation: rel,
        recipient_name: RECIPIENT,
        sender_name: SENDER,
        keywords: KEYWORD_ARCHETYPES[variant].spesifikk,
        style,
        sms_hook_count: 1,
        skip_image: false,
      });
    }
  }
  return out;
}

export type StageBTop = {
  topVariants: Variant[];
  bestStyleByVariant: Partial<Record<Variant, ImageStyle>>;
};

/**
 * Velg topp 4 varianter ut fra Stage B-celler (høyeste overall_send blant de tre stilene per variant).
 */
export function computeTopFromStageB(
  cells: { variant: Variant; style?: string; score?: { overall_send_likelihood: number } | null }[],
): StageBTop {
  const byVariant = new Map<Variant, { best: number; style: ImageStyle }>();
  for (const c of cells) {
    if (!c.score) continue;
    const st = (c.style ?? "warm") as ImageStyle;
    const cur = byVariant.get(c.variant);
    const val = c.score.overall_send_likelihood;
    if (!cur || val > cur.best) {
      byVariant.set(c.variant, { best: val, style: st });
    }
  }
  const ranked = ALL_VARIANTS.map((v) => ({
    variant: v,
    best: byVariant.get(v)?.best ?? -1,
    style: byVariant.get(v)?.style ?? ("warm" as ImageStyle),
  }))
    .filter((x) => x.best >= 0)
    .sort((a, b) => b.best - a.best);
  const topVariants = ranked.slice(0, 4).map((r) => r.variant);
  const bestStyleByVariant: Partial<Record<Variant, ImageStyle>> = {};
  for (const r of ranked) {
    bestStyleByVariant[r.variant] = r.style;
  }
  return { topVariants, bestStyleByVariant };
}

/** Stage C — top 4 × beste stil × alle 5 relasjoner. */
export function buildStageCCells(top: StageBTop): LabMatrixCellSpec[] {
  const out: LabMatrixCellSpec[] = [];
  for (const variant of top.topVariants) {
    const style = top.bestStyleByVariant[variant] ?? "warm";
    for (const relation of RELATION_ARCHETYPES) {
      out.push({
        cell_id: cid("C", [variant, relation]),
        stage: "C",
        variant,
        relation,
        recipient_name: RECIPIENT,
        sender_name: SENDER,
        keywords: KEYWORD_ARCHETYPES[variant].spesifikk,
        style,
        sms_hook_count: 1,
        skip_image: false,
      });
    }
  }
  return out;
}

/** Stage D — top 4 × beste stil × 2 relasjoner × 3 keyword-arketyper. */
export function buildStageDCells(top: StageBTop): LabMatrixCellSpec[] {
  const out: LabMatrixCellSpec[] = [];
  const kws: KeywordArchetype[] = ["spesifikk", "abstrakt", "humoristisk"];
  for (const variant of top.topVariants) {
    const style = top.bestStyleByVariant[variant] ?? "warm";
    for (const relation of RELATIONS_FOR_DE) {
      for (const kw of kws) {
        out.push({
          cell_id: cid("D", [variant, relation, kw]),
          stage: "D",
          variant,
          relation,
          recipient_name: RECIPIENT,
          sender_name: SENDER,
          keywords: KEYWORD_ARCHETYPES[variant][kw],
          style,
          sms_hook_count: 1,
          skip_image: false,
        });
      }
    }
  }
  return out;
}

/** Stage E — top 4 × 2 relasjoner, kun SMS (flere hooks), ingen bildekost. */
export function buildStageECells(top: StageBTop): LabMatrixCellSpec[] {
  const out: LabMatrixCellSpec[] = [];
  for (const variant of top.topVariants) {
    const style = top.bestStyleByVariant[variant] ?? "warm";
    for (const relation of RELATIONS_FOR_DE) {
      out.push({
        cell_id: cid("E", [variant, relation]),
        stage: "E",
        variant,
        relation,
        recipient_name: RECIPIENT,
        sender_name: SENDER,
        keywords: KEYWORD_ARCHETYPES[variant].spesifikk,
        style,
        sms_hook_count: 5,
        skip_image: true,
      });
    }
  }
  return out;
}

export function estimatedImageCellsForStage(stage: LabMatrixStageId | "all"): number {
  if (stage === "A") return 11;
  if (stage === "B") return 33;
  if (stage === "C") return 20;
  if (stage === "D") return 24;
  if (stage === "E") return 0;
  return 11 + 33 + 20 + 24;
}
