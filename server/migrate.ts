import "dotenv/config";
import dns from "node:dns";
import postgres from "postgres";

// Neon (og andre) kan gi IPv6 først; på mange nett får man EHOSTUNREACH. IPv4 først løser ofte `npm run db:migrate`.
dns.setDefaultResultOrder("ipv4first");
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const client = postgres(url, { max: 1 });
const db = drizzle(client);

await migrate(db, { migrationsFolder: "./drizzle" });
await client.end();
console.log("Migrations applied.");
