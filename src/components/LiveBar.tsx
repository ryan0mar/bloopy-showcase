import { useEffect, useState } from "react";

const SCENARIOS = [
  { relation: "mamma", city: "Oslo" },
  { relation: "bestefar", city: "Bergen" },
  { relation: "søsteren", city: "Tromsø" },
  { relation: "pappa", city: "Stavanger" },
  { relation: "bestevennen", city: "Trondheim" },
  { relation: "kjæresten", city: "Kristiansand" },
  { relation: "bestemor", city: "Ålesund" },
  { relation: "en kollega", city: "Drammen" },
  { relation: "broren", city: "Bodø" },
  { relation: "onkelen", city: "Hamar" },
  { relation: "læreren", city: "Lillehammer" },
  { relation: "moster", city: "Fredrikstad" },
  { relation: "en venn", city: "Tønsberg" },
  { relation: "nabofrua", city: "Molde" },
  { relation: "svigermor", city: "Haugesund" },
];

function shuffled<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function LiveBar() {
  const [queue] = useState(() => shuffled(SCENARIOS));
  const [i, setI] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => setI((x) => (x + 1) % queue.length), 4200);
    return () => window.clearInterval(t);
  }, [queue.length]);

  const s = queue[i];

  return (
    <div className="sticky top-0 z-30 w-full bg-ink-900 text-cream-50">
      <div className="mx-auto flex max-w-lg items-center gap-2 px-4 py-2 text-[0.78rem]">
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="absolute inset-0 animate-ping rounded-full bg-blush-400 opacity-80" />
          <span className="relative h-2 w-2 rounded-full bg-blush-500" />
        </span>
        <span className="opacity-75">Akkurat nå:</span>
        <span key={`${i}-${s.city}`} className="flex-1 truncate animate-[fadeIn_400ms_ease]">
          et ekort lages til <strong className="font-semibold">{s.relation}</strong> i {s.city}
        </span>
      </div>
      <style>{`@keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }`}</style>
    </div>
  );
}
