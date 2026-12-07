import { useEffect, useState } from "react";
import QRCode from "qrcode";

type Props = {
  token: string;
};

export default function DevGreetingLink({ token }: Props) {
  const url = typeof window !== "undefined" ? `${window.location.origin}/g/${token}` : `/g/${token}`;
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      margin: 1,
      width: 256,
      color: { dark: "#1a1510", light: "#fff8ef" },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [url]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  }

  return (
    <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-50/90 p-5 text-left shadow-sm">
      <div className="flex items-center gap-2">
        <span className="inline-flex h-5 items-center rounded-full bg-amber-500 px-2 text-[0.65rem] font-bold uppercase tracking-wide text-white">
          Dev
        </span>
        <p className="text-sm font-semibold text-ink-900">
          Mock-modus: SMS ble ikke sendt. Åpne lenken selv:
        </p>
      </div>

      <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        {qrDataUrl && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 rounded-xl border border-ink-500/10 bg-white p-2 shadow-sm"
            aria-label="Åpne hilsen"
          >
            <img src={qrDataUrl} alt="QR-kode til hilsen" className="h-36 w-36" />
          </a>
        )}

        <div className="min-w-0 flex-1">
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="block break-all rounded-lg bg-white px-3 py-2 font-mono text-[0.75rem] text-blush-700 underline decoration-dotted"
          >
            {url}
          </a>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copy}
              className="rounded-lg bg-ink-900 px-3 py-2 text-xs font-semibold text-cream-50 hover:bg-blush-600 transition"
            >
              {copied ? "Kopiert!" : "Kopier lenke"}
            </button>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-ink-500/20 bg-white px-3 py-2 text-xs font-semibold text-ink-900 hover:border-blush-500 transition"
            >
              Åpne i ny fane
            </a>
          </div>
          <p className="mt-3 text-[0.7rem] leading-relaxed text-ink-600">
            Skann QR-en med telefonen din, eller trykk lenka. Denne boksen vises kun når
            <code className="mx-1 rounded bg-amber-200/60 px-1 py-0.5 font-mono text-[0.65rem]">?dev=1</code>
            er i URL-en.
          </p>
        </div>
      </div>
    </div>
  );
}
