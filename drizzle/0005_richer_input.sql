-- Richer user input for greeting generation + optional user-edited text before pay
ALTER TABLE "sendlove_orders"
  ADD COLUMN IF NOT EXISTS "occasion_label" text;

ALTER TABLE "sendlove_orders"
  ADD COLUMN IF NOT EXISTS "intent" text;

ALTER TABLE "sendlove_greetings"
  ADD COLUMN IF NOT EXISTS "user_edited_title" text;

ALTER TABLE "sendlove_greetings"
  ADD COLUMN IF NOT EXISTS "user_edited_body_md" text;

ALTER TABLE "sendlove_greetings"
  ADD COLUMN IF NOT EXISTS "user_edited_at" timestamptz;
