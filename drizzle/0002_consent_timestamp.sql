ALTER TABLE "sendlove_orders"
  ADD COLUMN IF NOT EXISTS "consent_accepted_at" timestamp with time zone;
