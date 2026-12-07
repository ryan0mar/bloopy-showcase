const PANELS = [
  {
    time: "0:00",
    title: "Søndag kveld.",
    body: "Du tenker på mamma. Har ikke ringt på to uker.",
    emoji: "🛋️",
  },
  {
    time: "0:20",
    title: "Tre ord.",
    body: "«søndagsmiddag · støttende · ler alltid»",
    emoji: "✍️",
  },
  {
    time: "0:32",
    title: "Sendt.",
    body: "Mammas telefon pling-er. Hun leser det tre ganger.",
    emoji: "💌",
  },
];

export default function StoryStrip() {
  return (
    <ol className="grid gap-2 sm:grid-cols-3">
      {PANELS.map((p) => (
        <li
          key={p.time}
          className="relative rounded-2xl bg-white/70 backdrop-blur border border-ink-500/10 px-4 py-3"
        >
          <div className="flex items-baseline justify-between">
            <span className="text-[0.7rem] font-mono font-semibold text-blush-600 tracking-wider">
              {p.time}
            </span>
            <span className="text-lg" aria-hidden>
              {p.emoji}
            </span>
          </div>
          <p className="mt-1 text-[0.95rem] font-semibold text-ink-900">{p.title}</p>
          <p className="mt-0.5 text-[0.82rem] leading-snug text-ink-700">{p.body}</p>
        </li>
      ))}
    </ol>
  );
}
