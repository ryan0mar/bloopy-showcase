const SPOTLIGHT_CARD = {
  img: "/cards/90ac91e594f0c304.webp",
  toneEmoji: "🥺",
  tone: "Rørende",
  badge: "Til mamma",
  title: "Tusen takk, mamma",
  body: "Du er den første jeg ringer når noe går galt. Søndagsmiddagene dine redder uken min — og du vet ikke engang hvor mye det betyr.",
  signoff: "— Andrea",
  paperBg: "#fff8ef",
  accentColor: "#e8533a",
};

const SPECS: Array<{ icon: string; label: string; sub: string }> = [
  { icon: "✍️", label: "Skreven for én person", sub: "Tre stikkord ble til hilsen" },
  { icon: "🎨", label: "Helt unikt bilde", sub: "Ikke et stockbilde noensteds" },
  { icon: "💌", label: "Sendt som SMS", sub: "Mamma åpner med kode" },
  { icon: "⏱️", label: "Ferdig på <30 sek", sub: "Forhåndsvis før betaling" },
];

export default function CardSpotlight() {
  const c = SPOTLIGHT_CARD;
  return (
    <section className="mx-auto w-full max-w-6xl px-4 sm:px-5 py-14 sm:py-20 content-visibility-auto">
      <header className="mx-auto max-w-2xl text-center mb-10 sm:mb-14">
        <p className="text-[0.65rem] sm:text-xs font-semibold uppercase tracking-[0.2em] text-blush-600/85 mb-3">
          Slik kan en Bloopy se ut
        </p>
        <h2 className="font-display text-[2.1rem] sm:text-[2.6rem] lg:text-[3rem] font-normal leading-[1.04] text-ink-900 tracking-[-0.03em]">
          Et ekte kort,{" "}
          <span
            className="italic text-blush-600 font-medium"
            style={{ fontVariationSettings: "'opsz' 144 'wght' 600" }}
          >
            laget fra null
          </span>
          .
        </h2>
        <p className="mt-3 text-sm sm:text-base text-ink-600 leading-relaxed">
          Bloopy AI skriver ekortet og lager bildet — basert på tre stikkord du gir den.
        </p>
      </header>

      <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14 items-center">
        <div className="relative">
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-8 -z-10 rounded-[3rem] blur-3xl"
            style={{ background: `radial-gradient(closest-side, ${c.accentColor}26, transparent 70%)` }}
          />

          <article
            className="relative overflow-hidden rounded-[1.6rem] shadow-[0_28px_60px_-20px_rgba(40,10,0,0.32)] ring-1 ring-ink-900/5 bg-white transition-transform duration-500 hover:-translate-y-1 hover:rotate-[-0.4deg]"
            style={{ animation: "spotlightIn 700ms ease both" }}
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden">
              <img
                src={c.img}
                alt="Eksempel på Bloopy-kort"
                className="h-full w-full object-cover"
                loading="lazy"
                decoding="async"
              />
              <span
                className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-white/90 backdrop-blur-sm px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wider shadow-sm ring-1 ring-ink-900/5"
                style={{ color: c.accentColor }}
              >
                {c.toneEmoji} {c.tone}
              </span>
              <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-ink-900/85 backdrop-blur-sm px-2.5 py-1 text-[0.65rem] font-semibold tracking-wider text-cream-50 shadow-sm">
                Ekort
              </span>
            </div>

            <div className="px-6 sm:px-9 py-7 sm:py-9" style={{ background: c.paperBg }}>
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-ink-500 mb-2">
                {c.badge}
              </p>
              <h3
                className="text-[2rem] sm:text-[2.4rem] leading-[1.05] mb-4"
                style={{ fontFamily: "'Caveat', cursive", color: c.accentColor }}
              >
                {c.title}
              </h3>
              <p className="text-base sm:text-[1.05rem] leading-relaxed text-ink-800">
                {c.body}
              </p>
              <p
                className="mt-5 text-2xl"
                style={{ fontFamily: "'Caveat', cursive", color: c.accentColor }}
              >
                {c.signoff}
              </p>
            </div>
          </article>

          <span
            aria-hidden
            className="absolute -top-3 -right-2 sm:-right-4 grid h-14 w-14 sm:h-16 sm:w-16 place-items-center rounded-full bg-white shadow-lg ring-1 ring-ink-900/10 rotate-[8deg] text-2xl"
            style={{ animation: "spotlightStamp 800ms ease 200ms both" }}
          >
            ✨
          </span>
        </div>

        <div>
          <p className="text-[0.7rem] sm:text-xs font-semibold uppercase tracking-[0.18em] text-ink-500 mb-3">
            Hva du faktisk får
          </p>
          <h3 className="font-display text-[1.6rem] sm:text-[1.9rem] font-normal text-ink-900 tracking-[-0.025em] leading-tight mb-6">
            Ikke et generisk kort.{" "}
            <span className="italic text-ink-700 font-medium">Et ekte øyeblikk.</span>
          </h3>

          <ul className="grid gap-3 sm:gap-3.5">
            {SPECS.map((s) => (
              <li
                key={s.label}
                className="flex items-start gap-3 rounded-2xl bg-cream-50/70 ring-1 ring-blush-200/40 px-4 py-3 backdrop-blur"
              >
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-base shadow-sm ring-1 ring-ink-900/5">
                  {s.icon}
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink-900 leading-tight">{s.label}</p>
                  <p className="mt-0.5 text-[0.78rem] text-ink-500 leading-snug">{s.sub}</p>
                </div>
              </li>
            ))}
          </ul>

          <p className="mt-5 text-[0.78rem] text-ink-500 leading-relaxed">
            Andrea skrev tre stikkord: <span className="font-semibold text-ink-700">snill</span>,{" "}
            <span className="font-semibold text-ink-700">søndagsmiddag</span> og{" "}
            <span className="font-semibold text-ink-700">trygg</span>. Ingenting annet.
          </p>
        </div>
      </div>

      <style>{`
        @keyframes spotlightIn {
          from { opacity: 0; transform: translateY(16px) scale(0.985); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes spotlightStamp {
          from { opacity: 0; transform: scale(0.6) rotate(-12deg); }
          to   { opacity: 1; transform: scale(1) rotate(8deg); }
        }
      `}</style>
    </section>
  );
}
