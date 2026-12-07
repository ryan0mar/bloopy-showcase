import posthog from "posthog-js";

// Støtt både Vite 5+ (VITE_PUBLIC_*) og eldre navn fra .env.example
const KEY = (import.meta.env.VITE_PUBLIC_POSTHOG_TOKEN ??
  import.meta.env.VITE_POSTHOG_KEY) as string | undefined;
const HOST = (import.meta.env.VITE_PUBLIC_POSTHOG_HOST ??
  import.meta.env.VITE_POSTHOG_HOST) as string | undefined;

let ready = false;

export { posthog };

export function initAnalytics() {
  if (!KEY || ready) return;
  posthog.init(KEY, {
    ...(HOST ? { api_host: HOST } : {}),
    defaults: "2026-01-30",
    capture_pageview: true,
    persistence: "localStorage+cookie",
    __add_tracing_headers: [window.location.host, "localhost"],
  });
  ready = true;
}

export type TrackEvent =
  | "landing_viewed"
  | "variant_selected"
  | "form_started"
  | "form_submitted"
  | "greeting_generated"
  | "preview_viewed"
  | "preview_retry"
  | "payment_started"
  | "payment_succeeded"
  | "payment_failed"
  // Send-flow funnel events
  | "send_step_viewed"
  | "send_step_completed"
  | "send_step_abandoned"
  | "preview_regenerated"
  | "preview_customized"
  | "payment_redirected"
  | "payment_returned"
  | "delivery_confirmed"
  | "preview_image_ready"
  | "share_back_entered"
  | "redeem_attempt"
  | "redeem_success"
  | "transparency_viewed"
  | "hero_focus_send"
  | "hero_focus_open"
  | "demo_played"
  | "demo_paused"
  | "demo_completed"
  | "demo_cta_click"
  | "quickstart_clicked"
  | "sticky_open_clicked"
  | "occasion_clicked"
  | "rodekors_link_clicked"
  | "intent_step_viewed"
  | "intent_chip_selected"
  | "descriptors_inspire_clicked"
  | "descriptors_inspire_used"
  | "preview_text_edit_opened"
  | "preview_text_edit_saved";

export function track(event: TrackEvent, props?: Record<string, unknown>) {
  if (!ready) return;
  posthog.capture(event, props);
}
