import { Link } from "react-router";
import { usePublicStatsPoll } from "../hooks/usePublicStatsPoll";
import { track } from "../lib/analytics";

function formatKrFromOre(ore: number): string {
  return (ore / 100).toLocaleString("nb-NO", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

const ORGS = [
  { emoji: "🔴", name: "Røde Kors", blurb: "Akutthjelp, redning og støtte mot ensomhet." },
  { emoji: "🏥", name: "Leger uten grenser", blurb: "Medisinsk nødhjelp i krig og katastrofer." },
  { emoji: "🧠", name: "Mental Helse", blurb: "Hjelpetelefon og støtte for psykisk helse." },
  { emoji: "🎗️", name: "Kreftforeningen", blurb: "Forskning, støtte og informasjon om kreft." },
];

export default function RedKorsSection() {
  const { charity } = usePublicStatsPoll();

  const totalPledgedOre = charity?.total_pledged_ore ?? 0;
  const totalTransferredOre = charity?.total_transferred_ore ?? 0;
  const agreementSigned = charity?.agreement_signed ?? false;
  const pledged7dOre = charity?.pledged_7d_ore ?? 0;
  const count7d = charity?.bloopy_count_7d ?? 0;
  const totalKrLine = `${formatKrFromOre(totalPledgedOre)} kr`;
  const weekLine = `${formatKrFromOre(pledged7dOre)} kr · ${count7d.toLocaleString("nb-NO")} ekort siste 7 dager`;
  const transferredKrLine =
    totalTransferredOre > 0
      ? `${formatKrFromOre(totalTransferredOre)} kr er overført`
      : agreementSigned
        ? "Overføring følger avtalt plan — ingen er bokført ennå."
        : "Beløpet avsettes og overføres når partnerskapsavtaler er signert.";

  function handleTransparency() {
    track("rodekors_link_clicked", { source: "section" });
  }

  return (
    <section className="relative mx-auto w-full max-w-6xl px-4 sm:px-5 py-16 sm:py-24 content-visibility-auto">
      <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#fff5f1] via-[#fff8f3] to-[#ffe8e0] ring-1 ring-blush-200/50 px-6 sm:px-12 py-12 sm:py-16">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-blush-300/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-amber-200/25 blur-3xl" />

        <div className="relative grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14 items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/85 ring-1 ring-rose-200 px-3 py-1 text-[0.7rem] font-semibold text-rose-700 shadow-sm mb-5">
              ❤️ Hver Bloopy støtter en god sak
            </div>
            <h2 className="font-display text-[2.1rem] sm:text-[2.6rem] lg:text-[3rem] font-normal leading-[1.04] text-ink-900 tracking-[-0.03em]">
              Du sender et ekort.{" "}
              <span
                className="italic text-rose-600 font-medium"
                style={{ fontVariationSettings: "'opsz' 144 'wght' 600" }}
              >
                Du velger hvem som får støtte.
              </span>
            </h2>
            <p className="mt-4 text-base sm:text-[1.05rem] text-ink-700 leading-relaxed max-w-prose">
              10 % av hver Bloopy — 3 kr — går automatisk til veldedighet. Du velger organisasjon
              når du betaler, og kan legge til ekstra hvis du vil.
            </p>

            <div className="mt-6 grid gap-2.5 max-w-md">
              <div className="flex items-center justify-between rounded-2xl bg-white/90 backdrop-blur ring-1 ring-rose-100 px-4 py-3 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-rose-50 text-lg">❤️</span>
                  <div>
                    <p className="text-[0.7rem] font-semibold uppercase tracking-wider text-ink-500">
                      Avsatt til veldedighet
                    </p>
                    <p className="font-display text-xl font-medium text-ink-900 leading-none">
                      {totalKrLine}{" "}
                      <span className="text-sm text-ink-500 font-normal">totalt avsatt</span>
                    </p>
                    <p className="mt-1 text-[0.72rem] text-ink-500 leading-snug">{weekLine}</p>
                    <p className="mt-1.5 text-[0.7rem] text-ink-600 leading-snug border-t border-rose-100/80 pt-1.5">
                      {transferredKrLine}
                    </p>
                  </div>
                </div>
                <Link
                  to="/transparens"
                  onClick={handleTransparency}
                  className="rounded-full bg-ink-900 px-3.5 py-1.5 text-xs font-semibold text-cream-50 hover:bg-blush-600 transition shadow-sm"
                >
                  Se ledger →
                </Link>
              </div>

              <p className="text-[0.78rem] text-ink-500 leading-snug">
                Vi har ikke formelle partnerskapsavtaler ennå — men hver krone er øremerket,
                føres i transparens-ledger og overføres når avtalene er på plass.
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-500 mb-3">Du velger mellom</p>
            <ul className="grid gap-3">
              {ORGS.map((org) => (
                <li
                  key={org.name}
                  className="flex items-start gap-4 rounded-2xl bg-white/85 backdrop-blur ring-1 ring-rose-100/80 px-4 py-4 shadow-[0_2px_10px_-4px_rgba(40,10,0,0.05)]"
                >
                  <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-rose-50 text-2xl">
                    {org.emoji}
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-base font-medium text-ink-900 tracking-tight">
                      {org.name}
                    </p>
                    <p className="mt-0.5 text-sm text-ink-700 leading-snug">
                      {org.blurb}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[0.75rem] text-ink-500/90 italic text-center sm:text-left">
              Vil du gi mer? Legg til valgfri ekstra donasjon ved betaling.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
