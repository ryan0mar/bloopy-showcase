import { Hono } from "hono";
import { and, gte, eq, sql } from "drizzle-orm";
import { db, hasDb, schema } from "../lib/db.js";
import { logWarn } from "../lib/logger.js";

export const statsRoute = new Hono();

type Stats = {
  delivered_7d: number;
  opened_7d: number;
  last_delivered_minutes_ago: number | null;
};

statsRoute.get("/", async (c) => {
  const stats: Stats = { delivered_7d: 0, opened_7d: 0, last_delivered_minutes_ago: null };

  if (!hasDb || !db) {
    return c.json(stats, 200, { "cache-control": "public, max-age=60" });
  }

  try {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [[deliveredRow], [openedRow], [lastRow]] = await Promise.all([
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(schema.orders)
        .where(and(eq(schema.orders.status, "delivered"), gte(schema.orders.deliveredAt, since))),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(schema.opens)
        .where(gte(schema.opens.openedAt, since)),
      db
        .select({ at: schema.orders.deliveredAt })
        .from(schema.orders)
        .where(eq(schema.orders.status, "delivered"))
        .orderBy(sql`delivered_at desc nulls last`)
        .limit(1),
    ]);

    stats.delivered_7d = deliveredRow?.c ?? 0;
    stats.opened_7d = openedRow?.c ?? 0;
    if (lastRow?.at) {
      stats.last_delivered_minutes_ago = Math.max(
        0,
        Math.round((Date.now() - new Date(lastRow.at).getTime()) / 60000),
      );
    }
  } catch (err) {
    logWarn("stats_query_failed", { error: String(err) });
  }

  return c.json(stats, 200, { "cache-control": "public, max-age=60" });
});
