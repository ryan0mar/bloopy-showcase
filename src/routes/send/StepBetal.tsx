import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import {
  createStripePaymentIntent,
  fetchCharityOrgs,
  fetchImageStatus,
  fetchOrder,
  fetchPaymentConfig,
  resolveCardImageUrl,
  startVippsPayment,
  type CharityOrg,
  type PaymentConfig,
  type OrderDetails,
} from "../../lib/api";
import { normalizeNoPhone } from "../../lib/phone";
import { posthog, track } from "../../lib/analytics";
import RecipientPreview from "../../components/RecipientPreview";
import StripePaymentForm from "../../components/StripePaymentForm";
import { useSendDraft } from "./SendContext";

const PAYMENT_STATE_MESSAGE: Record<string, string> = {
  aborted: "Betalingen ble avbrutt i Vipps. Prøv igjen når du er klar.",
  expired: "Betalingen utløp før den ble fullført. Prøv igjen.",
  terminated: "Betalingen ble avsluttet. Prøv igjen.",
};

export default function StepBetal() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { draft } = useSendDraft();

  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [stripeClientSecret, setStripeClientSecret] = useState<string | null>(null);
  /** Når server sier `both`: brukerens valg før «Fortsett til betaling». */
  const [payChannel, setPayChannel] = useState<"stripe" | "vipps">("stripe");
  const [charityOrgs, setCharityOrgs] = useState<CharityOrg[]>([]);
  const [selectedCharity, setSelectedCharity] = useState<string>("rode_kors");
  const [extraDonationOre, setExtraDonationOre] = useState<number>(0);

  useEffect(() => {
    track("send_step_viewed", { step: "betal" });
    const paymentState = params.get("payment");
    if (paymentState && PAYMENT_STATE_MESSAGE[paymentState]) {
      track("payment_returned", { state: paymentState });
      setErr(PAYMENT_STATE_MESSAGE[paymentState]);
      // Clear the query so the error doesn't reappear on refresh
      const next = new URLSearchParams(params);
      next.delete("payment");
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchCharityOrgs().then((orgs) => { if (orgs.length) setCharityOrgs(orgs); });
  }, []);

  useEffect(() => {
    if (!orderId) {
      navigate("/send/start", { replace: true });
      return;
    }
    let cancelled = false;
    fetchOrder(orderId)
      .then(async (o) => {
        if (cancelled) return;
        if (o.status === "paid" || o.status === "delivered") {
          navigate(`/suksess?order=${o.order_id}&token=${o.token}`, { replace: true });
          return;
        }
        setOrder(o);
        try {
          const status = await fetchImageStatus(orderId);
          if (!cancelled && status.imageStatus === "generated" && status.imagePath) {
            setImageUrl(resolveCardImageUrl(status.imagePath) ?? status.imagePath);
          }
        } catch {
          // ikke fatalt — preview bruker fallback-bilde
        }
      })
      .catch(() => {
        if (!cancelled) setErr("Fant ikke ekortet. Start på nytt.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orderId, navigate]);

  useEffect(() => {
    let cancelled = false;
    fetchPaymentConfig()
      .then((cfg) => {
        if (!cancelled) setPaymentConfig(cfg);
      })
      .catch(() => {
        if (!cancelled) {
          setPaymentConfig({
            payment_provider: "stripe",
            stripe_publishable_key: import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ?? null,
            server_base_url: typeof window !== "undefined" ? window.location.origin : null,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!order) return;
    const provider = paymentConfig?.payment_provider ?? "stripe";
    const useVipps =
      provider === "vipps" || (provider === "both" && payChannel === "vipps");
    const normalized = normalizeNoPhone(phone);
    if (!normalized) {
      return setErr("Ugyldig mobilnummer. Skriv et norsk 8-sifret nummer, f.eks. 90 12 34 56.");
    }
    const senderE164 = draft.notifyOnOpen ? normalizeNoPhone(draft.senderPhone.trim()) : null;
    if (draft.notifyOnOpen && !senderE164) {
      return setErr("Gå tilbake til «Hvem» og fyll inn ditt mobilnummer for varselet, eller slå av «Varsle meg» der.");
    }
    if (!consent) {
      return setErr("Bekreft at mottakeren er OK med å få en SMS fra deg før vi kan sende.");
    }
    const payExtra = {
      sender_phone: draft.notifyOnOpen && senderE164 ? senderE164 : undefined,
      notify_on_open: draft.notifyOnOpen,
      charity_org: selectedCharity,
      extra_donation_ore: extraDonationOre > 0 ? extraDonationOre : undefined,
    };
    setErr(null);
    setSubmitting(true);
    track("payment_started", { variant: order.variant });
    try {
      if (useVipps) {
        const res = await startVippsPayment(order.order_id, normalized, consent, payExtra);
        track("payment_redirected", { provider: "vipps", mock: Boolean(res.mock) });
        window.location.href = res.redirect_url;
        return;
      }

      const res = await createStripePaymentIntent(order.order_id, normalized, consent, payExtra);
      if (res.mock && res.redirect_url) {
        track("payment_redirected", { provider: "stripe", mock: true });
        window.location.href = res.redirect_url;
        return;
      }
      if (!res.client_secret) {
        throw new Error("Klarte ikke å starte Stripe-betaling.");
      }
      setStripeClientSecret(res.client_secret);
      track("payment_redirected", { provider: "stripe", mock: false });
      setSubmitting(false);
    } catch (e) {
      posthog.captureException(e);
      track("payment_failed");
      setErr(e instanceof Error ? e.message : "Klarte ikke å starte betaling.");
      setSubmitting(false);
    }
  }

  if (loading && !order) {
    return (
      <section className="grid gap-6 pb-6 animate-pulse">
        <div className="h-9 w-3/4 rounded-lg bg-ink-500/10" />
        <div className="h-[220px] rounded-3xl bg-ink-500/5" />
        <div className="h-14 rounded-xl bg-ink-500/10" />
      </section>
    );
  }

  if (!order) {
    return (
      <section className="grid place-items-center gap-4 pt-10 text-center">
        <div role="alert" className="rounded-xl bg-blush-100/80 px-4 py-3 text-sm text-blush-700">{err ?? "Noe gikk galt."}</div>
        <button
          type="button"
          onClick={() => navigate("/send/start")}
          className="rounded-xl bg-ink-900 px-5 py-3 text-sm font-semibold text-cream-50"
        >
          Start på nytt
        </button>
      </section>
    );
  }

  const provider = paymentConfig?.payment_provider ?? "stripe";
  const isBothProviders = provider === "both";
  const useVippsFlow = provider === "vipps" || (isBothProviders && payChannel === "vipps");
  const isVippsProvider = useVippsFlow;
  const stripeLocked = !useVippsFlow && Boolean(stripeClientSecret);
  const stripePublishableKey =
    paymentConfig?.stripe_publishable_key ?? (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined) ?? null;
  const stripeReturnUrlBase =
    paymentConfig?.server_base_url ?? (typeof window !== "undefined" ? window.location.origin : "");
  const stripeReturnUrl = `${stripeReturnUrlBase}/api/pay/stripe/return?orderId=${encodeURIComponent(order.order_id)}`;

  return (
    <section className="grid gap-6 pb-6 animate-[sendFade_380ms_ease_both]">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-normal text-ink-900 tracking-[-0.025em]">
          Klar til å <span className="text-blush-600">sende?</span>
        </h1>
      </div>

      <div className="rounded-2xl bg-white/60 backdrop-blur border border-ink-500/10 p-4">
        <RecipientPreview
          recipientName={order.recipient_name}
          senderName={order.sender_name ?? undefined}
          greeting={order.greeting}
          imageUrl={imageUrl ?? undefined}
          token={order.token}
        />
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4">
        {isBothProviders && (
          <div className="rounded-2xl border border-ink-500/12 bg-white/70 p-1 grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => {
                setPayChannel("stripe");
                setStripeClientSecret(null);
                setErr(null);
              }}
              disabled={stripeLocked}
              className={`rounded-xl px-3 py-3 text-sm font-semibold transition ${
                payChannel === "stripe"
                  ? "bg-ink-900 text-cream-50 shadow-sm"
                  : "text-ink-600 hover:bg-white/80"
              }`}
            >
              Kort / Apple Pay / Google Pay
            </button>
            <button
              type="button"
              onClick={() => {
                setPayChannel("vipps");
                setStripeClientSecret(null);
                setErr(null);
              }}
              disabled={stripeLocked}
              className={`rounded-xl px-3 py-3 text-sm font-semibold transition ${
                payChannel === "vipps"
                  ? "bg-[#FF5B24] text-white shadow-sm"
                  : "text-ink-600 hover:bg-white/80"
              }`}
            >
              Vipps
            </button>
          </div>
        )}

        {useVippsFlow && !stripeClientSecret && (
          <p className="text-sm text-ink-600 leading-relaxed rounded-xl bg-ink-500/[0.06] px-4 py-3 border border-ink-500/10">
            Fyll inn mobilnummer og kryss av under. Trykk «Send med Vipps · 39 kr» for å åpne Vipps-appen (eller
            nettleseren) og fullfør betalingen der.
          </p>
        )}

        {!useVippsFlow && !stripeClientSecret && (
          <p className="text-sm text-ink-600 leading-relaxed rounded-xl bg-ink-500/[0.06] px-4 py-3 border border-ink-500/10">
            Fyll inn mobilnummer og kryss av under. Trykk deretter «Fortsett til betaling · 39 kr» — først da vises
            betalingsskjemaet (kort og Apple/Google Pay der enheten støtter det).
          </p>
        )}

        <div>
          <label htmlFor="phone" className="mb-2 block text-sm font-semibold text-ink-700">
            Mottakerens mobilnummer
          </label>
          <input
            id="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+47 900 00 000"
            autoFocus
            disabled={stripeLocked}
            className="w-full rounded-xl border border-ink-500/15 bg-white/85 px-4 py-4 text-lg text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400"
          />
        </div>

        {charityOrgs.length > 0 && (
          <div className="rounded-xl border border-ink-500/10 bg-white/70 p-4 flex flex-col gap-3">
            <p className="text-sm font-semibold text-ink-700">Velg veldedighetsorganisasjon</p>
            <p className="text-xs text-ink-500 -mt-1">4 kr av 39 kr går alltid til den du velger.</p>
            <div className="grid gap-2">
              {charityOrgs.map((org) => (
                <label
                  key={org.slug}
                  className={[
                    "flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer transition",
                    selectedCharity === org.slug
                      ? "border-blush-400 bg-blush-50/60"
                      : "border-ink-500/10 hover:border-blush-300",
                  ].join(" ")}
                >
                  <input
                    type="radio"
                    name="charity_org"
                    value={org.slug}
                    checked={selectedCharity === org.slug}
                    onChange={() => setSelectedCharity(org.slug)}
                    className="h-4 w-4 text-blush-600 focus:ring-blush-400"
                  />
                  <span className="text-lg">{org.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink-800">{org.name}</p>
                    <p className="text-xs text-ink-500 leading-snug">{org.blurb}</p>
                  </div>
                </label>
              ))}
            </div>

            <div className="border-t border-ink-500/10 pt-3">
              <p className="text-xs font-semibold text-ink-700 mb-2">Legg til ekstra donasjon</p>
              <div className="flex flex-wrap gap-2">
                {[0, 1000, 2000, 5000].map((ore) => (
                  <button
                    key={ore}
                    type="button"
                    onClick={() => setExtraDonationOre(ore)}
                    className={[
                      "rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
                      extraDonationOre === ore
                        ? "border-blush-500 bg-blush-500 text-white"
                        : "border-ink-500/15 bg-white text-ink-700 hover:border-blush-300",
                    ].join(" ")}
                  >
                    {ore === 0 ? "Ingen ekstra" : `+ ${ore / 100} kr`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <label className="flex items-start gap-3 rounded-xl border border-ink-500/15 bg-white/70 px-4 py-3 text-sm text-ink-700 cursor-pointer hover:border-blush-400/60 transition">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            disabled={stripeLocked}
            className="mt-0.5 h-4 w-4 rounded border-ink-500/40 text-blush-600 focus:ring-blush-400"
            aria-describedby="consent-note"
          />
          <span className="leading-relaxed">
            Jeg bekrefter at mottakeren er OK med å få en SMS fra meg. Vi sender kun én melding —
            <a href="/vilkar" target="_blank" rel="noopener" className="mx-1 underline decoration-blush-400 underline-offset-2">vilkår</a>
            ·
            <a href="/personvern" target="_blank" rel="noopener" className="mx-1 underline decoration-blush-400 underline-offset-2">personvern</a>.
          </span>
        </label>
        <p id="consent-note" className="sr-only">
          Samtykket kreves av personvernreglene for å unngå uønsket SMS.
        </p>

        {err && <div role="alert" aria-live="assertive" className="rounded-xl bg-blush-100/80 px-4 py-3 text-sm text-blush-700">{err}</div>}

        <button
          type="submit"
          disabled={submitting || stripeLocked}
          className="w-full rounded-xl bg-[#FF5B24] px-5 py-4 text-base font-semibold text-white shadow-lg shadow-orange-400/25 transition hover:brightness-105 active:translate-y-px disabled:opacity-60"
        >
          {submitting
            ? (isVippsProvider ? "Åpner Vipps…" : "Starter betaling…")
            : (() => {
                const total = (3900 + extraDonationOre) / 100;
                const label = `${total} kr`;
                return isVippsProvider ? `Send med Vipps · ${label}` : `Fortsett til betaling · ${label}`;
              })()}
        </button>

        {!isVippsProvider && stripeClientSecret && !stripePublishableKey && (
          <div role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 border border-amber-200/80">
            Betalingen startet, men Stripe-nøkkel mangler i nettleseren. Last siden på nytt (hard refresh). Hvis det
            vedvarer, sjekk at du er på <span className="font-mono">bloopy.no</span> og ikke en gammel fane.
          </div>
        )}

        {!isVippsProvider && stripeClientSecret && stripePublishableKey && (
          <StripePaymentForm
            clientSecret={stripeClientSecret}
            publishableKey={stripePublishableKey}
            orderId={order.order_id}
            returnUrl={stripeReturnUrl}
            onError={(message) => setErr(message || null)}
            onSuccess={() => navigate(`/suksess?order=${order.order_id}`)}
          />
        )}

        <button
          type="button"
          onClick={() => navigate(`/send/preview/${order.order_id}`)}
          disabled={submitting || stripeLocked}
          className="mx-auto text-sm text-ink-500 underline-offset-4 hover:text-ink-700 hover:underline disabled:opacity-60"
        >
          Tilbake til forhåndsvisning
        </button>

        <p className="text-center text-[0.72rem] text-ink-500">
          Ved å betale godtar du{" "}
          <a href="/vilkar" className="underline hover:text-ink-700">kjøpsvilkårene</a>.
          Digital levering — 39 kr.
        </p>
      </form>
    </section>
  );
}
