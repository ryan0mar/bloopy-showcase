ALTER TABLE "sendlove_orders"
  ADD COLUMN IF NOT EXISTS "stripe_payment_intent_id" text;

CREATE UNIQUE INDEX IF NOT EXISTS "sendlove_orders_stripe_payment_intent_id_unique"
  ON "sendlove_orders" ("stripe_payment_intent_id");
