import type { Greeting, Variant } from "../lib/api";
import RecipientPreview from "./RecipientPreview";
import PhoneGate from "./PhoneGate";

import takkWarm from "../assets/examples/takk-warm.webp";
import romanticModern from "../assets/examples/romantic-modern.webp";
import oppmuntringWarm from "../assets/examples/oppmuntring-warm.webp";

const VARIANT_PREVIEW_IMAGE: Record<Variant, string> = {
  takk: takkWarm,
  romantic: romanticModern,
  oppmuntring: oppmuntringWarm,
  humor: oppmuntringWarm,
  bursdagshilsen: takkWarm,
  savner: romanticModern,
  beklager: takkWarm,
  kondolanse: romanticModern,
  lykketil: oppmuntringWarm,
  gratulerer: takkWarm,
  godbedring: oppmuntringWarm,
};

type Props = {
  greeting: Greeting;
  recipientName: string;
  senderName?: string;
  variant?: Variant;
  onPay: (phone: string) => void;
  onRetry?: () => void;
  submitting?: boolean;
};

const STYLE_CLASS: Record<Greeting["style"], string> = {
  warm: "from-amber-50 to-rose-100 border-rose-200",
  modern: "from-slate-50 to-indigo-100 border-indigo-200",
  festive: "from-yellow-50 to-pink-100 border-pink-200",
};

export default function GreetingPreview({ greeting, recipientName, senderName, variant, onPay, onRetry, submitting }: Props) {
  function handlePhoneConfirm(phone: string, _consent: boolean) {
    // Samtykke håndteres uansett av PhoneGate før vi kommer hit;
    // legacy-flyten bruker ikke consent-payloaden eksplisitt.
    onPay(phone);
  }
  const previewImg = variant ? VARIANT_PREVIEW_IMAGE[variant] : takkWarm;
  return (
    <div className="grid gap-5">
      <article
        className={`rounded-3xl border bg-gradient-to-br ${STYLE_CLASS[greeting.style]} overflow-hidden shadow-sm`}
      >
        {/* Forhåndsvisning av eksempelbilde — mottaker får et unikt AI-tegnet bilde */}
        <div className="relative h-36 w-full overflow-hidden">
          <img
            src={previewImg}
            alt="Illustrasjon til ekortet"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent" />
          <span className="absolute bottom-2 left-3 text-[0.6rem] text-white/80 font-medium bg-black/30 rounded-full px-2 py-0.5 backdrop-blur-sm">
            Illustrasjon til ekortet
          </span>
        </div>
        <div className="p-5 sm:p-6">
          <h3 className="font-display text-2xl leading-tight text-ink-900">{greeting.title}</h3>
          <div className="mt-3 whitespace-pre-wrap text-[1.02rem] leading-relaxed text-ink-900">
            {greeting.body_md}
          </div>
        </div>
      </article>

      <div className="rounded-2xl bg-white/50 backdrop-blur border border-ink-500/10 p-4">
        <RecipientPreview
          recipientName={recipientName}
          senderName={senderName}
          greeting={greeting}
        />
      </div>

      <PhoneGate onConfirm={handlePhoneConfirm} submitting={submitting} />

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={submitting}
          className="mx-auto text-sm text-ink-500 underline-offset-4 hover:text-ink-700 hover:underline disabled:opacity-60"
        >
          Lag en ny ekort — gratis
        </button>
      )}
    </div>
  );
}
