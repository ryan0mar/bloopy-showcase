import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useSendDraft } from "./SendContext";
import { ApiHttpError, createOrder, inspireDescriptors } from "../../lib/api";
import type { Variant } from "../../lib/api";
import { posthog, track } from "../../lib/analytics";
import { TREKK_MAX_CHARS, TREKK_MAX_WORDS, TREKK_MIN_CHARS } from "../../lib/trekkLimits";

const CHIPS: { label: string; text: string }[] = [
  { label: "Vise omsorg", text: "Jeg vil vise at jeg bryr meg og at du betyr noe for meg." },
  { label: "Si takk", text: "Jeg vil si takk for alt du gjør — ofte uten at du får høre det nok." },
  { label: "Heier på deg", text: "Jeg vil heie på deg og gi deg litt mot før det som kommer." },
  { label: "Be om unnskyldning", text: "Jeg vil be om unnskyldning og vise at jeg mener det." },
  { label: "Si at jeg savner deg", text: "Jeg vil si at jeg savner deg og tenker på deg." },
  { label: "Gjøre dagen finere", text: "Jeg vil bare gjøre dagen din litt lysere — uten en stor grunn." },
  { label: "Feire deg", text: "Jeg vil feire deg og det du har fått til." },
  { label: "Trøste", text: "Jeg vil gi deg litt trøst og trygghet i en tung tid." },
];

const PLACEHOLDERS: Record<Variant, [string, string, string]> = {
  takk: ["alltid stiller opp", "varm latter", "trygg havn"],
  romantic: ["øynene dine", "morgenkaffe sammen", "hånden min i din"],
  humor: ["snorker som en motorsag", "dårlig på planter", "alltid for sen"],
  oppmuntring: ["du orker mer enn du tror", "rolig styrke", "gir ikke opp"],
  bursdagshilsen: ["den rare latteren", "kake på senga", "livet i festmodus"],
  savner: ["fredagspilsen", "stemmen din på telefon", "tom plass ved bordet"],
  beklager: ["svarte for kort", "du fortjente bedre", "tar ansvar nå"],
  kondolanse: ["varm omsorg", "rolig tilstedeværelse", "gode minner"],
  lykketil: ["godt forberedt", "rolig pust", "klarer dette"],
  gratulerer: ["du tok sjansen", "stolt av deg", "ny milepæl"],
  godbedring: ["sov litt nå", "te og teppe", "blir bedre"],
};

function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

function isValidPhrase(s: string): boolean {
  const t = s.trim();
  if (t.length < TREKK_MIN_CHARS || t.length > TREKK_MAX_CHARS) return false;
  if (wordCount(t) > TREKK_MAX_WORDS) return false;
  return true;
}

export default function StepBeskriv() {
  const navigate = useNavigate();
  const { draft, setDraft } = useSendDraft();
  const v = draft.variant ?? "takk";
  const ph = PLACEHOLDERS[v];

  const [intent, setIntent] = useState(draft.intent);
  const [d1, setD1] = useState(draft.descriptors[0]);
  const [d2, setD2] = useState(draft.descriptors[1]);
  const [d3, setD3] = useState(draft.descriptors[2]);
  const [submitting, setSubmitting] = useState(false);
  const [inspiring, setInspiring] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    track("send_step_viewed", { step: "beskriv" });
  }, []);

  useEffect(() => {
    if (!draft.relation?.trim() || !draft.variant || !draft.recipientName?.trim()) {
      navigate("/send/start", { replace: true });
    }
  }, [draft.relation, draft.variant, draft.recipientName, navigate]);

  function applyChip(text: string) {
    track("intent_chip_selected");
    setIntent(text);
    setErr(null);
  }

  async function handleInspire() {
    track("descriptors_inspire_clicked");
    setErr(null);
    setInspiring(true);
    try {
      const res = await inspireDescriptors({
        relation: draft.relation,
        occasion_label: draft.occasionLabel?.trim() || undefined,
        intent: intent.trim() || draft.intent,
        recipient_name: draft.recipientName.trim(),
      });
      const next = [d1, d2, d3];
      let used = false;
      for (let i = 0; i < 3; i++) {
        if (!next[i].trim() && res.suggestions[i]?.trim()) {
          next[i] = res.suggestions[i].trim();
          used = true;
        }
      }
      if (used) {
        setD1(next[0]);
        setD2(next[1]);
        setD3(next[2]);
        track("descriptors_inspire_used");
      }
    } catch (e) {
      if (e instanceof ApiHttpError) {
        setErr(e.serverMessage);
      } else {
        setErr("Klarte ikke å foreslå trekk akkurat nå. Prøv igjen.");
      }
    } finally {
      setInspiring(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const t = intent.trim();
    if (t.length < 8) {
      return setErr("Skriv minst én setning om hva du vil formidle (minst 8 tegn).");
    }
    if (t.length > 500) {
      return setErr("Hold deg under 500 tegn.");
    }
    const triple: [string, string, string] = [d1.trim(), d2.trim(), d3.trim()];
    if (!triple.every(isValidPhrase)) {
      return setErr(
        `Hvert trekk: ${TREKK_MIN_CHARS}–${TREKK_MAX_CHARS} tegn, maks ${TREKK_MAX_WORDS} ord.`,
      );
    }

    setErr(null);
    setSubmitting(true);
    setDraft({ intent: t, descriptors: triple });
    track("form_submitted", { variant: draft.variant });

    try {
      const res = await createOrder({
        variant: draft.variant!,
        relation: draft.relation,
        recipient_name: draft.recipientName.trim(),
        sender_name: draft.senderName?.trim() || undefined,
        keywords: triple,
        occasion_label: draft.occasionLabel?.trim() || undefined,
        intent: t,
      });
      const newId = res.order_id ?? (res as { orderId?: string }).orderId;
      if (!newId || typeof newId !== "string") {
        throw new Error("Server returnerte ikke order_id.");
      }
      track("greeting_generated", { variant: draft.variant });
      track("send_step_completed", { step: "beskriv" });
      navigate(`/send/preview/${encodeURIComponent(newId)}`);
    } catch (e) {
      posthog.captureException(e);
      if (e instanceof ApiHttpError) {
        if (e.status === 429) {
          setErr("Du har laget mange ekort på kort tid, eller AI-tjenesten er opptatt. Prøv igjen om et minutt.");
        } else {
          setErr(e.serverMessage);
        }
      } else {
        const msg = e instanceof Error ? e.message : "Kunne ikke lage ekortet.";
        setErr(
          msg.includes("429")
            ? "Du har laget mange ekort på kort tid. Prøv igjen om et minutt."
            : "Noe gikk galt. Prøv igjen — alt du har skrevet er bevart.",
        );
      }
      setSubmitting(false);
    }
  }

  return (
    <section className="pb-6 animate-[sendFade_380ms_ease_both]">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-normal text-ink-900 tracking-[-0.025em]">
          Fortell oss om <span className="text-blush-600">{draft.recipientName || "mottakeren"}</span>
        </h1>
      </div>

      <form onFocus={() => track("form_started", { variant: draft.variant })} onSubmit={handleSubmit} className="mt-6 grid gap-6">
        {/* Intent */}
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-500">Hva vil du formidle?</p>
          <div className="flex flex-wrap gap-2 mb-3">
            {CHIPS.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => applyChip(c.text)}
                className="rounded-full border border-ink-500/15 bg-white/80 px-3 py-1.5 text-xs text-ink-800 hover:border-blush-400 hover:bg-blush-50/50 transition"
              >
                {c.label}
              </button>
            ))}
          </div>
          <textarea
            value={intent}
            onChange={(e) => { setIntent(e.target.value); setErr(null); }}
            rows={3}
            maxLength={500}
            placeholder={`F.eks. Jeg vil at ${draft.recipientName || "du"} skal vite hvor glad jeg er for alt det trygge du skaper rundt meg.`}
            className="w-full resize-y rounded-xl border border-ink-500/15 bg-white/85 px-4 py-3 text-sm text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400 min-h-[90px]"
          />
          <p className="mt-1 text-xs text-ink-500 text-right">{intent.length}/500</p>
        </div>

        {/* Trekk */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">
              Tre trekk ved {draft.recipientName || "mottakeren"}
            </p>
            <button
              type="button"
              onClick={handleInspire}
              disabled={inspiring || submitting}
              className="text-xs font-semibold text-blush-600 underline decoration-blush-300 underline-offset-2 hover:text-blush-700 disabled:opacity-50"
            >
              {inspiring ? "Henter…" : "Inspirasjon?"}
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              { val: d1, set: setD1, placeholder: ph[0] },
              { val: d2, set: setD2, placeholder: ph[1] },
              { val: d3, set: setD3, placeholder: ph[2] },
            ].map(({ val, set, placeholder }, i) => (
              <input
                key={i}
                type="text"
                value={val}
                onChange={(e) => set(e.target.value)}
                placeholder={placeholder}
                maxLength={TREKK_MAX_CHARS}
                autoComplete="off"
                aria-label={`Trekk ${i + 1}`}
                className="w-full rounded-xl border border-ink-500/15 bg-white/85 px-4 py-3 text-sm text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400"
              />
            ))}
          </div>
        </div>

        {err && (
          <div role="alert" aria-live="assertive" className="rounded-xl bg-blush-100/80 px-4 py-3 text-sm text-blush-700">
            {err}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-ink-900 px-5 py-4 text-base font-semibold text-cream-50 shadow-lg shadow-ink-900/10 transition hover:bg-blush-600 active:translate-y-px disabled:opacity-60"
        >
          {submitting ? "Skriver ekortet…" : "Se forhåndsvisning — gratis"}
        </button>
      </form>

      <style>{`@keyframes sendFade { 0% { opacity: 0; transform: translateY(8px); } 100% { opacity: 1; transform: none; } }`}</style>
    </section>
  );
}
