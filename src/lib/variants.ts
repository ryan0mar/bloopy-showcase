import type { Variant } from "./api";

export type VariantInfo = {
  id: Variant;
  title: string;
  subtitle: string;
  emoji: string;
  accent: string;
};

export const VARIANTS: VariantInfo[] = [
  {
    id: "takk",
    title: "Takk for at du er du",
    subtitle: "Til familie eller en venn som fortjener å bli sett",
    emoji: "💌",
    accent: "from-amber-200 to-rose-200",
  },
  {
    id: "romantic",
    title: "Digital Rose",
    subtitle: "Til kjæresten — varm og personlig",
    emoji: "🌹",
    accent: "from-rose-300 to-red-200",
  },
  {
    id: "oppmuntring",
    title: "Dagens oppmuntring",
    subtitle: "Til noen som går gjennom en tøff tid",
    emoji: "🌱",
    accent: "from-emerald-200 to-sky-200",
  },
];
