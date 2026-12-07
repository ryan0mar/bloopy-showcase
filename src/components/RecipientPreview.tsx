import type { ReactNode } from "react";
import IPhoneMockup, { HomeIndicator, StatusBar } from "./IPhoneMockup";
import RecipientOpeningDemo from "./RecipientOpeningDemo";
import SmsMessageThread from "./SmsMessageThread";
import type { Greeting } from "../lib/api";

type Props = {
  recipientName: string;
  senderName?: string;
  greeting: Greeting;
  /** Kort-bildet som vises i lenke-preview. Hopp over for fallback-illustrasjon. */
  imageUrl?: string | null;
  /** Kort-token for lenke-demo (nettleser-steg). */
  token?: string;
  /** Lab: vis eksakt SMS-tekst (samme som server returnerte). */
  smsFullText?: string;
  /** Lab: overstyr undertekst under lenke-preview-kortet. */
  linkPreviewDescription?: string;
  /** Kun iPhone-tråden — for demo/kompakt visning uten overskrift. */
  embedded?: boolean;
  /** Vis mini-demo av konvolutt → kort i «nettleser» (skjul f.eks. i Lab-kolonne). */
  showOpeningDemo?: boolean;
  /** Valgfri kode-linje i SMS-mockup (vis ikke ekte kode før utsendelse). */
  redeemCodePreview?: string | null;
  /** iOS rich link-preview under boblen (av — matcher ikke faktisk SMS). */
  showLinkPreview?: boolean;
};

export type RecipientSmsPreviewProps = {
  recipientName: string;
  senderName?: string;
  greeting: Greeting;
  imageUrl?: string | null;
  smsFullText?: string;
  linkPreviewDescription?: string;
  redeemCodePreview?: string | null;
  /** iOS rich link-preview under boblen (lab / demo). */
  showLinkPreview?: boolean;
  /** `embedded`: bare iPhone-mockup (ingen etiketter). */
  variant?: "column" | "embedded";
  showStepLabel?: boolean;
  showCaption?: boolean;
  className?: string;
};

const FALLBACK_PREVIEW_IMG = "/cards/90ac91e594f0c304.webp";

const IOS_FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", system-ui, sans-serif';

/** Samme vert som i SMS (`PUBLIC_BASE_URL` uten skjema) — matcher server/routes/pay.ts. */
function previewSiteHost(): string {
  const raw = import.meta.env.VITE_PUBLIC_BASE_URL as string | undefined;
  if (raw && typeof raw === "string" && raw.trim()) {
    return raw.replace(/^https?:\/\//i, "").replace(/\/$/, "").split("/")[0] ?? "bloopy.no";
  }
  if (typeof window !== "undefined" && window.location?.host) return window.location.host;
  return "bloopy.no";
}

/** Bygger samme kropp som `completeOrder`-SMS (pay.ts), med valgfri kode-placeholder. */
function buildProductionSmsBody(
  recipientName: string,
  siteHost: string,
  redeemPreview: string | null | undefined,
): string {
  const first = recipientName.trim().split(/\s+/)[0]?.trim() || recipientName.trim();
  const hook = first ? `${first}, noen har bloopet deg 💌` : `Du har blitt blooped 💌`;
  const code = redeemPreview?.trim() || "XXXX-XXX";
  return [
    hook,
    "",
    "Noen tenkte på deg i dag.",
    "Se hvem det er:",
    "",
    `Åpne ekortet på ${siteHost}`,
    `Kode: ${code}`,
    "",
    "Personen støttet samtidig en veldedig sak ❤️",
    "",
    "Bloopy 🐻",
    "🌷 Tuli Technologies AS · Org.nr 937 343 922",
  ].join("\n");
}

function highlightHostInSms(text: string, host: string): ReactNode {
  if (!host) return text;
  const idx = text.indexOf(host);
  if (idx < 0) return linkifyHttps(text);
  return (
    <>
      {linkifyHttps(text.slice(0, idx))}
      <span className="font-medium text-[#007AFF]">{host}</span>
      {linkifyHttps(text.slice(idx + host.length))}
    </>
  );
}

function linkifyHttps(text: string): ReactNode {
  const m = text.match(/https?:\/\/[^\s]+/);
  if (!m || m.index === undefined) return text;
  const i = m.index;
  const url = m[0];
  return (
    <>
      {text.slice(0, i)}
      <span className="font-medium text-[#007AFF] underline decoration-[#007AFF]/45 underline-offset-2 break-all">
        {url}
      </span>
      {linkifyHttps(text.slice(i + url.length))}
    </>
  );
}

/**
 * Kun SMS-tråd + forklaring (brukes i StepPreview sammen med kort + RecipientOpeningDemo).
 * SMS-teksten følger server/routes/pay.ts (completeOrder) med mindre Lab overstyrer.
 */
export function RecipientSmsPreview({
  recipientName,
  senderName,
  greeting,
  imageUrl,
  smsFullText,
  linkPreviewDescription,
  redeemCodePreview,
  showLinkPreview = false,
  variant = "column",
  showStepLabel = true,
  showCaption = false,
  className,
}: RecipientSmsPreviewProps) {
  const siteHost = previewSiteHost();
  const smsBody = smsFullText?.trim() || buildProductionSmsBody(recipientName, siteHost, redeemCodePreview);
  const previewImg = imageUrl && imageUrl.length > 0 ? imageUrl : FALLBACK_PREVIEW_IMG;
  const fromLabel = (senderName ?? "").trim() || "Avsender";
  const senderFirst = fromLabel.split(/\s+/)[0];
  const previewSubtitle =
    linkPreviewDescription?.trim() ||
    `Et ekort til ${recipientName.trim()} fra ${senderFirst}`;

  const phone = showLinkPreview ? (
    <IPhoneMockup className="w-[min(100%,280px)]">
      <BloopyThreadStatic
        smsBody={smsBody}
        siteHost={siteHost}
        previewImg={previewImg}
        linkTitle={greeting.title}
        previewSubtitle={previewSubtitle}
      />
    </IPhoneMockup>
  ) : (
    <IPhoneMockup className="w-[min(100%,280px)]">
      <SmsMessageThread smsText={smsBody} senderLabel="Bloopy" deliveryNote={null} />
    </IPhoneMockup>
  );

  if (variant === "embedded") {
    return phone;
  }

  const outer = ["grid justify-items-center gap-3", className].filter(Boolean).join(" ");

  return (
    <div className={outer}>
      {showStepLabel ? (
        <p className="w-full max-w-[280px] text-left text-[0.65rem] font-semibold uppercase tracking-wider text-blush-600/90">
          Steg 1 · SMS
        </p>
      ) : null}
      {phone}
      {showCaption ? (
        <p className="mx-auto max-w-[36ch] text-center text-[0.72rem] leading-snug text-ink-500">
          {showLinkPreview ? (
            <>
              Teksten er den samme som i den faktiske leverings-SMS-en (hook, åpne-lenke til{" "}
              <span className="whitespace-nowrap">{siteHost}</span>, kode, veldedighet og signatur). Grå del er selve
              meldingen; hvitt kort under er typisk{" "}
              <strong className="font-medium text-ink-700">lenkeforhåndsvisning</strong> i Meldinger på iPhone.
            </>
          ) : (
            <>
              Samme tekst som i den faktiske SMS-en. Ingen klikkbar lenke i meldingen — mottakeren åpner{" "}
              <span className="whitespace-nowrap font-medium text-ink-700">{siteHost}</span> og taster koden selv, som
              på forsiden.
            </>
          )}
        </p>
      ) : null}
    </div>
  );
}

/**
 * iMessage-lignende forhåndsvisning + valgfri «åpne kortet»-demo.
 * SMS-teksten følger server/routes/pay.ts (completeOrder) med mindre Lab overstyrer.
 */
export default function RecipientPreview({
  recipientName,
  senderName,
  greeting,
  imageUrl,
  token,
  smsFullText,
  linkPreviewDescription,
  embedded = false,
  showOpeningDemo = true,
  redeemCodePreview,
  showLinkPreview = false,
}: Props) {
  if (embedded) {
    return (
      <RecipientSmsPreview
        recipientName={recipientName}
        senderName={senderName}
        greeting={greeting}
        imageUrl={imageUrl}
        smsFullText={smsFullText}
        linkPreviewDescription={linkPreviewDescription}
        redeemCodePreview={redeemCodePreview}
        showLinkPreview={showLinkPreview}
        variant="embedded"
      />
    );
  }

  return (
    <div className="grid gap-10">
      <div className="grid gap-10 md:grid-cols-2 md:items-start md:gap-8">
        <RecipientSmsPreview
          recipientName={recipientName}
          senderName={senderName}
          greeting={greeting}
          imageUrl={imageUrl}
          smsFullText={smsFullText}
          linkPreviewDescription={linkPreviewDescription}
          redeemCodePreview={redeemCodePreview}
          showLinkPreview={showLinkPreview}
        />

        {showOpeningDemo ? (
          <RecipientOpeningDemo
            recipientName={recipientName}
            greeting={greeting}
            imageUrl={imageUrl}
            token={token}
          />
        ) : null}
      </div>
    </div>
  );
}

function BloopyThreadStatic({
  smsBody,
  siteHost,
  previewImg,
  linkTitle,
  previewSubtitle,
}: {
  smsBody: string;
  siteHost: string;
  previewImg: string;
  linkTitle: string;
  previewSubtitle: string;
}) {
  return (
    <div
      className="absolute inset-0 flex flex-col bg-white text-[#000000] antialiased"
      style={{ fontFamily: IOS_FONT }}
    >
      <StatusBar theme="dark" />
      <div className="h-[5.6%] shrink-0" aria-hidden />

      {/* Meldinger-header — lys, som iOS 17+ */}
      <header className="flex min-h-[44px] items-center border-b border-black/[0.08] bg-white px-1.5 py-1">
        <div className="flex w-[52px] shrink-0 items-center justify-start pl-0.5 text-[#007AFF]">
          <svg width="12" height="20" viewBox="0 0 11 18" fill="none" aria-hidden>
            <path
              d="M9.5 1.5L1.5 9l8 7.5"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center px-1">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ffb88c] to-[#e8533a] text-[13px] shadow-[0_2px_6px_rgba(232,83,58,0.35)] ring-2 ring-white">
            💌
          </div>
          <p className="mt-0.5 max-w-full truncate text-[11px] font-semibold leading-tight text-[#000000]">
            Bloopy
          </p>
        </div>
        <div className="flex w-[52px] shrink-0 items-center justify-end pr-0.5 text-[#007AFF]">
          <svg width="19" height="12" viewBox="0 0 17 11" fill="none" aria-hidden>
            <rect x="0.5" y="0.5" width="11" height="10" rx="1.5" fill="currentColor" />
            <path d="M12 3.2 L16 1 V10 L12 7.8 Z" fill="currentColor" />
          </svg>
        </div>
      </header>

      <div className="relative flex flex-1 flex-col overflow-hidden bg-white">
        <div className="flex flex-1 flex-col overflow-y-auto px-2.5 pb-2 pt-2.5">
          <p className="mb-2 text-center text-[10px] font-medium leading-none text-black/38">
            <span className="font-semibold text-black/55">i dag</span>
            <span className="mx-1 text-black/35">·</span>
            <span>14:32</span>
          </p>

          {/* Én mottatt «stripe»: grå tekstboble + hvitt forhåndsvisningskort (som iOS lenke-preview) */}
          <div className="mx-auto w-full max-w-[94%]">
            <div className="overflow-hidden rounded-[19px] shadow-[0_1px_2px_rgba(0,0,0,0.06),0_4px_12px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.06]">
              <div className="bg-[#e5e5ea] px-3 py-2.5 text-[11px] leading-[1.42] tracking-[-0.01em] text-[#000000]">
                <p className="whitespace-pre-wrap">{highlightHostInSms(smsBody, siteHost)}</p>
              </div>
              <div className="border-t border-black/[0.07] bg-white">
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-black/[0.04]">
                  <img src={previewImg} alt="" aria-hidden className="h-full w-full object-cover" />
                </div>
                <div className="px-3 py-2">
                  <p className="line-clamp-2 text-[12px] font-semibold leading-snug tracking-[-0.02em] text-[#000000]">
                    {linkTitle}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-black/52">{previewSubtitle}</p>
                  <p className="mt-1.5 text-[9px] font-medium uppercase tracking-[0.06em] text-black/38">{siteHost}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-1 border-t border-black/[0.07] bg-[#f7f7f8] px-3 pt-1.5 pb-[3%] text-[9px] text-black/48">
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden>
          <circle cx="6" cy="6" r="5.2" stroke="currentColor" strokeWidth="1" />
          <path d="M6 3.6V6.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="6" cy="8.4" r="0.55" fill="currentColor" />
        </svg>
        <span>Dette nummeret kan ikke svares på</span>
      </div>

      <HomeIndicator theme="dark" />
    </div>
  );
}
