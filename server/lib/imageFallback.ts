/**
 * Fallback-bildegalleri. Brukes når Gemini ikke er konfigurert, blokkerer bildet,
 * timeout'er, eller når daglig budsjett er brukt opp. Målet er at preview aldri
 * viser en tom placeholder — alle hilsener skal sendes med et faktisk bilde.
 *
 * Filene er kopiert fra src/assets/examples/ til public/cards/fallback/ slik at
 * de kan serveres som statiske assets via /cards/fallback/<navn>.webp.
 *
 * Siden vi kun har 7 håndkuraterte bilder og 18 variant×style-kombinasjoner,
 * mapper vi nærmeste estetiske match. Over tid erstattes disse med ferske
 * Gemini-genererte per-kombo-bilder.
 */
import type { ImageStyle, ImageVariant } from "./gemini.js";

const FALLBACK_BASE = "/cards/fallback";

type FallbackMap = Record<ImageVariant, Record<ImageStyle, { path: string; alt: string }>>;

export const FALLBACK_IMAGES: FallbackMap = {
  takk: {
    warm: {
      path: `${FALLBACK_BASE}/takk-warm.webp`,
      alt: "Varm illustrasjon med håndskrevet takk-kort og blomster i morgenlys",
    },
    modern: {
      path: `${FALLBACK_BASE}/takk-festive.webp`,
      alt: "Ren illustrasjon med et takk-kort omgitt av blomster og sløyfer",
    },
    festive: {
      path: `${FALLBACK_BASE}/takk-festive.webp`,
      alt: "Fargesprakende folk-art-illustrasjon av et takk-kort med blomster og stjerner",
    },
  },
  romantic: {
    warm: {
      path: `${FALLBACK_BASE}/romantic-warm.webp`,
      alt: "Varm illustrasjon med to kaffekopper i morgenlys og små hjerter i dampen",
    },
    modern: {
      path: `${FALLBACK_BASE}/romantic-modern.webp`,
      alt: "Moderne illustrasjon med to figurer som lener seg mot hverandre",
    },
    festive: {
      path: `${FALLBACK_BASE}/romantic-warm.webp`,
      alt: "Festlig illustrasjon med rosenblader, hjerter og gyldne sparks",
    },
  },
  oppmuntring: {
    warm: {
      path: `${FALLBACK_BASE}/oppmuntring-warm.webp`,
      alt: "Varm illustrasjon med sollys gjennom skyene og en villblomst i forgrunnen",
    },
    modern: {
      path: `${FALLBACK_BASE}/oppmuntring-modern.webp`,
      alt: "Moderne illustrasjon av en fjelltopp ved daggry med en fugl som glir over",
    },
    festive: {
      path: `${FALLBACK_BASE}/festive.webp`,
      alt: "Festlig illustrasjon med en smilende sol og villblomster som jubler",
    },
  },
  humor: {
    warm: {
      path: `${FALLBACK_BASE}/festive.webp`,
      alt: "Søt tegneserie-illustrasjon med små karakterer og mye charme",
    },
    modern: {
      path: `${FALLBACK_BASE}/festive.webp`,
      alt: "Moderne humoristisk illustrasjon med en liten karakter og lett komikk",
    },
    festive: {
      path: `${FALLBACK_BASE}/festive.webp`,
      alt: "Fargesprakende folk-art-illustrasjon med dansende karakterer og konfetti",
    },
  },
  bursdagshilsen: {
    warm: {
      path: `${FALLBACK_BASE}/takk-warm.webp`,
      alt: "Varm illustrasjon med bursdagskake, lys og blomstergirlander",
    },
    modern: {
      path: `${FALLBACK_BASE}/romantic-modern.webp`,
      alt: "Moderne bursdagsillustrasjon med ballonger og geometrisk konfetti",
    },
    festive: {
      path: `${FALLBACK_BASE}/festive.webp`,
      alt: "Festlig bursdagsillustrasjon med kake, ballonger og en liten feststjerne",
    },
  },
  savner: {
    warm: {
      path: `${FALLBACK_BASE}/romantic-warm.webp`,
      alt: "Varm illustrasjon med et lyst vindu sett fra hagen i skumringen",
    },
    modern: {
      path: `${FALLBACK_BASE}/romantic-modern.webp`,
      alt: "Moderne illustrasjon av et togvindu om natten med dempet byslør",
    },
    festive: {
      path: `${FALLBACK_BASE}/festive.webp`,
      alt: "Festlig illustrasjon med papirbrev som flyter på en varm vind",
    },
  },
  beklager: {
    warm: {
      path: `${FALLBACK_BASE}/takk-warm.webp`,
      alt: "Varm illustrasjon med et håndskrevet kort og rolig stemning for en oppriktig beklagelse",
    },
    modern: {
      path: `${FALLBACK_BASE}/romantic-modern.webp`,
      alt: "Moderne, dempet illustrasjon som uttrykker ansvar og forsøk på å reparere",
    },
    festive: {
      path: `${FALLBACK_BASE}/takk-festive.webp`,
      alt: "Fargerik, men mild illustrasjon med forsonende uttrykk",
    },
  },
  kondolanse: {
    warm: {
      path: `${FALLBACK_BASE}/romantic-warm.webp`,
      alt: "Dempet varm illustrasjon med stille og trøstende uttrykk",
    },
    modern: {
      path: `${FALLBACK_BASE}/romantic-modern.webp`,
      alt: "Moderne, rolig illustrasjon med respektfull og varsom stemning",
    },
    festive: {
      path: `${FALLBACK_BASE}/oppmuntring-warm.webp`,
      alt: "Myk illustrasjon med varme toner og varsom trøst",
    },
  },
  lykketil: {
    warm: {
      path: `${FALLBACK_BASE}/oppmuntring-warm.webp`,
      alt: "Varm illustrasjon med lysning i skyene og oppmuntrende stemning",
    },
    modern: {
      path: `${FALLBACK_BASE}/oppmuntring-modern.webp`,
      alt: "Moderne illustrasjon som uttrykker fremdrift, fokus og tro på mestring",
    },
    festive: {
      path: `${FALLBACK_BASE}/festive.webp`,
      alt: "Festlig illustrasjon med energisk, heiarop-lignende uttrykk",
    },
  },
  gratulerer: {
    warm: {
      path: `${FALLBACK_BASE}/takk-festive.webp`,
      alt: "Varm feiringsillustrasjon med glade farger og gratulasjonsstemning",
    },
    modern: {
      path: `${FALLBACK_BASE}/romantic-modern.webp`,
      alt: "Moderne feiringsillustrasjon med rene former og tydelig milepælfølelse",
    },
    festive: {
      path: `${FALLBACK_BASE}/festive.webp`,
      alt: "Fargesprakende feiringsillustrasjon med konfetti og jubel",
    },
  },
  godbedring: {
    warm: {
      path: `${FALLBACK_BASE}/oppmuntring-warm.webp`,
      alt: "Varm, beroligende illustrasjon med mykt lys og omsorgsfull stemning",
    },
    modern: {
      path: `${FALLBACK_BASE}/oppmuntring-modern.webp`,
      alt: "Ren, moderne illustrasjon med rolig og støttende uttrykk",
    },
    festive: {
      path: `${FALLBACK_BASE}/takk-warm.webp`,
      alt: "Lys og vennlig illustrasjon som gir en mild god bedring-følelse",
    },
  },
};

export function fallbackImageFor(
  variant: ImageVariant,
  style: ImageStyle,
): { path: string; alt: string } {
  return FALLBACK_IMAGES[variant][style];
}
