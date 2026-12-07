/**
 * Idempotent: setter redeem_code (og justerer charity_amount_ore) på ordrer som mangler kode.
 * Kjør: npx tsx scripts/backfill-redeem-codes.ts
 */
import "dotenv/config";
import postgres from "postgres";
import { generateRedeemCode } from "../server/lib/tokens.js";
import { donationOreFor } from "../server/lib/charity.js";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL mangler");
  process.exit(1);
}

const sql = postgres(url, { max: 1 });

const rows = await sql<{ id: string; recipient_name: string; amount_ore: number }[]>`
  select id, recipient_name, amount_ore
  from sendlove_orders
  where redeem_code is null
`;

let ok = 0;
for (const row of rows) {
  const charityOre = donationOreFor(row.amount_ore, "rode_kors");
  let done = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    const code = generateRedeemCode(row.recipient_name, attempt > 28 ? 4 : 3);
    const clash = await sql<{ id: string }[]>`
      select id from sendlove_orders where redeem_code = ${code} limit 1
    `;
    if (clash.length > 0) continue;
    try {
      await sql`
        update sendlove_orders
        set redeem_code = ${code}, charity_amount_ore = ${charityOre}
        where id = ${row.id} and redeem_code is null
      `;
      ok += 1;
      done = true;
      break;
    } catch (e) {
      const msg = String(e);
      if (/unique|23505/i.test(msg)) continue;
      throw e;
    }
  }
  if (!done) console.error("Klarte ikke kode for ordre", row.id);
}

await sql.end();
console.log(`Backfill ferdig: ${ok} / ${rows.length} ordrer oppdatert.`);
