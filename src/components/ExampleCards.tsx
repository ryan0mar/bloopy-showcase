import type { Variant } from "../lib/api";

import takkWarm from "../assets/examples/takk-warm.webp";
import romanticModern from "../assets/examples/romantic-modern.webp";
import oppmuntringWarm from "../assets/examples/oppmuntring-warm.webp";

const EXAMPLE_IMAGES: Record<string, string> = {
  takk: takkWarm,
  romantic: romanticModern,
  oppmuntring: oppmuntringWarm,
};

type Example = {
  id: Variant;
  badge: string;
  title: string;
  body: string;
  signoff: string;
  style: "warm" | "modern" | "festive";
};

const EXAMPLES: Example[] = [
  {
    id: "takk",
    badge: "Til mamma",
    title: "Tusen takk, mamma",
    body:
      "Mamma, jeg vet jeg sier det for sjelden. Du er den første jeg ringer når noe går galt, og den første jeg vil dele med når noe går bra. Søndagsmiddagene dine redder uken min.",
    signoff: "— Andrea",
    style: "warm",
  },
  {
    id: "romantic",
    badge: "Til kjæresten",
    title: "Til deg, Julie",
    body:
      "Julie — jeg tenker på deg nå. Måten du ler i kjøkkenet før du har fått første kaffe, og de små samtalene vi har når vi tror vi er for trøtte til å snakke.",
    signoff: "— Jonas",
    style: "modern",
  },
  {
    id: "oppmuntring",
    badge: "Til en venn",
    title: "Du har dette",
    body:
      "Andreas, jeg vet det er tungt nå. Men jeg har sett deg stå opp etter det verste før. Du trenger ikke ha svarene. Bare puste. Jeg er her — uansett time.",
    signoff: "— Mari",
    style: "warm",
  },
];

const STYLE_CLASS: Record<Example["style"], { card: string; paper: string; accent: string; accent2: string; ink: string }> = {
  warm: { card: "from-amber-50 to-rose-100", paper: "bg-[#fff8ef]", accent: "#e8533a", accent2: "#f4a98a", ink: "#2a1612" },
  modern: { card: "from-slate-50 to-indigo-100", paper: "bg-[#f8f5ff]", accent: "#5b4be2", accent2: "#8f82ee", ink: "#1b1534" },
  festive: { card: "from-yellow-50 to-pink-100", paper: "bg-[#fff6e4]", accent: "#d91673", accent2: "#f07fb2", ink: "#3a0f24" },
};

function DecorWarm({ color, color2 }: { color: string; color2: string }) {
  return (
    <svg viewBox="0 0 240 40" className="block w-full" aria-hidden="true">
      <path d="M10 28 Q60 8 120 24 T230 22" stroke={color2} strokeWidth="1.2" fill="none" opacity="0.7" />
      <circle cx="60" cy="20" r="3.5" fill={color} />
      <circle cx="120" cy="24" r="3" fill={color} opacity="0.85" />
      <circle cx="180" cy="20" r="3.5" fill={color} />
    </svg>
  );
}
function DecorModern({ color, color2 }: { color: string; color2: string }) {
  return (
    <svg viewBox="0 0 240 40" className="block w-full" aria-hidden="true">
      <path d="M0 30 Q60 16 120 28 T240 24" stroke={color2} strokeWidth="1.2" fill="none" opacity="0.6" />
      <path d="M70 18 C70 14 75 12 77 15 C79 12 84 14 84 18 C84 22 77 29 77 29 C77 29 70 22 70 18 Z" fill={color} />
      <path d="M165 16 C165 12 170 10 172 13 C174 10 179 12 179 16 C179 20 172 27 172 27 C172 27 165 20 165 16 Z" fill={color2} />
    </svg>
  );
}
function DecorFestive({ color, color2 }: { color: string; color2: string }) {
  return (
    <svg viewBox="0 0 240 40" className="block w-full" aria-hidden="true">
      <circle cx="120" cy="40" r="16" fill={color2} opacity="0.4" />
      <line x1="120" y1="18" x2="120" y2="28" stroke={color} strokeWidth="1" />
      <line x1="100" y1="26" x2="106" y2="30" stroke={color} strokeWidth="1" />
      <line x1="140" y1="26" x2="134" y2="30" stroke={color} strokeWidth="1" />
      <path d="M40 32 Q47 22 54 32 Q47 38 40 32 Z" fill={color} opacity="0.8" />
      <path d="M186 32 Q193 22 200 32 Q193 38 186 32 Z" fill={color} opacity="0.8" />
    </svg>
  );
}

function Decor({ style, accent, accent2 }: { style: Example["style"]; accent: string; accent2: string }) {
  if (style === "modern") return <DecorModern color={accent} color2={accent2} />;
  if (style === "festive") return <DecorFestive color={accent} color2={accent2} />;
  return <DecorWarm color={accent} color2={accent2} />;
}

type Props = {
  onPick?: (variant: Variant) => void;
};

export default function ExampleCards({ onPick }: Props) {
  return (
    <div className="-mx-5">
      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-3 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {EXAMPLES.map((ex) => {
          const palette = STYLE_CLASS[ex.style];
          return (
            <article
              key={ex.id}
              className={`snap-center shrink-0 w-[82%] sm:w-[60%] rounded-3xl bg-gradient-to-br ${palette.card} p-2.5 shadow-[0_14px_40px_-12px_rgba(40,10,0,0.2)]`}
            >
              <div className={`relative rounded-2xl overflow-hidden ${palette.paper}`}>
                {/* AI-illustrasjon — topp av kortet */}
                <div className="h-28 w-full overflow-hidden">
                  <img
                    src={EXAMPLE_IMAGES[ex.id]}
                    alt={`Eksempel-illustrasjon for ${ex.badge}`}
                    className="w-full h-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div className="pt-2">
                  <Decor style={ex.style} accent={palette.accent} accent2={palette.accent2} />
                </div>
                <div className="px-5 pb-4 pt-1">
                  <p className="text-[0.65rem] font-semibold uppercase tracking-widest" style={{ color: palette.accent }}>
                    {ex.badge}
                  </p>
                  <h3
                    className="mt-1.5 font-['Caveat','Fraunces',ui-serif,Georgia,serif] text-[1.85rem] leading-[1.05]"
                    style={{ color: palette.ink }}
                  >
                    {ex.title}
                  </h3>
                  <p
                    className="mt-2 text-[0.92rem] leading-relaxed line-clamp-4"
                    style={{ color: palette.ink, opacity: 0.88 }}
                  >
                    {ex.body}
                  </p>
                  <p
                    className="mt-3 font-['Caveat','Fraunces',ui-serif,Georgia,serif] text-[1.1rem]"
                    style={{ color: palette.accent }}
                  >
                    {ex.signoff}
                  </p>
                </div>
              </div>
              {onPick && (
                <button
                  type="button"
                  onClick={() => onPick(ex.id)}
                  className="mt-2 inline-flex items-center gap-1 px-2 py-1 text-sm font-semibold text-ink-900 underline-offset-4 hover:underline"
                >
                  Lag noe sånt <span aria-hidden>→</span>
                </button>
              )}
            </article>
          );
        })}
      </div>
      <p className="mt-1 text-center text-xs text-ink-500">Sveip for flere · ekte eksempler</p>
    </div>
  );
}
