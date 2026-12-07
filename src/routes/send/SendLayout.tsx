import { useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { SendProvider } from "./SendContext";

const STEPS = [
  { path: "start", label: "Start" },
  { path: "beskriv", label: "Beskriv" },
  { path: "preview", label: "Preview" },
  { path: "betal", label: "Send" },
];

function currentStepIndex(pathname: string): number {
  const m = pathname.match(/^\/send\/([^/]+)/);
  if (!m) return 0;
  const seg = m[1];
  const idx = STEPS.findIndex((s) => s.path === seg);
  return idx < 0 ? 0 : idx;
}

export default function SendLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const stepIndex = currentStepIndex(location.pathname);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  function handleBack() {
    if (stepIndex === 0) {
      navigate("/");
    } else {
      navigate(-1);
    }
  }

  return (
    <SendProvider>
      <div className="min-h-full pb-24">
        <header className="sticky top-0 z-20 bg-cream-50/85 backdrop-blur border-b border-ink-500/5">
          <div className="mx-auto flex w-full max-w-lg items-center gap-4 px-5 py-3">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Tilbake"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-700 hover:bg-ink-900/5 active:scale-95 transition"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
            </button>

            <div className="flex flex-1 items-center gap-2">
              <img src="/bloopy_logo_v1.png" alt="Bloopy" className="h-7 w-auto object-contain" />
              <div>
                <p className="text-[0.68rem] font-medium uppercase tracking-wider text-ink-500">
                  Steg {stepIndex + 1} av {STEPS.length}
                </p>
                <p className="text-sm font-semibold text-ink-900 -mt-0.5">
                  {STEPS[stepIndex].label}
                </p>
              </div>
            </div>

            <div
              className="flex items-center gap-1.5"
              role="progressbar"
              aria-valuenow={stepIndex + 1}
              aria-valuemin={1}
              aria-valuemax={STEPS.length}
              aria-label={`Steg ${stepIndex + 1} av ${STEPS.length}: ${STEPS[stepIndex].label}`}
            >
              {STEPS.map((s, i) => (
                <span
                  key={s.path}
                  aria-hidden="true"
                  className={[
                    "h-1.5 rounded-full transition-all duration-300",
                    i === stepIndex
                      ? "w-6 bg-blush-500"
                      : i < stepIndex
                      ? "w-1.5 bg-blush-400/70"
                      : "w-1.5 bg-ink-500/15",
                  ].join(" ")}
                />
              ))}
            </div>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-lg px-5 pt-6" role="main">
          <h1 className="sr-only">Bloopy — Steg {stepIndex + 1}: {STEPS[stepIndex].label}</h1>
          <Outlet />
        </main>
      </div>
    </SendProvider>
  );
}
