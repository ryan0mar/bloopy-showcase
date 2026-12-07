import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import RecipientPreview from "../../components/RecipientPreview";
import {
  labGenerate,
  labMatrixReportMd,
  labMatrixStart,
  labMatrixStatus,
  resolveCardImageUrl,
  type Greeting,
  type LabFormSnapshot,
  type LabGenerateRequest,
  type LabGenerateSuccess,
  type LabMatrixCell,
  type LabMatrixRun,
  type LabMatrixStage,
  type LabPartialPayload,
  type Variant,
} from "../../lib/api";

const STORAGE_RUNS = "bloopy-lab-runs-v1";
const STORAGE_TEMPLATES = "bloopy-lab-templates-v1";

const STYLE_CLASS = {
  warm: "from-amber-50 to-rose-100 border-rose-200",
  modern: "from-slate-50 to-indigo-100 border-indigo-200",
  festive: "from-yellow-50 to-pink-100 border-pink-200",
} as const;

function paletteForStyle(style: string | undefined): string {
  const k = style as keyof typeof STYLE_CLASS;
  return STYLE_CLASS[k] ?? STYLE_CLASS.warm;
}

const VARIANT_OPTIONS: { value: Variant; label: string }[] = [
  { value: "takk", label: "Takk" },
  { value: "romantic", label: "Romantisk" },
  { value: "oppmuntring", label: "Oppmuntring" },
  { value: "humor", label: "Humor" },
  { value: "bursdagshilsen", label: "Bursdag" },
  { value: "savner", label: "Savner" },
  { value: "beklager", label: "Beklager" },
  { value: "kondolanse", label: "Kondolanse" },
  { value: "lykketil", label: "Lykke til" },
  { value: "gratulerer", label: "Gratulerer" },
  { value: "godbedring", label: "God bedring" },
];

const FLOW_STEPS = ["relasjon", "tone", "hvem", "stikkord", "lab"] as const;
type FlowStep = (typeof FLOW_STEPS)[number];

const FLOW_LABEL: Record<FlowStep, string> = {
  relasjon: "Relasjon",
  tone: "Tone",
  hvem: "Hvem",
  stikkord: "Ord",
  lab: "Lab",
};

const LAB_RELATION_OPTIONS = [
  "Mamma",
  "Pappa",
  "Kjæresten",
  "Crush",
  "Venn",
  "Samboeren",
  "Bestevennen",
  "Bror",
  "Søster",
  "Bestemoren",
  "Bestefaren",
  "En kollega",
];

type LabRun = {
  id: string;
  createdAt: string;
  notes: string;
  form: LabFormSnapshot;
  data: LabGenerateSuccess;
  clientWarning?: string;
};

type SavedTemplate = {
  id: string;
  name: string;
  savedAt: string;
  exportPayload: Record<string, unknown>;
};

function partialToSuccess(p: LabPartialPayload): LabGenerateSuccess {
  return {
    greeting: p.greeting,
    image: { url: "", prompt: "", model: "(ingen)", latency_ms: 0, bytes: 0 },
    sms_text: p.sms_text,
    sms_variants: p.sms_variants,
    link_preview: p.link_preview,
    created_at: new Date().toISOString(),
  };
}

function loadRuns(): LabRun[] {
  try {
    const raw = localStorage.getItem(STORAGE_RUNS);
    if (!raw) return [];
    const arr = JSON.parse(raw) as LabRun[];
    return Array.isArray(arr) ? arr.slice(0, 40) : [];
  } catch {
    return [];
  }
}

function saveRuns(runs: LabRun[]) {
  try {
    localStorage.setItem(STORAGE_RUNS, JSON.stringify(runs.slice(0, 40)));
  } catch {
    /* ignore */
  }
}

function loadTemplates(): SavedTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_TEMPLATES);
    if (!raw) return [];
    const arr = JSON.parse(raw) as SavedTemplate[];
    return Array.isArray(arr) ? arr.slice(0, 30) : [];
  } catch {
    return [];
  }
}

function saveTemplates(t: SavedTemplate[]) {
  try {
    localStorage.setItem(STORAGE_TEMPLATES, JSON.stringify(t.slice(0, 30)));
  } catch {
    /* ignore */
  }
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function buildExportPayload(run: LabRun): Record<string, unknown> {
  return {
    exported_at: new Date().toISOString(),
    source: "bloopy-lab",
    input: run.form,
    result_summary: {
      greeting_model: run.data.greeting.model,
      image_model: run.data.image.model,
      cache_hit: run.data.cache_hit ?? false,
    },
    /** Lim inn som `systemPromptOverride` i `generateGreeting` (server/lib/claude.ts) ved behov. */
    text_system_prompt_override: run.form.text_system_prompt_override || null,
    /** Lim inn som `promptOverride` i `generateCardImage` (server/lib/gemini.ts) ved behov. */
    image_prompt_override: run.form.image_prompt_override || null,
    notes: run.notes.trim() || null,
  };
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function downloadJson(filename: string, obj: unknown) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

type LabMainTab = "flyt" | "batch";

export default function Lab() {
  const [mainTab, setMainTab] = useState<LabMainTab>("flyt");
  const [variant, setVariant] = useState<Variant>("takk");
  const [relation, setRelation] = useState("venn");
  const [recipientName, setRecipientName] = useState("Kari");
  const [senderName, setSenderName] = useState("Ola");
  const [kw1, setKw1] = useState("latter");
  const [kw2, setKw2] = useState("kaffe");
  const [kw3, setKw3] = useState("tur");
  const [style, setStyle] = useState<"" | Greeting["style"]>("");
  const [textOverride, setTextOverride] = useState("");
  const [imageOverride, setImageOverride] = useState("");
  const [forceRegenerate, setForceRegenerate] = useState(false);

  const [runs, setRuns] = useState<LabRun[]>(() => (typeof window !== "undefined" ? loadRuns() : []));
  const [templates, setTemplates] = useState<SavedTemplate[]>(() =>
    typeof window !== "undefined" ? loadTemplates() : [],
  );
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [inputStep, setInputStep] = useState<FlowStep>("relasjon");
  const [selectedRelationOption, setSelectedRelationOption] = useState<string>("Venn");

  const [batchStage, setBatchStage] = useState<LabMatrixStage>("A");
  const [batchMaxCost, setBatchMaxCost] = useState(5000);
  const [batchRunId, setBatchRunId] = useState<string | null>(null);
  const [batchRun, setBatchRun] = useState<LabMatrixRun | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  useEffect(() => {
    saveRuns(runs);
  }, [runs]);

  useEffect(() => {
    saveTemplates(templates);
  }, [templates]);

  useEffect(() => {
    if (!batchRunId) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const st = await labMatrixStatus(batchRunId);
        if (!cancelled) setBatchRun(st);
      } catch (e) {
        if (!cancelled) setBatchError(String(e));
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 2000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [batchRunId]);

  const snapshotForm = useCallback((): LabFormSnapshot => {
    const effectiveRelation = relation.trim() || selectedRelationOption;
    return {
      variant,
      relation: effectiveRelation,
      recipient_name: recipientName.trim(),
      sender_name: senderName.trim() || undefined,
      keywords: [kw1.trim(), kw2.trim(), kw3.trim()] as [string, string, string],
      style: style || undefined,
      text_system_prompt_override: textOverride.trim() || undefined,
      image_prompt_override: imageOverride.trim() || undefined,
      force_regenerate: forceRegenerate,
    };
  }, [
    variant,
    relation,
    selectedRelationOption,
    recipientName,
    senderName,
    kw1,
    kw2,
    kw3,
    style,
    textOverride,
    imageOverride,
    forceRegenerate,
  ]);

  const columns = useMemo(() => runs.slice(0, 3), [runs]);
  const history = useMemo(() => runs.slice(3), [runs]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  function stepIndex(step: FlowStep): number {
    return FLOW_STEPS.indexOf(step);
  }

  function canAdvanceFrom(step: FlowStep): boolean {
    if (step === "relasjon") return (relation.trim() || selectedRelationOption).trim().length > 0;
    if (step === "tone") return Boolean(variant);
    if (step === "hvem") return recipientName.trim().length > 0;
    if (step === "stikkord") return [kw1, kw2, kw3].every((k) => k.trim().length >= 2 && !/\s/.test(k.trim()));
    return true;
  }

  function nextStep() {
    setFormError(null);
    if (!canAdvanceFrom(inputStep)) {
      if (inputStep === "stikkord") {
        setFormError("Hvert stikkord må være minst 2 tegn og uten mellomrom.");
      } else if (inputStep === "hvem") {
        setFormError("Fyll inn mottaker før du går videre.");
      } else if (inputStep === "relasjon") {
        setFormError("Velg eller skriv en relasjon før du går videre.");
      }
      return;
    }
    const i = stepIndex(inputStep);
    if (i < FLOW_STEPS.length - 1) setInputStep(FLOW_STEPS[i + 1]);
  }

  function prevStep() {
    setFormError(null);
    const i = stepIndex(inputStep);
    if (i > 0) setInputStep(FLOW_STEPS[i - 1]);
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const snap = snapshotForm();
    if (snap.keywords.some((k) => k.length < 2)) {
      setFormError("Hvert stikkord må være minst 2 tegn.");
      return;
    }

    const body: LabGenerateRequest = {
      variant: snap.variant,
      relation: snap.relation,
      recipient_name: snap.recipient_name,
      sender_name: snap.sender_name,
      keywords: snap.keywords,
      style: snap.style,
      text_system_prompt_override: snap.text_system_prompt_override,
      image_prompt_override: snap.image_prompt_override,
      force_regenerate: snap.force_regenerate,
    };

    setLoading(true);
    const outcome = await labGenerate(body);
    setLoading(false);

    let data: LabGenerateSuccess;
    let clientWarning: string | undefined;

    if (outcome.ok) {
      data = outcome.data;
      if (data.warning) clientWarning = data.warning;
    } else if (outcome.partial) {
      data = partialToSuccess(outcome.partial);
      clientWarning =
        outcome.message ||
        (outcome.error === "lab_budget_exhausted"
          ? "Lab-budsjett oppbrukt — viser tekst uten nytt bilde."
          : outcome.error === "image_failed"
            ? "Bildegenerering feilet — viser tekst og SMS."
            : `Feil (${outcome.status}): ${outcome.error}`);
    } else {
      setFormError(outcome.message || outcome.error || "Ukjent feil");
      return;
    }

    const run: LabRun = {
      id: newId(),
      createdAt: new Date().toISOString(),
      notes: "",
      form: snap,
      data,
      clientWarning,
    };
    setRuns((prev) => [run, ...prev]);
  }

  function updateRunNotes(id: string, notes: string) {
    setRuns((prev) => prev.map((r) => (r.id === id ? { ...r, notes } : r)));
  }

  async function handleExport(run: LabRun) {
    const payload = buildExportPayload(run);
    const text = JSON.stringify(payload, null, 2);
    const copied = await copyText(text);
    downloadJson(`bloopy-lab-mal-${run.form.variant}-${run.id.slice(0, 8)}.json`, payload);
    showToast(copied ? "Eksportert: JSON-fil lastet ned + kopiert til utklippstavlen." : "Eksportert: JSON-fil lastet ned.");
  }

  function handleSaveTemplate(run: LabRun) {
    const name = window.prompt("Navn på malen (lagres lokalt):", `Mal ${run.form.variant}`);
    if (name == null || !name.trim()) return;
    const exportPayload = buildExportPayload(run);
    const t: SavedTemplate = {
      id: newId(),
      name: name.trim(),
      savedAt: new Date().toISOString(),
      exportPayload,
    };
    setTemplates((prev) => [t, ...prev]);
    showToast(`Mal «${t.name}» lagret i denne nettleseren.`);
  }

  function greetingForPreview(g: LabGenerateSuccess["greeting"]): Greeting {
    return {
      title: g.title,
      body_md: g.body_md,
      style: (["warm", "modern", "festive"].includes(g.style) ? g.style : "warm") as Greeting["style"],
    };
  }

  async function startBatchMatrix() {
    setBatchError(null);
    setBatchBusy(true);
    setBatchRun(null);
    try {
      const { run_id } = await labMatrixStart({
        stage: batchStage,
        max_cost_ore: batchMaxCost,
        force_regenerate: forceRegenerate,
      });
      setBatchRunId(run_id);
      showToast(`Matrix startet: ${run_id}`);
    } catch (e) {
      setBatchError(String(e));
    } finally {
      setBatchBusy(false);
    }
  }

  async function downloadBatchReport() {
    if (!batchRunId) return;
    try {
      const md = await labMatrixReportMd(batchRunId);
      const blob = new Blob([md], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lab-matrix-${batchRunId}-report.md`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("report.md lastet ned.");
    } catch (e) {
      setBatchError(String(e));
    }
  }

  const batchCellsByVariant = useMemo(() => {
    const cells = batchRun?.cells ?? [];
    const m = new Map<string, LabMatrixCell[]>();
    for (const c of cells) {
      const arr = m.get(c.variant) ?? [];
      arr.push(c);
      m.set(c.variant, arr);
    }
    return m;
  }, [batchRun?.cells]);

  return (
    <div className="min-h-full bg-cream-50 pb-16">
      <header className="sticky top-0 z-20 border-b border-ink-500/10 bg-cream-50/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="font-display text-xl font-normal text-ink-900">Bloopy Lab</h1>
            <p className="text-xs text-ink-500">Internt iterasjonsmiljø — ingen ordre, ingen SMS sendes.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-full border border-ink-500/15 bg-white/80 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMainTab("flyt")}
                className={
                  mainTab === "flyt"
                    ? "rounded-full bg-ink-900 px-3 py-1.5 text-cream-50"
                    : "rounded-full px-3 py-1.5 text-ink-700"
                }
              >
                Flyt
              </button>
              <button
                type="button"
                onClick={() => setMainTab("batch")}
                className={
                  mainTab === "batch"
                    ? "rounded-full bg-ink-900 px-3 py-1.5 text-cream-50"
                    : "rounded-full px-3 py-1.5 text-ink-700"
                }
              >
                Batch
              </button>
            </div>
            <Link
              to="/"
              className="rounded-full border border-ink-500/15 bg-white/80 px-4 py-2 text-sm font-medium text-ink-800 hover:border-blush-400"
            >
              Til forsiden
            </Link>
          </div>
        </div>
      </header>

      {toast && (
        <div
          className="fixed bottom-6 left-1/2 z-50 max-w-md -translate-x-1/2 rounded-xl border border-ink-500/10 bg-ink-900 px-4 py-3 text-sm text-cream-50 shadow-lg"
          role="status"
        >
          {toast}
        </div>
      )}

      {mainTab === "batch" && (
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
          <section className="rounded-2xl border border-ink-500/10 bg-white/70 p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-ink-900">Matrix-batch</h2>
            <p className="mt-1 text-xs text-ink-500">
              Kjører server-side sweep med automatisk scoring. Krever LAB_ENABLED=1 og API som når /api/lab.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="grid gap-1 text-xs font-medium text-ink-600">
                Preset (stage)
                <select
                  value={batchStage}
                  onChange={(e) => setBatchStage(e.target.value as LabMatrixStage)}
                  className="rounded-lg border border-ink-500/15 bg-white px-2 py-2 text-sm"
                >
                  <option value="A">A — Smoke (11)</option>
                  <option value="B">B — Stiler (33)</option>
                  <option value="C">C — Relasjoner (20, topp 4 fra B)</option>
                  <option value="D">D — Nøkkelord (24)</option>
                  <option value="E">E — SMS-only (8)</option>
                  <option value="all">Alle A→E</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-medium text-ink-600">
                max_cost_ore (bilde)
                <input
                  type="number"
                  min={30}
                  value={batchMaxCost}
                  onChange={(e) => setBatchMaxCost(Number(e.target.value) || 5000)}
                  className="rounded-lg border border-ink-500/15 bg-white px-2 py-2 text-sm"
                />
              </label>
              <label className="flex items-end gap-2 pb-1 text-sm text-ink-800">
                <input
                  type="checkbox"
                  checked={forceRegenerate}
                  onChange={(e) => setForceRegenerate(e.target.checked)}
                />
                Tving regenerering
              </label>
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => void startBatchMatrix()}
                  className="w-full rounded-xl bg-ink-900 px-4 py-2 text-sm font-semibold text-cream-50 hover:bg-blush-600 disabled:opacity-50"
                >
                  {batchBusy ? "Starter…" : "Start batch"}
                </button>
              </div>
            </div>
            {batchError && (
              <div className="mt-3 rounded-lg bg-blush-100/90 px-3 py-2 text-sm text-blush-800">{batchError}</div>
            )}
          </section>

          {batchRun && (
            <section className="rounded-2xl border border-ink-500/10 bg-white/70 p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink-900">
                  Kjøring <code className="text-xs">{batchRun.run_id}</code> — {batchRun.status}
                </h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void downloadBatchReport()}
                    disabled={batchRun.status === "running"}
                    className="rounded-lg border border-ink-500/20 bg-white px-3 py-1.5 text-xs font-semibold text-ink-800 disabled:opacity-40"
                  >
                    Eksporter report.md
                  </button>
                </div>
              </div>
              <p className="mt-2 text-xs text-ink-600">
                Fremdrift: {batchRun.done}/{batchRun.total} · bilde-øre (run): {batchRun.matrix_image_ore_spent ?? 0}
              </p>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-ink-500/10">
                <div
                  className="h-full bg-blush-500 transition-all"
                  style={{ width: `${batchRun.total ? Math.min(100, (100 * batchRun.done) / batchRun.total) : 0}%` }}
                />
              </div>
              {batchRun.log.length > 0 && (
                <pre className="mt-3 max-h-40 overflow-auto rounded-lg bg-ink-900/5 p-2 text-[10px] leading-relaxed text-ink-700">
                  {batchRun.log.slice(-24).join("\n")}
                </pre>
              )}

              <h3 className="mt-6 text-xs font-semibold uppercase tracking-wider text-ink-500">Resultat per variant</h3>
              <div className="mt-3 space-y-6">
                {[...batchCellsByVariant.entries()].map(([v, list]) => (
                  <div key={v}>
                    <p className="mb-2 text-sm font-semibold text-ink-900">{v}</p>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {list.map((c) => (
                        <div
                          key={c.cell_id}
                          className="rounded-xl border border-ink-500/10 bg-white/80 p-3 text-xs shadow-sm"
                        >
                          <div className="font-mono text-[10px] text-ink-500">{c.cell_id}</div>
                          {c.error ? (
                            <div className="mt-1 text-blush-700">{c.error}</div>
                          ) : (
                            <>
                              <div className="mt-1 text-ink-800">
                                overall:{" "}
                                <strong>{c.score?.overall_send_likelihood ?? "—"}</strong> · stage {c.stage}
                              </div>
                              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-500/10">
                                <div
                                  className="h-full bg-emerald-500"
                                  style={{
                                    width: `${((c.score?.overall_send_likelihood ?? 0) / 10) * 100}%`,
                                  }}
                                />
                              </div>
                              <p className="mt-2 line-clamp-2 text-ink-600">{c.greeting_title ?? "—"}</p>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {mainTab === "flyt" && (
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 lg:grid-cols-[minmax(280px,360px)_1fr]">
        <form
          onSubmit={handleGenerate}
          className="h-fit space-y-4 rounded-2xl border border-ink-500/10 bg-white/70 p-4 shadow-sm"
        >
          <h2 className="text-sm font-semibold text-ink-900">Inndata</h2>

          <div className="flex flex-wrap gap-2">
            {FLOW_STEPS.map((s, i) => {
              const active = s === inputStep;
              const done = stepIndex(inputStep) > i;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setInputStep(s)}
                  className={[
                    "rounded-full border px-3 py-1 text-xs font-semibold transition",
                    active
                      ? "border-ink-900 bg-ink-900 text-cream-50"
                      : done
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-ink-500/15 bg-white text-ink-600",
                  ].join(" ")}
                >
                  {i + 1}. {FLOW_LABEL[s]}
                </button>
              );
            })}
          </div>

          {inputStep === "relasjon" && (
            <div className="grid gap-3">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-500">Raske valg</p>
                <div className="flex flex-wrap gap-2">
                  {LAB_RELATION_OPTIONS.map((r) => {
                    const selected = selectedRelationOption === r && !relation.trim();
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setSelectedRelationOption(r);
                          setRelation("");
                          setFormError(null);
                        }}
                        className={[
                          "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                          selected
                            ? "border-ink-900 bg-ink-900 text-cream-50"
                            : "border-ink-500/15 bg-white text-ink-700 hover:border-blush-400",
                        ].join(" ")}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="relative flex items-center gap-2">
                <div className="h-px flex-1 bg-ink-500/10" />
                <span className="text-[11px] font-medium uppercase tracking-wider text-ink-400">eller skriv selv</span>
                <div className="h-px flex-1 bg-ink-500/10" />
              </div>

              <label className="grid gap-1 text-xs font-medium text-ink-600">
                Relasjon (som i prod steg 1)
                <input
                  value={relation}
                  onChange={(e) => {
                    setRelation(e.target.value);
                    setFormError(null);
                  }}
                  className="rounded-lg border border-ink-500/15 bg-white px-3 py-2 text-sm"
                  maxLength={60}
                  placeholder="F.eks. trener, nabo, tante"
                />
              </label>
            </div>
          )}

          {inputStep === "tone" && (
            <label className="grid gap-1 text-xs font-medium text-ink-600">
              Variant / tone (som i prod steg 2)
              <select
                value={variant}
                onChange={(e) => setVariant(e.target.value as Variant)}
                className="rounded-lg border border-ink-500/15 bg-white px-3 py-2 text-sm text-ink-900"
              >
                {VARIANT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {inputStep === "hvem" && (
            <div className="grid gap-3">
              <label className="grid gap-1 text-xs font-medium text-ink-600">
                Mottaker (som i prod steg 3)
                <input
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="rounded-lg border border-ink-500/15 bg-white px-3 py-2 text-sm"
                  maxLength={60}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium text-ink-600">
                Avsender (valgfritt)
                <input
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className="rounded-lg border border-ink-500/15 bg-white px-3 py-2 text-sm"
                  maxLength={60}
                />
              </label>
            </div>
          )}

          {inputStep === "stikkord" && (
            <div className="grid gap-2">
              <span className="text-xs font-medium text-ink-600">Tre stikkord (som i prod steg 4)</span>
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={kw1}
                  onChange={(e) => setKw1(e.target.value.replace(/\s/g, ""))}
                  className="rounded-lg border border-ink-500/15 bg-white px-2 py-2 text-sm"
                  maxLength={32}
                />
                <input
                  value={kw2}
                  onChange={(e) => setKw2(e.target.value.replace(/\s/g, ""))}
                  className="rounded-lg border border-ink-500/15 bg-white px-2 py-2 text-sm"
                  maxLength={32}
                />
                <input
                  value={kw3}
                  onChange={(e) => setKw3(e.target.value.replace(/\s/g, ""))}
                  className="rounded-lg border border-ink-500/15 bg-white px-2 py-2 text-sm"
                  maxLength={32}
                />
              </div>
              <p className="text-[11px] text-ink-500">Ett ord per felt, minst 2 tegn.</p>
            </div>
          )}

          {inputStep === "lab" && (
            <div className="grid gap-3">
              <label className="grid gap-1 text-xs font-medium text-ink-600">
                Overstyr stil for bilde (valgfritt)
                <select
                  value={style}
                  onChange={(e) => setStyle(e.target.value as "" | Greeting["style"])}
                  className="rounded-lg border border-ink-500/15 bg-white px-3 py-2 text-sm"
                >
                  <option value="">(la Claude velge)</option>
                  <option value="warm">warm</option>
                  <option value="modern">modern</option>
                  <option value="festive">festive</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-medium text-ink-600">
                System prompt-overstyring (Claude)
                <textarea
                  value={textOverride}
                  onChange={(e) => setTextOverride(e.target.value)}
                  rows={4}
                  placeholder="Tom = prod-atferd"
                  className="rounded-lg border border-ink-500/15 bg-white px-3 py-2 text-xs font-mono leading-relaxed"
                />
              </label>
              <label className="grid gap-1 text-xs font-medium text-ink-600">
                Bilde-prompt overstyring (Gemini)
                <textarea
                  value={imageOverride}
                  onChange={(e) => setImageOverride(e.target.value)}
                  rows={3}
                  placeholder="Tom = prod-prompt"
                  className="rounded-lg border border-ink-500/15 bg-white px-3 py-2 text-xs font-mono leading-relaxed"
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-ink-800">
                <input
                  type="checkbox"
                  checked={forceRegenerate}
                  onChange={(e) => setForceRegenerate(e.target.checked)}
                />
                Tving regenerering (hopp over cache)
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={prevStep}
              disabled={inputStep === "relasjon"}
              className="rounded-xl border border-ink-500/20 bg-white px-4 py-2 text-sm font-semibold text-ink-800 disabled:opacity-40"
            >
              Tilbake
            </button>
            {inputStep !== "lab" ? (
              <button
                type="button"
                onClick={nextStep}
                className="rounded-xl bg-ink-900 px-4 py-2 text-sm font-semibold text-cream-50 hover:bg-blush-600"
              >
                Fortsett
              </button>
            ) : (
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-ink-900 px-4 py-2 text-sm font-semibold text-cream-50 hover:bg-blush-600 disabled:opacity-60"
              >
                {loading ? "Genererer…" : "Generer"}
              </button>
            )}
          </div>

          {formError && (
            <div className="rounded-lg bg-blush-100/90 px-3 py-2 text-sm text-blush-800" role="alert">
              {formError}
            </div>
          )}

        </form>

        <div className="space-y-6">
          <section>
            <h2 className="mb-3 text-sm font-semibold text-ink-900">Siste kjøringer (maks 3 kolonner)</h2>
            {columns.length === 0 ? (
              <p className="text-sm text-ink-500">Ingen resultater ennå — trykk «Generer».</p>
            ) : (
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:overflow-x-auto xl:pb-2">
                {columns.map((run) => (
                  <RunColumn
                    key={run.id}
                    run={run}
                    onNotesChange={(notes) => updateRunNotes(run.id, notes)}
                    onExport={() => handleExport(run)}
                    onSaveTemplate={() => handleSaveTemplate(run)}
                    greetingForPreview={greetingForPreview}
                  />
                ))}
              </div>
            )}
          </section>

          {history.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-ink-900">Historikk</h2>
              <ul className="space-y-2 text-sm text-ink-700">
                {history.map((run) => (
                  <li
                    key={run.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-500/10 bg-white/50 px-3 py-2"
                  >
                    <span className="truncate">
                      {new Date(run.createdAt).toLocaleString("nb-NO")} —{" "}
                      <strong>{run.data.greeting.title}</strong>
                    </span>
                    <button
                      type="button"
                      className="shrink-0 text-xs font-semibold text-blush-700 underline"
                      onClick={() => {
                        setRuns((prev) => {
                          const rest = prev.filter((r) => r.id !== run.id);
                          return [run, ...rest];
                        });
                      }}
                    >
                      Flytt til topp
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {templates.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-ink-900">Lagrede maler (localStorage)</h2>
              <ul className="text-sm text-ink-600 space-y-1">
                {templates.map((t) => (
                  <li key={t.id}>
                    <span className="font-medium text-ink-800">{t.name}</span> —{" "}
                    {new Date(t.savedAt).toLocaleString("nb-NO")}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
      )}
    </div>
  );
}

function RunColumn({
  run,
  onNotesChange,
  onExport,
  onSaveTemplate,
  greetingForPreview,
}: {
  run: LabRun;
  onNotesChange: (notes: string) => void;
  onExport: () => void;
  onSaveTemplate: () => void;
  greetingForPreview: (g: LabGenerateSuccess["greeting"]) => Greeting;
}) {
  const d = run.data;
  const paletteClass = paletteForStyle(d.greeting.style);
  const imgSrc = d.image.url ? resolveCardImageUrl(d.image.url) : undefined;

  return (
    <div className="min-w-0 shrink-0 space-y-3 xl:w-[min(100%,320px)]">
      {run.clientWarning && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-ink-800">
          {run.clientWarning}
        </div>
      )}

      <div className="rounded-xl border border-ink-500/10 bg-white/60 p-3">
        <RecipientPreview
          recipientName={run.form.recipient_name}
          senderName={run.form.sender_name}
          greeting={greetingForPreview(d.greeting)}
          imageUrl={imgSrc}
          token={run.id.replace(/-/g, "").slice(0, 12)}
          smsFullText={d.sms_text}
          linkPreviewDescription={d.link_preview.description}
          showOpeningDemo={false}
        />
      </div>

      <article
        className={`overflow-hidden rounded-2xl border bg-gradient-to-br ${paletteClass} shadow-sm`}
      >
        <div className="relative h-36 w-full overflow-hidden bg-ink-500/5">
          {imgSrc ? (
            <img src={imgSrc} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
          ) : (
            <div className="grid h-full place-items-center text-xs text-ink-500">Ingen bilde</div>
          )}
        </div>
        <div className="p-4">
          <h3 className="font-display text-lg leading-tight text-ink-900">{d.greeting.title}</h3>
          <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-900">{d.greeting.body_md}</div>
        </div>
      </article>

      <div className="rounded-xl border border-ink-500/10 bg-white/70 p-3 text-xs text-ink-600">
        <p className="font-semibold text-ink-800">Lenke-preview (meta)</p>
        <p className="mt-1 line-clamp-2 break-all text-[11px] text-blush-700">{d.link_preview.url}</p>
        <p className="mt-1 font-medium text-ink-900">{d.link_preview.title}</p>
        <p className="text-ink-500">{d.link_preview.description}</p>
      </div>

      <div className="rounded-xl border border-ink-500/10 bg-white/70 p-3 font-mono text-[10px] leading-relaxed text-ink-600">
        <div>tekst: {d.greeting.model}</div>
        <div>
          tokens in/out: {d.greeting.tokens_in ?? "—"} / {d.greeting.tokens_out ?? "—"} · {d.greeting.latency_ms} ms
        </div>
        <div>
          bilde: {d.image.model} · {d.image.latency_ms} ms · {d.image.bytes} B
        </div>
        {d.cache_hit && <div className="text-amber-700">cache hit</div>}
      </div>

      <label className="grid gap-1 text-xs font-medium text-ink-600">
        Notater
        <textarea
          value={run.notes}
          onChange={(e) => onNotesChange(e.target.value)}
          rows={2}
          className="rounded-lg border border-ink-500/15 bg-white px-2 py-1.5 text-sm"
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onSaveTemplate}
          className="rounded-lg border border-ink-500/20 bg-white px-3 py-2 text-xs font-semibold text-ink-800 hover:border-blush-400"
        >
          Lagre som mal
        </button>
        <button
          type="button"
          onClick={onExport}
          className="rounded-lg bg-ink-900 px-3 py-2 text-xs font-semibold text-cream-50 hover:bg-blush-600"
        >
          Eksporter mal til kode
        </button>
      </div>
    </div>
  );
}
