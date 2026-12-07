import { useEffect, useState } from "react";
import { fetchCharityStats, fetchStats, type CharityStats, type Stats } from "../lib/api";

const DEFAULT_INTERVAL_MS = 30_000;

/**
 * Henter aktivitet + Røde Kors-beløp fra API med jevne mellomrom (landing, transparens-lignende flater).
 */
export function usePublicStatsPoll(intervalMs = DEFAULT_INTERVAL_MS): {
  charity: CharityStats | null;
  activity: Stats | null;
} {
  const [charity, setCharity] = useState<CharityStats | null>(null);
  const [activity, setActivity] = useState<Stats | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const [c, s] = await Promise.all([fetchCharityStats(), fetchStats()]);
      if (!cancelled) {
        setCharity(c);
        setActivity(s);
      }
    }

    load();
    const id = window.setInterval(load, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [intervalMs]);

  return { charity, activity };
}
