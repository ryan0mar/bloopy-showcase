import { useEffect, useState } from "react";
import type { Variant } from "../lib/api";

type Contact = {
  emoji: string;
  name: string;
  relation: string;
  variant: Variant;
  bg: string;
};

const CONTACTS: Contact[] = [
  { emoji: "🌷", name: "Mamma",        relation: "Mamma",           variant: "takk",        bg: "#fce7f3" },
  { emoji: "🛠️", name: "Pappa",        relation: "Pappa",           variant: "takk",        bg: "#dbeafe" },
  { emoji: "🌹", name: "Kjæresten",    relation: "Kjæresten",       variant: "romantic",    bg: "#ffe4e6" },
  { emoji: "🎮", name: "Bror",         relation: "Bror",            variant: "takk",        bg: "#e0f2fe" },
  { emoji: "🌸", name: "Søster",       relation: "Søster",          variant: "takk",        bg: "#fce7f3" },
  { emoji: "🧶", name: "Bestemor",     relation: "Bestemoren",      variant: "takk",        bg: "#ede9fe" },
  { emoji: "🎣", name: "Bestefar",     relation: "Bestefaren",      variant: "takk",        bg: "#fef3c7" },
  { emoji: "🏠", name: "Samboer",      relation: "Samboeren",       variant: "romantic",    bg: "#ffe4e6" },
  { emoji: "🍻", name: "Bestevenn",    relation: "Bestevennen",     variant: "oppmuntring", bg: "#d1fae5" },
  { emoji: "☕", name: "Kollega",      relation: "Kollegaen",       variant: "takk",        bg: "#ccfbf1" },
  { emoji: "🎓", name: "Studievenn",   relation: "Studievennen",    variant: "takk",        bg: "#fef9c3" },
  { emoji: "🏋️", name: "Treningsvenn", relation: "Treningsvennen",  variant: "oppmuntring", bg: "#dcfce7" },
];

type Props = {
  onSelect: (variant: Variant, relation: string) => void;
};

// Duplicate list so the seam is invisible when first copy scrolls out
const ITEMS = [...CONTACTS, ...CONTACTS];

export default function ContactCarousel({ onSelect }: Props) {
  const [pulseFirst, setPulseFirst] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      if (window.scrollY > 40) setPulseFirst(false);
    };
    const t = window.setTimeout(() => setPulseFirst(true), 2000);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <section className="w-full pt-10 pb-6 content-visibility-auto">
      <h2 className="px-5 text-center font-display text-2xl sm:text-3xl font-normal text-ink-900 tracking-[-0.025em] mb-7">
        Hopp rett inn — velg hvem
      </h2>

      {/* Full-bleed strip — overflows viewport edges intentionally */}
      <div
        className="relative overflow-hidden select-none"
        style={{ maskImage: "linear-gradient(to right, transparent 0px, black 60px, black calc(100% - 60px), transparent 100%)" }}
      >
        <div
          className="flex gap-4 w-max will-change-transform"
          style={{ animation: "marqueeScroll 22s linear infinite" }}
          onMouseEnter={(e) => (e.currentTarget.style.animationPlayState = "paused")}
          onMouseLeave={(e) => (e.currentTarget.style.animationPlayState = "running")}
        >
          {ITEMS.map((c, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onSelect(c.variant, c.relation)}
              className="flex flex-col items-center gap-2 group focus:outline-none"
              aria-label={`Send ekort til ${c.name}`}
            >
              {/* Circle — iMessage contact bubble style */}
              <span
                className={`relative flex h-[68px] w-[68px] items-center justify-center rounded-full text-3xl shadow-sm ring-2 ring-transparent transition-all duration-200 group-hover:ring-blush-400/60 group-hover:scale-110 group-active:scale-95 ${
                  pulseFirst && i === 0 ? "ring-blush-400/70 animate-[softPulse_2s_ease_infinite]" : ""
                }`}
                style={{ background: c.bg }}
              >
                {c.emoji}
                {/* Subtle "tap me" dot */}
                <span className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-blush-500 border-2 border-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </span>
              <span className="text-xs font-medium text-ink-700 leading-tight text-center max-w-[72px] group-hover:text-ink-900 transition-colors">
                {c.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      <style>{`
        @keyframes marqueeScroll {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @keyframes softPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(255, 107, 82, 0.35); }
          50% { box-shadow: 0 0 0 10px rgba(255, 107, 82, 0); }
        }
      `}</style>
    </section>
  );
}
