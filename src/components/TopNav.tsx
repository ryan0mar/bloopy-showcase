import { useEffect, useState } from "react";
import { Link } from "react-router";

type Props = {
  onSend: () => void;
};

/**
 * Minimal, persistent topp-nav. Subtil — på toppen er den nesten transparent;
 * etter scroll får den hvit bakdel + skygge så den løfter seg over innhold.
 */
export default function TopNav({ onSend }: Props) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-30 transition-all duration-300 ${
        scrolled
          ? "bg-cream-50/40 backdrop-blur-xl backdrop-saturate-150 border-b border-ink-500/[0.04] shadow-[0_1px_12px_-8px_rgba(40,10,0,0.12)]"
          : "bg-transparent border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-3">
        <Link
          to="/"
          className="group flex items-center gap-1.5 font-display text-[1.05rem] font-medium text-ink-900 tracking-tight"
          aria-label="Bloopy hjemmeside"
        >
          <span>Bloopy</span>
          <span
            className="text-base transition-transform duration-300 group-hover:rotate-[-8deg] group-hover:scale-110"
            aria-hidden
          >
            🐻
          </span>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-3">
          <Link
            to="/transparens"
            className="hidden sm:inline-flex rounded-full px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-900/[0.05] hover:text-ink-900 transition"
          >
            Transparens
          </Link>
          <button
            type="button"
            onClick={onSend}
            className="inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-3.5 py-1.5 text-xs font-semibold text-cream-50 shadow-sm hover:bg-blush-600 active:scale-[0.98] transition sm:text-sm sm:px-4 sm:py-2"
            aria-label="Send en Bloopy"
          >
            Send en Bloopy
            <span aria-hidden>→</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
