import { lazy, Suspense } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router";
import Landing from "./routes/Landing";

const Success = lazy(() => import("./routes/Success"));
const Terms = lazy(() => import("./routes/Legal").then((m) => ({ default: m.Terms })));
const Privacy = lazy(() => import("./routes/Legal").then((m) => ({ default: m.Privacy })));
const SendLayout = lazy(() => import("./routes/send/SendLayout"));
const StepStart = lazy(() => import("./routes/send/StepStart"));
const StepBeskriv = lazy(() => import("./routes/send/StepBeskriv"));
const StepPreview = lazy(() => import("./routes/send/StepPreview"));
const StepBetal = lazy(() => import("./routes/send/StepBetal"));
const Lab = import.meta.env.VITE_ENABLE_LAB === "1" ? lazy(() => import("./routes/lab/Lab")) : null;
const Transparens = lazy(() => import("./routes/Transparens"));
const Apne = lazy(() => import("./routes/Apne"));
const Admin = lazy(() => import("./routes/Admin"));

function RouteFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 rounded-full border-2 border-zinc-200 border-t-amber-400 animate-spin" aria-hidden="true" />
        <div className="text-sm text-zinc-500">Laster…</div>
      </div>
    </div>
  );
}

/** Én nøkkel for hele `/send`-flyten slik at SendProvider ikke remountes (da tømmes utkastet) ved hvert delsteg. */
function routeTransitionKey(pathname: string): string {
  if (pathname === "/send" || pathname.startsWith("/send/")) return "send-flow";
  return pathname;
}

function RoutedViews() {
  const location = useLocation();
  return (
    <div className="route-page-transition min-h-full" key={routeTransitionKey(location.pathname)}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/send" element={<SendLayout />}>
          <Route index element={<Navigate to="start" replace />} />
          <Route path="start" element={<StepStart />} />
          <Route path="beskriv" element={<StepBeskriv />} />
          <Route path="preview/:orderId" element={<StepPreview />} />
          <Route path="betal/:orderId" element={<StepBetal />} />
          {/* Redirects for old URLs */}
          <Route path="relasjon" element={<Navigate to="/send/start" replace />} />
          <Route path="anledning" element={<Navigate to="/send/start" replace />} />
          <Route path="hvem" element={<Navigate to="/send/start" replace />} />
          <Route path="intensjon" element={<Navigate to="/send/beskriv" replace />} />
          <Route path="komplimenter" element={<Navigate to="/send/beskriv" replace />} />
          <Route path="tone" element={<Navigate to="/send/start" replace />} />
          <Route path="stikkord" element={<Navigate to="/send/beskriv" replace />} />
        </Route>
        <Route path="/suksess" element={<Success />} />
        <Route path="/transparens" element={<Transparens />} />
        <Route path="/apne" element={<Apne />} />
        <Route path="/vilkar" element={<Terms />} />
        <Route path="/personvern" element={<Privacy />} />
        {Lab ? <Route path="/lab" element={<Lab />} /> : null}
        <Route path="/admin" element={<Admin />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <RoutedViews />
    </Suspense>
  );
}
