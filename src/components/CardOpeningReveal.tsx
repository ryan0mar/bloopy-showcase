import { useEffect, useState, type ReactNode } from "react";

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

type Props = {
  recipientName: string;
  children: ReactNode;
};

/**
 * Pakker det ekte kortet (gradient-artikkelen) i en kort åpningsanimasjon:
 * konvolutt-overlay → flap åpner → konvolutt fader bort → kortet ligger under.
 *
 * Speiler mottakerens åpne-øyeblikk uten å erstatte selve kortet med en miniatyr —
 * brukeren ser hele tittelen, teksten og bildet i lesbar størrelse.
 * Respekterer prefers-reduced-motion (viser kortet umiddelbart, skjuler replay).
 */
export default function CardOpeningReveal({ recipientName, children }: Props) {
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<"sealed" | "opening" | "open">(reduced ? "open" : "sealed");
  const [replayKey, setReplayKey] = useState(0);
  const firstName = recipientName.trim().split(/\s+/)[0] || recipientName;

  useEffect(() => {
    if (reduced) {
      setPhase("open");
      return;
    }
    setPhase("sealed");
    const t1 = window.setTimeout(() => setPhase("opening"), 950);
    const t2 = window.setTimeout(() => setPhase("open"), 1750);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [replayKey, reduced]);

  function replay() {
    if (reduced) return;
    setReplayKey((k) => k + 1);
  }

  return (
    <div className="grid gap-2">
      <div className="relative">
        <div
          className={[
            "transition-all duration-500 ease-out",
            phase === "open" ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2",
          ].join(" ")}
        >
          {children}
        </div>

        {!reduced && phase !== "open" ? (
          <div
            className={[
              "absolute inset-0 grid place-items-center overflow-hidden rounded-3xl border border-[#e2c2a8]",
              "bg-gradient-to-br from-[#fdf2e7] via-[#fae0cc] to-[#f4cdb3]",
              "shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]",
              "transition-all duration-500 ease-out",
              phase === "opening" ? "opacity-0 scale-[1.015]" : "opacity-100",
            ].join(" ")}
            aria-hidden
          >
            <div
              className="absolute inset-x-0 top-0 z-[2] h-[55%] origin-top"
              style={{
                clipPath: "polygon(0 0, 100% 0, 50% 100%)",
                background: "linear-gradient(155deg, #f6d5bb 0%, #e8bd9d 100%)",
                transform: phase === "opening" ? "rotateX(-115deg)" : "rotateX(0deg)",
                transition: "transform 720ms cubic-bezier(0.34, 1.0, 0.5, 1.0)",
                transformOrigin: "top center",
                boxShadow: "inset 0 -1px 0 rgba(0,0,0,0.05)",
              }}
            />
            <div className="relative z-[1] grid place-items-center gap-2.5 px-8 text-center">
              <span className="text-3xl sm:text-4xl" aria-hidden>
                💌
              </span>
              <p className="font-display text-lg leading-tight text-ink-900 sm:text-xl">
                Til {firstName}
              </p>
              <span className="rounded-full bg-ink-900 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-cream-50">
                Et åpne-øyeblikk
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {!reduced ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={replay}
            disabled={phase !== "open"}
            className="text-[11px] font-semibold text-blush-700 underline decoration-blush-300 underline-offset-2 transition hover:text-blush-800 disabled:opacity-50"
          >
            ↻ Spill av åpningen igjen
          </button>
        </div>
      ) : null}
    </div>
  );
}
