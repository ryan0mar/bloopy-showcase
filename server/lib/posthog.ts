import { PostHog } from "posthog-node";

const KEY = process.env.POSTHOG_TOKEN;
const HOST = process.env.POSTHOG_HOST;

let _client: PostHog | null = null;

export function getPostHogClient(): PostHog | null {
  if (!KEY) return null;
  if (!_client) {
    _client = new PostHog(KEY, HOST ? { host: HOST } : undefined);
  }
  return _client;
}

export function serverCapture(
  distinctId: string,
  event: string,
  properties?: Record<string, unknown>,
) {
  const client = getPostHogClient();
  if (!client) return;
  client.capture({ distinctId, event, properties });
}
