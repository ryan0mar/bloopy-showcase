/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  /** F.eks. https://bloopy.no — brukes i SMS-mockup (samme vert som i utsendelse). */
  readonly VITE_PUBLIC_BASE_URL?: string;
  readonly VITE_PUBLIC_POSTHOG_TOKEN?: string;
  readonly VITE_PUBLIC_POSTHOG_HOST?: string;
  readonly VITE_POSTHOG_KEY?: string;
  readonly VITE_POSTHOG_HOST?: string;
  readonly VITE_LIVEBAR?: string;
  /** Sett til «1» for å laste inn skjult /lab-rute (krever LAB_ENABLED=1 på serveren). */
  readonly VITE_ENABLE_LAB?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
