import { usePublicStatsPoll } from "../hooks/usePublicStatsPoll";
import { Link } from "react-router";

function formatKrFromOre(ore: number): string {
  return (ore / 100).toLocaleString("nb-NO", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

export default function TrustStrip() {
  const { charity, activity } = usePublicStatsPoll();

  const delivered = activity?.delivered_7d ?? 0;
  const lastMin = activity?.last_delivered_minutes_ago;
  const charityTotalKr = charity?.total_pledged_ore != null ? formatKrFromOre(charity.total_pledged_ore) : "—";

  return (
    <section className="mx-auto w-full max-w-3xl px-5 py-8 content-visibility-auto">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
        <div className="rounded-2xl border border-ink-500/10 bg-white/70 backdrop-blur px-4 py-5 shadow-sm">
          <p className="text-2xl mb-1" aria-hidden>
            💌
          </p>
          <p className="font-display text-2xl font-normal text-ink-900 tracking-tight">{delivered}</p>
          <p className="text-xs text-ink-500 mt-1 leading-snug">ekort levert siste 7 dager</p>
        </div>
        <div className="rounded-2xl border border-ink-500/10 bg-white/70 backdrop-blur px-4 py-5 shadow-sm">
          <p className="text-2xl mb-1" aria-hidden>
            ⚡
          </p>
          <p className="text-sm font-semibold text-ink-900 mt-2">
            {lastMin === null || lastMin === undefined
              ? "Klar når du er"
              : lastMin === 0
                ? "Sist sendt nå"
                : `Sist sendt for ${lastMin} min siden`}
          </p>
          <p className="text-xs text-ink-500 mt-1 leading-snug">Rask levering som SMS</p>
        </div>
        <div className="rounded-2xl border border-ink-500/10 bg-white/70 backdrop-blur px-4 py-5 shadow-sm">
          <p className="text-2xl mb-1" aria-hidden>
            ❤️
          </p>
          <p className="text-sm font-semibold text-ink-900 mt-2">
            {charityTotalKr} kr til veldedighet
          </p>
          <Link
            to="/transparens"
            className="text-xs text-blush-600 font-medium underline underline-offset-2 hover:text-blush-700 mt-2 inline-block"
          >
            Se transparens
          </Link>
        </div>
      </div>
    </section>
  );
}
