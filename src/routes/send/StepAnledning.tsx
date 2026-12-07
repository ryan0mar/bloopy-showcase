import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useSendDraft } from "./SendContext";
import type { Variant } from "../../lib/api";
import { track } from "../../lib/analytics";

type VariantOption = {
  id: Variant;
  title: string;
  subtitle: string;
  emoji: string;
  bg: string;
};

const VARIANTS: VariantOption[] = [
  { id: "takk", title: "Takk", subtitle: "Si noe vakkert til noen som fortjener det", emoji: "💛", bg: "from-amber-50 to-rose-50" },
  { id: "romantic", title: "Kjærlighet", subtitle: "Til den som får hjertet ditt til å banke", emoji: "🌹", bg: "from-rose-50 to-pink-50" },
  { id: "humor", title: "Humor", subtitle: "Varm fleip — få noen til å le skikkelig", emoji: "😄", bg: "from-yellow-50 to-orange-50" },
  { id: "oppmuntring", title: "Oppmuntring", subtitle: "Løft noen opp når de trenger det mest", emoji: "✨", bg: "from-indigo-50 to-violet-50" },
  {
    id: "bursdagshilsen",
    title: "Bursdagsekort",
    subtitle: "En personlig feiring — ikke bare gratulerer",
    emoji: "🎂",
    bg: "from-pink-50 to-fuchsia-50",
  },
  { id: "savner", title: "Savner deg", subtitle: "Til noen du ikke ser nok — men tenker på", emoji: "🌙", bg: "from-sky-50 to-indigo-50" },
  { id: "beklager", title: "Beklager", subtitle: "En ekte unnskyldning som reparerer", emoji: "🙏", bg: "from-amber-50 to-stone-100" },
  { id: "kondolanse", title: "Kondolanse", subtitle: "Varsom støtte ved tap", emoji: "🕯️", bg: "from-slate-100 to-indigo-100" },
  { id: "lykketil", title: "Lykke til", subtitle: "Heiarop før noe viktig", emoji: "🍀", bg: "from-emerald-50 to-lime-100" },
  { id: "gratulerer", title: "Gratulerer", subtitle: "Feir milepæler utover bursdag", emoji: "🥂", bg: "from-fuchsia-50 to-amber-100" },
  { id: "godbedring", title: "God bedring", subtitle: "Omsorg når noen er syke", emoji: "🫖", bg: "from-cyan-50 to-sky-100" },
];

export default function StepAnledning() {
  const navigate = useNavigate();
  const { draft, setDraft } = useSendDraft();
  const [variant, setVariant] = useState<Variant | null>(draft.variant);
  const [customOccasion, setCustomOccasion] = useState(draft.occasionLabel);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    track("send_step_viewed", { step: "anledning" });
  }, []);

  useEffect(() => {
    if (!draft.relation?.trim()) {
      navigate("/send/relasjon", { replace: true });
    }
  }, [draft.relation, navigate]);

  function handleContinue() {
    const custom = customOccasion.trim();
    if (!variant && !custom) {
      return setErr("Velg en anledning over, eller beskriv din egen nedenfor.");
    }
    const effectiveVariant: Variant = variant ?? "takk";
    setDraft({
      variant: effectiveVariant,
      occasionLabel: custom,
    });
    track("variant_selected", { variant: effectiveVariant, has_custom_occasion: Boolean(custom) });
    track("send_step_completed", { step: "anledning" });
    navigate("/send/hvem");
  }

  return (
    <section className="grid gap-7 pb-6 animate-[sendFade_380ms_ease_both]">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-normal text-ink-900 tracking-[-0.025em]">
          Hva er <span className="text-blush-600">anledningen?</span>
        </h1>
      </div>

      <div className="grid gap-2.5">
        {VARIANTS.map((v) => {
          const selected = variant === v.id && !customOccasion.trim();
          return (
            <button
              type="button"
              key={v.id}
              onClick={() => {
                setVariant(v.id);
                setCustomOccasion("");
                setErr(null);
              }}
              className={[
                "group relative flex items-center gap-4 rounded-2xl border p-4 text-left transition active:scale-[0.99]",
                selected
                  ? "border-blush-500 bg-white shadow-md shadow-blush-400/15"
                  : "border-ink-500/10 bg-white/70 hover:border-blush-400/60",
              ].join(" ")}
              aria-pressed={selected}
            >
              <span
                className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${v.bg} text-2xl`}
                aria-hidden
              >
                {v.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink-900">{v.title}</p>
                <p className="mt-0.5 text-sm text-ink-600">{v.subtitle}</p>
              </div>
              <span
                className={[
                  "grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition",
                  selected ? "border-blush-500 bg-blush-500" : "border-ink-500/30",
                ].join(" ")}
                aria-hidden
              >
                {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
              </span>
            </button>
          );
        })}
      </div>

      <div className="relative flex items-center gap-3 py-0.5">
        <div className="h-px flex-1 bg-ink-500/10" />
        <div className="h-px flex-1 bg-ink-500/10" />
      </div>

      <div>
        <label htmlFor="custom-occasion" className="mb-2 block text-xs font-semibold uppercase tracking-wider text-ink-500">
          Beskriv anledningen i egne ord
        </label>
        <input
          id="custom-occasion"
          type="text"
          value={customOccasion}
          onChange={(e) => {
            setCustomOccasion(e.target.value);
            if (e.target.value.trim()) setVariant(null);
            setErr(null);
          }}
          placeholder="F.eks. ny jobb, første dag i barnehagen, du reddet uken min …"
          maxLength={200}
          className="w-full rounded-xl border border-ink-500/15 bg-white/85 px-4 py-3.5 text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400"
        />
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
