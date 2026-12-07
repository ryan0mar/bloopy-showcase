import { usePublicStatsPoll } from "../hooks/usePublicStatsPoll";

const MIN_TO_SHOW = 10;

export default function EmotionalCounter() {
  const { activity } = usePublicStatsPoll();

  const count = activity?.delivered_7d ?? null;

  if (count === null || count < MIN_TO_SHOW) return null;

  return (
    <div className="mx-auto max-w-lg px-5 py-2">
      <div className="rounded-full bg-white/70 backdrop-blur px-4 py-2 text-center text-sm text-ink-700 border border-ink-500/10">
        <span className="font-semibold text-ink-900">{count.toLocaleString("nb-NO")}</span>{" "}
        tårer i øyekroken denne uka <span aria-hidden>💧</span>
      </div>
    </div>
  );
}
