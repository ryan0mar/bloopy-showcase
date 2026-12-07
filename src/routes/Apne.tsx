import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import CodeRedeem from "../components/CodeRedeem";
import { fetchOrderByCode } from "../lib/api";
import { track } from "../lib/analytics";

export default function Apne() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const kode = params.get("kode") ?? params.get("code") ?? "";
  const hasKode = kode.trim().length > 0;
  const [msg, setMsg] = useState("Åpner ditt ekort…");

  useEffect(() => {
    const raw = kode.trim();
    if (!raw) return;
    let cancelled = false;
    (async () => {
      const row = await fetchOrderByCode(raw);
      if (cancelled) return;
      if (!row) {
        setMsg("Vi finner ikke denne koden. Gå til forsiden og skriv koden inn der, eller be avsender om å sende på nytt.");
        return;
      }
      track("redeem_success", { variant: row.variant, from: "apne_query" });
      navigate(`/g/${row.token}`, { replace: true });
    })();
    return () => {
      cancelled = true;
    };
  }, [kode, navigate]);

  if (!hasKode) {
    return (
      <div className="min-h-full px-4 pt-10 pb-20">
        <div className="mx-auto max-w-md text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-blush-600/90">bloopy.no/apne</p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-normal text-ink-900 tracking-tight">
            Du har fått en Bloopy
          </h1>
          <p className="mt-3 text-sm text-ink-600 leading-relaxed">
            Skriv inn koden fra SMS-en din for å åpne ekortet trygt her — uten å måtte trykke på lenker.
          </p>
        </div>
        <div className="mx-auto mt-8 w-full max-w-md px-1">
          <CodeRedeem variant="full" autoFocus source="apne_page" sectionId="apne-redeem" />
        </div>
        <p className="mx-auto mt-10 max-w-md text-center text-sm text-ink-500">
          <Link to="/send/start" className="font-medium text-blush-600 underline underline-offset-2 hover:text-blush-700">
            Vil du sende en Bloopy selv?
          </Link>
        </p>
        <p className="mx-auto mt-4 max-w-md text-center">
          <Link to="/" className="text-xs text-ink-400 hover:text-ink-600 transition">
            Til forsiden
          </Link>
        </p>
      </div>
    );
  }

  const loading = msg === "Åpner ditt ekort…";

  return (
    <div className="min-h-[55vh] flex flex-col items-center justify-center px-5 text-center">
      <div
        className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blush-100 to-cream-100 text-3xl shadow-inner ring-1 ring-blush-200/60 animate-[envPulseApne_1.4s_ease_infinite]"
        aria-hidden
      >
        💌
      </div>
      {loading && (
        <div className="h-8 w-8 rounded-full border-2 border-blush-200 border-t-blush-500 animate-spin mb-3" aria-hidden />
      )}
      <p className="text-sm text-ink-600 max-w-sm leading-relaxed">{msg}</p>
      {!loading && (
        <Link
          to="/"
          className="mt-6 text-sm font-medium text-blush-600 underline underline-offset-2 hover:text-blush-700"
        >
          Til forsiden
        </Link>
      )}
      <style>{`
        @keyframes envPulseApne {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.04); }
        }
      `}</style>
    </div>
  );
}
