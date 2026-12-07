import { logWarn } from "./logger.js";

/** Kanonisk + vanlig alias fra Google AI Studio — uten å importere @google/genai. */
export const GEMINI_KEY = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY || "";

if (!GEMINI_KEY) {
  logWarn("gemini_key_missing", {
    hint: "Sett GOOGLE_API_KEY (eller GEMINI_API_KEY) for AI-bildegenerering. Preview-bilder vil fallbacke.",
  });
} else if (!process.env.GOOGLE_API_KEY && process.env.GEMINI_API_KEY) {
  logWarn("gemini_key_alias_in_use", {
    hint: "Bruker GEMINI_API_KEY som alias. Anbefaler å sette GOOGLE_API_KEY direkte.",
  });
}

export const isGeminiConfigured = Boolean(GEMINI_KEY);
