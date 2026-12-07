import { pgTable, uuid, text, integer, timestamp, bigserial, inet, boolean } from "drizzle-orm/pg-core";

/** Fysiske tabellnavn er `sendlove_*` av historiske grunner (eksisterende migrasjoner/Neon). Ikke endre uten DB-migrasjon. */
export const orders = pgTable("sendlove_orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  token: text("token").notNull().unique(),
  variant: text("variant").notNull(),
  relation: text("relation").notNull(),
  recipientName: text("recipient_name").notNull(),
  recipientPhone: text("recipient_phone").notNull(),
  keywords: text("keywords").array().notNull(),
  /** Fritekst-anledning når brukeren ikke bare valgte variant-chip (f.eks. "ny jobb"). */
  occasionLabel: text("occasion_label"),
  /** Hva avsenderen vil formidle med kortet. */
  intent: text("intent"),
  senderName: text("sender_name"),
  senderEmail: text("sender_email"),
  vippsReference: text("vipps_reference").unique(),
  stripePaymentIntentId: text("stripe_payment_intent_id").unique(),
  status: text("status", {
    enum: ["generated", "payment_started", "paid", "delivered", "failed"],
  }).notNull().default("generated"),
  amountOre: integer("amount_ore").notNull().default(1900),
  errorMessage: text("error_message"),
  /**
   * GDPR-samtykke fra avsender: at mottakeren er OK med å få SMS fra dem.
   * Null = ikke samtykket (eldre rader) / ikke krysset av ennå. Timestamp = da det ble akseptert.
   */
  consentAcceptedAt: timestamp("consent_accepted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  redeemCode: text("redeem_code"),
  charityOrg: text("charity_org").notNull().default("rode_kors"),
  charityAmountOre: integer("charity_amount_ore").notNull().default(200),
  charityTransferredAt: timestamp("charity_transferred_at", { withTimezone: true }),
  senderPhone: text("sender_phone"),
  notifyOnOpen: boolean("notify_on_open").notNull().default(true),
  openNotifiedAt: timestamp("open_notified_at", { withTimezone: true }),
});

export const greetings = pgTable("sendlove_greetings", {
  orderId: uuid("order_id")
    .primaryKey()
    .references(() => orders.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  bodyMd: text("body_md").notNull(),
  /** Når brukeren redigerer tekst i preview før betaling. */
  userEditedTitle: text("user_edited_title"),
  userEditedBodyMd: text("user_edited_body_md"),
  userEditedAt: timestamp("user_edited_at", { withTimezone: true }),
  style: text("style").notNull(),
  model: text("model").notNull(),
  tokensIn: integer("tokens_in"),
  tokensOut: integer("tokens_out"),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  // AI-generated illustration fields
  imageStatus: text("image_status", {
    enum: ["pending", "generating", "generated", "failed"],
  }).notNull().default("pending"),
  imagePath: text("image_path"),
  imageAltText: text("image_alt_text"),
  imagePrompt: text("image_prompt"),
  imageModel: text("image_model"),
  imageGeneratedAt: timestamp("image_generated_at", { withTimezone: true }),
});

export const opens = pgTable("sendlove_opens", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
  ip: inet("ip"),
  userAgent: text("user_agent"),
});

// Content-addressable cache of AI illustrations. Nøkkel = sha256(variant+style+sorted keywords).
// En cache-hit gjenbruker eksisterende fil → null Gemini-kostnad.
export const imageCache = pgTable("sendlove_image_cache", {
  key: text("key").primaryKey(),
  imagePath: text("image_path").notNull(),
  altText: text("alt_text"),
  prompt: text("prompt"),
  model: text("model"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Idempotens for POST /api/orders: samme Idempotency-Key → samme order_id.
export const idempotencyKeys = pgTable("sendlove_idempotency_keys", {
  key: text("key").primaryKey(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
