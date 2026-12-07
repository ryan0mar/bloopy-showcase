CREATE TABLE "sendlove_image_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"image_path" text NOT NULL,
	"alt_text" text,
	"prompt" text,
	"model" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sendlove_idempotency_keys" (
	"key" text PRIMARY KEY NOT NULL,
	"order_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sendlove_idempotency_keys" ADD CONSTRAINT "sendlove_idempotency_keys_order_id_sendlove_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."sendlove_orders"("id") ON DELETE cascade ON UPDATE no action;
