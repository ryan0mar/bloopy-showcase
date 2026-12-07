import { useState } from "react";

const ITEMS = [
  {
    q: "Er ekortet skrevet av AI eller av meg?",
    a: "Begge deler — det er poenget. Du skriver stikkordene og bestemmer tonen. AI setter de riktige ordene rundt det du føler. Resultatet leser som noe du faktisk ville ha sagt, bare litt bedre formulert.",
  },
  {
    q: "Hva om ekortet ikke treffer?",
    a: "Ingen stress — prøv på nytt, gratis. Du kan generere så mange ekort du vil. Du betaler ingenting før du er fornøyd og trykker «Send».",
  },
  {
    q: "Hva mottar mottakeren?",
    a: "En SMS med en personlig lenke. Når de åpner lenken ser de en animert konvolutt, et ekort med håndskrift-tittel og typewriter-tekst, og et unikt AI-illustrert bilde — laget akkurat for dem og anledningen.",
  },
  {
    q: "Hvor raskt leveres den?",
    a: "Innen 30 sekunder etter at du har bekreftet med Vipps. SMS-en kan mottas midt på natten — mottakeren åpner det når de er klar.",
  },
  {
    q: "Er det abonnement eller noe skjult?",
    a: "Nei. Engangsbetaling på 39 kr per hilsen. Ingen konto, ingen abonnement, ingen forpliktelse.",
  },
  {
    q: "Hvem kan jeg sende til?",
    a: "Alle med norsk mobilnummer — mamma, kjæresten, broren, kollegaen. Mottakeren trenger ikke en app eller konto for å åpne kortet.",
  },
];

export default function FAQ() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <section className="mx-auto w-full max-w-lg px-5 py-8">
      <h2 className="font-display text-2xl sm:text-3xl font-normal text-ink-900 tracking-[-0.025em] text-center mb-2">
        Lurer du på noe?
      </h2>
      <p className="text-center text-sm text-ink-500 mb-8">
        De vanligste spørsmålene — svart ærlig.
      </p>

      <div className="divide-y divide-ink-500/10 rounded-2xl border border-ink-500/10 bg-white/70 backdrop-blur overflow-hidden shadow-sm">
        {ITEMS.map((item, i) => {
          const isOpen = open === i;
          return (
            <div key={i}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-ink-500/5"
                onClick={() => setOpen(isOpen ? null : i)}
                aria-expanded={isOpen}
              >
                <span className="text-[0.95rem] font-medium text-ink-900 leading-snug">
                  {item.q}
                </span>
                <span
                  aria-hidden
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-ink-500/20 text-ink-500 text-sm font-bold transition-transform duration-200 ${
                    isOpen ? "rotate-45 bg-blush-50 border-blush-400/40 text-blush-600" : "bg-white"
                  }`}
                >
                  +
                </span>
              </button>

              {/* Animated expand */}
              <div
                className={`overflow-hidden transition-all duration-200 ease-in-out ${
                  isOpen ? "max-h-60 opacity-100" : "max-h-0 opacity-0"
                }`}
              >
                <p className="px-5 pb-5 text-sm text-ink-600 leading-relaxed">
                  {item.a}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom nudge */}
      <p className="mt-6 text-center text-xs text-ink-500">
        Annet du lurer på?{" "}
        <a href="mailto:hei@tuli.no" className="underline underline-offset-2 hover:text-ink-700 transition">
          Send oss en melding
        </a>
        .
      </p>
    </section>
  );
}
