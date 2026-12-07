import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useSendDraft } from "./SendContext";
import type { Variant } from "../../lib/api";
import { track } from "../../lib/analytics";

const RELATIONS = [
  "Mamma",
  "Pappa",
  "Kjæresten",
  "Samboeren",
  "Bestevennen",
  "Bror",
  "Søster",
  "Bestemoren",
  "Bestefaren",
  "En kollega",
];

function isVariant(v: string | null): v is Variant {
  return (
    v === "takk" ||
    v === "romantic" ||
    v === "oppmuntring" ||
    v === "humor" ||
    v === "bursdagshilsen" ||
    v === "savner" ||
    v === "beklager" ||
    v === "kondolanse" ||
    v === "lykketil" ||
    v === "gratulerer" ||
    v === "godbedring"
  );
}

export default function StepRelasjon() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { draft, setDraft } = useSendDraft();

  const [relation, setRelation] = useState<string>(
    draft.relation && RELATIONS.includes(draft.relation) ? draft.relation : "",
  );
  const [customRelation, setCustomRelation] = useState<string>(
    draft.relation && !RELATIONS.includes(draft.relation) ? draft.relation : "",
  );
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    track("send_step_viewed", { step: "relasjon" });
    const qVariant = params.get("variant");
    const qRelation = params.get("relation");

    if (isVariant(qVariant) && qRelation && qRelation.trim().length > 0) {
      setDraft({
        variant: qVariant,
        relation: qRelation.trim(),
        occasionLabel: "",
        intent: "",
        descriptors: ["", "", ""],
      });
      track("send_step_completed", { step: "relasjon", source: "deeplink" });
      navigate("/send/hvem", { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleContinue() {
    const effective = (customRelation.trim() || relation).trim();
    if (!effective) return setErr("Velg et forslag over, eller skriv en relasjon.");
    setDraft({ relation: effective });
    track("send_step_completed", { step: "relasjon" });
    navigate("/send/anledning");
  }

  return (
    <section className="grid gap-7 pb-6 animate-[sendFade_380ms_ease_both]">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-normal text-ink-900 tracking-[-0.025em]">
          Hvem er <span className="text-blush-600">ekortet til?</span>
        </h1>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-500">Raske valg</p>
        <div className="flex flex-wrap gap-2">
          {RELATIONS.map((r) => {
            const selected = relation === r && !customRelation.trim();
            return (
              <button
                type="button"
                key={r}
                onClick={() => {
                  setRelation(r);
                  setCustomRelation("");
                  setErr(null);
                }}
                className={[
                  "rounded-full border px-4 py-2 text-sm transition",
                  selected
                    ? "border-ink-900 bg-ink-900 text-cream-50"
                    : "border-ink-500/15 bg-white/80 text-ink-700 hover:border-blush-400",
                ].join(" ")}
              >
                {r}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative flex items-center gap-3 py-0.5">
        <div className="h-px flex-1 bg-ink-500/10" />
        <div className="h-px flex-1 bg-ink-500/10" />
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-500">Relasjon i egne ord</p>
        <input
          type="text"
          value={customRelation}
          onChange={(e) => {
            setCustomRelation(e.target.value);
            if (e.target.value.trim()) setRelation("");
            setErr(null);
          }}
          placeholder="F.eks. tante, trener, nabo, sønnen til en venn …"
          enterKeyHint="done"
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
