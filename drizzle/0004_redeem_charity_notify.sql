ALTER TABLE "sendlove_orders"
  ADD COLUMN IF NOT EXISTS "redeem_code" text,
  ADD COLUMN IF NOT EXISTS "charity_org" text NOT NULL DEFAULT 'rode_kors',
  ADD COLUMN IF NOT EXISTS "charity_amount_ore" integer NOT NULL DEFAULT 200,
  ADD COLUMN IF NOT EXISTS "charity_transferred_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "sender_phone" text,
  ADD COLUMN IF NOT EXISTS "notify_on_open" boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "open_notified_at" timestamp with time zone;

CREATE UNIQUE INDEX IF NOT EXISTS "sendlove_orders_redeem_code_unique"
  ON "sendlove_orders" ("redeem_code");

CREATE INDEX IF NOT EXISTS "sendlove_orders_redeem_code_lookup"
  ON "sendlove_orders" (upper("redeem_code"));
