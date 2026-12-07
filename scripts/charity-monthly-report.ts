/**
 * Skriver CSV til stdout for leverte ordrer i en kalendermåned (for manuell overføring til Røde Kors).
 * Bruk: npx tsx scripts/charity-monthly-report.ts --year 2026 --month 5
 */
import "dotenv/config";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL mangler");
  process.exit(1);
}

const args = process.argv.slice(2);
let year = new Date().getFullYear();
let month = new Date().getMonth() + 1;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--year" && args[i + 1]) year = Number(args[i + 1]);
  if (args[i] === "--month" && args[i + 1]) month = Number(args[i + 1]);
}

const start = new Date(Date.UTC(year, month - 1, 1));
const end = new Date(Date.UTC(year, month, 1));

const sql = postgres(url, { max: 1 });
const rows = await sql<
  {
    id: string;
    delivered_at: string;
    amount_ore: number;
    charity_org: string;
    charity_amount_ore: number;
    charity_transferred_at: string | null;
  }[]
>`
  select id, delivered_at, amount_ore, charity_org, charity_amount_ore, charity_transferred_at
  from sendlove_orders
  where status = 'delivered'
    and delivered_at >= ${start.toISOString()}
    and delivered_at < ${end.toISOString()}
  order by delivered_at
`;

const header =
  "order_id,delivered_at,amount_ore,charity_org,charity_amount_ore,charity_transferred_at";
console.log(header);
let sumCharity = 0;
for (const r of rows) {
  sumCharity += r.charity_amount_ore;
  console.log(
    [
      r.id,
      r.delivered_at,
      r.amount_ore,
      r.charity_org,
      r.charity_amount_ore,
      r.charity_transferred_at ?? "",
    ].join(","),
  );
}
console.error(`Rader: ${rows.length}, sum charity_amount_ore: ${sumCharity} (${(sumCharity / 100).toFixed(2)} kr)`);

await sql.end();
