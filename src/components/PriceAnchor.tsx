const ITEMS = [
  {
    emoji: "💐",
    label: "Blomster",
    price: "120 kr",
    note: "Visner om en uke",
    highlight: false,
  },
  {
    emoji: "☕",
    label: "Kaffe ute",
    price: "50 kr",
    note: "Glemt neste dag",
    highlight: false,
  },
  {
    emoji: "💌",
    label: "Bloopy",
    price: "39 kr",
    note: "Huskes for alltid",
    highlight: true,
  },
];

export default function PriceAnchor() {
  return (
    <section className="mx-auto w-full max-w-lg px-5 py-8">
      <h2 className="font-display text-2xl sm:text-3xl font-normal text-ink-900 tracking-[-0.025em] text-center mb-2">
        Mer enn du tror. For mindre enn du tror.
      </h2>
      <p className="text-center text-sm text-ink-500 mb-8">
        Sammenliknet med andre måter å vise at du bryr deg.
      </p>

      <div className="grid grid-cols-3 gap-3">
        {ITEMS.map((item) => (
          <div
            key={item.label}
            className={`relative rounded-2xl border p-4 text-center flex flex-col items-center gap-1.5 transition-all ${
              item.highlight
                ? "border-blush-400/50 bg-white shadow-md shadow-blush-400/10 scale-[1.04]"
                : "border-ink-500/10 bg-white/50 opacity-70"
            }`}
          >
            {item.highlight && (
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-blush-500 px-3 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider text-white whitespace-nowrap">
                Best verdi
              </span>
            )}

            <span className="text-3xl" aria-hidden>{item.emoji}</span>

            <p className={`text-xs font-semibold ${item.highlight ? "text-ink-900" : "text-ink-500"}`}>
              {item.label}
            </p>

            <p
              className={`text-2xl font-bold tracking-tight leading-none ${
                item.highlight ? "text-blush-600" : "text-ink-400 line-through decoration-ink-400/60 decoration-2"
              }`}
            >
              {item.price}
            </p>

            <p className={`text-[0.65rem] leading-snug ${item.highlight ? "text-ink-600" : "text-ink-400"}`}>
              {item.note}
            </p>
          </div>
        ))}
      </div>

      {/* Arrow + insight below */}
      <div className="mt-7 rounded-2xl bg-white/70 border border-ink-500/10 px-5 py-4 text-center">
        <p className="text-sm text-ink-700 leading-relaxed">
          Et eKort koster{" "}
          <span className="font-semibold text-ink-900">39 kr</span>
          {" "}og lages på under ett minutt —{" "}
          <span className="font-semibold text-ink-900">ekte tekst, unikt ekort, sendt som SMS</span>.
          {" "}Mottakeren åpner det når det passer dem.
        </p>
      </div>
    </section>
  );
}
