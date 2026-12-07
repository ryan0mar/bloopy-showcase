export const CHARITY_CONFIG = {
  default_slug: "rode_kors",
  orgs: {
    rode_kors: {
      name: "Røde Kors",
      emoji: "🔴",
      blurb: "Akutthjelp, redning og støtte mot ensomhet i Norge og verden.",
      url: "https://www.rodekors.no/",
      agreement_signed: false,
    },
    leger_uten_grenser: {
      name: "Leger uten grenser",
      emoji: "🏥",
      blurb: "Medisinsk nødhjelp til mennesker i krig og katastrofer.",
      url: "https://legerutengrenser.no/",
      agreement_signed: false,
    },
    mental_helse: {
      name: "Mental Helse",
      emoji: "🧠",
      blurb: "Hjelpetelefon og støtte for psykisk helse i Norge.",
      url: "https://mentalhelse.no/",
      agreement_signed: false,
    },
    kreftforeningen: {
      name: "Kreftforeningen",
      emoji: "🎗️",
      blurb: "Forskning, støtte og informasjon om kreft i Norge.",
      url: "https://kreftforeningen.no/",
      agreement_signed: false,
    },
  },
} as const;

export type CharitySlug = keyof typeof CHARITY_CONFIG.orgs;

export const CHARITY_SLUGS = Object.keys(CHARITY_CONFIG.orgs) as CharitySlug[];

export const BASE_DONATION_PCT = 0.1;

export function isCharitySlug(s: string): s is CharitySlug {
  return s in CHARITY_CONFIG.orgs;
}

export function donationOreFor(amountOre: number): number {
  return Math.round(amountOre * BASE_DONATION_PCT);
}

export function krFromOre(ore: number): number {
  return Math.floor(ore / 100);
}

export function pledgeLinePlain(charityAmountOre: number, slug: string): string {
  const key = isCharitySlug(slug) ? slug : "rode_kors";
  const org = CHARITY_CONFIG.orgs[key];
  const kr = krFromOre(charityAmountOre);
  if (org.agreement_signed) {
    return `${kr} kr fra denne Bloopyen gikk til ${org.name}`;
  }
  return `${kr} kr fra denne Bloopyen settes av til ${org.name}`;
}
