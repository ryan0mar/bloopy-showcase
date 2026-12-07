/**
 * One-shot script: generates curated example images for the landing page.
 * Usage: npm run images:examples
 *
 * Requires GOOGLE_API_KEY in .env
 * Output: src/assets/examples/*.webp
 */
import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { EXAMPLE_IMAGE_SPECS } from "./example-prompts.js";

const OUT_DIR = path.join(process.cwd(), "src", "assets", "examples");
const MODEL = "gemini-3.1-flash-image-preview";

async function generateOne(spec: (typeof EXAMPLE_IMAGE_SPECS)[number], client: GoogleGenAI) {
  const outPath = path.join(OUT_DIR, spec.filename);

  try {
    await fs.access(outPath);
    console.log(`⏭  skip (exists): ${spec.filename}`);
    return;
  } catch {
    // does not exist — generate
  }

  console.log(`🎨 Generating ${spec.filename}…`);
  const t0 = Date.now();

  const response = await client.models.generateContent({
    model: MODEL,
    contents: [{ role: "user", parts: [{ text: spec.description }] }],
    config: { responseModalities: ["IMAGE"] },
  });

  const candidate = response.candidates?.[0];
  const part = candidate?.content?.parts?.find((p) => p.inlineData?.mimeType?.startsWith("image/"));
  if (!part?.inlineData?.data) {
    console.error(`❌ No image in response for ${spec.filename}`);
    return;
  }

  const rawBytes = Buffer.from(part.inlineData.data, "base64");

  const webpBytes = await sharp(rawBytes)
    .resize(1280, 1280, { fit: "cover", position: "centre" })
    .webp({ quality: 84, effort: 4 })
    .toBuffer();

  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.writeFile(outPath, webpBytes);
  console.log(`✅ ${spec.filename} (${Math.round(webpBytes.length / 1024)} KB, ${Date.now() - t0}ms)`);
}

async function main() {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    console.error("❌ GOOGLE_API_KEY not set in .env");
    process.exit(1);
  }

  const client = new GoogleGenAI({ apiKey });
  await fs.mkdir(OUT_DIR, { recursive: true });

  for (const spec of EXAMPLE_IMAGE_SPECS) {
    await generateOne(spec, client);
    // polite rate limiting between calls
    await new Promise((r) => setTimeout(r, 800));
  }

  console.log("\n✨ Done! Commit the files in src/assets/examples/");
}

main().catch((e) => { console.error(e); process.exit(1); });
