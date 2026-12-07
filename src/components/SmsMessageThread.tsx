import type { ReactNode } from "react";
import { HomeIndicator, StatusBar } from "./IPhoneMockup";

const IOS_SYSTEM =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", system-ui, sans-serif';

type Props = {
  smsText: string;
  senderLabel?: string;
  /** Kort hjelpetekst over inn-bånd (landing bruker «ingen klikkbare lenker»). */
  deliveryNote?: string | null;
};

/**
 * Vanlig SMS-tråd som på landing (RecipientShowcase): én grå boble, tekstlinjer,
 * ingen rich link-preview under meldingen — slik det faktisk leveres (kode + bloopy.no i teksten).
 */
export default function SmsMessageThread({
  smsText,
  senderLabel = "Bloopy",
  deliveryNote = "Levert som SMS · ingen klikkbare lenker",
}: Props) {
  const lines = smsText.split("\n");
  return (
    <div
      className="absolute inset-0 flex flex-col bg-white text-[#1c1c1e] antialiased"
      style={{ fontFamily: IOS_SYSTEM }}
    >
      <StatusBar theme="dark" />
      <div className="h-[5.6%] shrink-0" aria-hidden />

      <div className="flex items-center border-b border-black/5 bg-white/95 px-2.5 py-1.5 backdrop-blur">
        <div className="flex w-8 items-center justify-start text-[#007aff]">
          <svg width="11" height="18" viewBox="0 0 11 18" fill="none" aria-hidden>
            <path
              d="M9.5 1.5L1.5 9l8 7.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div className="flex flex-1 flex-col items-center">
          <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-[#ffb88c] to-[#e8533a] text-[12px] shadow-sm">
            💌
          </div>
          <p className="mt-0.5 text-[10px] font-medium leading-none">
            {senderLabel} <span className="inline-block align-middle text-[8px] text-black/40">›</span>
          </p>
          <p className="mt-0.5 text-[8px] font-medium leading-none text-black/45">Tekstmelding · SMS</p>
        </div>
        <div className="flex w-8 items-center justify-end text-[#007aff]">
          <svg width="17" height="11" viewBox="0 0 17 11" fill="none" aria-hidden>
            <rect x="0.5" y="0.5" width="11" height="10" rx="1.5" fill="currentColor" />
            <path d="M12 3.2 L16 1 V10 L12 7.8 Z" fill="currentColor" />
          </svg>
        </div>
      </div>

      <div className="relative flex flex-1 flex-col gap-2 overflow-y-auto bg-white px-3 pb-3 pt-3">
        <p className="text-center text-[9.5px] font-medium text-black/40">
          <span className="mr-1 font-semibold text-black/55">i dag</span>14:32
        </p>

        <div className="flex justify-start animate-[smsThreadSlide_500ms_ease_both]">
          <div className="relative max-w-[88%] rounded-[1.05rem] rounded-bl-[0.35rem] bg-[#e9e9eb] px-3 py-2.5 text-[11.5px] leading-[1.45] text-[#1c1c1e] shadow-sm whitespace-pre-line">
            {lines.map((line, i) => (
              <SmsLine key={i} line={line} />
            ))}
          </div>
        </div>

        {deliveryNote ? (
          <p className="mt-1 text-center text-[9px] text-black/40 italic">{deliveryNote}</p>
        ) : null}
      </div>

      <div className="flex items-center justify-center gap-1 border-t border-black/5 bg-[#f7f7f8] px-3 pt-1.5 pb-[3%] text-[8.5px] text-black/45">
        <svg width="9" height="9" viewBox="0 0 12 12" fill="none" aria-hidden>
          <circle cx="6" cy="6" r="5.2" stroke="currentColor" strokeWidth="1" />
          <path d="M6 3.6V6.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="6" cy="8.4" r="0.55" fill="currentColor" />
        </svg>
        <span>Bloopy mottar ikke meldinger</span>
      </div>

      <HomeIndicator theme="dark" />

      <style>{`
        @keyframes smsThreadSlide {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}

function SmsLine({ line }: { line: string }) {
  const openMatch = line.match(/^Åpne ekortet på\s+(.+)$/i);
  const codeMatch = line.match(/^kode:\s*(.+)$/i);
  let body: ReactNode;

  if (openMatch) {
    body = (
      <>
        Åpne ekortet på <span className="font-semibold">{openMatch[1].trim()}</span>
      </>
    );
  } else if (codeMatch) {
    body = (
      <>
        Kode:{" "}
        <span className="inline-flex items-center rounded-md bg-white/90 px-1.5 py-[1px] font-mono text-[11px] font-semibold tracking-[0.06em] ring-1 ring-black/10">
          {codeMatch[1].trim()}
        </span>
      </>
    );
  } else {
    body = line === "" ? "\u00A0" : line;
  }

  return <span className="block">{body}</span>;
}
