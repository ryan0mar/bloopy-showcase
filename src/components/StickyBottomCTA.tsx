import { useEffect, useRef, useState } from "react";
import { usePublicStatsPoll } from "../hooks/usePublicStatsPoll";
import { track } from "../lib/analytics";
import CodeRedeem from "./CodeRedeem";

type Props = {
  active: boolean;
  onPrimary: () => void;
};

export default function StickyBottomCTA({ active, onPrimary }: Props) {
  const [visible, setVisible] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetCloseRef = useRef<HTMLButtonElement>(null);
  const { activity } = usePublicStatsPoll();

  const lastMin = activity?.last_delivered_minutes_ago ?? null;

  useEffect(() => {
    if (!active) return;
    function scrollThreshold(): number {
      return window.matchMedia("(max-width: 639px)").matches ? 140 : 360;
    }
    const onScroll = () => {
      setVisible(window.scrollY > scrollThreshold());
    };
    const onResize = () => onScroll();
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [active]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheetOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  useEffect(() => {
    if (sheetOpen) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sheetOpen]);

  if (!active || !visible) return null;

  return (
    <>
      <div className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none pb-[max(12px,env(safe-area-inset-bottom))] pt-4 bg-gradient-to-t from-cream-50 from-40% via-cream-50/95 to-transparent supports-[backdrop-filter]:backdrop-blur-[2px]">
        <div className="mx-auto flex max-w-lg items-stretch gap-2 px-5 pointer-events-auto">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-ink-900 pl-3 pr-1 py-1 text-cream-50 shadow-xl shadow-ink-900/25">
            <div className="min-w-0 flex-1 py-1 pl-1">
              <p className="truncate text-[0.78rem] font-medium sm:text-[0.82rem]">Tre ord → SMS med kode</p>
              {lastMin !== null && (
                <p className="truncate text-[0.65rem] text-cream-50/65 sm:text-[0.68rem]">
                  Sist sendt: {lastMin === 0 ? "nå" : `${lastMin} min siden`}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onPrimary}
              className="shrink-0 rounded-full bg-blush-500 px-3 py-2.5 text-xs font-semibold text-white hover:bg-blush-600 transition sm:px-4 sm:text-sm"
            >
              Send
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              track("sticky_open_clicked");
              setSheetOpen(true);
            }}
            className="shrink-0 rounded-full border-2 border-ink-900/90 bg-cream-50 px-3 py-2.5 text-xs font-semibold text-ink-900 shadow-md hover:bg-white transition sm:px-4 sm:text-sm"
          >
            Har kode?
          </button>
        </div>
      </div>

      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Åpne Bloopy med kode"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/45 sm:rounded-2xl"
            aria-label="Lukk"
            onClick={() => setSheetOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-cream-50 p-5 pt-12 pb-[max(20px,env(safe-area-inset-bottom))] shadow-2xl border border-ink-500/10 animate-[sheetUp_280ms_ease_both]">
            <button
              ref={sheetCloseRef}
              type="button"
              onClick={() => setSheetOpen(false)}
              className="absolute top-3 right-3 rounded-full p-2 text-ink-500 hover:bg-ink-500/10 hover:text-ink-800 transition"
              aria-label="Lukk"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
            <CodeRedeem
              variant="compact"
              autoFocus
              source="sticky_sheet"
              inputId="bloopy-code-sheet"
              className="border-0 shadow-none bg-transparent px-0 py-0"
            />
          </div>
        </div>
      )}

      <style>{`
        @keyframes sheetUp {
          from { transform: translateY(100%); opacity: 0.6; }
          to { transform: translateY(0); opacity: 1; }
        }
        @media (min-width: 640px) {
          @keyframes sheetUp {
            from { transform: translateY(12px) scale(0.98); opacity: 0; }
            to { transform: translateY(0) scale(1); opacity: 1; }
          }
        }
      `}</style>
    </>
  );
}
