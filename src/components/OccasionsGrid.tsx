import { useNavigate } from "react-router";
import { track } from "../lib/analytics";

type Occasion = {
  emoji: string;
  title: string;
  line: string;
  hint: string;
  bg: string;
  ring: string;
  variant: string;
  relation: string;
};

const OCCASIONS: Occasion[] = [
  {
    emoji: "🌷",
    title: "Bare fordi",
    line: "Mamma har en tung uke. Du tenker på henne — uten en spesiell grunn.",
    hint: "Til Mamma",
    bg: "bg-gradient-to-br from-blush-50 to-blush-100/70",
    ring: "ring-blush-200/60",
    variant: "warm",
    relation: "mor",
  },
  {
    emoji: "🎂",
    title: "Bursdager",
    line: "Mer enn et 'gratulerer' i en gruppechat. Noe de leser alene, og kjenner.",
    hint: "Til broren din",
    bg: "bg-gradient-to-br from-amber-50 to-amber-100/70",
    ring: "ring-amber-200/70",
    variant: "playful",
    relation: "soesken",
  },
  {
    emoji: "💔",
    title: "Tunge dager",
    line: "Bestevenninnen har det vondt. Du vet ikke hva du skal si — men du vil si noe.",
    hint: "Til en venn",
    bg: "bg-gradient-to-br from-rose-50 to-rose-100/70",
    ring: "ring-rose-200/60",
    variant: "tender",
    relation: "venn",
  },
  {
    emoji: "🌟",
    title: "Heier på",
    line: "Eksamen, ny jobb, intervju. La dem vite at du tror på dem nå.",
    hint: "Til kollega",
    bg: "bg-gradient-to-br from-emerald-50 to-emerald-100/70",
    ring: "ring-emerald-200/60",
    variant: "encouraging",
    relation: "venn",
  },
  {
    emoji: "🙏",
    title: "Bare takk",
    line: "Pappa har stilt opp i alle år, uten å bli takket høyt. I dag.",
    hint: "Til Pappa",
    bg: "bg-gradient-to-br from-orange-50 to-orange-100/60",
    ring: "ring-orange-200/60",
    variant: "warm",
    relation: "far",
  },
  {
    emoji: "💝",
    title: "Til kjæresten",
    line: "På en helt vanlig tirsdag. Ingen anledning. Bare deg, til dem.",
    hint: "Til kjæresten",
    bg: "bg-gradient-to-br from-pink-50 to-pink-100/70",
    ring: "ring-pink-200/60",
    variant: "love",
    relation: "kjaereste",
  },
];

export default function OccasionsGrid() {
  const navigate = useNavigate();

  function pickOccasion(o: Occasion) {
    track("occasion_clicked", { variant: o.variant, relation: o.relation });
    track("variant_selected", { variant: o.variant, source: "occasion" });
    const qs = new URLSearchParams({ variant: o.variant, relation: o.relation });
    navigate(`/send/start?${qs.toString()}`);
  }

  return (
    <section className="mx-auto w-full max-w-6xl px-4 sm:px-5 py-14 sm:py-20 content-visibility-auto">
      <header className="mx-auto max-w-2xl text-center mb-10 sm:mb-12">
        <p className="text-[0.65rem] sm:text-xs font-semibold uppercase tracking-[0.2em] text-blush-600/85 mb-3">
          Når trenger noen en Bloopy?
        </p>
        <h2 className="font-display text-[2rem] sm:text-[2.5rem] lg:text-[2.9rem] font-normal leading-[1.05] text-ink-900 tracking-[-0.03em]">
          Du har sikkert noen i tankene{" "}
          <span className="italic text-blush-600 font-medium" style={{ fontVariationSettings: "'opsz' 144 'wght' 600" }}>
            akkurat nå.
          </span>
        </h2>
        <p className="mt-3 text-sm sm:text-base text-ink-600 leading-relaxed">
          Disse er øyeblikkene folk faktisk sender en Bloopy.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {OCCASIONS.map((o, i) => (
          <button
            key={o.title}
            type="button"
            onClick={() => pickOccasion(o)}
            className={`group relative text-left ${o.bg} rounded-3xl p-5 sm:p-6 ring-1 ${o.ring} shadow-[0_2px_12px_-4px_rgba(40,10,0,0.08)] hover:shadow-[0_18px_36px_-12px_rgba(40,10,0,0.18)] hover:-translate-y-0.5 transition-all duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blush-400/40 animate-[occasionIn_500ms_ease_both]`}
            style={{ animationDelay: `${i * 80}ms` }}
            aria-label={`Lag en Bloopy for "${o.title}"`}
          >
            <div className="flex items-start gap-3 mb-3">
              <span
                aria-hidden
                className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/80 text-2xl shadow-sm ring-1 ring-ink-900/5 group-hover:scale-105 transition-transform duration-300"
              >
                {o.emoji}
              </span>
              <div>
                <h3 className="font-display text-[1.15rem] font-medium text-ink-900 tracking-tight leading-tight">
                  {o.title}
                </h3>
                <p className="mt-0.5 text-[0.7rem] font-semibold uppercase tracking-wider text-ink-500/80">
                  {o.hint}
                </p>
              </div>
            </div>
            <p className="text-[0.92rem] text-ink-700 leading-relaxed">
              {o.line}
            </p>
            <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-ink-700 group-hover:text-blush-600 transition-colors">
              <span>Lag denne</span>
              <span aria-hidden className="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
            </div>
          </button>
        ))}
      </div>

      <style>{`
        @keyframes occasionIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </section>
  );
}
