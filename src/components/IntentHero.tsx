import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router";
import CodeRedeem, { type CodeRedeemHandle } from "./CodeRedeem";
import { track } from "../lib/analytics";

type Props = {
  onSend: () => void;
};

const PARTICLES = [
  { e: "💌", x: 8, dur: 10, delay: 0, size: 1.6 },
  { e: "❤️", x: 22, dur: 9, delay: 1.4, size: 1.4 },
  { e: "✨", x: 38, dur: 12, delay: 0.6, size: 1.2 },
  { e: "🌸", x: 52, dur: 10, delay: 2.8, size: 1.5 },
  { e: "💕", x: 66, dur: 8, delay: 0.3, size: 1.3 },
  { e: "😊", x: 78, dur: 11, delay: 3.5, size: 1.1 },
  { e: "🌹", x: 90, dur: 9, delay: 1.8, size: 1.4 },
  { e: "💛", x: 45, dur: 13, delay: 5.0, size: 1.7 },
];

const PAYMENT_CHIPS = [
  { label: "Vipps", style: "bg-[#ff5b24]/95 text-white" },
  { label: "Apple Pay", style: "bg-ink-900/95 text-cream-50" },
  { label: "Google Pay", style: "bg-white text-ink-900 ring-1 ring-ink-500/20" },
];

const HERO_CARDS = [
  { img: "/cards/90ac91e594f0c304.webp", rotate: 0, z: 30, opacity: 1, x: 0, y: 0 },
  { img: "/cards/0172d25210a5a3f2.webp", rotate: -4, z: 20, opacity: 0.55, x: -12, y: -6 },
  { img: "/cards/ba51e7270cc0d785.webp", rotate: 5, z: 10, opacity: 0.35, x: 10, y: -10 },
];

export default function IntentHero({ onSend }: Props) {
  const [searchParams] = useSearchParams();
  const redeemRef = useRef<CodeRedeemHandle>(null);

  const kodeParam = searchParams.get("kode") ?? searchParams.get("code") ?? "";
  const utmSms = searchParams.get("utm_source")?.toLowerCase() === "sms";
  const showReceive = kodeParam.trim().length > 0 || utmSms;

  useEffect(() => {
    track(showReceive ? "hero_focus_open" : "hero_focus_send");
  }, [showReceive]);

  useEffect(() => {
    if (!showReceive) {
      const id = "prefetch-send-route";
      if (document.getElementById(id)) return;
      const link = document.createElement("link");
      link.id = id;
      link.rel = "prefetch";
      link.href = "/send/start";
      document.head.appendChild(link);
      return () => { link.remove(); };
    }
  }, [showReceive]);

  useEffect(() => {
    if (!kodeParam.trim()) return;
    redeemRef.current?.focus();
  }, [kodeParam]);

  if (showReceive) {
    return (
      <section className="relative overflow-hidden pb-12">
        <div className="absolute inset-x-0 top-0 -z-10 pointer-events-none h-[120%]">
          <div className="absolute left-1/2 top-[-12%] h-[460px] w-[660px] -translate-x-1/2 rounded-full bg-blush-200/30 blur-[120px]" />
        </div>
        <div className="mx-auto max-w-md px-5 pt-14 sm:pt-20 text-center animate-[heroFadeIn_640ms_ease_both]">
          <span className="text-5xl" aria-hidden>💌</span>
          <h1 className="mt-4 font-display text-[2rem] sm:text-[2.6rem] font-normal text-ink-900 tracking-[-0.03em] leading-[1.04]">
            Du har fått en Bloopy
          </h1>
          <p className="mt-3 text-ink-600 text-sm sm:text-base leading-relaxed">
            Skriv inn koden fra SMS-en for å åpne ekortet ditt.
          </p>
          <div className="mt-6 mx-auto max-w-xs" id="bloopy-redeem">
            <CodeRedeem
              ref={redeemRef}
              variant="bare"
              initialCode={kodeParam}
              autoFocus
              source="landing_hero"
              sectionId="bloopy-redeem"
            />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="relative overflow-hidden pb-10 sm:pb-14">
      <div className="absolute inset-x-0 top-0 -z-10 pointer-events-none h-[120%]">
        <div className="absolute left-1/2 top-[-12%] h-[560px] w-[860px] -translate-x-1/2 rounded-full bg-blush-200/35 blur-[130px]" />
        <div className="absolute right-[-8%] top-[24%] h-[260px] w-[260px] rounded-full bg-cream-100/70 blur-[90px]" />
      </div>

      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden>
        {PARTICLES.map((p, i) => (
          <span
            key={i}
            className="absolute bottom-0 select-none will-change-transform"
            style={{
              left: `${p.x}%`,
              fontSize: `${p.size}rem`,
              animation: `floatUp ${p.dur}s ease-in ${p.delay}s infinite`,
              opacity: 0,
            }}
          >
            {p.e}
          </span>
        ))}
      </div>

      <div className="relative mx-auto max-w-6xl px-5 pt-10 sm:pt-14 lg:pt-16">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.05fr] lg:gap-14 items-center">
          <div className="flex justify-center order-1 lg:order-2 animate-[heroFadeIn_640ms_ease_120ms_both]">
            <HeroCardStack />
          </div>

          <div className="text-center lg:text-left order-2 lg:order-1 animate-[heroFadeIn_640ms_ease_both]">
            <h1
              className="font-display font-normal text-ink-900 leading-[0.96] tracking-[-0.04em]"
              style={{ fontVariationSettings: "'opsz' 144" }}
            >
              <span className="block text-[2.5rem] sm:text-[3.2rem] lg:text-[3.7rem]">
                Noen fortjener å
              </span>
              <span
                className="block text-[2.8rem] sm:text-[3.6rem] lg:text-[4.2rem] italic font-medium text-blush-600 -translate-x-[0.02em]"
                style={{ fontVariationSettings: "'opsz' 144 'wght' 600" }}
              >
                høre det i dag.
              </span>
            </h1>

            <p className="mt-5 text-[1rem] sm:text-[1.1rem] text-ink-600 leading-relaxed max-w-[30rem] mx-auto lg:mx-0">
              Skriv tre stikkord — Bloopy lager et personlig ekort med tekst og bilde,
              og sender det som SMS. Ferdig på 30 sekunder.
            </p>

            <div className="mt-5 flex flex-wrap gap-2 justify-center lg:justify-start">
              <TrustChip icon="✓" iconColor="text-emerald-600" label="39 kr · engangs" />
              <TrustChip icon="❤️" label="10 % til veldedighet" />
              <TrustChip icon="📱" label="Levert som SMS" />
            </div>

            <div className="mt-7 sm:mt-8">
              <button
                type="button"
                onClick={onSend}
                className="group/btn relative overflow-hidden rounded-2xl bg-blush-500 px-7 py-3.5 sm:px-8 sm:py-4 text-base sm:text-lg font-semibold text-white shadow-[0_8px_22px_-8px_rgba(255,107,82,0.55)] transition hover:bg-blush-600 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blush-400/40"
              >
                <span className="relative z-10 inline-flex items-center justify-center gap-2">
                  Lag en Bloopy
                  <span className="transition-transform duration-300 group-hover/btn:translate-x-0.5" aria-hidden>→</span>
                </span>
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 -left-1 w-12 -skew-x-12 bg-white/20 opacity-0 group-hover/btn:opacity-100 group-hover/btn:left-[110%] transition-all duration-700 ease-out"
                />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-1.5 justify-center lg:justify-start">
              {PAYMENT_CHIPS.map((it) => (
                <span
                  key={it.label}
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[0.62rem] font-semibold tracking-tight shadow-sm ${it.style}`}
                >
                  {it.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes heroFadeIn {
          0%   { opacity: 0; transform: translateY(12px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes floatUp {
          0%   { transform: translateY(0)      rotate(0deg)  scale(0.6); opacity: 0; }
          6%   { opacity: 0.55; }
          70%  { opacity: 0.4; }
          92%  { opacity: 0; }
          100% { transform: translateY(-130vh) rotate(22deg) scale(1.1);  opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="floatUp"] { animation: none !important; opacity: 0 !important; }
        }
      `}</style>
    </section>
  );
}

function TrustChip({ icon, iconColor, label }: { icon: string; iconColor?: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 ring-1 ring-ink-500/10 px-3 py-1.5 text-[0.78rem] font-medium text-ink-700 shadow-sm">
      <span className={iconColor} aria-hidden>{icon}</span>
      {label}
    </span>
  );
}

function HeroCardStack() {
  return (
    <div className="relative w-[260px] sm:w-[300px] lg:w-[360px] aspect-[3/4]">
      {HERO_CARDS.slice().reverse().map((card) => (
        <div
          key={card.img}
          className="absolute inset-0 transition-transform duration-500"
          style={{
            transform: `translate(${card.x}px, ${card.y}px) rotate(${card.rotate}deg)`,
            zIndex: card.z,
            opacity: card.opacity,
          }}
        >
          <article className="h-full overflow-hidden rounded-[1.4rem] bg-white shadow-[0_20px_50px_-16px_rgba(40,10,0,0.28)] ring-1 ring-ink-900/5">
            <div className="relative h-[62%] w-full overflow-hidden">
              <img
                src={card.img}
                alt={card.z === 30 ? "Eksempel på Bloopy-ekort" : ""}
                className="h-full w-full object-cover"
                loading={card.z === 30 ? "eager" : "lazy"}
              />
            </div>
            {card.z === 30 && (
              <div className="px-4 sm:px-5 py-3 sm:py-4 bg-[#fff8ef]">
                <p className="text-[0.6rem] font-semibold uppercase tracking-[0.16em] text-ink-500">Til mamma</p>
                <h3
                  className="mt-0.5 text-lg sm:text-xl leading-tight"
                  style={{ fontFamily: "'Caveat', cursive", color: "#e8533a" }}
                >
                  Tusen takk, mamma
                </h3>
                <p className="mt-1.5 text-[0.78rem] sm:text-sm text-ink-700 leading-snug line-clamp-2">
                  Du er den første jeg ringer når noe går galt. Søndagsmiddagene dine redder uken min.
                </p>
                <p
                  className="mt-2 text-base"
                  style={{ fontFamily: "'Caveat', cursive", color: "#e8533a" }}
                >
                  — Andrea
                </p>
              </div>
            )}
          </article>
        </div>
      ))}
    </div>
  );
}
