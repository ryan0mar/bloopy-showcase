import { useState } from "react";

export type GiftFormValues = {
  relation: string;
  recipient_name: string;
  keywords: [string, string, string];
  sender_name?: string;
};

type Props = {
  onSubmit: (values: GiftFormValues) => void;
  onInteract?: () => void;
  submitting?: boolean;
  defaultRelation?: string;
};

const RELATIONS = ["Mamma", "Pappa", "Kjæresten", "Bestevennen", "Søsken", "En venn", "En kollega"];

export default function GiftForm({ onSubmit, onInteract, submitting, defaultRelation }: Props) {
  const [relation, setRelation] = useState(defaultRelation ?? "");
  const [name, setName] = useState("");
  const [senderName, setSenderName] = useState("");
  const [k1, setK1] = useState("");
  const [k2, setK2] = useState("");
  const [k3, setK3] = useState("");
  const [err, setErr] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!relation.trim()) return setErr("Hvem sender du til? Velg en relasjon.");
    if (!name.trim()) return setErr("Fyll inn mottakers fornavn.");
    const kw: [string, string, string] = [k1, k2, k3].map((s) => s.trim()) as [string, string, string];
    if (kw.some((s) => s.length < 2)) return setErr("Skriv tre stikkord om mottakeren (minst 2 tegn hver).");
    setErr(null);
    onSubmit({
      relation: relation.trim(),
      recipient_name: name.trim(),
      keywords: kw,
      sender_name: senderName.trim() || undefined,
    });
  }

  return (
    <form onSubmit={handleSubmit} onFocus={onInteract} className="grid gap-4">
      <div>
        <span className="mb-2 block text-sm font-medium text-ink-700">Hvem sender du til?</span>
        <div className="flex flex-wrap gap-2">
          {RELATIONS.map((r) => (
            <button
              type="button"
              key={r}
              onClick={() => setRelation(r)}
              className={[
                "rounded-full px-4 py-2 text-sm border transition",
                relation === r
                  ? "bg-ink-900 text-cream-50 border-ink-900"
                  : "bg-white/70 border-ink-500/20 hover:border-blush-400",
              ].join(" ")}
            >
              {r}
            </button>
          ))}
        </div>
        <input
          type="text"
          placeholder="…eller skriv selv"
          value={RELATIONS.includes(relation) ? "" : relation}
          onChange={(e) => setRelation(e.target.value)}
          className="mt-2 w-full rounded-xl border border-ink-500/20 bg-white/80 px-4 py-3 text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400"
        />
      </div>

      <div>
        <span className="mb-2 block text-sm font-medium text-ink-700">Mottakers fornavn</span>
        <input
          type="text"
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="F.eks. Ingrid"
          className="w-full rounded-xl border border-ink-500/20 bg-white/80 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blush-400"
        />
      </div>

      <div>
        <span className="mb-2 block text-sm font-medium text-ink-700">Ditt navn (valgfritt)</span>
        <input
          type="text"
          autoComplete="given-name"
          value={senderName}
          onChange={(e) => setSenderName(e.target.value)}
          placeholder="F.eks. Ole"
          className="w-full rounded-xl border border-ink-500/20 bg-white/80 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blush-400"
        />
        <p className="mt-1 text-xs text-ink-500">Vises som signatur på kortet.</p>
      </div>

      <div>
        <span className="mb-2 block text-sm font-medium text-ink-700">Tre stikkord om hva du setter pris på</span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {[
            { val: k1, set: setK1, ph: "alltid støttende" },
            { val: k2, set: setK2, ph: "god kokk" },
            { val: k3, set: setK3, ph: "morsomme vitser" },
          ].map(({ val, set, ph }) => (
            <input
              key={ph}
              type="text"
              value={val}
              onChange={(e) => set(e.target.value)}
              placeholder={ph}
              className="w-full rounded-xl border border-ink-500/20 bg-white/80 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blush-400"
            />
          ))}
        </div>
      </div>

      {err && (
        <div className="rounded-xl bg-blush-100/80 px-4 py-3 text-sm text-blush-600">{err}</div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="mt-2 w-full rounded-xl bg-ink-900 px-5 py-4 text-base font-semibold text-cream-50 shadow-lg shadow-ink-900/10 transition hover:bg-blush-600 active:translate-y-px disabled:opacity-60"
      >
        {submitting ? "Skriver…" : "Se forhåndsvisning · gratis"}
      </button>
      <p className="-mt-1 text-center text-xs text-ink-500">
        Ingen betaling nå. Du betaler kun hvis du er fornøyd.
      </p>
    </form>
  );
}
