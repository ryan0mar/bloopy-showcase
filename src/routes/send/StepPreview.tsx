import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useSendDraft } from "./SendContext";
import {
  ApiHttpError,
  createOrder,
  fetchImageStatus,
  fetchOrder,
  patchGreeting,
  resolveCardImageUrl,
  type ImageStatus,
  type OrderDetails,
} from "../../lib/api";
import { track } from "../../lib/analytics";
import CardOpeningReveal from "../../components/CardOpeningReveal";
import { RecipientSmsPreview } from "../../components/RecipientPreview";

const STYLE_CLASS = {
  warm: "from-amber-50 to-rose-100 border-rose-200",
  modern: "from-slate-50 to-indigo-100 border-indigo-200",
  festive: "from-yellow-50 to-pink-100 border-pink-200",
} as const;

function paletteForStyle(style: string | undefined): string {
  const k = style as keyof typeof STYLE_CLASS;
  return STYLE_CLASS[k] ?? STYLE_CLASS.warm;
}

const POLL_DELAYS_MS = [1500, 1500, 2000, 2500, 3000, 3500, 4000, 5000, 6000, 7000];
/** Etter så mange poll uten «generated»+path: vis statisk fallback (unngår evig skeleton ved server/DB-feil). */
const LONG_WAIT_POLLS_BEFORE_CLIENT_FALLBACK = 14;

export default function StepPreview() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const { setDraft } = useSendDraft();

  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [image, setImage] = useState<ImageStatus>({ imageStatus: "pending" });
  /** Når API henger i pending/generating: vis likevel et kurert bilde (samme mappe som server-fallback). */
  const [showDeferredFallback, setShowDeferredFallback] = useState(false);
  const regenerateCount = useRef(0);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    track("send_step_viewed", { step: "preview" });
    track("preview_viewed");
  }, []);

  useEffect(() => {
    const id = orderId?.trim();
    if (!id) {
      navigate("/send/start", { replace: true });
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchOrder(id)
      .then((o) => {
        if (cancelled) return;
        setOrder(o);
        setDraft({
          variant: o.variant,
          relation: o.relation,
          recipientName: o.recipient_name,
          senderName: o.sender_name ?? "",
          descriptors: o.keywords,
          occasionLabel: o.occasion_label?.trim() ?? "",
          intent: o.intent?.trim() ?? "",
        });
      })
      .catch(() => {
        if (!cancelled) setErr("Vi fant ikke denne ekortet. Start på nytt.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, navigate]);

  // Poll image status med exponential-ish backoff
  useEffect(() => {
    const id = orderId?.trim();
    if (!id) return;
    const pollOrderId: string = id;
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    setShowDeferredFallback(false);

    async function tick() {
      if (cancelled) return;
      const status = await fetchImageStatus(pollOrderId);
      if (cancelled) return;
      setImage(status);
      if (status.imageStatus === "generated" && status.imagePath) {
        setShowDeferredFallback(false);
        track("preview_image_ready");
        return;
      }
      if (status.imageStatus === "failed") {
        setShowDeferredFallback(false);
        return;
      }
      if (
        attempt >= LONG_WAIT_POLLS_BEFORE_CLIENT_FALLBACK &&
        status.imageStatus !== "generated"
      ) {
        setShowDeferredFallback(true);
      }
      const delay = POLL_DELAYS_MS[Math.min(attempt, POLL_DELAYS_MS.length - 1)];
      attempt += 1;
      timeoutId = setTimeout(tick, delay);
    }
    tick();
    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [orderId]);

  async function handleRegenerate() {
    if (!order) return;
    setErr(null);
    setRegenerating(true);
    regenerateCount.current += 1;
    track("preview_regenerated", { variant: order.variant, attempt: regenerateCount.current });
    try {
      const res = await createOrder({
        variant: order.variant,
        relation: order.relation,
        recipient_name: order.recipient_name,
        sender_name: order.sender_name ?? undefined,
        keywords: order.keywords,
        occasion_label: order.occasion_label?.trim() || undefined,
        intent: order.intent?.trim() || undefined,
        regenerate_attempt: regenerateCount.current,
      });
      const nextId = res.order_id ?? (res as { orderId?: string }).orderId;
      if (nextId) navigate(`/send/preview/${encodeURIComponent(nextId)}`, { replace: true });
    } catch (e) {
      if (e instanceof ApiHttpError) {
        if (e.status === 429) {
          setErr("Du har laget mange ekort på kort tid, eller AI-tjenesten er opptatt. Prøv igjen om et minutt.");
        } else {
          setErr(e.serverMessage);
        }
      } else {
        const msg = e instanceof Error ? e.message : "";
        setErr(
          msg.includes("429")
            ? "Du har laget mange ekort på kort tid. Prøv igjen om et minutt."
            : "Klarte ikke å generere ny hilsen. Prøv igjen.",
        );
      }
    } finally {
      setRegenerating(false);
    }
  }

  function handleBackToDescriptors() {
    if (!order) return;
    track("preview_customized");
    setDraft({
      variant: order.variant,
      relation: order.relation,
      recipientName: order.recipient_name,
      senderName: order.sender_name ?? "",
      descriptors: order.keywords,
      occasionLabel: order.occasion_label?.trim() ?? "",
      intent: order.intent?.trim() ?? "",
    });
    navigate("/send/beskriv");
  }

  const editDirty = useMemo(() => {
    if (!order || !editOpen) return false;
    return editTitle !== order.greeting.title || editBody !== order.greeting.body_md;
  }, [order, editOpen, editTitle, editBody]);

  function openTextEdit() {
    if (!order) return;
    track("preview_text_edit_opened");
    setEditTitle(order.greeting.title);
    setEditBody(order.greeting.body_md);
    setEditOpen(true);
    setErr(null);
  }

  function cancelTextEdit() {
    setEditOpen(false);
    setEditTitle("");
    setEditBody("");
    setErr(null);
  }

  async function saveTextEdit() {
    if (!order) return;
    const title = editTitle.trim();
    const body = editBody.trim();
    if (title.length < 2 || title.length > 80) {
      setErr("Tittel må være 2–80 tegn.");
      return;
    }
    if (body.length < 40 || body.length > 1200) {
      setErr("Ekortet må være 40–1200 tegn.");
      return;
    }
    setSavingEdit(true);
    setErr(null);
    try {
      const updated = await patchGreeting(order.order_id, order.token, { title, body_md: body });
      setOrder(updated);
      track("preview_text_edit_saved");
      setEditOpen(false);
    } catch (e) {
      if (e instanceof ApiHttpError) {
        setErr(e.serverMessage);
      } else {
        setErr("Klarte ikke å lagre teksten. Prøv igjen.");
      }
    } finally {
      setSavingEdit(false);
    }
  }

  function handleProceed() {
    if (!order) return;
    if (editOpen && editDirty) return;
    track("send_step_completed", { step: "preview" });
    navigate(`/send/betal/${order.order_id}`);
  }

  if (loading && !order) {
    return <PreviewSkeleton />;
  }

  if (err && !order) {
    return (
      <section className="grid place-items-center gap-4 pt-10 text-center">
        <div className="rounded-xl bg-blush-100/80 px-4 py-3 text-sm text-blush-700" role="alert">{err}</div>
        <button
          type="button"
          onClick={() => navigate("/send/start")}
          className="rounded-xl bg-ink-900 px-5 py-3 text-sm font-semibold text-cream-50"
        >
          Start på nytt
        </button>
      </section>
    );
  }

  if (!order) return null;

  const paletteClass = paletteForStyle(order.greeting.style);
  const imageReady = image.imageStatus === "generated" && Boolean(image.imagePath);
  const imageFailed = image.imageStatus === "failed";
  const cardImgSrc = imageReady ? resolveCardImageUrl(image.imagePath) : undefined;
  const deferredFallbackSrc = resolveCardImageUrl("/cards/fallback/festive.webp");
  const cardDisplaySrc = cardImgSrc ?? (showDeferredFallback ? deferredFallbackSrc : undefined);
  const showingStaticIllustration =
    image.imageModel === "fallback" ||
    Boolean(image.imagePath?.includes("/cards/fallback/")) ||
    (Boolean(showDeferredFallback) && !cardImgSrc);

  return (
    <section className="grid gap-6 pb-6 animate-[sendFade_380ms_ease_both]">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-normal text-ink-900 tracking-[-0.025em]">
          Slik ser <span className="text-blush-600">ekortet</span> ut
        </h1>
        {showingStaticIllustration && (
          <div
            className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/90 px-4 py-3 text-sm text-ink-800 leading-snug"
            role="status"
          >
            <p className="font-semibold text-ink-900">Standardillustrasjon (ikke unikt ekort)</p>
            <p className="mt-1.5 text-ink-700">
              Motivet du ser er et kurert reservebilde — ikke generert ut fra akkurat denne ekortet. Unike
              illustrasjoner lages med Google Gemini ut fra trekk og stil, men da må prosjektet ditt ha
              kvote for bilde­modellen (uten betalt plan får du ofte <strong>429</strong> / «limit: 0» i
              serverloggen). Aktiver fakturering i{" "}
              <a
                className="font-medium text-blush-700 underline decoration-blush-300 underline-offset-2"
                href="https://aistudio.google.com"
                target="_blank"
                rel="noreferrer"
              >
                Google AI Studio
              </a>{" "}
              for nøkkelen du bruker i <code className="rounded bg-ink-500/10 px-1 text-xs">GOOGLE_API_KEY</code>.
            </p>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-ink-500/10 bg-white/60 p-4 backdrop-blur sm:p-5">
        <div className="mx-auto grid w-full max-w-6xl gap-10 md:grid-cols-[auto,minmax(0,1fr)] md:items-start md:justify-center md:gap-10 lg:gap-14">
          <div className="flex w-full justify-center md:justify-end md:pt-1">
            <div className="w-full max-w-[280px]">
              <RecipientSmsPreview
                recipientName={order.recipient_name}
                senderName={order.sender_name ?? undefined}
                greeting={order.greeting}
                imageUrl={cardDisplaySrc}
                showCaption={false}
                showStepLabel={false}
              />
            </div>
          </div>

          <div className="grid min-w-0 gap-3 md:max-w-xl lg:max-w-[28rem] lg:justify-self-start">
            <CardOpeningReveal key={order.order_id} recipientName={order.recipient_name}>
              <article
                className={`overflow-hidden rounded-3xl border bg-gradient-to-br ${paletteClass} shadow-sm transition ${regenerating ? "opacity-60" : ""}`}
              >
                <div className="relative h-44 w-full overflow-hidden bg-ink-500/5">
                  {cardDisplaySrc ? (
                    <img
                      src={cardDisplaySrc}
                      alt={image.imageAltText ?? "Illustrasjon til ekortet"}
                      className="h-full w-full object-cover animate-[sendFade_600ms_ease_both]"
                      loading="eager"
                      decoding="async"
                    />
                  ) : imageFailed ? (
                    <div
                      role="alert"
                      aria-live="polite"
                      className="grid h-full place-items-center bg-gradient-to-br from-amber-50 to-rose-50 px-6 text-center"
                    >
                      <div className="max-w-[260px]">
                        <p className="text-2xl" aria-hidden>
                          ⚠️
                        </p>
                        <p className="mt-1 text-sm font-semibold text-ink-900">Bildet er midlertidig av</p>
                        <p className="mt-1 text-xs leading-relaxed text-ink-600">
                          Ekortet sendes med en fin illustrasjon. Vi logger saken og jobber med det.
                        </p>
                        <button
                          type="button"
                          onClick={handleRegenerate}
                          disabled={regenerating}
                          className="mt-2 text-xs font-semibold text-blush-700 underline decoration-blush-300 underline-offset-2 disabled:opacity-60"
                        >
                          Prøv igjen
                        </button>
                      </div>
                    </div>
                  ) : (
                    <ImageSkeleton />
                  )}
                </div>
                <div className="p-5 sm:p-6">
                  <h3 className="font-display text-2xl leading-tight text-ink-900">{order.greeting.title}</h3>
                  <div className="mt-3 whitespace-pre-wrap text-[1.02rem] leading-relaxed text-ink-900">
                    {order.greeting.body_md}
                  </div>
                </div>
              </article>
            </CardOpeningReveal>
          </div>
        </div>
      </div>

      {editOpen && (
        <div className="rounded-2xl border border-blush-200/80 bg-white/90 p-4 sm:p-5 shadow-sm">
          <p className="text-sm font-semibold text-ink-900">Rediger teksten selv</p>
          <label htmlFor="preview-edit-title" className="mt-4 block text-xs font-semibold uppercase tracking-wider text-ink-500">
            Tittel
          </label>
          <input
            id="preview-edit-title"
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            maxLength={80}
            className="mt-1.5 w-full rounded-xl border border-ink-500/15 bg-white px-3 py-2.5 text-sm text-ink-900"
          />
          <p className="mt-1 text-right text-[11px] text-ink-500">{editTitle.length}/80</p>
          <label htmlFor="preview-edit-body" className="mt-3 block text-xs font-semibold uppercase tracking-wider text-ink-500">
            Hilsen
          </label>
          <textarea
            id="preview-edit-body"
            value={editBody}
            onChange={(e) => setEditBody(e.target.value)}
            rows={8}
            maxLength={1200}
            className="mt-1.5 w-full rounded-xl border border-ink-500/15 bg-white px-3 py-2.5 text-sm text-ink-900 leading-relaxed"
          />
          <p className="mt-1 text-right text-[11px] text-ink-500">{editBody.length}/1200 (min. 40)</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={saveTextEdit}
              disabled={savingEdit || !editDirty}
              className="rounded-xl bg-ink-900 px-4 py-2.5 text-sm font-semibold text-cream-50 transition hover:bg-blush-600 disabled:opacity-50"
            >
              {savingEdit ? "Lagrer…" : "Lagre endringene"}
            </button>
            <button
              type="button"
              onClick={cancelTextEdit}
              disabled={savingEdit}
              className="rounded-xl border border-ink-500/20 bg-white px-4 py-2.5 text-sm font-semibold text-ink-800 disabled:opacity-50"
            >
              Avbryt
            </button>
          </div>
        </div>
      )}

      {err && <div className="rounded-xl bg-blush-100/80 px-4 py-3 text-sm text-blush-700" role="alert">{err}</div>}

      <div className="grid gap-3">
        <button
          type="button"
          onClick={handleProceed}
          disabled={regenerating || savingEdit || (editOpen && editDirty)}
          className="w-full rounded-xl bg-ink-900 px-5 py-4 text-base font-semibold text-cream-50 shadow-lg shadow-ink-900/10 transition hover:bg-blush-600 active:translate-y-px disabled:opacity-60"
        >
          Klar til å sende — 39 kr
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleRegenerate}
            disabled={regenerating || savingEdit}
            className="rounded-xl border border-ink-500/15 bg-white/70 px-4 py-3 text-sm font-semibold text-ink-900 hover:border-blush-400 transition disabled:opacity-60"
          >
            {regenerating ? "Skriver…" : "Lag en ny — gratis"}
          </button>
          <button
            type="button"
            onClick={openTextEdit}
            disabled={regenerating || savingEdit || editOpen}
            className="rounded-xl border border-ink-500/15 bg-white/70 px-4 py-3 text-sm font-semibold text-ink-900 hover:border-blush-400 transition disabled:opacity-60"
          >
            Rediger teksten
          </button>
        </div>
        <button
          type="button"
          onClick={handleBackToDescriptors}
          disabled={regenerating || savingEdit}
          className="w-full rounded-xl border border-dashed border-ink-500/20 bg-white/50 px-4 py-2.5 text-xs font-medium text-ink-600 hover:border-blush-300 hover:text-ink-900 transition disabled:opacity-60"
        >
          Endre trekk, intensjon eller anledning
        </button>
      </div>
    </section>
  );
}

const BLOOOP_FRAMES = ["Bloop", "Blooop", "Bloooop", "Blooooop", "Bloooop", "Blooop"];

function ImageSkeleton() {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setFrame((f) => (f + 1) % BLOOOP_FRAMES.length), 500);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden" role="status" aria-live="polite" aria-label="Lager ekortet ditt">
      <div className="absolute inset-0 bg-gradient-to-r from-ink-500/5 via-ink-500/15 to-ink-500/5 bg-[length:200%_100%] animate-[shimmer_1.6s_ease-in-out_infinite]" />
      <div className="absolute inset-0 grid place-items-center">
        <span className="font-display text-2xl tracking-tight text-blush-600 animate-pulse">
          {BLOOOP_FRAMES[frame]}
        </span>
      </div>
      <style>{`@keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } } @media (prefers-reduced-motion: reduce) { .animate-\\[shimmer_1\\.6s_ease-in-out_infinite\\] { animation: none !important; } }`}</style>
    </div>
  );
}

function PreviewSkeleton() {
  return (
    <section className="grid gap-6 pb-6 animate-pulse">
      <div>
        <div className="h-9 w-3/4 rounded-lg bg-ink-500/10" />
        <div className="mt-3 h-4 w-2/3 rounded bg-ink-500/5" />
      </div>
      <div className="h-[320px] rounded-3xl bg-ink-500/5" />
      <div className="h-[260px] rounded-3xl bg-ink-500/5" />
      <div className="h-14 rounded-xl bg-ink-500/10" />
    </section>
  );
}
