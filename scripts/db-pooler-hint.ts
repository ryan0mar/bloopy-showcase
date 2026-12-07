/**
 * Leser DATABASE_URL fra .env og advarer hvis Supabase *direct* brukes (IPv6-only).
 * Skriver hint om Transaction pooler fra dashboard.
 */
import "dotenv/config";

const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.log("DATABASE_URL er ikke satt. Sett pooler-streng fra Supabase → docs/supabase-database-url.md");
  process.exit(0);
}

let parsed: URL;
try {
  parsed = new URL(url.replace(/^postgres(ql)?:/i, "postgresql:"));
} catch {
  console.error("DATABASE_URL er ikke en gyldig URL.");
  process.exit(1);
}

const host = parsed.hostname;
const direct = /^db\.[a-z0-9]+\.supabase\.co$/i.test(host);
const pooler = host.includes("pooler.supabase.com");

if (pooler) {
  console.log("OK: DATABASE_URL peker på Supabase pooler-host:", host);
  process.exit(0);
}

if (direct) {
  const m = host.match(/^db\.([a-z0-9]+)\.supabase\.co$/i);
  const ref = m?.[1] ?? "<PROJECT_REF>";
  console.warn(
    "\n⚠️  Du bruker Supabase *direct* host (db.*.supabase.co). Det gir ofte EHOSTUNREACH uten IPv6.\n" +
      "Bytt til **Transaction pooler** fra Supabase Dashboard (host med pooler.supabase.com, port 6543).\n" +
      `Prosjekt-ref fra host: ${ref}\n` +
      "Se: docs/supabase-database-url.md\n",
  );
  process.exit(2);
}

console.log("DATABASE_URL host:", host, "(ikke Supabase direct — ingen pooler-sjekk).");
process.exit(0);
