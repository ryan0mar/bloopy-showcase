import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";

/**
 * 1200×630 OG-bilde som ligner en iMessage-tråd på iPhone:
 *   - Headline til venstre, iPhone-skjerm til høyre med SMS + lenke-preview.
 *   - Samme visuell språk som ImessageMockup-komponenten i hero.
 *
 * Kjøres uten API-nøkler. Bruk et eksempel-kortbilde hvis det finnes.
 */

const W = 1200;
const H = 630;

async function findSampleImage(): Promise<string | null> {
  const candidates = [
    "src/assets/examples/romantic-warm.webp",
    "src/assets/examples/takk-warm.webp",
    "src/assets/examples/romantic-modern.webp",
  ];
  for (const p of candidates) {
    try {
      await fs.access(path.resolve(p));
      return p;
    } catch {
      // continue
    }
  }
  return null;
}

function buildSvg(sampleB64?: string): string {
  const sampleImage = sampleB64
    ? `<image href="data:image/webp;base64,${sampleB64}" x="0" y="0" width="320" height="170" preserveAspectRatio="xMidYMid slice" clip-path="url(#linkClip)" />`
    : `<rect x="0" y="0" width="320" height="170" fill="url(#warm)"/>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fff6ec"/>
      <stop offset="100%" stop-color="#ffddd5"/>
    </linearGradient>
    <radialGradient id="glow" cx="80%" cy="35%" r="55%">
      <stop offset="0%" stop-color="#ff8a75" stop-opacity="0.45"/>
      <stop offset="70%" stop-color="#ff8a75" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="warm" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ff9a7b"/>
      <stop offset="100%" stop-color="#e8533a"/>
    </linearGradient>
    <filter id="phoneShadow" x="-20%" y="-10%" width="140%" height="120%">
      <feDropShadow dx="0" dy="30" stdDeviation="28" flood-color="#2a1210" flood-opacity="0.22"/>
    </filter>
    <clipPath id="linkClip">
      <rect x="0" y="0" width="320" height="170" rx="2"/>
    </clipPath>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>

  <!-- Venstre kolonne: logo + headline + CTA -->
  <g transform="translate(72 120)">
    <!-- Logo-rad -->
    <g>
      <circle cx="22" cy="22" r="22" fill="#ffe6b5"/>
      <text x="22" y="34" text-anchor="middle" font-size="28">💌</text>
      <text x="60" y="31" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="26" font-weight="700" fill="#1a1512">Bloopy</text>
    </g>

    <!-- Headline -->
    <text y="130" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="66" font-weight="800" fill="#1a1512" letter-spacing="-2.5">Send noe som</text>
    <text y="210" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="66" font-weight="800" fill="#1a1512" letter-spacing="-2.5">faktisk <tspan fill="#e8533a">berører</tspan>.</text>

    <!-- Sub -->
    <text y="275" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="24" font-weight="500" fill="#5a4a42">Et personlig ekort sendt som SMS.</text>
    <text y="310" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="24" font-weight="500" fill="#5a4a42">19 kr — mindre enn en pølse i brød.</text>

    <!-- CTA -->
    <g transform="translate(0 360)">
      <rect x="0" y="0" width="280" height="64" rx="32" fill="#1a1512"/>
      <text x="140" y="42" text-anchor="middle" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="22" font-weight="700" fill="#fffaf3">Gjør noen glad. →</text>
    </g>
  </g>

  <!-- Høyre kolonne: iPhone-mockup -->
  <g transform="translate(720 50)" filter="url(#phoneShadow)">
    <!-- Device-ramme -->
    <rect x="0" y="0" width="400" height="540" rx="48" fill="#1a1a1c"/>
    <rect x="10" y="10" width="380" height="520" rx="40" fill="#ffffff"/>

    <!-- Dynamic Island -->
    <rect x="160" y="22" width="80" height="24" rx="12" fill="#000000"/>

    <!-- Messages-header -->
    <g transform="translate(0 58)">
      <rect x="10" y="0" width="380" height="72" fill="#f7f7f7"/>
      <!-- tilbake -->
      <text x="24" y="34" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="18" fill="#007aff">‹ 2</text>
      <!-- avatar -->
      <circle cx="200" cy="30" r="18" fill="#ffb88c"/>
      <text x="200" y="38" text-anchor="middle" font-size="20">💌</text>
      <text x="200" y="64" text-anchor="middle" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="11" font-weight="500" fill="#1c1c1e">Bloopy</text>
    </g>

    <!-- Samtale -->
    <g transform="translate(24 170)">
      <!-- tidsstempel -->
      <text x="176" y="12" text-anchor="middle" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="11" fill="#86868b">
        <tspan font-weight="700" fill="#3c3c43">i dag </tspan>14:32
      </text>

      <!-- SMS-boble -->
      <g transform="translate(0 28)">
        <rect x="0" y="0" width="300" height="68" rx="18" fill="#e9e9eb"/>
        <text x="14" y="26" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="14" fill="#1c1c1e">Jonas har sendt deg en hilsen</text>
        <text x="14" y="46" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="14" fill="#1c1c1e">via Bloopy 💌 Åpne:</text>
        <text x="14" y="62" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="14" fill="#007aff" text-decoration="underline">bloopy.no/g/abc123</text>
      </g>

      <!-- Lenke-preview -->
      <g transform="translate(0 108)">
        <rect x="0" y="0" width="320" height="220" rx="18" fill="#e9e9eb"/>
        <g transform="translate(0 0)">
          ${sampleImage}
        </g>
        <text x="14" y="196" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="13" font-weight="700" fill="#1c1c1e">En hilsen til Julie fra Jonas</text>
        <text x="14" y="214" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="10" font-weight="600" fill="#86868b" letter-spacing="0.8">BLOOPY.NO</text>
      </g>

      <text x="6" y="348" font-family="-apple-system, SF Pro Display, Inter, sans-serif" font-size="10" fill="#86868b">Levert</text>
    </g>
  </g>
</svg>
`;
}

async function main() {
  const samplePath = await findSampleImage();
  let sampleB64: string | undefined;
  if (samplePath) {
    const buf = await fs.readFile(path.resolve(samplePath));
    // Resize to what we'll render at — keeps SVG small
    const resized = await sharp(buf).resize(640, 340, { fit: "cover" }).webp({ quality: 80 }).toBuffer();
    sampleB64 = resized.toString("base64");
  }

  const svg = buildSvg(sampleB64);
  const outDir = path.resolve("public");
  await fs.mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, "og-image.jpg");

  await sharp(Buffer.from(svg))
    .jpeg({ quality: 88, progressive: true, mozjpeg: true })
    .toFile(outPath);

  const stat = await fs.stat(outPath);
  console.log(`Wrote ${outPath} (${(stat.size / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
