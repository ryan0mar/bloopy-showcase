import dns from "node:dns";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../db/schema.js";

const url = process.env.DATABASE_URL;

export const hasDb = Boolean(url);

if (url) {
  dns.setDefaultResultOrder("ipv4first");
}

const client = url ? postgres(url, { prepare: false }) : null;

export const db = client ? drizzle(client, { schema }) : null;

export { schema };
