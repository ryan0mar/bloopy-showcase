import { useEffect, useState } from "react";
import { Link } from "react-router";
import { fetchCharityStats, type CharityStats } from "../lib/api";
import { track } from "../lib/analytics";

function formatKr(ore: number): string {
  return (ore / 100).toLocaleString("nb-NO", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

export default function Transparens() {
  const [stats, setStats] = useState<CharityStats | null>(null);

  useEffect(() => {
    track("transparency_viewed");
    fetchCharityStats().then(setStats);
  }, []);

  const pledged = stats?.total_pledged_ore ?? 0;
  const transferred = stats?.total_transferred_ore ?? 0;
  const count = stats?.bloopy_count ?? 0;
  const signed = stats?.agreement_signed ?? false;
  const byOrg = stats?.by_org ?? [];

  return (
    <div className="mx-auto w-full max-w-2xl px-5 pt-16 pb-24">
      <Link to="/" className="text-sm text-blush-700 font-medium hover:underline">
        ← Tilbake til Bloopy
      </Link>
      <h1 className="mt-6 font-display text-3xl sm:text-4xl font-normal text-ink-900 tracking-tight">
        Transparens
      </h1>
      <p className="mt-3 text-ink-700 leading-relaxed">
        10 % av hver Bloopy går til veldedighet. Du velger organisasjon ved betaling. Her ser du
        hva som er avsatt og fordelt så langt.
      </p>

      <div className="mt-8 rounded-3xl border border-ink-500/10 bg-white/70 backdrop-blur px-6 py-6 grid gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">Totalt avsatt</p>
          <p className="mt-1 text-3xl font-semibold text-ink-900">{formatKr(pledged)} kr</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">Rapportert overført</p>
          <p className="mt-1 text-xl font-semibold text-ink-800">{formatKr(transferred)} kr</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">Bloopy-er levert</p>
          <p className="mt-1 text-xl font-semibold text-ink-800">{count.toLocaleString("nb-NO")}</p>
        </div>
      </div>

      {byOrg.length > 0 && (
        <div className="mt-10">
          <h2 className="font-display text-xl sm:text-2xl font-normal text-ink-900 tracking-tight">
            Fordelt per organisasjon
          </h2>
          <p className="mt-2 text-sm text-ink-600 leading-relaxed">
            Senderen velger organisasjon ved betaling. Slik er beløpet fordelt:
          </p>
          <ul className="mt-4 grid gap-3">
            {byOrg.map((org) => (
              <li
                key={org.slug}
                className="flex items-center gap-4 rounded-2xl border border-ink-500/10 bg-white/70 backdrop-blur px-5 py-4"
              >
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-xl">
                  {org.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-base font-medium text-ink-900 tracking-tight">
                    {org.name}
                  </p>
                  <p className="mt-0.5 text-sm text-ink-600">
                    {formatKr(org.pledged_ore)} kr avsatt · {org.count.toLocaleString("nb-NO")} Bloopy-er
                  </p>
                  {org.transferred_ore > 0 && (
                    <p className="mt-0.5 text-xs text-ink-500">
                      {formatKr(org.transferred_ore)} kr overført
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-10 text-sm text-ink-600 leading-relaxed space-y-4">
        {signed ? (
          <p>
            Vi har formelle partnerskapsavtaler med organisasjonene. Beløp overføres etter avtalt
            frekvens og rapporteres her.
          </p>
        ) : (
          <p>
            Tuli Technologies AS setter av beløpet per sending på dedikert måte i regnskapet. Når
            formelle avtaler med organisasjonene er på plass, overføres midlene og vi oppdaterer
            «rapportert overført» her.
          </p>
        )}
        <p className="text-xs text-ink-500">
          Tuli Technologies AS · Org.nr 937 343 922 ·{" "}
          <a href="mailto:hei@tuli.no" className="underline hover:text-ink-700">
            hei@tuli.no
          </a>
        </p>
      </div>
    </div>
  );
}
