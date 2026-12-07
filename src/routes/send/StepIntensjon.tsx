import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useSendDraft } from "./SendContext";
import { track } from "../../lib/analytics";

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

export default function StepIntensjon() {
  const navigate = useNavigate();
  const { draft, setDraft } = useSendDraft();
  const [intent, setIntent] = useState(draft.intent);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    track("send_step_viewed", { step: "intensjon" });
    track("intent_step_viewed");
  }, []);

  useEffect(() => {
    if (!draft.relation?.trim()) {
      navigate("/send/relasjon", { replace: true });
      return;
    }
    if (!draft.variant) {
      navigate("/send/anledning", { replace: true });
      return;
    }
    if (!draft.recipientName?.trim()) {
      navigate("/send/hvem", { replace: true });
    }
  }, [draft.relation, draft.variant, draft.recipientName, navigate]);

  function applyChip(text: string) {
    track("intent_chip_selected");
    setIntent(text);
    setErr(null);
  }

  function handleContinue() {
    const t = intent.trim();
    if (t.length < 8) {
      return setErr("Skriv minst én setning om hva du vil formidle (minst 8 tegn).");
    }
    if (t.length > 500) {
      return setErr("Hold deg under 500 tegn.");
    }
    setDraft({ intent: t });
    track("send_step_completed", { step: "intensjon" });
    navigate("/send/komplimenter");
  }

  return (
    <section className="grid gap-7 pb-6 animate-[sendFade_380ms_ease_both]">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-normal text-ink-900 tracking-[-0.025em]">
          Hva vil du <span className="text-blush-600">formidle?</span>
        </h1>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-500">Raske valg</p>
        <div className="flex flex-wrap gap-2">
          {CHIPS.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => applyChip(c.text)}
              className="rounded-full border border-ink-500/15 bg-white/80 px-3.5 py-2 text-sm text-ink-800 hover:border-blush-400 hover:bg-blush-50/50 transition text-left"
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="intent-area" className="mb-2 block text-sm font-semibold text-ink-700">
          Din intensjon
        </label>
        <textarea
          id="intent-area"
          value={intent}
          onChange={(e) => {
            setIntent(e.target.value);
            setErr(null);
          }}
          rows={4}
          maxLength={500}
          placeholder={`F.eks. Jeg vil at ${draft.recipientName || "du"} skal vite hvor glad jeg er for alt det trygge du skaper rundt meg.`}
          className="w-full resize-y rounded-xl border border-ink-500/15 bg-white/85 px-4 py-3 text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400 min-h-[120px]"
        />
        <p className="mt-1 text-xs text-ink-500 text-right">{intent.length}/500</p>
      </div>

      {err && (
        <div className="rounded-xl bg-blush-100/80 px-4 py-3 text-sm text-blush-600" role="alert">
          {err}
        </div>
      )}

      <button
        type="button"
        onClick={handleContinue}
        className="w-full rounded-xl bg-ink-900 px-5 py-4 text-base font-semibold text-cream-50 shadow-lg shadow-ink-900/10 transition hover:bg-blush-600 active:translate-y-px"
      >
        Fortsett
      </button>

      <style>{`@keyframes sendFade { 0% { opacity: 0; transform: translateY(8px); } 100% { opacity: 1; transform: none; } }`}</style>
    </section>
  );
}
