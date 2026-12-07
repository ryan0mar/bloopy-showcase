import { useState } from "react";
import { normalizeNoPhone } from "../lib/phone";

type Props = {
  onConfirm: (phone: string, consent: boolean) => void;
  submitting?: boolean;
};

export default function PhoneGate({ onConfirm, submitting }: Props) {
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeNoPhone(phone);
    if (!normalized) {
      return setErr("Ugyldig mobilnummer. Skriv et norsk 8-sifret nummer, f.eks. 90 12 34 56.");
    }
    if (!consent) {
      return setErr("Bekreft at mottakeren er OK med å få en SMS fra deg før vi kan sende.");
    }
    setErr(null);
    onConfirm(normalized, consent);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 grid gap-3">
      <div className="rounded-2xl border border-ink-500/10 bg-white/60 backdrop-blur px-5 py-4">
        <p className="text-sm font-semibold text-ink-900">Klar til å sende?</p>
        <p className="mt-0.5 text-xs text-ink-500">Skriv inn mottakerens norske mobilnummer. Vi sender kun én SMS.</p>

        <div className="mt-3">
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+47 900 00 000"
            className="w-full rounded-xl border border-ink-500/20 bg-white/90 px-4 py-3 text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-blush-400"
          />
        </div>

        <label className="mt-3 flex items-start gap-3 text-[0.8rem] text-ink-700 cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-ink-500/40 text-blush-600 focus:ring-blush-400"
          />
          <span className="leading-snug">
            Jeg bekrefter at mottakeren er OK med å få SMS fra meg.
            {" "}
            <a href="/vilkar" target="_blank" rel="noopener" className="underline decoration-blush-400 underline-offset-2">Vilkår</a>
            {" · "}
            <a href="/personvern" target="_blank" rel="noopener" className="underline decoration-blush-400 underline-offset-2">personvern</a>.
          </span>
        </label>

        {err && <p className="mt-1.5 text-xs text-blush-600">{err}</p>}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-xl bg-[#FF5B24] px-5 py-4 text-base font-semibold text-white shadow-lg shadow-orange-400/20 transition hover:brightness-105 active:translate-y-px disabled:opacity-60"
      >
        {submitting ? "Åpner Vipps…" : "Send med Vipps · 39 kr"}
      </button>
    </form>
  );
}
