import { useState, useEffect, useCallback } from "react";

type Stats = {
  revenue: { today_ore: number; week_ore: number; month_ore: number; total_ore: number };
  orders: { today: number; week: number; month: number; total: number };
  funnel: { generated: number; payment_started: number; paid: number; delivered: number; failed: number };
  payment_methods: { method: string; count: number; revenue_ore: number }[];
  charity: { charity_org: string; count: number; total_ore: number }[];
  recent: {
    id: string;
    status: string;
    variant: string;
    relation: string;
    amount_ore: number;
    charity_org: string;
    charity_amount_ore: number;
    payment_method: string;
    created_at: string;
    paid_at: string | null;
    delivered_at: string | null;
  }[];
};

function nok(ore: number) {
  return `${(ore / 100).toFixed(2)} kr`;
}

function timeAgo(iso: string | null) {
  if (!iso) return "–";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "akkurat nå";
  if (m < 60) return `${m}m siden`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}t siden`;
  return `${Math.floor(h / 24)}d siden`;
}

const STATUS_COLOR: Record<string, string> = {
  delivered: "text-emerald-600",
  paid: "text-blue-600",
  payment_started: "text-amber-600",
  generated: "text-zinc-400",
  failed: "text-red-500",
};

export default function Admin() {
  const [token, setToken] = useState(() => sessionStorage.getItem("admin_token") ?? "");
  const [input, setInput] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const fetchStats = useCallback(async (t: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/stats", {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (res.status === 401) { setError("Feil token"); setLoading(false); return; }
      if (!res.ok) { setError(`Feil: ${res.status}`); setLoading(false); return; }
      setStats(await res.json());
      setLastRefresh(new Date());
    } catch {
      setError("Kunne ikke hente data");
    }
    setLoading(false);
  }, []);

  function login() {
    sessionStorage.setItem("admin_token", input);
    setToken(input);
    fetchStats(input);
  }

  useEffect(() => {
    if (!token) return;
    fetchStats(token);
    const id = setInterval(() => fetchStats(token), 60_000);
    return () => clearInterval(id);
  }, [token, fetchStats]);

  if (!token || error === "Feil token") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50">
        <div className="bg-white rounded-2xl shadow p-8 w-full max-w-sm flex flex-col gap-4">
          <div className="text-2xl font-bold text-zinc-800">Bloopy Admin</div>
          {error && <div className="text-sm text-red-500">{error}</div>}
          <input
            type="password"
            placeholder="Admin-token"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && login()}
            className="border border-zinc-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-400"
          />
          <button
            onClick={login}
            className="bg-amber-400 hover:bg-amber-500 text-white font-semibold rounded-lg py-2 text-sm transition-colors"
          >
            Logg inn
          </button>
        </div>
      </div>
    );
  }

  if (loading && !stats) {
    return <div className="min-h-screen flex items-center justify-center text-zinc-400">Laster…</div>;
  }

  if (!stats) return null;

  const conversionRate = stats.funnel.generated > 0
    ? ((stats.funnel.delivered / stats.funnel.generated) * 100).toFixed(1)
    : "0";

  return (
    <div className="min-h-screen bg-zinc-50 p-4 md:p-8">
      <div className="max-w-5xl mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-zinc-800">Bloopy Admin</h1>
            {lastRefresh && (
              <div className="text-xs text-zinc-400 mt-0.5">Oppdatert {timeAgo(lastRefresh.toISOString())} · oppdateres hvert minutt</div>
            )}
          </div>
          <button
            onClick={() => fetchStats(token)}
            className="text-xs text-zinc-400 hover:text-zinc-600 border border-zinc-200 rounded-lg px-3 py-1.5"
          >
            {loading ? "Laster…" : "Oppdater"}
          </button>
        </div>

        {/* Inntekt */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "I dag", ore: stats.revenue.today_ore, count: stats.orders.today },
            { label: "Siste 7 dager", ore: stats.revenue.week_ore, count: stats.orders.week },
            { label: "Denne måneden", ore: stats.revenue.month_ore, count: stats.orders.month },
            { label: "Totalt", ore: stats.revenue.total_ore, count: stats.orders.total },
          ].map(({ label, ore, count }) => (
            <div key={label} className="bg-white rounded-xl shadow-sm p-4 flex flex-col gap-1">
              <div className="text-xs text-zinc-400">{label}</div>
              <div className="text-xl font-bold text-zinc-800">{nok(ore)}</div>
              <div className="text-xs text-zinc-500">{count} leverte</div>
            </div>
          ))}
        </div>

        {/* Funnel + betalingsmetode */}
        <div className="grid md:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl shadow-sm p-4">
            <div className="text-sm font-semibold text-zinc-700 mb-3">Konverteringstrakt</div>
            {[
              { key: "generated", label: "Hilsen generert" },
              { key: "payment_started", label: "Betaling startet" },
              { key: "delivered", label: "Levert" },
              { key: "failed", label: "Feilet" },
            ].map(({ key, label }) => {
              const val = stats.funnel[key as keyof typeof stats.funnel];
              const pct = stats.funnel.generated > 0 ? (val / stats.funnel.generated) * 100 : 0;
              return (
                <div key={key} className="flex items-center gap-3 mb-2">
                  <div className="text-xs text-zinc-500 w-36 shrink-0">{label}</div>
                  <div className="flex-1 bg-zinc-100 rounded-full h-2">
                    <div
                      className="h-2 rounded-full bg-amber-400"
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                  <div className="text-xs font-mono text-zinc-700 w-8 text-right">{val}</div>
                </div>
              );
            })}
            <div className="text-xs text-zinc-400 mt-2">Konvertering: {conversionRate}%</div>
          </div>

          <div className="bg-white rounded-xl shadow-sm p-4">
            <div className="text-sm font-semibold text-zinc-700 mb-3">Betalingsmetode</div>
            {stats.payment_methods.length === 0 && (
              <div className="text-sm text-zinc-400">Ingen betalte ordrer ennå</div>
            )}
            {stats.payment_methods.map((m) => (
              <div key={m.method} className="flex justify-between items-center py-2 border-b border-zinc-50 last:border-0">
                <div className="text-sm font-medium text-zinc-700 capitalize">{m.method}</div>
                <div className="text-sm text-zinc-500">{m.count} ordrer · {nok(m.revenue_ore)}</div>
              </div>
            ))}

            <div className="text-sm font-semibold text-zinc-700 mt-4 mb-3">Veldedighet</div>
            {stats.charity.length === 0 && (
              <div className="text-sm text-zinc-400">Ingen levert ennå</div>
            )}
            {stats.charity.map((c) => (
              <div key={c.charity_org} className="flex justify-between items-center py-2 border-b border-zinc-50 last:border-0">
                <div className="text-sm font-medium text-zinc-700">{c.charity_org.replace(/_/g, " ")}</div>
                <div className="text-sm text-zinc-500">{c.count} · {nok(c.total_ore)}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Siste ordrer */}
        <div className="bg-white rounded-xl shadow-sm p-4">
          <div className="text-sm font-semibold text-zinc-700 mb-3">Siste 50 ordrer</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-zinc-400 border-b border-zinc-100">
                  <th className="pb-2 pr-3 font-medium">Tid</th>
                  <th className="pb-2 pr-3 font-medium">Status</th>
                  <th className="pb-2 pr-3 font-medium">Variant</th>
                  <th className="pb-2 pr-3 font-medium">Betaling</th>
                  <th className="pb-2 pr-3 font-medium">Beløp</th>
                  <th className="pb-2 font-medium">Veldedighet</th>
                </tr>
              </thead>
              <tbody>
                {stats.recent.map((o) => (
                  <tr key={o.id} className="border-b border-zinc-50 hover:bg-zinc-50">
                    <td className="py-2 pr-3 text-zinc-400 whitespace-nowrap">{timeAgo(o.created_at)}</td>
                    <td className={`py-2 pr-3 font-medium whitespace-nowrap ${STATUS_COLOR[o.status] ?? "text-zinc-500"}`}>
                      {o.status.replace(/_/g, " ")}
                    </td>
                    <td className="py-2 pr-3 text-zinc-600">{o.variant}/{o.relation}</td>
                    <td className="py-2 pr-3 text-zinc-500 capitalize">{o.payment_method}</td>
                    <td className="py-2 pr-3 text-zinc-700 font-mono">{nok(o.amount_ore)}</td>
                    <td className="py-2 text-zinc-400">{o.charity_org.replace(/_/g, " ")} {nok(o.charity_amount_ore)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
