import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { escapeHtml, firstLine } from "./html.js";

const W = 1200;
const H = 630;

type Palette = {
  bg: string;
  accent: string;
  accent2: string;
  ink: string;
  card: string;
};

const PALETTES: Record<"warm" | "modern" | "festive", Palette> = {
  warm: { bg: "#ffd7c7", accent: "#e8533a", accent2: "#f4a98a", ink: "#2a1612", card: "#fffaf5" },
  modern: { bg: "#d9cffc", accent: "#5b4be2", accent2: "#8f82ee", ink: "#1b1534", card: "#fbfaff" },
  festive: { bg: "#ffd6e6", accent: "#d91673", accent2: "#f07fb2", ink: "#3a0f24", card: "#fffbf0" },
};

export type OgInput = {
  style: "warm" | "modern" | "festive";
  title: string;
  bodyMd: string;
  recipientName: string;
  senderName: string | null;
  aiImageAbsolutePath: string | null;
};

/** Helper to break a string into max N chars per line, up to maxLines. */
function wrapText(text: string, perLine: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? cur + " " + w : w;
    if (next.length > perLine && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) {
        // Fit remaining in the last line, truncate if needed
        const rest = [w, ...words.slice(words.indexOf(w) + 1)].join(" ");
        lines.push(rest.length > perLine ? rest.slice(0, perLine - 1).trimEnd() + "…" : rest);
        return lines;
      }
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

async function buildBaseSvg(input: OgInput, hasAiImage: boolean): Promise<Buffer> {
  const p = PALETTES[input.style];
  const titleEsc = escapeHtml(input.title);
  const recipientEsc = escapeHtml(input.recipientName);
  const fromEsc = input.senderName ? escapeHtml(input.senderName) : null;

  const snippet = firstLine(input.bodyMd).replace(/\s+/g, " ").trim();
  const wrapped = wrapText(snippet, 48, 3);
  const bodyTspans = wrapped
    .map((l, i) => `<tspan x="80" dy="${i === 0 ? 0 : 44}">${escapeHtml(l)}</tspan>`)
    .join("");

  // Right column has AI image if available, otherwise an abstract decoration
  const imageCol = hasAiImage
    ? `<rect x="720" y="60" width="420" height="510" rx="28" fill="${p.card}"/>`
    : `
      <g transform="translate(720 60)">
        <rect width="420" height="510" rx="28" fill="${p.card}"/>
        <circle cx="210" cy="200" r="110" fill="${p.accent}" opacity="0.85"/>
        <circle cx="300" cy="320" r="70" fill="${p.accent2}" opacity="0.75"/>
        <circle cx="110" cy="360" r="55" fill="${p.accent2}" opacity="0.55"/>
      </g>`;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${p.card}"/>
      <stop offset="100%" stop-color="${p.bg}"/>
    </linearGradient>
    <filter id="soft" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation="20"/>
    </filter>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#bg)"/>

  <!-- Subtle glow behind image col -->
  <circle cx="1000" cy="140" r="260" fill="${p.accent}" opacity="0.25" filter="url(#soft)"/>

  ${imageCol}

  <!-- Logo + wordmark top-left -->
  <g transform="translate(80 72)">
    <rect x="0" y="0" width="46" height="46" rx="12" fill="${p.accent}"/>
    <text x="23" y="32" text-anchor="middle" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="26" font-weight="800" fill="${p.card}">B</text>
    <text x="64" y="34" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="28" font-weight="700" fill="${p.ink}">Bloopy</text>
  </g>

  <!-- "Til Ingrid" eyebrow -->
  <text x="80" y="200" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="22" font-weight="600" fill="${p.accent}" letter-spacing="4">TIL ${recipientEsc.toUpperCase()}</text>

  <!-- Greeting title -->
  <text x="80" y="280" font-family="Georgia, 'Times New Roman', serif" font-size="66" font-weight="600" fill="${p.ink}" letter-spacing="-1">${titleEsc.length > 28 ? titleEsc.slice(0, 27) + "…" : titleEsc}</text>

  <!-- Body snippet -->
  <text font-family="Georgia, 'Times New Roman', serif" font-size="28" font-weight="400" fill="${p.ink}" opacity="0.78" y="360">
    ${bodyTspans}
  </text>

  <!-- Sender -->
  ${fromEsc ? `<text x="80" y="555" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="22" font-weight="600" fill="${p.ink}" opacity="0.7">— ${fromEsc}</text>` : ""}

  <!-- Bottom trust line -->
  <text x="80" y="${fromEsc ? 588 : 555}" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="18" font-weight="500" fill="${p.ink}" opacity="0.55">Personlig hilsen · Åpne for å lese</text>
</svg>`;

  return Buffer.from(svg);
}

/**
 * Render a 1200×630 OG image as PNG for one greeting card.
 * Composites: gradient background, AI-illustration (if available), recipient name, title, body snippet, logo.
 */
export async function renderOgPng(input: OgInput): Promise<Buffer> {
  const hasAi = Boolean(input.aiImageAbsolutePath);
  const baseSvg = await buildBaseSvg(input, hasAi);

  let img = sharp(baseSvg);

  if (hasAi && input.aiImageAbsolutePath) {
    try {
      const aiBuf = await fs.readFile(input.aiImageAbsolutePath);
      const aiResized = await sharp(aiBuf)
        .resize(400, 490, { fit: "cover", position: "centre" })
        .toBuffer();
      img = img.composite([{ input: aiResized, left: 730, top: 70 }]);
    } catch {
      // image unreachable — fall back to decoration-only
    }
  }

  return img.png({ compressionLevel: 8 }).toBuffer();
}

export function absPathForCardImage(imagePath: string): string {
  // imagePath is like "/cards/<key>.webp" — map to <cwd>/public/cards/<key>.webp
  return path.join(process.cwd(), "public", imagePath.replace(/^\//, ""));
}
