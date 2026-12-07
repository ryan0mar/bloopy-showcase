import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useSendDraft } from "./SendContext";
import type { Variant } from "../../lib/api";
import { fetchOrderByToken } from "../../lib/api";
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

type VariantOption = {
  id: Variant;
  label: string;
  emoji: string;
};

const VARIANTS: VariantOption[] = [
  { id: "takk", label: "Takk", emoji: "💛" },
  { id: "romantic", label: "Kjærlighet", emoji: "🌹" },
  { id: "humor", label: "Humor", emoji: "😄" },
  { id: "oppmuntring", label: "Oppmuntring", emoji: "✨" },
  { id: "bursdagshilsen", label: "Bursdag", emoji: "🎂" },
  { id: "savner", label: "Savner deg", emoji: "🌙" },
  { id: "beklager", label: "Beklager", emoji: "🙏" },
  { id: "kondolanse", label: "Kondolanse", emoji: "🕯️" },
  { id: "lykketil", label: "Lykke til", emoji: "🍀" },
  { id: "gratulerer", label: "Gratulerer", emoji: "🥂" },
  { id: "godbedring", label: "God bedring", emoji: "🫖" },
];

function isVariant(v: string | null): v is Variant {
  return VARIANTS.some((o) => o.id === v);
}

export default function StepStart() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { draft, setDraft } = useSendDraft();

  const refToken = params.get("ref");

  const [relation, setRelation] = useState<string>(
    draft.relation && RELATIONS.includes(draft.relation) ? draft.relation : "",
  );
  const [customRelation, setCustomRelation] = useState<string>(
    draft.relation && !RELATIONS.includes(draft.relation) ? draft.relation : "",
  );
  const [variant, setVariant] = useState<Variant | null>(draft.variant);
  const [customOccasion, setCustomOccasion] = useState(draft.occasionLabel);
  const [recipientName, setRecipientName] = useState(draft.recipientName);
  const [senderName, setSenderName] = useState(draft.senderName);
  const [shareBackTo, setShareBackTo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    track("send_step_viewed", { step: "start" });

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
      track("send_step_completed", { step: "start", source: "deeplink" });
      navigate("/send/beskriv", { replace: true });
      return;
    }

    if (!refToken) return;
    track("share_back_entered", { ref: refToken });
    fetchOrderByToken(refToken)
      .then((orig) => {
        if (!orig) return;
        const senderFirst = (orig.sender_name ?? "").split(" ")[0];
        setShareBackTo(senderFirst || null);
        setDraft({
          variant: "takk",
          relation: "En venn",
          occasionLabel: "",
          intent: "",
          descriptors: ["", "", ""],
          recipientName: senderFirst || orig.sender_name || "",
        });
        setRelation("");
        setCustomRelation("En venn");
        setVariant("takk");
        setRecipientName(senderFirst || orig.sender_name || "");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleContinue() {
    const effectiveRelation = (customRelation.trim() || relation).trim();
    if (!effectiveRelation) {
      return setErr("Velg hvem ekortet er til.");
    }
    const custom = customOccasion.trim();
    if (!variant && !custom) {
      return setErr("Velg en anledning.");
    }
    if (!recipientName.trim()) {
      return setErr("Fyll inn mottakerens fornavn.");
    }

    const effectiveVariant: Variant = variant ?? "takk";
    setDraft({
      relation: effectiveRelation,
      variant: effectiveVariant,
      occasionLabel: custom,
      recipientName: recipientName.trim(),
      senderName: senderName.trim(),
    });
    track("send_step_completed", { step: "start" });
    navigate("/send/beskriv");
  }

  return (
    <section className="grid gap-6 pb-6 animate-[sendFade_380ms_ease_both]">
      {shareBackTo && (
        <div className="rounded-2xl bg-blush-50 border border-blush-200 px-4 py-3 flex items-center gap-3">
          <span aria-hidden className="text-2xl">💌</span>
          <p className="text-sm font-semibold text-ink-900">Send et ekort tilbake til {shareBackTo}</p>
        </div>
      )}

      {/* Relasjon */}
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-normal text-ink-900 tracking-[-0.025em]">
          Lag et <span className="text-blush-600">ekort</span>
        </h1>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-500">Hvem er det til?</p>
        <div className="flex flex-wrap gap-2">
          {RELATIONS.map((r) => {
            const selected = relation === r && !customRelation.trim();
            return (
              <button
                type="button"
                key={r}
                onClick={() => { setRelation(r); setCustomRelation(""); setErr(null); }}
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
        <input
          type="text"
          value={customRelation}
          onChange={(e) => {
            setCustomRelation(e.target.value);
            if (e.target.value.trim()) setRelation("");
            setErr(null);
          }}
          placeholder="Eller skriv selv: tante, trener, nabo …"
          className="mt-2 w-full rounded-xl border border-ink-500/15 bg-white/85 px-4 py-3 text-sm text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400"
        />
      </div>

      {/* Anledning */}
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-500">Anledning</p>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {VARIANTS.map((v) => {
            const selected = variant === v.id && !customOccasion.trim();
            return (
              <button
                type="button"
                key={v.id}
                onClick={() => { setVariant(v.id); setCustomOccasion(""); setErr(null); }}
                className={[
                  "flex flex-col items-center gap-1 rounded-2xl border p-3 text-center transition active:scale-[0.97]",
                  selected
                    ? "border-blush-500 bg-white shadow-md shadow-blush-400/15"
                    : "border-ink-500/10 bg-white/70 hover:border-blush-400/60",
                ].join(" ")}
              >
                <span className="text-xl" aria-hidden>{v.emoji}</span>
                <span className="text-xs font-medium text-ink-800 leading-tight">{v.label}</span>
              </button>
            );
          })}
        </div>
        <input
          type="text"
          value={customOccasion}
          onChange={(e) => {
            setCustomOccasion(e.target.value);
            if (e.target.value.trim()) setVariant(null);
            setErr(null);
          }}
          placeholder="Eller beskriv selv: ny jobb, første dag …"
          maxLength={200}
          className="mt-2 w-full rounded-xl border border-ink-500/15 bg-white/85 px-4 py-3 text-sm text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400"
        />
      </div>

      {/* Navn */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="recipient" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-500">
            Mottakers fornavn
          </label>
          <input
            id="recipient"
            type="text"
            value={recipientName}
            onChange={(e) => { setRecipientName(e.target.value); setErr(null); }}
            placeholder="F.eks. Ingrid"
            autoComplete="given-name"
            className="w-full rounded-xl border border-ink-500/15 bg-white/85 px-4 py-3 text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400"
          />
        </div>
        <div>
          <label htmlFor="sender" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-500">
            Ditt navn <span className="font-normal text-ink-400">(valgfritt)</span>
          </label>
          <input
            id="sender"
            type="text"
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            placeholder="F.eks. Ole"
            autoComplete="given-name"
            className="w-full rounded-xl border border-ink-500/15 bg-white/85 px-4 py-3 text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400"
          />
        </div>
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
