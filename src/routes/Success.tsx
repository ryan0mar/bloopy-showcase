import { useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import { track } from "../lib/analytics";
import DevGreetingLink from "../components/DevGreetingLink";

export default function Success() {
  const [params] = useSearchParams();
  const orderId = params.get("order");
  const token = params.get("token");
  const isDev = params.get("dev") === "1";

  useEffect(() => {
    track("payment_returned", { state: "success", order_id: orderId });
    track("payment_succeeded", { from: "success_page", order_id: orderId });
    track("delivery_confirmed", { order_id: orderId });
  }, [orderId]);

  return (
    <div className="mx-auto w-full max-w-md px-5 pt-20 pb-16 text-center">
      {isDev && token && <DevGreetingLink token={token} />}

      <div className="mx-auto mb-6 h-20 w-20 rounded-full bg-white/80 grid place-items-center shadow-sm animate-[successPop_500ms_cubic-bezier(.2,.7,.2,1)_both]">
        <span className="text-4xl" aria-hidden>💌</span>
      </div>

      <h1 className="text-3xl font-semibold text-ink-900 animate-[successFade_400ms_ease_200ms_both]">
        Sendt!
      </h1>

      <p className="mt-3 text-ink-700 leading-relaxed animate-[successFade_400ms_ease_280ms_both]">
        Ekortet er klar. Mottakeren får snart en SMS med en trygg kode de taster inn på bloopy.no — ingen ukjente
        lenker.
      </p>

      <div className="mt-6 rounded-2xl border border-ink-500/10 bg-white/60 backdrop-blur px-5 py-4 text-left animate-[successFade_400ms_ease_360ms_both]">
        <p className="text-sm font-semibold text-ink-900">Hva skjer nå?</p>
        <ol className="mt-2 space-y-1.5 text-sm text-ink-600">
          <li className="flex items-start gap-2">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blush-500 text-[0.55rem] font-bold text-white">1</span>
            AI tegner et unikt bilde til kortet
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blush-500 text-[0.55rem] font-bold text-white">2</span>
            Mottakeren får en SMS med kode til bloopy.no
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blush-500 text-[0.55rem] font-bold text-white">3</span>
            De åpner og opplever ekortet med animasjon og konfetti
          </li>
        </ol>
      </div>

      <p className="mt-4 text-xs text-ink-500 animate-[successFade_400ms_ease_440ms_both]">
        Ingen kvittering på SMS til deg — betaling er bekreftet.
      </p>

      <Link
        to="/"
        className="mt-8 inline-block rounded-xl bg-ink-900 px-6 py-3 text-sm font-semibold text-cream-50 hover:bg-blush-600 transition animate-[successFade_400ms_ease_500ms_both]"
      >
        Send et ekort til
      </Link>

      <style>{`
        @keyframes successPop {
          0% { transform: scale(0.7); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes successFade {
          0% { opacity: 0; transform: translateY(8px); }
          100% { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
