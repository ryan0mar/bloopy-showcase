/**
 * Bruk ekte genererte kortbilder i stedet for plassholder-illustrasjoner.
 * Disse ligger i public/cards/ og deployes med appen.
 */
const REAL_CARD_1 = "/cards/0172d25210a5a3f2.webp";
const REAL_CARD_2 = "/cards/90ac91e594f0c304.webp";
const REAL_CARD_3 = "/cards/c0997101794e37b1.webp";

type Card = {
  tone: string;
  toneEmoji: string;
  badge: string;
  title: string;
  body: string;
  signoff: string;
  img: string;
  paperBg: string;
  accentColor: string;
  titleFont: string;
  gradFrom: string;
  gradTo: string;
};

const CARDS: Card[] = [
  {
    tone: "Kjærlighet",
    toneEmoji: "❤️",
    badge: "Til kjæresten",
    title: "Til deg, Julie",
    body: "Julie — jeg tenker på deg akkurat nå. Måten du ler i kjøkkenet om morgenen gjør uken min bedre.",
    signoff: "— Jonas",
    img: REAL_CARD_1,
    paperBg: "#f8f5ff",
    accentColor: "#5b4be2",
    titleFont: "Caveat",
    gradFrom: "#ede9fe",
    gradTo: "#c7d2fe",
  },
  {
    tone: "Rørende",
    toneEmoji: "🥺",
    badge: "Til mamma",
    title: "Tusen takk, mamma",
    body: "Du er den første jeg ringer når noe går galt. Søndagsmiddagene dine redder uken min.",
    signoff: "— Andrea",
    img: REAL_CARD_2,
    paperBg: "#fff8ef",
    accentColor: "#e8533a",
    titleFont: "Caveat",
    gradFrom: "#fff1e6",
    gradTo: "#ffd6cc",
  },
  {
    tone: "Inspirerende",
    toneEmoji: "✨",
    badge: "Til en kollega",
    title: "Du setter spor",
    body: "Jeg har lagt merke til innsatsen din — den rolige, støttende måten du løser ting på. Det smitter.",
    signoff: "— Sofie",
    img: REAL_CARD_3,
    paperBg: "#f0fdf4",
    accentColor: "#16a34a",
    titleFont: "Caveat",
    gradFrom: "#dcfce7",
    gradTo: "#a7f3d0",
  },
  {
    tone: "Morsom",
    toneEmoji: "😂",
    badge: "Til broren min",
    title: "Du er ikke verst",
    body: "Gratulerer med dagen, storebror. Du er faktisk ganske ålreit — for det meste. Kanskje.",
    signoff: "— Anders",
    img: REAL_CARD_1,
    paperBg: "#fffbeb",
    accentColor: "#d97706",
    titleFont: "Caveat",
    gradFrom: "#fef3c7",
    gradTo: "#fed7aa",
  },
  {
    tone: "Kjærlighet",
    toneEmoji: "❤️",
    badge: "Til samboeren",
    title: "Hei, du",
    body: "Det er de små tingene: kaffen som alltid er ferdig, latteren din om kvelden. Jeg er glad for at vi bor samme sted.",
    signoff: "— Lars",
    img: REAL_CARD_2,
    paperBg: "#fff1f2",
    accentColor: "#e11d48",
    titleFont: "Caveat",
    gradFrom: "#ffe4e6",
    gradTo: "#fecdd3",
  },
  {
    tone: "Oppmuntring",
    toneEmoji: "🌱",
    badge: "Til en venn",
    title: "Du har dette",
    body: "Jeg vet det er tungt akkurat nå. Men jeg har sett deg stå opp etter det verste før. Bare puste — ett steg om gangen.",
    signoff: "— Mari",
    img: REAL_CARD_3,
    paperBg: "#f0fdf4",
    accentColor: "#059669",
    titleFont: "Caveat",
    gradFrom: "#d1fae5",
    gradTo: "#a7f3d0",
  },
  {
    tone: "Morsom",
    toneEmoji: "😂",
    badge: "Til bestevennen",
    title: "Ingen betaler for runden",
    body: "Men vi to vet hvem som egentlig bør gjøre det. Happy bursdagen til verdens mest girige, men varmeste, venn.",
    signoff: "— Kristoffer",
    img: REAL_CARD_2,
    paperBg: "#fefce8",
    accentColor: "#ca8a04",
    titleFont: "Caveat",
    gradFrom: "#fef9c3",
    gradTo: "#fde68a",
  },
];

// Duplicate for seamless reverse loop
const ITEMS = [...CARDS, ...CARDS];

const TONES = ["Alle", "Kjærlighet ❤️", "Rørende 🥺", "Morsom 😂", "Inspirerende ✨", "Oppmuntring 🌱"];

export default function CardShowcaseCarousel() {
  return (
    <section className="w-full pt-10 pb-8">
      {/* Heading */}
      <div className="px-5 text-center mb-3">
        <h2 className="font-display text-2xl sm:text-3xl font-normal text-ink-900 tracking-[-0.025em]">
          Hvordan ser kortene ut?
        </h2>
        <p className="mt-2 text-sm text-ink-700">
          Velg selv tonen — hvert kort er unikt, skrevet og illustrert av AI.
        </p>
      </div>

      {/* Tone chips — scroll horisontalt på mobil */}
      <div className="flex gap-2 overflow-x-auto px-5 pb-1 pt-3 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden justify-center flex-wrap">
        {TONES.map((t) => (
          <span
            key={t}
            className="shrink-0 rounded-full border border-ink-500/15 bg-white/70 backdrop-blur px-3.5 py-1.5 text-sm text-ink-700 font-medium whitespace-nowrap"
          >
            {t}
          </span>
        ))}
      </div>

      {/* Reverse marquee */}
      <div
        className="relative mt-7 overflow-hidden select-none"
        style={{ maskImage: "linear-gradient(to right, transparent 0px, black 60px, black calc(100% - 60px), transparent 100%)" }}
      >
        <div
          className="flex gap-4 w-max will-change-transform"
          style={{ animation: "marqueeReverse 36s linear infinite" }}
          onMouseEnter={(e) => (e.currentTarget.style.animationPlayState = "paused")}
          onMouseLeave={(e) => (e.currentTarget.style.animationPlayState = "running")}
        >
          {ITEMS.map((card, i) => (
            <article
              key={i}
              className="shrink-0 w-[220px] sm:w-[250px] rounded-2xl overflow-hidden shadow-md"
              style={{ background: `linear-gradient(145deg, ${card.gradFrom}, ${card.gradTo})` }}
            >
              {/* Image */}
              <div className="h-28 w-full overflow-hidden">
                <img
                  src={card.img}
                  alt={card.badge}
                  className="w-full h-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
              </div>

              {/* Card paper */}
              <div className="px-4 py-3" style={{ background: card.paperBg }}>
                {/* Tone badge */}
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-widest mb-2"
                  style={{ background: card.accentColor + "22", color: card.accentColor }}
                >
                  {card.toneEmoji} {card.tone}
                </span>

                <p className="text-[0.6rem] font-semibold uppercase tracking-widest text-ink-500 mb-1">
                  {card.badge}
                </p>
                <h3
                  className="text-xl leading-tight mb-1.5"
                  style={{ fontFamily: "'Caveat', cursive", color: card.accentColor }}
                >
                  {card.title}
                </h3>
                <p className="text-[0.78rem] leading-snug line-clamp-3 text-ink-700">
                  {card.body}
                </p>
                <p
                  className="mt-2 text-sm"
                  style={{ fontFamily: "'Caveat', cursive", color: card.accentColor }}
                >
                  {card.signoff}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>

      <style>{`
        @keyframes marqueeReverse {
          0%   { transform: translateX(-50%); }
          100% { transform: translateX(0); }
        }
      `}</style>
    </section>
  );
}
