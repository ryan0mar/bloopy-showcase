import { Hono, type Context } from "hono";
import { and, eq, isNull } from "drizzle-orm";
import { db, hasDb, schema } from "../lib/db.js";
import { escapeHtml, firstLine } from "../lib/html.js";
import { inMemoryOrders } from "./orders.js";
import { renderOgPng, absPathForCardImage } from "../lib/ogImage.js";
import { fallbackImageFor } from "../lib/imageFallback.js";
import type { ImageStyle, ImageVariant } from "../lib/gemini.js";
import { kickImageGenIfNeeded } from "../lib/imagePreview.js";
import { logError, logEvent, logWarn } from "../lib/logger.js";
import { sendSms } from "../lib/sms.js";
import { takeOpenNotifySlot } from "../lib/openNotifyRateLimit.js";
import { pledgeLinePlain } from "../lib/charity.js";
import { serverCapture } from "../lib/posthog.js";

const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL ?? "http://localhost:5173";

export const greetingRoute = new Hono();

type CardRow = {
  token: string;
  orderId: string;
  recipientName: string;
  senderName: string | null;
  title: string;
  bodyMd: string;
  style: "warm" | "modern" | "festive";
  variant: string;
  createdAt: Date;
  imagePath: string | null;
  imageAltText: string | null;
  imageStatus: "pending" | "generating" | "generated" | "failed";
  imageModel: string | null;
  charityAmountOre: number;
  charityOrg: string;
  notifyOnOpen: boolean;
};

async function loadByToken(token: string): Promise<CardRow | null> {
  if (hasDb && db) {
    const [row] = await db
      .select({
        token: schema.orders.token,
        orderId: schema.orders.id,
        recipientName: schema.orders.recipientName,
        senderName: schema.orders.senderName,
        variant: schema.orders.variant,
        createdAt: schema.orders.createdAt,
        charityAmountOre: schema.orders.charityAmountOre,
        charityOrg: schema.orders.charityOrg,
        notifyOnOpen: schema.orders.notifyOnOpen,
        title: schema.greetings.title,
        bodyMd: schema.greetings.bodyMd,
        userEditedTitle: schema.greetings.userEditedTitle,
        userEditedBodyMd: schema.greetings.userEditedBodyMd,
        style: schema.greetings.style,
        imagePath: schema.greetings.imagePath,
        imageAltText: schema.greetings.imageAltText,
        imageStatus: schema.greetings.imageStatus,
        imageModel: schema.greetings.imageModel,
      })
      .from(schema.orders)
      .innerJoin(schema.greetings, eq(schema.greetings.orderId, schema.orders.id))
      .where(eq(schema.orders.token, token))
      .limit(1);
    if (!row) return null;
    const titleOut = row.userEditedTitle?.trim() || row.title;
    const bodyOut = row.userEditedBodyMd?.trim() || row.bodyMd;
    const { userEditedTitle: _uT, userEditedBodyMd: _uB, ...base } = row;
    return {
      ...base,
      title: titleOut,
      bodyMd: bodyOut,
      style: row.style as CardRow["style"],
      imageStatus: (row.imageStatus ?? "pending") as CardRow["imageStatus"],
      imageModel: row.imageModel ?? null,
    };
  }
  for (const o of inMemoryOrders.values()) {
    if (o.token === token) {
      return {
        token: o.token,
        orderId: o.id,
        recipientName: o.recipientName ?? "",
        senderName: o.senderName ?? null,
        variant: o.variant ?? "takk",
        title: o.greeting.title,
        bodyMd: o.greeting.body_md,
        style: o.greeting.style as CardRow["style"],
        createdAt: new Date(),
        imagePath: o.imagePath ?? null,
        imageAltText: null,
        imageStatus: (o.imageStatus ?? "pending") as CardRow["imageStatus"],
        imageModel: o.imageModel ?? null,
        charityAmountOre: o.charityAmountOre ?? 200,
        charityOrg: o.charityOrg ?? "rode_kors",
        notifyOnOpen: o.notifyOnOpen !== false,
      };
    }
  }
  return null;
}

const STYLE_PALETTES: Record<
  CardRow["style"],
  { bg: string; card: string; accent: string; accent2: string; ink: string; paper: string }
> = {
  warm: {
    bg: "radial-gradient(ellipse at 30% 0%, #ffe3d5 0%, #ffd7c7 35%, #ffc9bd 100%)",
    card: "#fffaf5",
    accent: "#e8533a",
    accent2: "#f4a98a",
    ink: "#2a1612",
    paper: "#fdf4ea",
  },
  modern: {
    bg: "radial-gradient(ellipse at 30% 0%, #e8e1ff 0%, #d9cffc 40%, #c9bdfb 100%)",
    card: "#fbfaff",
    accent: "#5b4be2",
    accent2: "#8f82ee",
    ink: "#1b1534",
    paper: "#f5f1ff",
  },
  festive: {
    bg: "radial-gradient(ellipse at 30% 0%, #fff0c7 0%, #ffd6e6 50%, #f6aacc 100%)",
    card: "#fffbf0",
    accent: "#d91673",
    accent2: "#f07fb2",
    ink: "#3a0f24",
    paper: "#fff4e1",
  },
};

/**
 * Variant-tilpassede farge- og dekorasjons-overrides på toppen av style-paletten.
 * Dette gjør at "savner" føles dempet blå selv med style=warm, humor føles festive osv.
 */
function paletteForVariantAndStyle(variant: string, style: CardRow["style"]) {
  const base = STYLE_PALETTES[style];
  if (variant === "savner") {
    return {
      ...base,
      bg: "radial-gradient(ellipse at 30% 0%, #e4ecff 0%, #c6d4f0 55%, #a5b8dd 100%)",
      accent: "#3b5998",
      accent2: "#7f95c0",
      ink: "#14233f",
      paper: "#f0f3fb",
    };
  }
  if (variant === "humor") {
    return {
      ...base,
      bg: "radial-gradient(ellipse at 30% 0%, #fff3b0 0%, #ffd0e0 50%, #f58ac5 100%)",
      accent: "#e72984",
      accent2: "#ffcc66",
      ink: "#2d0b1f",
      paper: "#fff9e8",
    };
  }
  if (variant === "bursdagshilsen") {
    return {
      ...base,
      bg: "radial-gradient(ellipse at 30% 0%, #fff0c7 0%, #ffd6e6 45%, #ffb8d4 100%)",
      accent: "#d91673",
      accent2: "#ffc43d",
      ink: "#2b0a1a",
      paper: "#fff5d6",
    };
  }
  return base;
}

function formatDateNo(d: Date): string {
  const months = ["jan", "feb", "mar", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "des"];
  return `${d.getDate()}. ${months[d.getMonth()]} ${d.getFullYear()}`;
}

/** Initialer for avatar-circle på share-back CTA. */
function initialOf(name: string | null): string {
  if (!name) return "?";
  const trimmed = name.trim();
  if (!trimmed) return "?";
  return trimmed.charAt(0).toUpperCase();
}

function renderCardHtml(row: CardRow): string {
  const palette = paletteForVariantAndStyle(row.variant, row.style);
  const titleEsc = escapeHtml(row.title);
  const ogDesc = escapeHtml(firstLine(row.bodyMd));
  const fromName = row.senderName?.trim() || null;
  const fromEsc = fromName ? escapeHtml(fromName) : null;
  const fromInitial = initialOf(fromName);
  const toEsc = escapeHtml(row.recipientName);
  const dateEsc = escapeHtml(formatDateNo(row.createdAt));
  const shareUrl = `${PUBLIC_BASE_URL}/${row.token}`;
  // Share-back deeplink: retter til /send/hvem med ?ref-token så StepHvem kan prefylle
  const ctaUrl = `${PUBLIC_BASE_URL}/send/hvem?ref=${row.token}`;
  const bodyJson = JSON.stringify(row.bodyMd);
  const altEsc = row.imageAltText ? escapeHtml(row.imageAltText) : `Illustrasjon til ekort`;

  const hasImage = row.imageStatus === "generated" && row.imagePath;
  const isLoading = row.imageStatus === "generating" || row.imageStatus === "pending";
  /** Aldri tom «rosa sirkel»-decor i prod — vis kurert fallback som matcher variant+stil. */
  const fallbackIllus = fallbackImageFor(row.variant as ImageVariant, row.style as ImageStyle);
  const fallbackAltEsc = escapeHtml(fallbackIllus.alt);

  const illustrationBlock = hasImage
    ? `
      <div class="illus-wrap">
        <img
          class="illus"
          src="${escapeHtml(row.imagePath!)}"
          alt="${altEsc}"
          loading="eager"
          decoding="async"
        />
      </div>`
    : isLoading
    ? `
      <div class="illus-wrap illus-skeleton" id="illus-skeleton" aria-hidden="true">
        <div class="skeleton-shimmer"></div>
      </div>
      <img class="illus hidden" id="illus-loaded" alt="${altEsc}" />`
    : `
      <div class="illus-wrap">
        <img
          class="illus"
          src="${escapeHtml(fallbackIllus.path)}"
          alt="${fallbackAltEsc}"
          loading="eager"
          decoding="async"
        />
      </div>`;

  const ogImageUrl = `${PUBLIC_BASE_URL}/g/${row.token}/og.png`;
  const pledgeEsc = escapeHtml(pledgeLinePlain(row.charityAmountOre, row.charityOrg));
  const transUrlEsc = escapeHtml(`${PUBLIC_BASE_URL}/transparens`);
  const openNoticeBlock = row.notifyOnOpen
    ? `<p class="open-notice">Avsenderen får beskjed når du har åpnet kortet.</p>`
    : "";

  return `<!doctype html>
<html lang="nb">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
<title>${titleEsc} — Bloopy</title>
<meta name="description" content="${ogDesc}"/>
<meta property="og:type" content="website"/>
<meta property="og:title" content="${titleEsc}"/>
<meta property="og:description" content="${ogDesc}"/>
<meta property="og:url" content="${shareUrl}"/>
<meta property="og:image" content="${ogImageUrl}"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:image" content="${ogImageUrl}"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&family=Fraunces:opsz,wght@9..144,500;9..144,600&display=swap" rel="stylesheet"/>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; min-height: 100%; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, system-ui, sans-serif;
    background: ${palette.bg};
    color: ${palette.ink};
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px 18px 40px;
    overflow-x: hidden;
  }
  .stage { width: 100%; max-width: 460px; }

  /* Paper texture overlay */
  .paper::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
    background-image:
      radial-gradient(rgba(0,0,0,0.025) 1px, transparent 1px),
      radial-gradient(rgba(255,255,255,0.4) 1px, transparent 1px);
    background-size: 3px 3px, 5px 5px;
    background-position: 0 0, 2px 2px;
    opacity: 0.5;
  }

  .envelope {
    position: relative;
    background: ${palette.paper};
    border-radius: 18px;
    padding: 44px 28px 32px;
    text-align: center;
    box-shadow: 0 18px 50px rgba(40,10,0,0.14), inset 0 0 0 1px rgba(0,0,0,0.04);
    transform-origin: center top;
    animation: envFloat 4s ease-in-out infinite;
  }
  .envelope::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: 18px;
    background: linear-gradient(135deg, ${palette.accent2}22, transparent 40%);
    pointer-events: none;
  }
  .envelope .seal {
    position: absolute;
    top: -18px; left: 50%;
    transform: translateX(-50%);
    width: 44px; height: 44px;
    border-radius: 50%;
    background: ${palette.accent};
    color: #fff;
    display: grid; place-items: center;
    font-size: 1.1rem;
    box-shadow: 0 6px 14px rgba(0,0,0,0.15);
  }
  .envelope .to-line { font-size: 0.72rem; letter-spacing: 0.18em; text-transform: uppercase; color: ${palette.ink}; opacity: 0.58; }
  .envelope .to-name { font-family: "Caveat", cursive; font-size: 2.25rem; line-height: 1; margin: 6px 0 12px; color: ${palette.ink}; }
  .envelope .from-line { font-size: 0.85rem; color: ${palette.ink}; opacity: 0.78; margin-bottom: 26px; }
  .envelope .from-line strong { font-family: "Caveat", cursive; font-weight: 600; font-size: 1.25em; color: ${palette.accent}; }
  .open-btn {
    display: inline-flex; align-items: center; gap: 8px;
    background: ${palette.accent}; color: #fff;
    border: 0; border-radius: 999px;
    padding: 14px 26px; font-size: 1rem; font-weight: 600;
    cursor: pointer; transition: transform 150ms ease, filter 150ms ease;
    box-shadow: 0 10px 22px -6px ${palette.accent}77;
  }
  .open-btn:hover { filter: brightness(1.05); }
  .open-btn:active { transform: translateY(1px); }
  .tap-hint { margin-top: 14px; font-size: 0.78rem; opacity: 0.55; }

  .card {
    position: relative;
    background: ${palette.card};
    border-radius: 22px;
    padding: 0 0 26px;
    box-shadow: 0 24px 70px rgba(40,10,0,0.18), inset 0 0 0 1px rgba(0,0,0,0.04);
    overflow: hidden;
    opacity: 0;
    transform: translateY(18px) scale(0.98);
    transition: opacity 600ms ease 80ms, transform 700ms cubic-bezier(.2,.7,.2,1) 80ms;
    display: none;
  }
  .card.visible { opacity: 1; transform: none; }

  .illus-wrap {
    width: 100%;
    height: 220px;
    overflow: hidden;
    position: relative;
    border-radius: 0;
  }
  .illus {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    animation: kenBurns 12s ease-in-out infinite alternate;
  }
  .illus.hidden { display: none; }
  @keyframes kenBurns {
    0%   { transform: scale(1.05) translate(0%, 0%); }
    100% { transform: scale(1.12) translate(-2%, -1.5%); }
  }

  .illus-skeleton {
    background: ${palette.accent2}22;
  }
  .skeleton-shimmer {
    width: 100%;
    height: 100%;
    background: linear-gradient(
      90deg,
      ${palette.accent2}18 25%,
      ${palette.accent2}38 50%,
      ${palette.accent2}18 75%
    );
    background-size: 200% 100%;
    animation: shimmer 1.6s ease-in-out infinite;
  }
  @keyframes shimmer {
    0%   { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }

  .decor { width: 100%; display: block; }
  .decor svg { width: 100%; height: auto; }
  .card-body { padding: 4px 26px 6px; }
  .title {
    font-family: "Caveat", cursive;
    font-weight: 700;
    font-size: clamp(2rem, 7.6vw, 2.6rem);
    line-height: 1.08;
    margin: 18px 0 18px;
    color: ${palette.ink};
    letter-spacing: -0.005em;
  }
  .title .ch { opacity: 0; display: inline-block; transform: translateY(6px); transition: opacity 320ms ease, transform 320ms ease; }
  .title.shown .ch { opacity: 1; transform: none; }
  .body {
    font-family: "Fraunces", ui-serif, Georgia, serif;
    font-weight: 500;
    font-size: 1.04rem;
    line-height: 1.58;
    color: ${palette.ink};
    min-height: 6em;
    white-space: pre-wrap;
  }
  .body .caret { display: inline-block; width: 1ch; animation: blink 1s steps(1) infinite; color: ${palette.accent}; }
  .signoff {
    margin-top: 28px;
    padding-top: 18px;
    border-top: 1px dashed ${palette.accent2}aa;
  }
  .signoff .from-sig { font-family: "Caveat", cursive; font-size: 1.65rem; color: ${palette.accent}; line-height: 1; }
  .signoff .date { font-size: 0.78rem; opacity: 0.55; margin-top: 2px; }

  /* Share-back CTA: farget pill med initial-avatar */
  .cta {
    display: flex; align-items: center; gap: 12px;
    margin: 24px 26px 0;
    background: ${palette.accent}; color: ${palette.card};
    text-decoration: none; font-weight: 600; font-size: 0.98rem;
    padding: 12px 16px; border-radius: 999px;
    transition: transform 150ms ease, filter 150ms ease, box-shadow 150ms ease;
    box-shadow: 0 8px 20px -6px ${palette.accent}66;
  }
  .cta:hover { filter: brightness(1.07); transform: translateY(-1px); }
  .cta:active { transform: translateY(1px); }
  .cta .avatar {
    width: 32px; height: 32px; border-radius: 50%;
    background: ${palette.card}; color: ${palette.accent};
    display: grid; place-items: center;
    font-family: "Caveat", cursive; font-size: 1.35rem; font-weight: 700;
    flex-shrink: 0;
  }
  .cta .label { flex: 1; }
  .cta .arrow { opacity: 0.9; }
  .donation-strip {
    margin-top: 16px; text-align: center; font-size: 0.78rem; color: ${palette.ink};
    opacity: 0.78; line-height: 1.45; padding: 0 12px;
  }
  .donation-strip a { color: ${palette.accent}; font-weight: 600; text-decoration: none; }
  .donation-strip a:hover { text-decoration: underline; }
  .open-notice {
    margin-top: 8px; text-align: center; font-size: 0.72rem; color: ${palette.ink}; opacity: 0.55; padding: 0 12px;
  }
  .footer { margin-top: 18px; text-align: center; font-size: 0.72rem; color: ${palette.ink}; opacity: 0.5; }
  .footer strong { font-weight: 700; }

  @keyframes envFloat {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-5px); }
  }
  @keyframes blink { 50% { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) {
    .envelope { animation: none; }
    .card { transition: none; opacity: 1; transform: none; }
    .title .ch { opacity: 1; transform: none; }
    .body .caret { animation: none; }
    .illus { animation: none; }
    .skeleton-shimmer { animation: none; }
  }
</style>
</head>
<body>
  <main class="stage">
    <section class="envelope paper" id="envelope" role="region" aria-label="Digitalt ekort">
      <div class="seal" aria-hidden="true">✉</div>
      <p class="to-line">Til</p>
      <p class="to-name">${toEsc}</p>
      <p class="from-line">et ekort fra ${fromEsc ? `<strong>${fromEsc}</strong>` : "noen som bryr seg"}</p>
      <button class="open-btn" id="open-btn" type="button">
        <span>Åpne</span>
        <span aria-hidden="true">→</span>
      </button>
      <p class="tap-hint">Trykk for å lese</p>
    </section>

    <section class="card paper" id="card" aria-hidden="true">
      ${illustrationBlock}
      <div class="card-body">
        <h1 class="title" id="title">${titleEsc}</h1>
        <div class="body" id="body"></div>
        <div class="signoff">
          ${fromEsc ? `<p class="from-sig">— ${fromEsc}</p>` : ""}
          <p class="date">${dateEsc}</p>
        </div>
      </div>
      <a class="cta" href="${ctaUrl}">
        <span class="avatar" aria-hidden="true">${escapeHtml(fromInitial)}</span>
        <span class="label">${fromEsc ? `Send et ekort tilbake til ${fromEsc}` : "Send én tilbake"}</span>
        <span class="arrow" aria-hidden="true">→</span>
      </a>
    </section>

    <p class="donation-strip">${pledgeEsc} · <a href="${transUrlEsc}">Les mer</a></p>
    ${openNoticeBlock}
    <p class="footer">via <strong>Bloopy</strong></p>
  </main>

<script>
(function () {
  var BODY = ${bodyJson};
  var TOKEN = ${JSON.stringify(row.token)};
  var IMAGE_STATUS = ${JSON.stringify(row.imageStatus)};
  var envelope = document.getElementById('envelope');
  var card = document.getElementById('card');
  var titleEl = document.getElementById('title');
  var bodyEl = document.getElementById('body');
  var openBtn = document.getElementById('open-btn');
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var titleText = titleEl.textContent || '';
  titleEl.innerHTML = '';
  Array.from(titleText).forEach(function (c) {
    var span = document.createElement('span');
    span.className = 'ch';
    span.textContent = c === ' ' ? '\\u00A0' : c;
    titleEl.appendChild(span);
  });

  function revealTitle() {
    titleEl.classList.add('shown');
    if (!reduced) {
      titleEl.querySelectorAll('.ch').forEach(function (s, i) {
        s.style.transitionDelay = (i * 35) + 'ms';
      });
    }
  }

  function typewriter(text, el, speed) {
    return new Promise(function (resolve) {
      if (reduced) { el.textContent = text; resolve(); return; }
      el.innerHTML = '<span class="caret">\\u25CD</span>';
      var caret = el.querySelector('.caret');
      var i = 0;
      function step() {
        if (i >= text.length) { if (caret) caret.remove(); resolve(); return; }
        var ch = text.charAt(i++);
        caret.insertAdjacentText('beforebegin', ch);
        var delay = speed;
        if (ch === '.' || ch === '!' || ch === '?') delay = speed * 6;
        else if (ch === ',' || ch === ';' || ch === ':') delay = speed * 3;
        else if (ch === '\\n') delay = speed * 2;
        setTimeout(step, delay);
      }
      step();
    });
  }

  function loadConfetti() {
    if (typeof window.confetti === 'function') return Promise.resolve(window.confetti);
    return new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = '/assets/confetti.js';
      s.onload = function () { resolve(typeof window.confetti === 'function' ? window.confetti : null); };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    });
  }

  function pollForImage() {
    var skeleton = document.getElementById('illus-skeleton');
    var imgEl = document.getElementById('illus-loaded');
    if (!skeleton || !imgEl) return;

    var maxAttempts = 10;
    var attempt = 0;
    function check() {
      if (attempt++ >= maxAttempts) return;
      fetch('/g/' + TOKEN + '/image-status')
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (data.imagePath) {
            imgEl.src = data.imagePath;
            imgEl.onload = function () {
              skeleton.style.transition = 'opacity 600ms ease';
              skeleton.style.opacity = '0';
              imgEl.classList.remove('hidden');
              imgEl.style.animation = 'kenBurns 12s ease-in-out infinite alternate';
              setTimeout(function () { skeleton.remove(); }, 620);
            };
          } else if (data.imageStatus !== 'failed') {
            setTimeout(check, 2000);
          }
        })
        .catch(function () { setTimeout(check, 3000); });
    }
    setTimeout(check, 1500);
  }

  function openCard() {
    if (envelope.dataset.opened) return;
    envelope.dataset.opened = '1';
    if (!reduced) {
      envelope.animate([
        { opacity: 1, transform: 'translateY(0) scale(1)' },
        { opacity: 0, transform: 'translateY(-28px) scale(0.92)' }
      ], { duration: 380, easing: 'cubic-bezier(.4,.1,.6,.9)', fill: 'forwards' });
    } else {
      envelope.style.display = 'none';
    }
    setTimeout(function () {
      envelope.style.display = 'none';
      card.style.display = 'block';
      card.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(function () {
        card.classList.add('visible');
        // Extra beat before title reveal — lar mottaker lese "Til <navn>" først
        setTimeout(revealTitle, reduced ? 0 : 250);
        if (IMAGE_STATUS === 'generating' || IMAGE_STATUS === 'pending') pollForImage();
        setTimeout(function () { typewriter(BODY, bodyEl, 22); }, 720);
        loadConfetti().then(function (confetti) {
          if (!confetti) return;
          setTimeout(function () {
            confetti({ particleCount: 90, spread: 74, origin: { y: 0.25 } });
          }, 200);
        });
      });
    }, reduced ? 0 : 380);

    try { navigator.sendBeacon('/g/' + TOKEN + '/opened'); } catch (e) {}
  }

  openBtn.addEventListener('click', openCard);
})();
</script>
</body>
</html>`;
}

/**
 * Tjener kort-HTML for et token. Brukes både fra `/g/:token` (bakoverkompatibel)
 * og fra kort-rute `/:token` (montert på app-roten i server/index.ts).
 */
export async function greetingPageHandler(c: Context) {
  const { token } = c.req.param();
  const row = await loadByToken(token);
  if (!row) {
    return c.html(
      `<!doctype html><html lang="nb"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Finner ikke ekortet</title></head><body style="font-family:system-ui;padding:40px;background:#fff7ed;color:#2a1612"><h1 style="font-size:1.5rem">Vi finner ikke dette ekortet.</h1><p style="margin-top:8px;opacity:0.7">Linken kan være feil. <a href="${PUBLIC_BASE_URL}" style="color:#e8533a">Send ditt eget ekort →</a></p></body></html>`,
      404,
    );
  }
  return c.html(renderCardHtml(row));
}

greetingRoute.get("/:token", greetingPageHandler);

greetingRoute.get("/:token/image-status", async (c) => {
  const { token } = c.req.param();
  const row = await loadByToken(token);
  if (!row) return c.json({ imageStatus: "failed", imagePath: null }, 404);
  if (row.imageStatus === "pending" || row.imageStatus === "generating") {
    void kickImageGenIfNeeded(row.orderId).catch((err) =>
      logWarn("image_gen_kick_failed", { orderId: row.orderId, error: String(err) }),
    );
  }
  return c.json({
    imageStatus: row.imageStatus,
    imagePath: row.imageStatus === "generated" ? row.imagePath : null,
    imageModel: row.imageModel,
  });
});

/**
 * Dynamisk OG-bilde per kort. 1200×630 PNG med AI-bilde, mottaker-navn, tittel, body-snippet, logo.
 * Caches sterkt — innholdet er effektivt immutable per token så lenge kortet eksisterer.
 */
greetingRoute.get("/:token/og.png", async (c) => {
  const { token } = c.req.param();
  const row = await loadByToken(token);
  if (!row) return c.body(null, 404);

  try {
    const aiPath = row.imageStatus === "generated" && row.imagePath
      ? absPathForCardImage(row.imagePath)
      : null;
    const png = await renderOgPng({
      style: row.style,
      title: row.title,
      bodyMd: row.bodyMd,
      recipientName: row.recipientName,
      senderName: row.senderName,
      aiImageAbsolutePath: aiPath,
    });
    c.header("Content-Type", "image/png");
    c.header("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
    return c.body(png);
  } catch (err) {
    logError("og_render_failed", { token, error: String(err) });
    return c.body(null, 500);
  }
});

greetingRoute.post("/:token/opened", async (c) => {
  const { token } = c.req.param();
  const row = await loadByToken(token);
  if (!row) return c.body(null, 204);
  serverCapture(`order_${row.orderId}`, "greeting_opened", { order_id: row.orderId });
  if (hasDb && db) {
    const ip = c.req.header("x-forwarded-for")?.split(",")[0].trim() ?? null;
    const ua = c.req.header("user-agent") ?? null;
    await db.insert(schema.opens).values({ orderId: row.orderId, ip: ip as string | null, userAgent: ua });

    const [ord] = await db
      .select({
        id: schema.orders.id,
        notifyOnOpen: schema.orders.notifyOnOpen,
        senderPhone: schema.orders.senderPhone,
        openNotifiedAt: schema.orders.openNotifiedAt,
        recipientName: schema.orders.recipientName,
      })
      .from(schema.orders)
      .where(eq(schema.orders.token, token))
      .limit(1);

    if (ord?.notifyOnOpen && ord.senderPhone && !ord.openNotifiedAt) {
      if (!takeOpenNotifySlot(ord.senderPhone)) {
        logWarn("open_notify_rate_limited", { orderId: ord.id });
      } else {
        const [updated] = await db
          .update(schema.orders)
          .set({ openNotifiedAt: new Date() })
          .where(and(eq(schema.orders.id, ord.id), isNull(schema.orders.openNotifiedAt)))
          .returning({ id: schema.orders.id });

        if (updated) {
          const first = ord.recipientName.trim().split(/\s+/)[0] ?? ord.recipientName;
          try {
            await sendSms({
              to: ord.senderPhone,
              text: `${first} åpnet din Bloopy 💌\n\nSend en til? bloopy.no\n\nBloopy 🐻`,
            });
            logEvent("open_notification_sent", { orderId: ord.id });
          } catch (e) {
            logError("open_notification_failed", { orderId: ord.id, error: String(e) });
          }
        }
      }
    }
  } else {
    for (const o of inMemoryOrders.values()) {
      if (o.token !== token) continue;
      if (o.notifyOnOpen !== false && o.senderPhone && !o.openNotifiedAt) {
        if (!takeOpenNotifySlot(o.senderPhone)) {
          logWarn("open_notify_rate_limited", { token });
        } else {
          o.openNotifiedAt = new Date();
          const first = (o.recipientName ?? "").trim().split(/\s+/)[0] ?? o.recipientName ?? "Noen";
          void sendSms({
            to: o.senderPhone,
            text: `${first} åpnet din Bloopy 💌\n\nSend en til? bloopy.no\n\nBloopy 🐻`,
          }).catch((e) => logError("open_notification_failed", { error: String(e) }));
        }
      }
      break;
    }
  }
  return c.body(null, 204);
});
