import { useEffect, useState } from "react";
import { HomeIndicator, StatusBar } from "./IPhoneMockup";
const exampleImg = "/cards/c0997101794e37b1.webp";

/**
 * iMessage-opplevelsen slik mottakeren faktisk ser den, ende-til-ende:
 *
 *   1. «lock»    — varsel-banner sklir inn over låseskjerm
 *   2. «bloopy»  — Bloopy-tråden åpnes (service-nummer, kan ikke svare).
 *                  Trykk-puls på lenken viser at mottakeren tapper den.
 *   3. «card»    — selve eKortet åpnes i nettleseren — bilde + tekst
 *   4. «jonas»   — mottakeren bytter til Jonas-tråden og takker tilbake
 *
 * Faser looper. Respekterer `prefers-reduced-motion` (hopper rett til kort-
 * fasen). Tekst/lenker matcher prod-SMS (se server/routes/pay.ts).
 */
type Props = {
  /** Navn i header, lenke-preview og SMS. Default "Jonas". */
  senderName?: string;
  /** Mottakerens navn brukt i lenke-preview-tittelen. Default "Julie". */
  recipientName?: string;
};

type Phase = "lock" | "bloopy" | "card" | "jonas";

const PHASE_ORDER: Phase[] = ["lock", "bloopy", "card", "jonas"];

const PHASE_DURATION_MS: Record<Phase, number> = {
  lock: 3400,
  bloopy: 3200,
  card: 6000,
  jonas: 4400,
};

export default function ImessageMockup({
  senderName = "Jonas",
  recipientName = "Julie",
}: Props) {
  const [phase, setPhase] = useState<Phase>("lock");
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(rm);
  }, []);

  useEffect(() => {
    if (reduced) {
      setPhase("card");
      return;
    }
    const t = setTimeout(() => {
      setPhase((p) => {
        const i = PHASE_ORDER.indexOf(p);
        return PHASE_ORDER[(i + 1) % PHASE_ORDER.length];
      });
    }, PHASE_DURATION_MS[phase]);
    return () => clearTimeout(t);
  }, [phase, reduced]);

  // Loop-teller bytter key hver gang vi hopper tilbake til "lock", slik at
  // animasjonene i underkomponenter remount'es og spiller på nytt.
  const [loop, setLoop] = useState(0);
  useEffect(() => {
    if (phase === "lock") setLoop((n) => n + 1);
  }, [phase]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-white">
      <LockScreen
        key={`lock-${loop}`}
        senderName={senderName}
        visible={phase === "lock"}
        animated={!reduced}
      />
      <BloopyThread
        key={`bloopy-${loop}`}
        senderName={senderName}
        recipientName={recipientName}
        visible={phase === "bloopy"}
        animated={!reduced}
      />
      <CardScreen
        key={`card-${loop}`}
        senderName={senderName}
        recipientName={recipientName}
        visible={phase === "card"}
        animated={!reduced}
      />
      <JonasThread
        key={`jonas-${loop}`}
        senderName={senderName}
        visible={phase === "jonas"}
        animated={!reduced}
      />
    </div>
  );
}

/* --- LOCK SCREEN --------------------------------------------------------- */

function LockScreen({
  senderName,
  visible,
  animated,
}: {
  senderName: string;
  visible: boolean;
  animated: boolean;
}) {
  return (
    <div
      className={`absolute inset-0 flex flex-col items-center pt-[9%] transition-opacity duration-500 ${visible ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      aria-hidden={!visible}
      style={{
        background:
          "radial-gradient(ellipse at 30% 0%, #2b1f26 0%, #3a2a28 55%, #70493f 100%)",
      }}
    >
      <StatusBar theme="light" />

      <p className="mt-[1%] text-[9.5px] font-medium tracking-wider text-white/80">
        mandag 14. april
      </p>
      <p className="mt-0.5 text-[3.7rem] font-extralight leading-none tracking-tight text-white">
        14:32
      </p>

      <div
        className={`relative mt-[18%] w-[86%] overflow-hidden rounded-2xl border border-white/15 bg-white/15 shadow-xl backdrop-blur-xl ${animated && visible ? "animate-[lockBanner_520ms_ease_both_340ms]" : ""}`}
        style={{ opacity: animated ? 0 : 1 }}
      >
        <div className="flex items-center gap-1.5 px-2.5 pt-2 pb-1">
          <div className="grid h-5 w-5 place-items-center rounded-md bg-gradient-to-br from-[#ff9a7b] to-[#e8533a] text-[10px] shadow-sm">
            💌
          </div>
          <span className="text-[9px] font-semibold uppercase tracking-wider text-white/90">
            Bloopy
          </span>
          <span className="ml-auto text-[8px] text-white/60">nå</span>
        </div>
        <div className="px-2.5 pb-2">
          <p className="text-[11px] font-semibold leading-snug text-white">
            {senderName} har sendt deg et ekort 💌
          </p>
          <p className="mt-0.5 text-[9.5px] leading-snug text-white/80">
            Trykk for å åpne hos Bloopy
          </p>
        </div>
        {animated && visible && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <span className="h-7 w-7 rounded-full bg-white/20 animate-[lockTap_900ms_ease_2300ms_1_both]" />
          </span>
        )}
      </div>

      <HomeIndicator theme="light" />

      <div className="mt-auto mb-[6%] flex flex-col items-center gap-1.5 text-white/60">
        <svg width="14" height="16" viewBox="0 0 14 16" fill="none">
          <rect x="1.5" y="7" width="11" height="8" rx="2" fill="currentColor" />
          <path d="M4 7V5a3 3 0 016 0v2" stroke="currentColor" strokeWidth="1.4" fill="none" />
        </svg>
        <p className="text-[8.5px] tracking-wider">sveip opp for å åpne</p>
      </div>

      <style>{`
        @keyframes lockBanner {
          0%   { opacity: 0; transform: translateY(-14px) scale(0.96); }
          60%  { opacity: 1; }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes lockTap {
          0%   { transform: scale(0.6); opacity: 0.0; }
          30%  { opacity: 0.7; }
          100% { transform: scale(2.2); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          [class*="animate-[lockBanner"], [class*="animate-[lockTap"] { animation: none !important; opacity: 1 !important; transform: none !important; }
        }
      `}</style>
    </div>
  );
}

/* --- BLOOPY-TRÅD --------------------------------------------------------- */
/* Bloopy er service-nummer — derfor INGEN input-bar; man kan ikke svare    */
/* tilbake. Vi viser i stedet en pulserende tap på lenken som hint.         */

function BloopyThread({
  senderName,
  recipientName,
  visible,
  animated,
}: {
  senderName: string;
  recipientName: string;
  visible: boolean;
  animated: boolean;
}) {
  const [step, setStep] = useState(0); // 0=initial, 1=bubble, 2=preview, 3=tap

  useEffect(() => {
    if (!visible) {
      setStep(0);
      return;
    }
    if (!animated) {
      setStep(2);
      return;
    }
    const timers = [
      setTimeout(() => setStep(1), 120),
      setTimeout(() => setStep(2), 620),
      setTimeout(() => setStep(3), 1900),
    ];
    return () => timers.forEach(clearTimeout);
  }, [visible, animated]);

  const smsPrefix = `${senderName} har sendt deg et ekort via Bloopy 💌 Åpne: `;
  const smsLink = "bloopy.no/g/abc123";

  return (
    <div
      className={`absolute inset-0 flex flex-col bg-white text-[#1c1c1e] transition-opacity duration-500 ${visible ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      aria-hidden={!visible}
    >
      <StatusBar theme="dark" />
      <div className="h-[5.6%] shrink-0" aria-hidden />

      {/* Header */}
      <div className="flex items-center border-b border-black/5 bg-white/95 px-2.5 py-1.5 backdrop-blur">
        <button type="button" aria-hidden className="flex w-8 items-center justify-start text-[#007aff]">
          <svg width="11" height="18" viewBox="0 0 11 18" fill="none">
            <path d="M9.5 1.5L1.5 9l8 7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="ml-0.5 text-[10px] text-[#007aff]">2</span>
        </button>
        <div className="flex flex-1 flex-col items-center">
          <div className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-[#ffb88c] to-[#e8533a] text-[11px] shadow-sm">
            💌
          </div>
          <p className="mt-0.5 text-[9px] font-medium leading-none">
            Bloopy{" "}
            <span className="inline-block align-middle text-[7px] text-black/40">›</span>
          </p>
        </div>
        <div className="flex w-8 items-center justify-end text-[#007aff]">
          <svg width="17" height="11" viewBox="0 0 17 11" fill="none">
            <rect x="0.5" y="0.5" width="11" height="10" rx="1.5" fill="currentColor" />
            <path d="M12 3.2 L16 1 V10 L12 7.8 Z" fill="currentColor" />
          </svg>
        </div>
      </div>

      {/* Samtale — meldinger flyter ovenfra som i ekte iMessage */}
      <div className="relative flex flex-1 flex-col justify-start gap-1.5 overflow-hidden bg-white px-3 pb-2 pt-3">
        <p className={`text-center text-[9px] font-medium text-black/40 transition-opacity duration-300 ${step >= 1 ? "opacity-100" : "opacity-0"}`}>
          <span className="mr-1 font-semibold text-black/55">i dag</span>14:32
        </p>

        <div className="flex justify-start">
          <div className="max-w-[82%] space-y-1">
            <div className={`relative rounded-[1.05rem] rounded-bl-[0.35rem] bg-[#e9e9eb] px-2.5 py-2 text-[11px] leading-[1.35] text-[#1c1c1e] shadow-sm transition-all duration-400 ${step >= 1 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1"}`}>
              {smsPrefix}
              <span className="text-[#007aff] underline decoration-[#007aff]/50 underline-offset-2">
                {smsLink}
              </span>
            </div>

            {/* Lenke-preview m/ tap-puls i siste fase */}
            <div className={`relative overflow-hidden rounded-[1.05rem] rounded-bl-[0.35rem] bg-[#e9e9eb] shadow-sm transition-all duration-500 ${step >= 2 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1"}`}>
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-black/5">
                <img src={exampleImg} alt="" aria-hidden className="h-full w-full object-cover" />
              </div>
              <div className="px-2.5 py-1.5">
                <p className="text-[10.5px] font-semibold leading-tight text-[#1c1c1e]">
                  Et ekort til {recipientName} fra {senderName}
                </p>
                <p className="mt-0.5 text-[9px] font-medium uppercase tracking-wider text-black/40">
                  bloopy.no
                </p>
              </div>
              {animated && visible && step >= 3 && (
                <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="h-9 w-9 rounded-full bg-[#007aff]/35 animate-[tapPulse_900ms_ease_0ms_2_both]" />
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Subtil "kan ikke svare"-info i stedet for input-bar */}
      <div className="flex items-center justify-center gap-1 border-t border-black/5 bg-[#f7f7f8] px-3 pt-1.5 pb-[3%] text-[8.5px] text-black/45">
        <svg width="9" height="9" viewBox="0 0 12 12" fill="none">
          <circle cx="6" cy="6" r="5.2" stroke="currentColor" strokeWidth="1" />
          <path d="M6 3.6V6.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="6" cy="8.4" r="0.55" fill="currentColor" />
        </svg>
        <span>Bloopy mottar ikke meldinger</span>
      </div>

      <HomeIndicator theme="dark" />

      <style>{`
        @keyframes tapPulse {
          0%   { transform: scale(0.5); opacity: 0; }
          30%  { opacity: 0.85; }
          100% { transform: scale(2.1); opacity: 0; }
        }
      `}</style>
    </div>
  );
}

/* --- KORT-SKJERM (selve eKortet i nettleseren) --------------------------- */

function CardScreen({
  senderName,
  recipientName,
  visible,
  animated,
}: {
  senderName: string;
  recipientName: string;
  visible: boolean;
  animated: boolean;
}) {
  return (
    <div
      className={`absolute inset-0 flex flex-col bg-[#fffaf4] transition-opacity duration-500 ${visible ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      aria-hidden={!visible}
    >
      <StatusBar theme="dark" />
      <div className="h-[5.6%] shrink-0" aria-hidden />

      {/* Safari URL-bar — så det er tydelig at det er en nettside */}
      <div className="flex items-center gap-1.5 bg-[#f2f2f7] px-2 py-1">
        <span className="grid h-4 w-4 place-items-center text-[8px] text-black/40">‹</span>
        <span className="grid h-4 w-4 place-items-center text-[8px] text-black/40">›</span>
        <div className="flex flex-1 items-center justify-center gap-1 rounded-md bg-white px-2 py-0.5 text-[9px] text-black/55 shadow-sm">
          <svg width="7" height="9" viewBox="0 0 8 10" fill="none">
            <rect x="1" y="4" width="6" height="5" rx="1" fill="currentColor" />
            <path d="M2.4 4V2.6a1.6 1.6 0 113.2 0V4" stroke="currentColor" strokeWidth="0.9" fill="none" />
          </svg>
          bloopy.no
        </div>
        <span className="grid h-4 w-4 place-items-center text-[10px] text-black/40">⤴</span>
      </div>

      {/* Selve kortet */}
      <div className="relative flex flex-1 flex-col overflow-hidden">
        {/* Ekort-bilde øverst */}
        <div
          className={`relative h-[42%] w-full overflow-hidden ${animated && visible ? "animate-[cardImage_700ms_ease_120ms_both]" : ""}`}
          style={{ opacity: animated ? 0 : 1 }}
        >
          <img src={exampleImg} alt="" aria-hidden className="h-full w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#fffaf4] to-transparent" />
        </div>

        {/* Tekst-innhold */}
        <div className="flex flex-1 flex-col items-center px-4 pt-1 text-center">
          <p
            className={`text-[8.5px] font-semibold uppercase tracking-[0.18em] text-[#b06a55] ${animated && visible ? "animate-[cardFade_500ms_ease_520ms_both]" : ""}`}
            style={{ opacity: animated ? 0 : 1 }}
          >
            Til {recipientName}
          </p>

          <h2
            className={`mt-1 font-display text-[1.05rem] font-semibold leading-tight text-[#3a1f15] ${animated && visible ? "animate-[cardFade_600ms_ease_780ms_both]" : ""}`}
            style={{ opacity: animated ? 0 : 1 }}
          >
            Du gjør hverdagen lysere
          </h2>

          <p
            className={`mt-2 max-w-[18rem] text-[10.5px] leading-[1.55] text-[#3a1f15]/85 ${animated && visible ? "animate-[cardFade_700ms_ease_1100ms_both]" : ""}`}
            style={{ opacity: animated ? 0 : 1 }}
          >
            Tusen takk for at du alltid stiller opp — og for de små tingene
            ingen andre legger merke til. Du er gull verdt. ✨
          </p>

          <p
            className={`mt-3 text-[10px] font-medium italic text-[#7a3d2e] ${animated && visible ? "animate-[cardFade_500ms_ease_1500ms_both]" : ""}`}
            style={{ opacity: animated ? 0 : 1 }}
          >
            — {senderName} 💛
          </p>

          {/* Bloopy footer */}
          <div className="mt-auto mb-3 flex items-center gap-1 text-[7.5px] uppercase tracking-[0.18em] text-black/35">
            <span className="grid h-3 w-3 place-items-center rounded-sm bg-gradient-to-br from-[#ff9a7b] to-[#e8533a] text-[6px] text-white">
              💌
            </span>
            sendt med bloopy
          </div>
        </div>
      </div>

      <HomeIndicator theme="dark" />

      <style>{`
        @keyframes cardImage {
          0%   { opacity: 0; transform: scale(1.06); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes cardFade {
          0%   { opacity: 0; transform: translateY(6px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @media (prefers-reduced-motion: reduce) {
          [class*="animate-[cardImage"], [class*="animate-[cardFade"] {
            animation: none !important; opacity: 1 !important; transform: none !important;
          }
        }
      `}</style>
    </div>
  );
}

/* --- JONAS-TRÅD (mottakeren takker tilbake) ------------------------------ */

function JonasThread({
  senderName,
  visible,
  animated,
}: {
  senderName: string;
  visible: boolean;
  animated: boolean;
}) {
  const [step, setStep] = useState(0); // 0=blank, 1=typing, 2=bubble, 3=delivered

  useEffect(() => {
    if (!visible) {
      setStep(0);
      return;
    }
    if (!animated) {
      setStep(3);
      return;
    }
    const timers = [
      setTimeout(() => setStep(1), 250),
      setTimeout(() => setStep(2), 1850),
      setTimeout(() => setStep(3), 2500),
    ];
    return () => timers.forEach(clearTimeout);
  }, [visible, animated]);

  // Initial fra senderName (Jonas → "J")
  const initial = senderName.trim().charAt(0).toUpperCase() || "J";

  return (
    <div
      className={`absolute inset-0 flex flex-col bg-white text-[#1c1c1e] transition-opacity duration-500 ${visible ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      aria-hidden={!visible}
    >
      <StatusBar theme="dark" />
      <div className="h-[5.6%] shrink-0" aria-hidden />

      {/* Header — Jonas */}
      <div className="flex items-center border-b border-black/5 bg-white/95 px-2.5 py-1.5 backdrop-blur">
        <button type="button" aria-hidden className="flex w-8 items-center justify-start text-[#007aff]">
          <svg width="11" height="18" viewBox="0 0 11 18" fill="none">
            <path d="M9.5 1.5L1.5 9l8 7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="flex flex-1 flex-col items-center">
          <div className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-[#7aa9ff] to-[#3a6dd6] text-[10px] font-semibold text-white shadow-sm">
            {initial}
          </div>
          <p className="mt-0.5 text-[9px] font-medium leading-none">
            {senderName}{" "}
            <span className="inline-block align-middle text-[7px] text-black/40">›</span>
          </p>
        </div>
        <div className="flex w-8 items-center justify-end text-[#007aff]">
          <svg width="17" height="11" viewBox="0 0 17 11" fill="none">
            <rect x="0.5" y="0.5" width="11" height="10" rx="1.5" fill="currentColor" />
            <path d="M12 3.2 L16 1 V10 L12 7.8 Z" fill="currentColor" />
          </svg>
        </div>
      </div>

      {/* Samtale — sendte meldinger ankerer i bunn rett over input-baren */}
      <div className="relative flex flex-1 flex-col justify-end gap-1.5 overflow-hidden bg-white px-3 pb-2 pt-3">
        {/* Datostempel vises kun mens samtalen ennå er "tom" */}
        {step < 2 && (
          <p className="mb-auto pt-1 text-center text-[9px] font-medium text-black/40">
            <span className="mr-1 font-semibold text-black/55">i dag</span>14:33
          </p>
        )}

        {/* Typing-indikator (mens brukeren skriver) */}
        {animated && step === 1 && (
          <div className="flex justify-end">
            <div className="flex items-center gap-1 rounded-[1.05rem] rounded-br-[0.35rem] bg-[#007aff] px-2.5 py-2 shadow-sm">
              <span className="block h-1.5 w-1.5 rounded-full bg-white/80 animate-[typingDot_1100ms_ease_-200ms_infinite]" />
              <span className="block h-1.5 w-1.5 rounded-full bg-white/80 animate-[typingDot_1100ms_ease_-100ms_infinite]" />
              <span className="block h-1.5 w-1.5 rounded-full bg-white/80 animate-[typingDot_1100ms_ease_0ms_infinite]" />
            </div>
          </div>
        )}

        {/* Datostempel + sendt boble — vises sammen når meldingen er sendt */}
        {step >= 2 && (
          <p className="text-center text-[9px] font-medium text-black/40">
            <span className="mr-1 font-semibold text-black/55">i dag</span>14:33
          </p>
        )}

        <div className={`flex justify-end transition-all duration-400 ${step >= 2 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1"}`}>
          <div className="max-w-[78%]">
            <div className="rounded-[1.05rem] rounded-br-[0.35rem] bg-[#007aff] px-2.5 py-2 text-[11px] leading-[1.35] text-white shadow-sm">
              Så fin, {senderName} 💛 Åpnet kortet nå — tusen takk!
            </div>
          </div>
        </div>

        <p className={`pr-1 text-right text-[9px] text-black/40 transition-opacity duration-300 ${step >= 3 ? "opacity-100" : "opacity-0"}`}>
          Levert
        </p>
      </div>

      {/* iMessage-inputbar (denne er aktiv — det er en vanlig kontakt) */}
      <div className="flex items-center gap-1.5 border-t border-black/5 bg-white px-2 pt-1.5 pb-[3%]">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-black/5 text-[11px] text-black/50">+</span>
        <div className="flex flex-1 items-center gap-1 rounded-full border border-black/10 bg-white px-2.5 py-1 text-[10px] text-black/35">
          iMessage
        </div>
        <span className="grid h-6 w-6 place-items-center rounded-full bg-[#007aff] text-[10px] text-white">›</span>
      </div>

      <HomeIndicator theme="dark" />

      <style>{`
        @keyframes typingDot {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.55; }
          30% { transform: translateY(-2px); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
