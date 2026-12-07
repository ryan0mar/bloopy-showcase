import { useMemo, useState } from "react";
import {
  Elements,
  ExpressCheckoutElement,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { confirmStripePayment } from "../lib/api";

type StripePaymentFormProps = {
  clientSecret: string;
  publishableKey: string;
  orderId: string;
  returnUrl: string;
  onSuccess: () => void;
  onError: (message: string) => void;
};

function StripePaymentFormInner({
  orderId,
  returnUrl,
  onSuccess,
  onError,
}: Omit<StripePaymentFormProps, "clientSecret" | "publishableKey">) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [expressVisible, setExpressVisible] = useState(false);

  async function handleConfirm() {
    if (!stripe || !elements || submitting) return;
    setSubmitting(true);
    onError("");
    const submit = await elements.submit();
    if (submit.error) {
      onError(submit.error.message ?? "Betalingen kunne ikke valideres. Prøv igjen.");
      setSubmitting(false);
      return;
    }
    const result = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: returnUrl },
      redirect: "if_required",
    });
    if (result.error) {
      onError(result.error.message ?? "Betalingen feilet. Prøv igjen.");
      setSubmitting(false);
      return;
    }
    try {
      await confirmStripePayment(orderId, result.paymentIntent?.id);
      onSuccess();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Betalingen ble registrert, men vi fikk ikke bekreftet den.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-3 rounded-2xl border border-ink-500/15 bg-white/80 p-4">
      <ExpressCheckoutElement
        // Apple Pay / Google Pay vises kun når Stripe + enhet/nettleser støtter det.
        options={
          {
            paymentMethods: { applePay: "always", googlePay: "always" },
            layout: { maxColumns: 2, maxRows: 1 },
          } as never
        }
        onReady={(event) => {
          const available = (event as unknown as { availablePaymentMethods?: Record<string, boolean> })
            .availablePaymentMethods;
          setExpressVisible(Boolean(available?.applePay || available?.googlePay));
        }}
        onConfirm={(event) => {
          void handleConfirm()
            .then(() => (event as unknown as { resolve?: () => void }).resolve?.())
            .catch(() => (event as unknown as { reject?: () => void }).reject?.());
        }}
      />
      {!expressVisible && (
        <p className="text-xs text-ink-500">
          Apple Pay / Google Pay vises automatisk her når enheten og nettleseren støtter det.
        </p>
      )}
      <PaymentElement />
      <button
        type="button"
        onClick={handleConfirm}
        disabled={!stripe || !elements || submitting}
        className="w-full rounded-xl bg-ink-900 px-5 py-4 text-base font-semibold text-cream-50 transition hover:bg-ink-800 disabled:opacity-60"
      >
        {submitting ? "Bekrefter betaling…" : "Betal nå"}
      </button>
    </div>
  );
}

export default function StripePaymentForm(props: StripePaymentFormProps) {
  const { clientSecret, publishableKey, ...innerProps } = props;
  const stripePromise = useMemo(() => loadStripe(publishableKey), [publishableKey]);
  return (
    <Elements
      stripe={stripePromise}
      options={{
        clientSecret,
        appearance: {
          variables: {
            colorPrimary: "#e8533a",
            colorBackground: "#fffaf5",
            colorText: "#2a1612",
          },
        },
      }}
    >
      <StripePaymentFormInner {...innerProps} />
    </Elements>
  );
}
