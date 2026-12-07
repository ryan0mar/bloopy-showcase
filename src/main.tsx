import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { PostHogErrorBoundary, PostHogProvider } from "@posthog/react";
import App from "./App";
import { initAnalytics, posthog } from "./lib/analytics";
import { initClientSentry } from "./lib/sentry";
import "./index.css";

initClientSentry();
initAnalytics();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PostHogProvider client={posthog}>
      <PostHogErrorBoundary>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </PostHogErrorBoundary>
    </PostHogProvider>
  </StrictMode>,
);
