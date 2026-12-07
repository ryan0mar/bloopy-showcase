CREATE TABLE "sendlove_greetings" (
	"order_id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"body_md" text NOT NULL,
	"style" text NOT NULL,
	"model" text NOT NULL,
	"tokens_in" integer,
	"tokens_out" integer,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"image_status" text DEFAULT 'pending' NOT NULL,
	"image_path" text,
	"image_alt_text" text,
	"image_prompt" text,
	"image_model" text,
	"image_generated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sendlove_opens" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"order_id" uuid NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip" "inet",
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "sendlove_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"variant" text NOT NULL,
	"relation" text NOT NULL,
	"recipient_name" text NOT NULL,
	"recipient_phone" text NOT NULL,
	"keywords" text[] NOT NULL,
	"sender_name" text,
	"sender_email" text,
	"vipps_reference" text,
	"status" text DEFAULT 'generated' NOT NULL,
	"amount_ore" integer DEFAULT 5000 NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	CONSTRAINT "sendlove_orders_token_unique" UNIQUE("token"),
	CONSTRAINT "sendlove_orders_vipps_reference_unique" UNIQUE("vipps_reference")
);
--> statement-breakpoint
ALTER TABLE "sendlove_greetings" ADD CONSTRAINT "sendlove_greetings_order_id_sendlove_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."sendlove_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sendlove_opens" ADD CONSTRAINT "sendlove_opens_order_id_sendlove_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."sendlove_orders"("id") ON DELETE cascade ON UPDATE no action;