import { lazy, Suspense, useEffect } from "react";
import { useNavigate } from "react-router";
import PriceAnchor from "../components/PriceAnchor";
import FAQ from "../components/FAQ";
import StickyBottomCTA from "../components/StickyBottomCTA";
import IntentHero from "../components/IntentHero";
import TopNav from "../components/TopNav";
import LiveBar from "../components/LiveBar";
import TrustStrip from "../components/TrustStrip";
import OccasionsGrid from "../components/OccasionsGrid";
import RedKorsSection from "../components/RedKorsSection";
import CardSpotlight from "../components/CardSpotlight";
import RecipientShowcase from "../components/RecipientShowcase";
import CodeRedeem from "../components/CodeRedeem";
import { track } from "../lib/analytics";

const HowItWorks = lazy(() => import("../components/HowItWorks"));

function BelowFoldFallback() {
  return (
    <div
      className="mx-auto max-w-5xl px-4 py-16 min-h-[min(420px,55vh)] rounded-3xl bg-ink-500/[0.06] animate-pulse"
      aria-hidden
    />
  );
}

export default function Landing() {
  const navigate = useNavigate();

  useEffect(() => {
    track("landing_viewed");
  }, []);

  function goToSend() {
    navigate("/send/start");
  }

  const showLiveBar = import.meta.env.VITE_LIVEBAR === "1";

  return (
    <div className="min-h-full">
      {showLiveBar ? <LiveBar /> : null}
      <TopNav onSend={goToSend} />

      <IntentHero onSend={goToSend} />

      <TrustStrip />

      <CardSpotlight />

      <OccasionsGrid />

      <PriceAnchor />

      <RecipientShowcase />

      <RedKorsSection />

      <Suspense fallback={<BelowFoldFallback />}>
        <HowItWorks onTrySelf={goToSend} />
      </Suspense>

      <FAQ />

      <section className="mx-auto w-full max-w-md px-5 py-12 text-center content-visibility-auto">
        <p className="text-2xl mb-2" aria-hidden>💝</p>
        <h2 className="font-display text-xl sm:text-2xl font-normal text-ink-900 tracking-tight">
          Har du fått en Bloopy?
        </h2>
        <p className="mt-2 text-sm text-ink-600 leading-relaxed">
          Skriv inn koden fra SMS-en for å åpne ekortet ditt.
        </p>
        <div className="mt-5 mx-auto max-w-xs">
          <CodeRedeem variant="compact" source="landing_bottom" sectionId="bloopy-redeem" />
        </div>
      </section>

      <footer className="mx-auto w-full max-w-lg px-5 pt-8 pb-32 content-visibility-auto">
        <div className="border-t border-ink-500/10 pt-10">
          <div className="flex flex-col items-center gap-0.2 mb-6 text-center">
            <img
              src="/bloopy_logo_v1.png"
              alt="Bloopy"
              className="h-36 w-auto object-contain"
            />
            <p className="font-display text-base font-normal text-ink-900/70 leading-snug tracking-[-0.01em]">
              Send et personlig ekort til noen du er glad i.
            </p>
          </div>

          <div className="border-t border-ink-500/10 pt-5 grid gap-3 text-xs text-ink-500">
            <p className="leading-relaxed">
              Tjenesten er levert av{" "}
              <span className="font-medium text-ink-700">Tuli Technologies AS</span>
              {" "}· Org.nr. 937 343 922 ·{" "}
              <a href="mailto:hei@tuli.no" className="underline underline-offset-2 hover:text-ink-700 transition">
                hei@tuli.no
              </a>
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <a href="/vilkar" className="hover:text-ink-700 transition">
                Kjøpsvilkår
              </a>
              <a href="/personvern" className="hover:text-ink-700 transition">
                Personvern
              </a>
              <span className="ml-auto text-ink-400">© {new Date().getFullYear()} Tuli Technologies AS</span>
            </div>
          </div>
        </div>
      </footer>

      <StickyBottomCTA active onPrimary={goToSend} />
    </div>
  );
}
