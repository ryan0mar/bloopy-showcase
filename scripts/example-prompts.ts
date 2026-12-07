/**
 * Deterministic prompts for curated example images shown on the landing page.
 * Run `npm run images:examples` to regenerate.
 * Commit the resulting src/assets/examples/*.webp — zero runtime cost.
 */
export type ExampleImageSpec = {
  filename: string;
  variant:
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
  style: "warm" | "modern" | "festive";
  description: string;
};

export const EXAMPLE_IMAGE_SPECS: ExampleImageSpec[] = [
  // takk — warm
  {
    filename: "takk-warm.webp",
    variant: "takk",
    style: "warm",
    description:
      "Warm gouache painting. Kitchen table with a glass jar of wildflowers, a handwritten letter, a steaming mug, and fresh herbs in soft morning light. Terracotta, cream, sage green palette. Loose brushstrokes. No text, no words, no typography.",
  },
  // takk — festive
  {
    filename: "takk-festive.webp",
    variant: "takk",
    style: "festive",
    description:
      "Festive folk-art illustration. Colourful flowers and ribbons in a celebratory wreath, bright fuchsia, warm yellow, coral. Hand-drawn look. No text, no words, no typography.",
  },
  // romantic — modern
  {
    filename: "romantic-modern.webp",
    variant: "romantic",
    style: "modern",
    description:
      "Modern minimalist illustration. Two coffee cups on a windowsill, golden hour glow through linen curtains, city lights beyond. Deep indigo, lavender, warm white. Clean lines. No text, no words, no typography.",
  },
  // romantic — warm
  {
    filename: "romantic-warm.webp",
    variant: "romantic",
    style: "warm",
    description:
      "Warm gouache painting. Two mismatched mugs side by side on a wooden table, rose petals, soft candlelight glow. Blush, amber, ivory. Painterly and intimate. No text, no words, no typography.",
  },
  // oppmuntring — warm
  {
    filename: "oppmuntring-warm.webp",
    variant: "oppmuntring",
    style: "warm",
    description:
      "Warm gouache painting. Sun breaking through heavy clouds over rolling Norwegian hills, a single yellow wildflower in the foreground. Ochre, sage, soft blue sky. Hopeful morning light. No text, no words, no typography.",
  },
  // oppmuntring — modern
  {
    filename: "oppmuntring-modern.webp",
    variant: "oppmuntring",
    style: "modern",
    description:
      "Clean modern illustration. Abstract mountain peak at dawn, geometric shapes, gradient sky from deep indigo to pale gold. Minimal and strong. No text, no words, no typography.",
  },
  // festive shared
  {
    filename: "festive.webp",
    variant: "takk",
    style: "festive",
    description:
      "Festive folk-art illustration. Sunrise over calm sea with confetti dots and simple folk flowers. Fuchsia, coral, pale yellow. Celebratory. No text, no words, no typography.",
  },
];
