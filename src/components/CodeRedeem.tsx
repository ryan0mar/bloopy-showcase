import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { fetchOrderByCode } from "../lib/api";
import { track } from "../lib/analytics";

export type CodeRedeemHandle = {
  focus: () => void;
};

export type CodeRedeemProps = {
  variant?: "full" | "compact" | "bare";
  /** URL-dekodet kode (f.eks. fra ?kode=) */
  initialCode?: string;
  autoFocus?: boolean;
  className?: string;
  /** Ekstra analytics på redeem_attempt */
  source?: string;
  /** Vis hint om liming når utklippstavlen ser ut som en Bloopy-kode */
  showPasteHint?: boolean;
  /** Kalles når bruker skriver eller sletter i kodefeltet (for hero-vekting) */
  onCodeActivity?: (hasContent: boolean) => void;
  /** Unik id når flere instanser (f.eks. hero + bottom sheet) */
  inputId?: string;
  /** Valgfritt id på ytre section (f.eks. scroll-anker på landing) */
  sectionId?: string;
};

/** Tillatte tegn i kode: A–Z, 0–9, bindestrek */
function sanitizeCodeInput(raw: string): string {
  const upper = raw.toUpperCase().replace(/\s+/g, "");
  let out = "";
  for (const ch of upper) {
    if (/[A-Z0-9-]/.test(ch)) out += ch;
  }
  return out;
}

const CodeRedeem = forwardRef<CodeRedeemHandle, CodeRedeemProps>(function CodeRedeem(
  {
    variant = "full",
    initialCode = "",
    autoFocus = false,
    className = "",
    source,
    showPasteHint = true,
    onCodeActivity,
    inputId = "bloopy-code",
    sectionId,
  },
  ref,
) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(() => sanitizeCodeInput(initialCode));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pasteHint, setPasteHint] = useState(false);

  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
  }));

  useEffect(() => {
    if (initialCode) setCode(sanitizeCodeInput(initialCode));
  }, [initialCode]);

  useEffect(() => {
    if (!autoFocus) return;
    const t = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(t);
  }, [autoFocus]);

  const tryClipboardHint = useCallback(async () => {
    if (!showPasteHint || typeof navigator === "undefined" || !navigator.clipboard?.readText) return;
    try {
      const t = await navigator.clipboard.readText();
      const s = sanitizeCodeInput(t);
      if (s.length >= 6 && /[A-Z]{2,}-[A-Z0-9]{2,}/.test(s)) setPasteHint(true);
    } catch {
      /* ikke tilgang */
    }
  }, [showPasteHint]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = sanitizeCodeInput(code).trim();
    if (!raw) {
      setErr("Skriv inn koden fra SMS-en.");
      return;
    }
    setErr(null);
    setBusy(true);
    track("redeem_attempt", { code_len: raw.length, ...(source ? { source } : {}) });
    try {
      const row = await fetchOrderByCode(raw);
      if (!row) {
        setErr("Vi finner ikke denne koden. Sjekk at du har skrevet den riktig.");
        setBusy(false);
        return;
      }
      track("redeem_success", { variant: row.variant, ...(source ? { source } : {}) });
      await new Promise((r) => setTimeout(r, 520));
      navigate(`/g/${row.token}`);
    } catch {
      setErr("Noe gikk galt. Prøv igjen om et øyeblikk.");
    } finally {
      setBusy(false);
    }
  }

  const isCompact = variant === "compact";
  const isBare = variant === "bare";

  const header = isBare ? null : isCompact ? (
    <div className="text-center mb-3">
      <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-blush-600/90">
        Har du fått en Bloopy?
      </p>
      <h2 className="mt-0.5 font-display text-lg font-normal text-ink-900 tracking-tight">Åpne med kode</h2>
    </div>
  ) : (
    <div className="text-center mb-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-blush-600/90">Har du fått en Bloopy?</p>
      <h2 className="mt-1 font-display text-2xl font-normal text-ink-900 tracking-tight">Åpne ekortet</h2>
      <p className="mt-2 text-sm text-ink-600 leading-relaxed">
        Skriv inn koden du fikk på SMS. Trygt og enkelt — ingen ukjente lenker.
      </p>
    </div>
  );

  const shell = isBare
    ? className
    : isCompact
      ? `rounded-2xl border border-blush-200/60 bg-gradient-to-b from-cream-50/95 to-blush-50/40 px-4 py-4 shadow-sm ${className}`
      : `rounded-3xl border border-blush-200/60 bg-gradient-to-b from-cream-50/95 to-blush-50/40 px-5 py-6 shadow-sm ${className}`;

  return (
    <section className={shell} id={sectionId}>
      {header}
      <form onSubmit={onSubmit} className="grid gap-3">
        <label htmlFor={inputId} className="sr-only">
          Bloopy-kode
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          name="bloopy-code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="F.eks. MARIA-K9X"
          value={code}
          onChange={(e) => {
            const next = sanitizeCodeInput(e.target.value);
            setCode(next);
            setErr(null);
            setPasteHint(false);
            onCodeActivity?.(next.trim().length > 0);
          }}
          onFocus={() => {
            void tryClipboardHint();
          }}
          className={`w-full rounded-2xl border border-ink-500/15 bg-white px-4 text-center font-mono tracking-wider text-ink-900 placeholder:text-ink-400 placeholder:font-sans placeholder:tracking-normal focus:outline-none focus-visible:ring-4 focus-visible:ring-blush-400/35 focus-visible:border-blush-400 shadow-inner transition-shadow ${
            isBare
              ? "text-base py-3 placeholder:text-sm"
              : isCompact
                ? "text-base py-2.5"
                : "text-lg py-3.5 placeholder:text-sm"
          }`}
        />
        {pasteHint && !code && (
          <p className="text-center text-[0.72rem] text-ink-500">
            Tipset: du kan lime inn hele koden fra SMS (Ctrl+V / trykk lenge).
          </p>
        )}
        {err && (
          <p className="text-sm text-blush-700 text-center" role="alert">
            {err}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className={`group/redeem relative w-full overflow-hidden rounded-2xl bg-ink-900 px-5 font-semibold text-cream-50 shadow-[0_8px_22px_-10px_rgba(40,10,0,0.45)] transition hover:bg-blush-600 active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blush-400/40 ${
            isBare ? "py-3 text-sm" : isCompact ? "py-2.5 text-sm" : "py-3.5 text-base"
          }`}
        >
          <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
            {busy ? "Åpner…" : "Åpne ekortet"}
            {!busy && (
              <span aria-hidden className="transition-transform duration-300 group-hover/redeem:translate-x-0.5">
                →
              </span>
            )}
          </span>
        </button>
      </form>
    </section>
  );
});

export default CodeRedeem;
