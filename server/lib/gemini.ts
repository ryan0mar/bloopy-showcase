import { GEMINI_KEY, isGeminiConfigured } from "./geminiEnv.js";

export { isGeminiConfigured };

type GenaiModule = typeof import("@google/genai");
let genaiModulePromise: Promise<GenaiModule> | null = null;
let genaiClient: InstanceType<GenaiModule["GoogleGenAI"]> | null = null;

async function loadGenaiModule(): Promise<GenaiModule> {
  genaiModulePromise ??= import("@google/genai");
  return genaiModulePromise;
}

async function getGenaiClient(): Promise<InstanceType<GenaiModule["GoogleGenAI"]>> {
  if (!GEMINI_KEY) throw new Error("GOOGLE_API_KEY not set — cannot generate image");
  if (!genaiClient) {
    const m = await loadGenaiModule();
    genaiClient = new m.GoogleGenAI({ apiKey: GEMINI_KEY });
  }
  return genaiClient;
}

/** sharp laster native modul (~sekunder ved cold start) — ikke importer den ved server-oppstart. */
type SharpFactory = (input: Buffer) => import("sharp").Sharp;
let sharpFactoryPromise: Promise<SharpFactory> | null = null;
async function getSharp(): Promise<SharpFactory> {
  sharpFactoryPromise ??= import("sharp").then((m) => {
    const ex = m as unknown as { default: SharpFactory };
    return ex.default;
  });
  return sharpFactoryPromise;
}

export type ImageVariant =
  | "takk"
  | "romantic"
  | "oppmuntring"
  | "humor"
  | "bursdagshilsen"
  | "savner"
  | "beklager"
  | "kondolanse"
  | "lykketil"
  | "gratulerer"
  | "godbedring";
export type ImageStyle = "warm" | "modern" | "festive";

export type GenerateImageInput = {
  variant: ImageVariant;
  style: ImageStyle;
  /** Mottakerens fornavn — lavrisiko PII, gir relevant prompt-kontekst */
  recipientFirstName: string;
  relation: string;
  keywords: string[];
  /** Avsenderens intensjon — styrer følelsesmessig tone i motivet. */
  intent?: string;
  /** Lab: full prompt-tekst i stedet for buildPrompt (prod: tom). */
  promptOverride?: string;
};

export type GenerateImageResult = {
  bytes: Buffer;
  contentType: "image/webp";
  altText: string;
  prompt: string;
  modelUsed: string;
  latencyMs: number;
};

export class ImageGenerationRefusedError extends Error {
  constructor(reason: string) {
    super(`Gemini refused to generate image: ${reason}`);
    this.name = "ImageGenerationRefusedError";
  }
}

export class ImageGenerationTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Image generation timed out after ${timeoutMs}ms`);
    this.name = "ImageGenerationTimeoutError";
  }
}

/** Overstyr med GEMINI_IMAGE_MODEL hvis standardmodellen ikke er tilgjengelig på prosjektet ditt. */
const MODEL = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-3.1-flash-image-preview";
const TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS ?? 30_000);
const MAX_RETRIES = Number(process.env.GEMINI_MAX_RETRIES ?? 2);
const RETRY_DELAYS_MS = [400, 1200, 2400, 4000];

/**
 * Per-variant + per-style visuell retning. Målet er å lage bilder som får
 * mottakeren til å smile, le eller kjenne varme — ikke bare pene motiver.
 *
 * Retning per tone:
 *   humor      → små søte karakterer (bamser, katter, hunder) i klønete scener
 *   bursdagshilsen → fest-scener med karakterer rundt kake/ballonger
 *   romantic   → varme motiver uten mennesker (kopper "holder hender", småhjerter)
 *   takk       → håndskrevne postkort, blomster i syltetøyglass
 *   oppmuntring → lys-gjennom-skyer, en spire, sol-etter-regn
 *   savner     → lyst vindu i skumringen, brev i vinden, tom stol
 */
const STYLE_SYSTEM: Record<ImageStyle, Record<ImageVariant, string>> = {
  warm: {
    takk:
      "Warm storybook illustration. A tiny handwritten thank-you postcard leaning against a small jar of wildflowers on a sunlit wooden table, a steaming mug of tea next to it, a single ribbon curling in the breeze. Soft terracotta, cream, sage palette. Gentle gouache-like brushwork, cozy and heart-warming.",
    romantic:
      "Warm storybook illustration. Two mugs of coffee on a windowsill, their handles gently touching like they are holding hands, small hearts rising in the steam, morning golden light through linen curtains. Soft blush, amber, ivory palette. Intimate and tender without being cheesy.",
    oppmuntring:
      "Warm storybook illustration. A tiny green sprout pushing up through pavement cracks, one curious sunbeam landing on it, a small wildflower already blooming nearby. Ochre, sage, buttermilk sky. Hopeful and gently uplifting — the kind of image that makes you exhale.",
    humor:
      "Warm storybook cartoon. An adorable chubby bear with rosy cheeks sheepishly looking at a tipped-over coffee cup, tiny puddle with heart-shaped splashes, a stray sock on its head. Loose painterly lines, warm terracotta and cream. Charmingly clumsy, the kind of scene that makes you laugh out loud and want to hug the bear.",
    bursdagshilsen:
      "Warm storybook illustration. A small cake with lit candles on a linen-covered table, paper garlands above, a tiny mouse peeking from under the tablecloth with a pointy hat on. Amber, cream, dusty rose. Cozy birthday magic — gentle humor, quiet joy.",
    savner:
      "Warm storybook illustration. A lit kitchen window seen from a misty garden at dusk, two empty chairs on the porch, a mug left on the rail, a little cat waiting by the door. Warm amber glow, foggy blue, terracotta. Nostalgic and tender — quiet longing, not sadness.",
    beklager:
      "Warm storybook illustration. A small handwritten apology note beside a mended ceramic cup with visible golden repair lines, soft evening light, folded napkin, and a tiny olive branch on the table. Muted clay, cream, and sage palette. Humble, sincere, and gentle.",
    kondolanse:
      "Warm storybook illustration. A softly lit candle by a framed flower pressed in paper, a simple white bloom in a small vase, calm dusk tones through a window. Gentle brushwork in warm gray, cream, and dusty blue. Quiet, respectful, and comforting.",
    lykketil:
      "Warm storybook illustration. A pair of worn running shoes by the door, packed bag ready, morning light on a checklist with a tiny clover leaf nearby. Warm golden tones and soft green accents. Encouraging, steady, and quietly energizing.",
    gratulerer:
      "Warm storybook illustration. A small table with sparkling glasses, confetti curls, and a wrapped gift with ribbon, golden bokeh lights in the background. Coral, amber, and cream palette. Joyful and celebratory without being loud.",
    godbedring:
      "Warm storybook illustration. A cozy armchair with folded blanket, steaming herbal tea, and a bowl of citrus on a side table by a rainy window. Soft cream, sage, and pale blue tones. Restful, caring, and soothing.",
  },
  modern: {
    takk:
      "Modern editorial illustration with a playful heart. A minimal composition: one handwritten note, a sprig of eucalyptus, a small ceramic mug. Clean lines, confident negative space, warm indigo / slate / ivory palette with one surprise coral accent. Scandinavian but never cold — a small smile built in.",
    romantic:
      "Modern illustration with soft emotional weight. Two abstract organic shapes leaning toward each other on a clean background, tiny orbiting hearts, a ribbon of warm light between them. Deep indigo, lavender, warm cream. Graphic, confident, feels like a page from a beautifully designed book.",
    oppmuntring:
      "Modern illustration. A single geometric mountain peak catching the first light of dawn, one small bird gliding across a pale gold gradient sky, clean layered silhouettes. Deep indigo to buttery gold. Strong, calm, the visual equivalent of a deep breath.",
    humor:
      "Modern editorial cartoon with a wink. A small stylish cat wearing oversized designer sunglasses, confidently walking past a knocked-over plant it is clearly pretending not to notice. Bold coral and warm yellow, minimalist background. Sophisticated comedy — the viewer smirks, then laughs.",
    bursdagshilsen:
      "Modern illustration. A playful bouquet of number-shaped balloons floating upward with a small dog on a leash trying to follow them, confetti drawn as confident geometric shapes, indigo-and-gold palette. Clean lines, celebratory, lightly funny.",
    savner:
      "Modern illustration. A stylized train window at night, soft blurred city lights outside, a pressed palm print fading on the glass, a tiny origami bird flying alongside. Deep indigo, warm amber spots. Quiet longing rendered with design-led restraint.",
    beklager:
      "Modern editorial illustration. A clean composition with two speech bubbles reconnecting via a stitched line, a small repaired ceramic shape, and generous negative space. Muted slate, warm beige, and soft coral. Calm accountability and repair.",
    kondolanse:
      "Modern minimalist illustration. A single white flower silhouette against layered dusk gradients, subtle halo glow and gentle grain texture. Deep blue-gray and ivory palette. Quiet respect, stillness, and warmth.",
    lykketil:
      "Modern illustration. A path of geometric stepping stones leading toward dawn light, one small lucky clover icon near the foreground, crisp gradients in emerald and indigo. Focused momentum and confidence.",
    gratulerer:
      "Modern celebratory illustration. Abstract ribbons and geometric confetti arcs rising upward around a glowing center, bold fuchsia, gold, and deep plum accents. Energetic, polished, and festive.",
    godbedring:
      "Modern illustration. A soft mug silhouette releasing gentle curved steam lines into a calm sky gradient, blanket texture motif in the base layer. Pale cyan, warm gray, and cream palette. Reassuring and restorative.",
  },
  festive: {
    takk:
      "Festive folk-art illustration. A joyful burst of flowers, handwritten ribbons, tiny stars, and confetti dots surrounding an open thank-you card. A small smiling bee or butterfly in the corner. Bright fuchsia, warm yellow, coral, a splash of sage. Hand-drawn, spirited, makes the viewer smile on reflex.",
    romantic:
      "Festive folk-art illustration. A swirl of rose petals, tiny pink hearts, and golden sparks around two interlinked ribbons forming a loose heart shape. A small singing bird perched nearby. Bright fuchsia, warm yellow, blush, ivory. Playful and joyful — a love letter in visual form.",
    oppmuntring:
      "Festive folk-art illustration. A bright sun with a soft smile peeking over gentle hills, wildflowers cheering below, a small ladybug giving a tiny thumbs-up. Fuchsia, coral, pale yellow. Celebratory encouragement — lights up a tough day.",
    humor:
      "Festive folk-art cartoon. A trio of dancing root vegetables wearing silly pointy hats, a laughing sun with rosy cheeks, confetti raining sideways. Bright fuchsia, lime green, warm yellow. Absurdly cheerful, the kind of image that makes you laugh out loud the first time you see it.",
    bursdagshilsen:
      "Festive folk-art illustration. A big tiered birthday cake with lit candles, balloons on strings, a party hat on a small animal (cat or bunny), streamers and stars all around. Bright fuchsia, coral, gold, with one cheeky slice already cut. Hand-drawn, joyful, a party in an image.",
    savner:
      "Festive folk-art illustration. Paper letters floating on a warm wind, tiny hearts tucked in their folds, a winding path under a golden sky with a small house glowing in the distance. Warm coral, fuchsia, buttery gold. Bittersweet and warm — missing someone, remembered with a smile.",
    beklager:
      "Festive folk-art illustration with restraint. Two hands offering a small mended heart-shaped token, surrounded by gentle floral motifs and soft confetti dots. Warm coral, blush, and cream. Sincere, hopeful reconciliation.",
    kondolanse:
      "Festive folk-art illustration in muted tones. A candle and laurel leaves framed by simple stars and petals, soft glow in the center. Dusty blue, warm cream, and muted rose. Respectful remembrance with warmth.",
    lykketil:
      "Festive folk-art illustration. A bright four-leaf clover, tiny cheering birds, streamers, and a rising sun over hills. Emerald, yellow, and coral palette. Uplifting and confidence-boosting.",
    gratulerer:
      "Festive folk-art illustration. Sparkling glasses, balloons, garlands, and confetti around a central celebratory ribbon. Bright fuchsia, gold, coral, and cream. Big joyful energy.",
    godbedring:
      "Festive folk-art illustration. A cozy teapot, citrus slices, little flowers, and a smiling sun peeking through clouds, with soft confetti dots. Warm yellow, peach, and mint palette. Gentle cheer and comfort.",
  },
};

/**
 * Følelsesmessig mål per variant. Styrer om bildet skal få mottakeren til å le,
 * smile, bli rørt, osv. Dette går inn i prompten som eksplisitt instruks til
 * modellen fordi "pent bilde" ikke er godt nok — vi vil ha emotional response.
 */
const EMOTIONAL_TARGET: Record<ImageVariant, string> = {
  takk:
    "Should make the viewer feel genuinely appreciated — a soft smile, a quiet 'oh, that's sweet' moment. Warm and heart-opening.",
  romantic:
    "Should make the viewer feel loved and seen. A warm flutter in the chest — romantic but never saccharine. The visual equivalent of reading 'I'm lucky it's you'.",
  oppmuntring:
    "Should feel like a gentle hug at a hard moment. Hope without pressure. The viewer should exhale and feel less alone.",
  humor:
    "Should make the viewer laugh out loud the first time they see it. Adorably silly, charmingly clumsy. They should want to screenshot and share it.",
  bursdagshilsen:
    "Should feel like walking into a surprise party — instant smile, little burst of joy. Playful, festive, a little magical.",
  savner:
    "Should feel like a warm memory surfacing. Gentle longing, not sadness. The viewer should smile softly and think of someone specific.",
  beklager:
    "Should communicate sincere accountability and softness. The viewer should feel seen, respected, and open to repair.",
  kondolanse:
    "Should feel calm, respectful, and comforting in grief. The viewer should feel held, not overwhelmed.",
  lykketil:
    "Should spark grounded confidence and momentum. The viewer should feel encouraged and ready for the moment.",
  gratulerer:
    "Should deliver instant celebration energy. The viewer should smile immediately and feel proud and seen.",
  godbedring:
    "Should feel soothing and caring, like a warm blanket and tea. The viewer should feel safe to rest.",
};

function buildPrompt(input: GenerateImageInput): string {
  const styleGuide = STYLE_SYSTEM[input.style][input.variant];
  const emotionalTarget = EMOTIONAL_TARGET[input.variant];

  // Velg første stikkord som "concrete detail" — gjør bildet personlig uten å
  // presse inn tre tilfeldige objekter som konkurrerer om oppmerksomheten.
  const [primary, ...rest] = input.keywords;
  const detailClause = primary
    ? `Integrate ONE tiny visible detail inspired by: "${primary}" — as a small object in the scene (a mug, a hat, a book, a flower, etc.), not as text.`
    : "";
  const atmosphereClause =
    rest.length > 0 ? `Additional mood cues (subtle background atmosphere only): ${rest.join(", ")}.` : "";

  const intentClause = input.intent?.trim()
    ? `EMOTIONAL ANCHOR (from sender — match this feeling in the scene, without text): ${input.intent.trim()}`
    : "";

  return [
    styleGuide,
    "",
    `EMOTIONAL TARGET: ${emotionalTarget}`,
    "",
    intentClause,
    "",
    detailClause,
    atmosphereClause,
    "",
    "CHARACTER GUIDANCE: Small animal or anthropomorphic characters (bears, cats, dogs, mice, birds, bees) are welcome where the style calls for them — draw them adorable, expressive, and slightly clumsy. Never scary, never sad-looking. Rosy cheeks, soft shapes, gentle eyes. Never real human faces.",
    "",
    "COMPOSITION: Square 1:1 aspect ratio. Clear focal point. Generous but not empty negative space. Painterly / storybook / editorial illustration feel — NOT photorealistic, NOT 3D render, NOT stock photography.",
    "",
    "STRICT RULES — absolutely no text, no words, no letters, no numbers, no typography, no captions, no signatures, no labels, no logos anywhere in the image. No real human faces or photoreal portraits. No brand references.",
    "",
    "The final image should feel like it belongs in a beautifully designed children's picture book that adults also love — warm, detailed, emotionally alive.",
  ].filter(Boolean).join("\n");
}

function buildAltTextPrompt(input: GenerateImageInput): string {
  return `Write a single sentence (max 15 words) describing this illustration for a screen reader. Context: a ${input.variant} greeting card for ${input.relation}. Norwegian bokmål. Start with the visual content, not "This image shows".`;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ImageGenerationTimeoutError(ms)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

async function attemptGenerate(input: GenerateImageInput): Promise<GenerateImageResult> {
  const client = await getGenaiClient();

  const prompt = input.promptOverride?.trim() || buildPrompt(input);
  const t0 = Date.now();

  // Ikke sett safetySettings med HARM_CATEGORY_IMAGE_* — Generative Language API
  // v1beta avviser disse (400 INVALID_ARGUMENT) og bildegenerering feiler alltid.
  // Standard innstillinger fra API brukes.
  const response = await client.models.generateContent({
    model: MODEL,
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      responseModalities: ["IMAGE", "TEXT"],
    },
  });

  const latencyMs = Date.now() - t0;

  // Check for refusal
  const candidate = response.candidates?.[0];
  if (!candidate) throw new ImageGenerationRefusedError("no candidates returned");
  if (candidate.finishReason === "SAFETY") {
    throw new ImageGenerationRefusedError("safety filter triggered");
  }

  // Extract image bytes from response
  let imageB64: string | undefined;

  for (const part of candidate.content?.parts ?? []) {
    if (part.inlineData?.mimeType?.startsWith("image/")) {
      imageB64 = part.inlineData.data;
      break;
    }
  }

  if (!imageB64) throw new ImageGenerationRefusedError("no image part in response");

  const rawBytes = Buffer.from(imageB64, "base64");

  // Convert to WebP hero (1280×1280) + compress
  const sharp = await getSharp();
  const webpBytes = await sharp(rawBytes)
    .resize(1280, 1280, { fit: "cover", position: "centre" })
    .webp({ quality: 82, effort: 4 })
    .toBuffer();

  // Generate alt text with a follow-up text-only call
  let altText = `Illustrasjon til ${input.variant}-hilsen`;
  try {
    const altResponse = await client.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [
        {
          role: "user",
          parts: [
            { text: buildAltTextPrompt(input) },
          ],
        },
      ],
    });
    const altRaw = altResponse.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (altRaw) altText = altRaw;
  } catch {
    // alt text failure is non-fatal
  }

  return {
    bytes: webpBytes,
    contentType: "image/webp",
    altText,
    prompt,
    modelUsed: MODEL,
    latencyMs,
  };
}

/**
 * Generates a card illustration using Gemini 3.1 Flash Image (nano banana 2).
 * Retries up to MAX_RETRIES times, then throws.
 * Respects a hard 18 s timeout over the entire operation.
 */
export async function generateCardImage(input: GenerateImageInput): Promise<GenerateImageResult> {
  const generateWithRetry = async (): Promise<GenerateImageResult> => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        return await attemptGenerate(input);
      } catch (err) {
        // Don't retry refusals — they won't succeed on retry
        if (err instanceof ImageGenerationRefusedError) throw err;
        lastError = err;
        if (attempt < MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt] ?? 1200));
        }
      }
    }
    throw lastError;
  };

  return withTimeout(generateWithRetry(), TIMEOUT_MS);
}
