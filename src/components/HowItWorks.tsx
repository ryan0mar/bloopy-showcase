import { useCallback, useEffect, useRef, useState } from "react";
import IPhoneMockup, { HomeIndicator, StatusBar } from "./IPhoneMockup";
import { track } from "../lib/analytics";

const DEMO_CARD = "/cards/0172d25210a5a3f2.webp";
const STEP_MS = 2200;

const SEND_STEPS = [
  { label: "Velg hvem", sub: "Tap Mamma" },
  { label: "Skriv tre stikkord", sub: "varm · trygg · god" },
  { label: "Bloopy AI tegner og skriver", sub: "Tekst + bilde på <30 sek" },
  { label: "Se forhåndsvisningen", sub: "Godkjenn før betaling" },
  { label: "Betal med Vipps", sub: "39 kr · engangs" },
  { label: "Ekortet er sendt", sub: "Mamma får SMS med kode" },
] as const;

const RECEIVE_STEPS = [
  { label: "SMS lander på låseskjermen", sub: "Bloopy 🐻" },
  { label: "Mamma leser meldingen", sub: "Trygg, lukket lenke" },
  { label: "Skriver kode på bloopy.no", sub: "MAMMA-K9X" },
  { label: "Konvolutten åpnes", sub: "Et lite ritual" },
  { label: "Ekortet avsløres", sub: "Tekst, bilde og konfetti" },
] as const;

type Props = {
  onTrySelf: () => void;
};

export default function HowItWorks({ onTrySelf }: Props) {
  const rootRef = useRef<HTMLElement>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const upd = () => setReduceMotion(mq.matches);
    upd();
    mq.addEventListener("change", upd);
    return () => mq.removeEventListener("change", upd);
  }, []);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => setVisible(e.isIntersecting && e.intersectionRatio > 0.18),
      { threshold: [0, 0.18, 0.5] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section
      ref={rootRef}
      className="mx-auto w-full max-w-6xl px-4 sm:px-5 py-14 sm:py-20 content-visibility-auto"
      aria-label="Slik fungerer Bloopy"
    >
      <header className="mx-auto max-w-2xl text-center mb-12 sm:mb-14">
        <p className="text-[0.65rem] sm:text-xs font-semibold uppercase tracking-[0.2em] text-blush-600/85 mb-3">
          Slik fungerer det
        </p>
        <h2 className="font-display text-[2.1rem] sm:text-[2.7rem] lg:text-[3.1rem] font-normal leading-[1.04] text-ink-900 tracking-[-0.03em]">
          Hele opplevelsen — på et halvt minutt.
        </h2>
        <p className="mt-3 text-sm sm:text-base text-ink-600 leading-relaxed">
          Begge sidene av Bloopy, akkurat som dere ser dem på telefonen.
        </p>
      </header>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <FlowColumn
          accent="ink"
          eyebrow="Du som sender"
          title="Hvordan sende en Bloopy"
          ctaLabel="Lag en Bloopy"
          ctaTone="blush"
          steps={SEND_STEPS}
          stepCount={SEND_STEPS.length}
          renderScreen={(step) => <SendScreen step={step} />}
          reduceMotion={reduceMotion}
          visible={visible}
          onCta={() => {
            track("demo_cta_click", { from: "send_flow" });
            onTrySelf();
          }}
          flowKey="send"
        />

        <FlowColumn
          accent="blush"
          eyebrow="Mottaker"
          title="Hvordan motta en Bloopy"
          ctaLabel="Har du fått en kode?"
          ctaTone="ink"
          steps={RECEIVE_STEPS}
          stepCount={RECEIVE_STEPS.length}
          renderScreen={(step) => <ReceiveScreen step={step} />}
          reduceMotion={reduceMotion}
          visible={visible}
          onCta={() => {
            track("demo_cta_click", { from: "receive_flow" });
            const el = document.getElementById("bloopy-redeem");
            el?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
          flowKey="receive"
        />
      </div>

      <style>{`
        @keyframes hwSlide {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes hwCaret {
          0%, 100% { opacity: 0; }
          50% { opacity: 1; }
        }
        @keyframes hwSpin { to { transform: rotate(360deg); } }
        @keyframes hwPulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.04); }
        }
        @keyframes hwEnvOpen {
          0%   { transform: rotateX(0); transform-origin: top; }
          60%  { transform: rotateX(-110deg); }
          100% { transform: rotateX(-180deg); opacity: 0; }
        }
        @keyframes hwCardPop {
          0% { opacity: 0; transform: scale(0.92) translateY(8px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes hwConfettiFall {
          0% { transform: translateY(-110%) rotate(0); opacity: 1; }
          100% { transform: translateY(120%) rotate(360deg); opacity: 0; }
        }
      `}</style>
    </section>
  );
}

type FlowColumnProps = {
  flowKey: "send" | "receive";
  accent: "ink" | "blush";
  eyebrow: string;
  title: string;
  steps: ReadonlyArray<{ label: string; sub: string }>;
  stepCount: number;
  renderScreen: (step: number) => React.ReactNode;
  reduceMotion: boolean;
  visible: boolean;
  ctaLabel: string;
  ctaTone: "blush" | "ink";
  onCta: () => void;
};

function FlowColumn({
  flowKey,
  accent,
  eyebrow,
  title,
  steps,
  stepCount,
  renderScreen,
  reduceMotion,
  visible,
  ctaLabel,
  ctaTone,
  onCta,
}: FlowColumnProps) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (reduceMotion || !playing || !visible) return;
    const id = window.setInterval(() => {
      setStep((s) => (s + 1) % stepCount);
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [reduceMotion, playing, visible, stepCount]);

  const togglePlay = useCallback(() => {
    setPlaying((p) => {
      if (p) track("demo_paused", { flow: flowKey });
      return !p;
    });
  }, [flowKey]);

  const accentBg = accent === "ink" ? "bg-ink-900" : "bg-blush-500";
  const eyebrowColor = accent === "ink" ? "text-ink-700" : "text-blush-600";
  const ctaBg =
    ctaTone === "blush"
      ? "bg-blush-500 hover:bg-blush-600 text-white shadow-[0_8px_22px_-8px_rgba(255,107,82,0.55)]"
      : "bg-ink-900 hover:bg-blush-600 text-cream-50 shadow-[0_8px_22px_-10px_rgba(40,10,0,0.45)]";

  const screenStep = reduceMotion ? stepCount - 1 : step;
  const currentLabel = steps[screenStep];

  return (
    <div className="flex flex-col items-center">
      <div className="text-center mb-5">
        <p className={`text-[0.6rem] sm:text-xs font-semibold uppercase tracking-[0.18em] ${eyebrowColor}`}>
          {eyebrow}
        </p>
        <h3 className="mt-1 font-display text-[1.4rem] sm:text-[1.6rem] font-normal text-ink-900 tracking-[-0.02em]">
          {title}
        </h3>
      </div>

      <div className="relative">
        <div
          className={`absolute -inset-10 -z-10 rounded-full blur-3xl ${
            accent === "ink" ? "bg-ink-900/[0.04]" : "bg-blush-300/30"
          }`}
        />
        <IPhoneMockup className="w-[230px] sm:w-[250px]">
          <div key={screenStep} className="absolute inset-0 animate-[hwSlide_400ms_ease_both]">
            {renderScreen(screenStep)}
          </div>
        </IPhoneMockup>
      </div>

      <div className="mt-7 w-full max-w-[300px] text-center">
        <p className="font-display text-base font-normal text-ink-900 tracking-tight">
          <span className={`mr-2 inline-block h-1.5 w-1.5 rounded-full ${accentBg} align-middle`} />
          {currentLabel.label}
        </p>
        <p className="mt-1 text-[0.78rem] text-ink-500 leading-snug">{currentLabel.sub}</p>

        <div className="mt-4 flex items-center justify-center gap-1.5">
          {Array.from({ length: stepCount }).map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setPlaying(false);
                setStep(i);
              }}
              aria-label={`Steg ${i + 1}: ${steps[i].label}`}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === screenStep ? `w-6 ${accentBg}` : "w-1.5 bg-ink-500/20 hover:bg-ink-500/40"
              }`}
            />
          ))}
          {!reduceMotion && (
            <button
              type="button"
              onClick={togglePlay}
              className="ml-1.5 flex h-5 w-5 items-center justify-center rounded-full text-ink-500 hover:bg-ink-900/[0.05] hover:text-ink-900 transition"
              aria-label={playing ? "Pause" : "Spill av"}
              aria-pressed={playing}
            >
              {playing ? (
                <svg width="9" height="10" viewBox="0 0 9 10" fill="currentColor"><rect x="0" y="0" width="3" height="10" rx="0.6" /><rect x="6" y="0" width="3" height="10" rx="0.6" /></svg>
              ) : (
                <svg width="9" height="10" viewBox="0 0 9 10" fill="currentColor"><path d="M0 0 L0 10 L9 5 Z" /></svg>
              )}
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onCta}
        className={`group/btn relative mt-6 inline-flex items-center gap-1.5 overflow-hidden rounded-full px-5 py-2.5 text-sm font-semibold transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blush-400/40 ${ctaBg}`}
      >
        <span>{ctaLabel}</span>
        <span aria-hidden className="transition-transform duration-300 group-hover/btn:translate-x-0.5">→</span>
      </button>
    </div>
  );
}

/* ---------------- Send-flyt-skjermer ---------------- */

function SendScreen({ step }: { step: number }) {
  switch (step) {
    case 0:
      return <SendPickContact />;
    case 1:
      return <SendKeywords />;
    case 2:
      return <SendGenerating />;
    case 3:
      return <SendPreview />;
    case 4:
      return <SendVipps />;
    case 5:
    default:
      return <SendDelivered />;
  }
}

function PhoneShell({ children, bg = "bg-[#fafafa]" }: { children: React.ReactNode; bg?: string }) {
  return (
    <div className={`absolute inset-0 flex flex-col text-[#1c1c1e] ${bg}`}>
      <StatusBar theme="dark" />
      <div className="h-[5.6%] shrink-0" aria-hidden />
      {children}
      <HomeIndicator theme="dark" />
    </div>
  );
}

function MiniHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="px-3 pt-2 pb-2 border-b border-black/5 bg-white/85 backdrop-blur">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-medium text-black/40">9:41</span>
        <span className="text-[11px] font-semibold tracking-tight">{title}</span>
        <span className="text-[10px] font-medium text-blush-600">…</span>
      </div>
      {subtitle && <p className="text-center text-[8.5px] text-black/45 mt-0.5">{subtitle}</p>}
    </div>
  );
}

function SendPickContact() {
  const contacts = [
    { name: "Mamma", emoji: "🌷", bg: "#fce7f3", selected: true },
    { name: "Pappa", emoji: "🛠️", bg: "#dbeafe", selected: false },
    { name: "Kjæresten", emoji: "🌹", bg: "#ffe4e6", selected: false },
    { name: "Søster", emoji: "🌸", bg: "#fce7f3", selected: false },
  ];
  return (
    <PhoneShell>
      <MiniHeader title="Velg hvem" subtitle="Hvem skal få denne ekortet?" />
      <div className="flex-1 px-3 py-3 space-y-1.5 overflow-hidden">
        {contacts.map((c, i) => (
          <div
            key={c.name}
            className={`flex items-center gap-2 rounded-2xl px-2.5 py-2 transition-all duration-500 ${
              c.selected
                ? "bg-blush-500 text-white shadow-md ring-2 ring-blush-300/50 -translate-x-0.5"
                : "bg-white ring-1 ring-black/5"
            }`}
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full text-base" style={{ background: c.selected ? "rgba(255,255,255,0.18)" : c.bg }}>
              {c.emoji}
            </span>
            <span className="text-[11px] font-medium">{c.name}</span>
            {c.selected && <span className="ml-auto text-[10px] font-bold">✓</span>}
          </div>
        ))}
      </div>
    </PhoneShell>
  );
}

function SendKeywords() {
  const words = ["varm", "trygg", "god"];
  return (
    <PhoneShell>
      <MiniHeader title="Tre stikkord" subtitle="Hva gjør Mamma spesiell?" />
      <div className="flex-1 px-3 py-3 space-y-2">
        {words.map((w, i) => (
          <div
            key={w}
            className="flex items-center gap-2 rounded-xl bg-white ring-1 ring-black/8 px-3 py-2.5 shadow-sm animate-[hwSlide_500ms_ease_both]"
            style={{ animationDelay: `${i * 250}ms` }}
          >
            <span className="text-[9px] font-semibold uppercase tracking-wider text-black/35 w-4">
              {i + 1}
            </span>
            <span className="text-[11px] font-medium">{w}</span>
            {i === words.length - 1 && (
              <span aria-hidden className="ml-1 inline-block h-3 w-px bg-blush-500 animate-[hwCaret_900ms_ease-in-out_infinite]" />
            )}
          </div>
        ))}
        <p className="pt-1 text-center text-[9px] text-black/35">Bloopy AI lager ekort og bilde for deg</p>
      </div>
    </PhoneShell>
  );
}

function SendGenerating() {
  return (
    <PhoneShell bg="bg-gradient-to-b from-[#fffaf5] to-[#fff1ea]">
      <MiniHeader title="Lager kortet…" />
      <div className="flex-1 flex flex-col items-center justify-center gap-3 px-4">
        <div className="relative">
          <div className="h-14 w-14 rounded-full border-2 border-blush-200" />
          <div className="absolute inset-0 h-14 w-14 rounded-full border-2 border-transparent border-t-blush-500" style={{ animation: "hwSpin 1.1s linear infinite" }} />
          <span className="absolute inset-0 flex items-center justify-center text-2xl">🎨</span>
        </div>
        <p className="text-center text-[11px] font-semibold text-ink-900">Bloopy AI tegner</p>
        <p className="text-center text-[9px] text-ink-500 leading-snug max-w-[180px]">
          Skriver ekort og lager bilde — som regel under 30 sekunder.
        </p>
        <div className="flex gap-1.5 mt-1">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-1.5 w-1.5 rounded-full bg-blush-400"
              style={{ animation: `hwPulse 1.1s ease-in-out ${i * 0.15}s infinite` }}
            />
          ))}
        </div>
      </div>
    </PhoneShell>
  );
}

function SendPreview() {
  return (
    <PhoneShell>
      <MiniHeader title="Forhåndsvisning" subtitle="Godkjenn eller prøv på nytt" />
      <div className="flex-1 px-3 py-2.5 space-y-2 overflow-hidden">
        <div className="overflow-hidden rounded-xl ring-1 ring-black/10 shadow-sm bg-[#fffaf5]">
          <img src={DEMO_CARD} alt="" className="w-full aspect-[16/10] object-cover" />
          <div className="px-3 py-2">
            <p className="font-display text-[12px] font-semibold text-ink-900 leading-tight">
              Til deg, Mamma
            </p>
            <p className="mt-1 text-[9.5px] text-ink-700 leading-snug line-clamp-2">
              Takk for alt det varme, trygge og gode du gir oss.
            </p>
          </div>
        </div>
        <div className="flex gap-1.5">
          <button className="flex-1 rounded-full bg-white ring-1 ring-black/10 py-1.5 text-[10px] font-semibold text-ink-700">
            Prøv igjen
          </button>
          <button className="flex-1 rounded-full bg-ink-900 py-1.5 text-[10px] font-semibold text-cream-50">
            Bruk denne
          </button>
        </div>
      </div>
    </PhoneShell>
  );
}

function SendVipps() {
  return (
    <PhoneShell>
      <MiniHeader title="Betal ekortet" subtitle="Engangs · 39 kr" />
      <div className="flex-1 px-3 py-3 space-y-2.5">
        <div className="rounded-xl bg-white ring-1 ring-black/5 px-3 py-2 flex items-center justify-between text-[10px]">
          <span className="text-black/55">Bloopy</span>
          <span className="font-semibold">39,00 kr</span>
        </div>
        <div className="rounded-xl bg-emerald-50 ring-1 ring-emerald-100 px-3 py-2 text-[9.5px] text-emerald-800 flex items-center gap-1.5">
          <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-600 text-white">✓</span>
          <span><span className="font-semibold">10 % går til veldedighet</span> · 3 kr av denne</span>
        </div>
        <button
          className="w-full rounded-xl bg-[#ff5b24] py-2.5 text-[12px] font-bold text-white shadow-[0_6px_18px_-6px_rgba(255,91,36,0.55)]"
          style={{ animation: "hwPulse 1.4s ease-in-out infinite" }}
        >
          Betal med Vipps
        </button>
        <div className="flex gap-1.5">
          <span className="flex-1 rounded-lg bg-ink-900 text-cream-50 text-[9px] py-1 text-center font-semibold">Apple Pay</span>
          <span className="flex-1 rounded-lg bg-white ring-1 ring-black/15 text-[9px] py-1 text-center font-semibold">Google Pay</span>
        </div>
      </div>
    </PhoneShell>
  );
}

function SendDelivered() {
  return (
    <PhoneShell bg="bg-gradient-to-b from-[#e7f5ee] to-[#fffaf5]">
      <MiniHeader title="Sendt!" />
      <div className="flex-1 flex flex-col items-center justify-center gap-2 px-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-[0_8px_22px_-8px_rgba(16,128,80,0.55)] animate-[hwCardPop_500ms_ease_both]">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </div>
        <p className="text-[12px] font-semibold text-ink-900">SMS er på vei</p>
        <p className="text-center text-[9.5px] text-ink-600 leading-snug max-w-[180px]">
          Mamma får ekortet sin med en sikker kode på <span className="font-mono">bloopy.no</span>.
        </p>
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[9px] font-semibold text-ink-700 ring-1 ring-black/5 shadow-sm">
          <span aria-hidden>💌</span>
          MAMMA-K9X
        </div>
      </div>
    </PhoneShell>
  );
}

/* ---------------- Receive-flyt-skjermer ---------------- */

function ReceiveScreen({ step }: { step: number }) {
  switch (step) {
    case 0:
      return <ReceiveLockNotification />;
    case 1:
      return <ReceiveImessage />;
    case 2:
      return <ReceiveCodeInput />;
    case 3:
      return <ReceiveEnvelope />;
    case 4:
    default:
      return <ReceiveReveal />;
  }
}

function ReceiveLockNotification() {
  return (
    <div className="absolute inset-0 flex flex-col text-white" style={{ background: "linear-gradient(150deg, #1a1512 0%, #2a1d18 60%, #3a2520 100%)" }}>
      <StatusBar theme="light" />
      <div className="h-[5.6%]" aria-hidden />
      <div className="flex-1 flex flex-col items-center justify-between px-4 pt-3 pb-6">
        <div className="text-center mt-4">
          <p className="text-[11px] font-medium opacity-70">torsdag 8. mai</p>
          <p className="font-display text-5xl font-normal leading-none mt-0.5">14:32</p>
        </div>

        <div
          className="w-full rounded-2xl bg-white/12 backdrop-blur-md ring-1 ring-white/10 px-3 py-2.5 shadow-xl animate-[hwSlide_500ms_ease_both]"
          style={{ animationDelay: "200ms", animationFillMode: "both" }}
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-blush-400 to-blush-600 text-[10px]">💌</span>
            <span className="text-[10px] font-semibold">Bloopy 🐻</span>
            <span className="ml-auto text-[8px] opacity-60">nå</span>
          </div>
          <p className="text-[10.5px] leading-snug">
            <span className="font-semibold">Mamma, noen har bloopet deg 💌</span><br />
            Kode: MAMMA-K9X
          </p>
        </div>

        <p className="text-[10px] opacity-55">Sveip opp for å åpne</p>
      </div>
    </div>
  );
}

function ReceiveImessage() {
  return (
    <div className="absolute inset-0 flex flex-col bg-white text-[#1c1c1e]">
      <StatusBar theme="dark" />
      <div className="h-[5.6%]" aria-hidden />
      <div className="flex items-center border-b border-black/5 bg-white/95 px-2.5 py-1.5">
        <div className="flex w-7 items-center text-[#007aff]">
          <svg width="10" height="16" viewBox="0 0 11 18" fill="none">
            <path d="M9.5 1.5L1.5 9l8 7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="flex flex-1 flex-col items-center">
          <div className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-[#ffb88c] to-[#e8533a] text-[10px] shadow-sm">💌</div>
          <p className="mt-0.5 text-[8.5px] font-medium leading-none">Bloopy</p>
        </div>
        <div className="w-7" />
      </div>
      <div className="flex-1 flex flex-col gap-1.5 px-3 pt-3 pb-2 overflow-hidden">
        <p className="text-center text-[8px] font-medium text-black/40">i dag 14:32</p>
        <div className="flex justify-start">
          <div className="max-w-[80%] rounded-[1rem] rounded-bl-[0.3rem] bg-[#e9e9eb] px-2.5 py-1.5 text-[10px] leading-snug shadow-sm animate-[hwSlide_500ms_ease_both]">
            <span className="font-semibold">Mamma, noen har bloopet deg 💌</span>
          </div>
        </div>
        <div className="flex justify-start">
          <div
            className="max-w-[82%] rounded-[1rem] rounded-bl-[0.3rem] bg-[#e9e9eb] px-2.5 py-1.5 text-[9.5px] leading-snug shadow-sm animate-[hwSlide_500ms_ease_both]"
            style={{ animationDelay: "300ms", animationFillMode: "both" }}
          >
            Åpne ekortet på <span className="text-[#007aff] underline decoration-[#007aff]/40">bloopy.no</span>
            <br />Kode: <span className="font-mono font-semibold">MAMMA-K9X</span>
          </div>
        </div>
        <div className="flex justify-start mt-1">
          <div
            className="max-w-[82%] overflow-hidden rounded-[1rem] rounded-bl-[0.3rem] bg-[#e9e9eb] shadow-sm animate-[hwSlide_500ms_ease_both]"
            style={{ animationDelay: "550ms", animationFillMode: "both" }}
          >
            <img src={DEMO_CARD} alt="" className="block w-full aspect-[16/9] object-cover" />
            <div className="px-2 py-1.5">
              <p className="text-[10px] font-semibold leading-none">Til deg, Mamma</p>
              <p className="text-[8px] text-black/55 mt-0.5">bloopy.no</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ReceiveCodeInput() {
  const code = "MAMMA-K9X";
  return (
    <PhoneShell bg="bg-gradient-to-b from-[#fffaf5] to-[#ffe4e0]/60">
      <div className="px-3 pt-2 pb-1.5">
        <div className="flex items-center justify-center gap-1 text-[10px] font-semibold text-ink-900">
          <span>Bloopy</span>
          <span className="text-sm">🐻</span>
        </div>
      </div>
      <div className="flex-1 flex flex-col items-center px-4 pt-3 gap-2.5">
        <div className="text-center">
          <p className="text-[8px] font-semibold uppercase tracking-wider text-blush-600/85">Bloopy mottatt</p>
          <p className="font-display text-[14px] mt-1 text-ink-900">Åpne ekortet</p>
        </div>
        <div className="w-full rounded-xl border border-ink-500/15 bg-white/95 px-3 py-2.5 text-center font-mono text-[12px] tracking-[0.18em] shadow-inner relative">
          {code.split("").map((ch, i) => (
            <span key={i} className="inline-block animate-[hwSlide_300ms_ease_both]" style={{ animationDelay: `${i * 80}ms`, animationFillMode: "both" }}>
              {ch}
            </span>
          ))}
          <span aria-hidden className="ml-0.5 inline-block h-3 w-[1.5px] bg-blush-500 align-middle animate-[hwCaret_900ms_ease-in-out_infinite]" />
        </div>
        <button className="w-full rounded-xl bg-ink-900 py-2 text-[11px] font-semibold text-cream-50 shadow-md">
          Åpne ekortet →
        </button>
        <p className="text-[8px] text-ink-500 leading-snug">Trygt — ingen lenke å trykke på.</p>
      </div>
    </PhoneShell>
  );
}

function ReceiveEnvelope() {
  return (
    <PhoneShell bg="bg-gradient-to-b from-[#fffaf5] to-[#ffe4e0]">
      <div className="flex-1 flex flex-col items-center justify-center gap-2 px-4">
        <div className="relative h-24 w-32" aria-hidden>
          {/* Envelope body */}
          <div className="absolute inset-0 rounded-md bg-[#f5e3d5] ring-1 ring-ink-900/15 shadow-md" />
          {/* Envelope flap (animated open) */}
          <div
            className="absolute left-0 right-0 top-0 h-1/2 origin-top"
            style={{ animation: "hwEnvOpen 1400ms ease forwards" }}
          >
            <div
              className="h-full w-full bg-[#e8c8b0]"
              style={{ clipPath: "polygon(0 0, 100% 0, 50% 100%)" }}
            />
          </div>
          {/* Letter peeking */}
          <div className="absolute inset-x-2 bottom-1.5 top-3 rounded-sm bg-white shadow-inner ring-1 ring-black/5 flex items-center justify-center">
            <span className="text-xl">💌</span>
          </div>
        </div>
        <p className="text-[11px] font-semibold text-ink-900">Åpner ekortet…</p>
        <p className="text-center text-[9px] text-ink-500 max-w-[180px] leading-snug">
          Et lite ritual før du leser. Bare et par sekunder.
        </p>
      </div>
    </PhoneShell>
  );
}

function ReceiveReveal() {
  const confetti = [
    { l: 12, c: "#ff6b52", d: 0 },
    { l: 28, c: "#ffb88c", d: 0.2 },
    { l: 44, c: "#ff8a75", d: 0.4 },
    { l: 60, c: "#0c8b58", d: 0.1 },
    { l: 76, c: "#007aff", d: 0.3 },
    { l: 92, c: "#e8533a", d: 0.5 },
    { l: 18, c: "#ffd166", d: 0.7 },
    { l: 70, c: "#ff6b52", d: 0.6 },
  ];
  return (
    <PhoneShell bg="bg-gradient-to-b from-[#fffaf5] to-[#fff1ea]">
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {confetti.map((c, i) => (
          <span
            key={i}
            className="absolute top-0 h-1.5 w-1.5 rounded-sm"
            style={{
              left: `${c.l}%`,
              background: c.c,
              animation: `hwConfettiFall 2.4s ease-in ${c.d}s infinite`,
            }}
          />
        ))}
      </div>
      <div className="relative flex-1 flex flex-col items-center justify-center px-3 gap-2 animate-[hwCardPop_600ms_ease_both]">
        <div className="w-full overflow-hidden rounded-xl ring-1 ring-black/10 shadow-md bg-[#fffaf5]">
          <img src={DEMO_CARD} alt="" className="w-full aspect-[16/10] object-cover" />
          <div className="px-3 py-2.5 text-center">
            <p className="font-display text-[13px] font-semibold text-ink-900 leading-tight">
              Til deg, Mamma
            </p>
            <p className="mt-1 text-[9px] text-ink-700 leading-snug">
              Takk for alt det varme, trygge og gode.
            </p>
            <p className="mt-1.5 text-[8px] text-ink-500">— Julie</p>
          </div>
        </div>
        <p className="text-[8.5px] font-medium uppercase tracking-wider text-blush-600/85">
          🌷 3 kr gikk til veldedighet
        </p>
      </div>
    </PhoneShell>
  );
}
