import IPhoneMockup from "./IPhoneMockup";
import SmsMessageThread from "./SmsMessageThread";

const RECIPIENT_NAME = "Mamma";
const REDEEM_CODE = "MAMMA-K9X";
const SMS_TEXT = `${RECIPIENT_NAME}, noen har bloopet deg 💌

Noen tenkte på deg i dag.
Se hvem det er:

Åpne ekortet på bloopy.no
Kode: ${REDEEM_CODE}

Personen støttet samtidig en veldedig sak ❤️

Bloopy 🐻
🌷 Tuli Technologies AS · Org.nr 937 343 922`;

const TRUST_POINTS: Array<{ icon: string; title: string; body: string }> = [
  {
    icon: "🔒",
    title: "Ingen mistenkelige lenker",
    body: "Bare en helt vanlig adresse — bloopy.no — som mottakeren skriver inn selv.",
  },
  {
    icon: "🔑",
    title: "Personlig kode",
    body: `Hver Bloopy har sin egen kode (${REDEEM_CODE}). Kun mottaker kan åpne ekortet.`,
  },
  {
    icon: "❤️",
    title: "Støtter veldedighet",
    body: "Mottakeren ser med en gang at en del av prisen går til en god sak.",
  },
  {
    icon: "📩",
    title: "Én vei",
    body: "Bloopy er en avsender. Mottakeren slipper å lure på hvem som svarer hva.",
  },
];

export default function RecipientShowcase() {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 sm:px-5 py-14 sm:py-20 content-visibility-auto">
      <header className="mx-auto max-w-2xl text-center mb-10 sm:mb-14">
        <p className="text-[0.65rem] sm:text-xs font-semibold uppercase tracking-[0.2em] text-blush-600/85 mb-3">
          På den andres telefon
        </p>
        <h2 className="font-display text-[2.1rem] sm:text-[2.6rem] lg:text-[3rem] font-normal leading-[1.04] text-ink-900 tracking-[-0.03em]">
          Slik ser meldingen ut{" "}
          <span
            className="italic text-blush-600 font-medium"
            style={{ fontVariationSettings: "'opsz' 144 'wght' 600" }}
          >
            hos {RECIPIENT_NAME.toLowerCase()}.
          </span>
        </h2>
        <p className="mt-3 text-sm sm:text-base text-ink-600 leading-relaxed">
          Trygg SMS — ingen skjulte lenker, ingen overraskelser. Bare en kode.
        </p>
      </header>

      <div className="grid gap-12 lg:grid-cols-[auto_1fr] lg:gap-16 items-center justify-items-center lg:justify-items-start">
        <div className="relative">
          <span
            aria-hidden
            className="pointer-events-none absolute -inset-10 -z-10 rounded-full bg-blush-300/25 blur-3xl"
          />
          <IPhoneMockup className="w-[260px] sm:w-[280px]">
            <SmsMessageThread smsText={SMS_TEXT} senderLabel="Bloopy" />
          </IPhoneMockup>
          <span
            aria-hidden
            className="absolute -top-2 -right-2 sm:-right-4 grid h-12 w-12 place-items-center rounded-full bg-white shadow-lg ring-1 ring-ink-900/10 rotate-[6deg] text-xl"
          >
            💌
          </span>
        </div>

        <div className="w-full max-w-xl">
          <p className="text-[0.7rem] sm:text-xs font-semibold uppercase tracking-[0.18em] text-ink-500 mb-3">
            Hvorfor det føles trygt
          </p>
          <h3 className="font-display text-[1.6rem] sm:text-[1.9rem] font-normal text-ink-900 tracking-[-0.025em] leading-tight mb-6">
            En SMS man{" "}
            <span className="italic text-ink-700 font-medium">tør å åpne.</span>
          </h3>

          <ul className="grid gap-3 sm:gap-3.5">
            {TRUST_POINTS.map((p) => (
              <li
                key={p.title}
                className="flex items-start gap-3 rounded-2xl bg-cream-50/70 backdrop-blur ring-1 ring-blush-200/40 px-4 py-3"
              >
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-base shadow-sm ring-1 ring-ink-900/5">
                  {p.icon}
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink-900 leading-tight">{p.title}</p>
                  <p className="mt-0.5 text-[0.78rem] text-ink-500 leading-snug">{p.body}</p>
                </div>
              </li>
            ))}
          </ul>

          <p className="mt-5 text-[0.78rem] text-ink-500 leading-relaxed italic">
            Mottakeren skriver koden inn på bloopy.no for å åpne ekortet.
            Det er det eneste steget — og ekortet ligger der så lenge de vil ha den.
          </p>
        </div>
      </div>
    </section>
  );
}
