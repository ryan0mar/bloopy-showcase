import Stripe from "stripe";

const SECRET_KEY = process.env.STRIPE_SECRET_KEY;

export const isStripeConfigured = Boolean(SECRET_KEY);

let cachedStripe: Stripe | null = null;

function stripeClient(): Stripe {
  if (!SECRET_KEY) {
    throw new Error("Stripe is not configured (missing STRIPE_SECRET_KEY)");
  }
  if (!cachedStripe) {
    cachedStripe = new Stripe(SECRET_KEY);
  }
  return cachedStripe;
}

export type CreateStripePaymentInput = {
  reference: string;
  amount_ore: number;
  description: string;
};

export type CreateStripePaymentResult = {
  id: string;
  clientSecret: string | null;
  status: Stripe.PaymentIntent.Status;
};

export async function createStripePaymentIntent(
  input: CreateStripePaymentInput,
): Promise<CreateStripePaymentResult> {
  const stripe = stripeClient();
  const intent = await stripe.paymentIntents.create(
    {
      amount: input.amount_ore,
      currency: "nok",
      description: input.description,
      automatic_payment_methods: { enabled: true },
      metadata: { order_id: input.reference },
    },
    {
      idempotencyKey: `order_${input.reference}`,
    },
  );
  return {
    id: intent.id,
    clientSecret: intent.client_secret,
    status: intent.status,
  };
}

export async function getStripePaymentIntent(paymentIntentId: string): Promise<Stripe.PaymentIntent> {
  const stripe = stripeClient();
  return stripe.paymentIntents.retrieve(paymentIntentId);
}

export function parseStripeWebhookEvent(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string,
): Stripe.Event {
  if (!signatureHeader) {
    throw new Error("Missing Stripe signature header");
  }
  return Stripe.webhooks.constructEvent(rawBody, signatureHeader, secret);
}

export function verifyStripeSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  try {
    parseStripeWebhookEvent(rawBody, signatureHeader, secret);
    return true;
  } catch {
    return false;
  }
}
