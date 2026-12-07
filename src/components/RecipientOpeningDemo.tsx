import { useEffect, useState } from "react";
import type { Greeting } from "../lib/api";

type Props = {
  recipientName: string;
  greeting: Greeting;
  imageUrl?: string | null;
  token?: string;
};

function stripMdPreview(md: string, maxLen: number): string {
  const oneLine = md.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\n+/g, " ").trim();
  if (oneLine.length <= maxLen) return oneLine;
  return `${oneLine.slice(0, maxLen - 1).trim()}…`;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const fn = () => setReduced(mq.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return reduced;
}

const FALLBACK_IMG = "/cards/90ac91e594f0c304.webp";

/**
 * Forenklet «Safari» + konvolutt → kort, som ligner mottakeropplevelsen på /g/:token.
 */
export default function RecipientOpeningDemo({ recipientName, greeting, imageUrl, token }: Props) {
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<"envelope" | "card">(reduced ? "card" : "envelope");
  const [replayKey, setReplayKey] = useState(0);
  const firstName = recipientName.trim().split(/\s+/)[0] || recipientName;
  const slug = (token ?? "preview").slice(0, 8);
  const thumb = imageUrl && imageUrl.length > 0 ? imageUrl : FALLBACK_IMG;
  const teaser = stripMdPreview(greeting.body_md, 110);

  useEffect(() => {
    if (reduced) {
      setPhase("card");
      return;
    }
    setPhase("envelope");
    const openAt = window.setTimeout(() => setPhase("card"), 2200);
    return () => window.clearTimeout(openAt);
  }, [replayKey, reduced]);

  function replay() {
    if (reduced) return;
    setReplayKey((k) => k + 1);
  }

  return (
    <div className="grid justify-items-center gap-3">
      <p className="w-full max-w-[300px] text-left text-[0.65rem] font-semibold uppercase tracking-wider text-blush-600/90">
        Steg 2 · Nettleser
      </p>
      <p className="w-full max-w-[300px] text-left text-[11px] leading-snug text-ink-600">
        Når de trykker lenken, åpnes kortet i nettleseren — først konvolutt, så ekortet (som på ekte kort med mer
        animasjon).
      </p>

      <div className="mx-auto w-full max-w-[300px] overflow-hidden rounded-2xl border border-black/10 bg-white shadow-[0_18px_40px_-12px_rgba(25,8,0,0.18)] ring-1 ring-black/[0.04]">
        {/* Safari-linje */}
        <div className="flex items-center gap-2 border-b border-black/[0.06] bg-[#f2f2f7] px-2.5 py-1.5">
          <span className="inline-flex h-2 w-2 rounded-full bg-[#ff5f57]" aria-hidden />
          <span className="inline-flex h-2 w-2 rounded-full bg-[#febc2e]" aria-hidden />
          <span className="inline-flex h-2 w-2 rounded-full bg-[#28c840]" aria-hidden />
          <div className="ml-1 flex min-w-0 flex-1 items-center justify-center rounded-md bg-white/90 px-2 py-0.5 shadow-sm ring-1 ring-black/[0.04]">
            <span className="truncate text-[9px] font-medium text-[#1c1c1e]">
              <span className="text-black/45">bloopy.no</span>
              <span className="text-black/35">/g/</span>
              {slug}
            </span>
          </div>
        </div>

        <div className="relative min-h-[168px] overflow-hidden bg-gradient-to-b from-[#fffaf7] via-[#fff5f0] to-[#ffe8e2] px-3 pb-3 pt-2">
          {/* Konvolutt-fase */}
          <div
            className={[
              "absolute inset-x-3 top-2 flex flex-col items-center transition-all duration-500 ease-out",
              phase === "envelope" ? "opacity-100 translate-y-0" : "pointer-events-none opacity-0 -translate-y-3",
            ].join(" ")}
            aria-hidden={phase !== "envelope"}
          >
            <div key={replayKey} className="relative mt-1 h-[92px] w-[118px]" aria-hidden>
              <div className="absolute inset-0 rounded-md bg-[#edd8c8] shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] ring-1 ring-ink-900/12" />
              <div
                className={[
                  "absolute left-0 right-0 top-0 h-1/2 origin-top",
                  reduced ? "" : "animate-[rpEnvFlap_1.35s_ease-in-out_forwards]",
                ].join(" ")}
                style={{ animationDelay: reduced ? "0ms" : "120ms" }}
              >
                <div className="h-full w-full bg-[#e0c0a8]" style={{ clipPath: "polygon(0 0, 100% 0, 50% 100%)" }} />
              </div>
              <div className="absolute inset-x-2 bottom-1.5 top-3 flex items-center justify-center rounded-sm bg-white shadow-inner ring-1 ring-black/[0.06]">
                <span className="text-lg">💌</span>
              </div>
            </div>
            <p className="mt-2 text-center font-display text-[12px] font-semibold text-ink-900">Til {firstName}</p>
            <p className="mt-0.5 text-center text-[8.5px] text-ink-600">Trykk «Åpne» på ekte kort</p>
            <div className="mt-2 flex w-full justify-center">
              <span
                className={[
                  "rounded-full bg-ink-900 px-3 py-1 text-[9px] font-semibold text-cream-50 shadow-md",
                  reduced ? "" : "animate-[rpPulse_1.8s_ease-in-out_infinite]",
                ].join(" ")}
              >
                Åpne →
              </span>
            </div>
          </div>

          {/* Kort-fase (etter «åpning») */}
          <div
            className={[
              "transition-all duration-500 ease-out",
              phase === "card"
                ? "opacity-100 translate-y-0"
                : "pointer-events-none translate-y-4 opacity-0",
            ].join(" ")}
            role="region"
            aria-label="Forhåndsvisning av åpnet kort"
          >
            <div
              className={[
                "mt-1 overflow-hidden rounded-xl bg-white/95 shadow-md ring-1 ring-black/[0.08]",
                reduced ? "" : "animate-[rpCardIn_520ms_cubic-bezier(0.22,1,0.36,1)_both]",
              ].join(" ")}
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-ink-500/5">
                <img src={thumb} alt="" className="h-full w-full object-cover" />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 to-transparent" />
              </div>
              <div className="px-2.5 py-2">
                <p className="font-display text-[11px] font-semibold leading-snug text-ink-900 line-clamp-2">
                  {greeting.title}
                </p>
                <p className="mt-1 line-clamp-3 text-[8.5px] leading-snug text-ink-700">{teaser}</p>
                <p className="mt-1.5 text-[7.5px] font-medium uppercase tracking-wider text-blush-600/90">
                  Som på ekte kort — med typewriter og konfetti ✨
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <p className="mx-auto max-w-[32ch] text-center text-[0.72rem] leading-snug text-ink-500">
          {reduced
            ? "Du har «reduser bevegelse» på — vi hopper rett til kortet. På ekte kort ser mottakeren konvolutten først."
            : "Vi spiller av åpningsritualet én gang automatisk — samme idé som når mottakeren trykker «Åpne»."}
        </p>
        {!reduced && (
          <button
            type="button"
            onClick={replay}
            className="text-[11px] font-semibold text-blush-700 underline decoration-blush-300 underline-offset-2 hover:text-blush-800"
          >
            Spill av animasjonen igjen
          </button>
        )}
      </div>

      <style>{`
        @keyframes rpEnvFlap {
          0% { transform: rotateX(0deg); }
          35% { transform: rotateX(-18deg); }
          100% { transform: rotateX(-105deg); opacity: 0.85; }
        }
        @keyframes rpCardIn {
          0% { opacity: 0; transform: translateY(10px) scale(0.96); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes rpPulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.03); opacity: 0.92; }
        }
      `}</style>
    </div>
  );
}
