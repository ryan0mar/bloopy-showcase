import { Hono } from "hono";
import { and, eq, gte, isNotNull, sql } from "drizzle-orm";
import { db, hasDb, schema } from "../lib/db.js";
import { CHARITY_CONFIG, CHARITY_SLUGS } from "../lib/charity.js";

export const charityRoute = new Hono();

charityRoute.get("/orgs", (c) => {
  const orgs = CHARITY_SLUGS.map((slug) => ({
    slug,
    ...CHARITY_CONFIG.orgs[slug],
  }));
  return c.json(orgs, 200, { "cache-control": "public, max-age=3600" });
});

charityRoute.get("/stats", async (c) => {
  const orgName = CHARITY_CONFIG.orgs.rode_kors.name;
  const emptyByOrg = CHARITY_SLUGS.map((slug) => ({
    slug,
    name: CHARITY_CONFIG.orgs[slug].name,
    emoji: CHARITY_CONFIG.orgs[slug].emoji,
    pledged_ore: 0,
    transferred_ore: 0,
    count: 0,
  }));

  if (!hasDb || !db) {
    return c.json({
      total_pledged_ore: 0,
      total_transferred_ore: 0,
      bloopy_count: 0,
      pledged_7d_ore: 0,
      bloopy_count_7d: 0,
      agreement_signed: false,
      org_name: orgName,
      by_org: emptyByOrg,
    });
  }

  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [pledged] = await db
    .select({
      v: sql<number>`coalesce(sum(${schema.orders.charityAmountOre}), 0)::int`,
    })
    .from(schema.orders)
    .where(eq(schema.orders.status, "delivered"));

  const [transferred] = await db
    .select({
      v: sql<number>`coalesce(sum(${schema.orders.charityAmountOre}), 0)::int`,
    })
    .from(schema.orders)
    .where(
      and(eq(schema.orders.status, "delivered"), isNotNull(schema.orders.charityTransferredAt)),
    );

  const [countRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.orders)
    .where(eq(schema.orders.status, "delivered"));

  const [pledged7d] = await db
    .select({
      v: sql<number>`coalesce(sum(${schema.orders.charityAmountOre}), 0)::int`,
    })
    .from(schema.orders)
    .where(
      and(eq(schema.orders.status, "delivered"), gte(schema.orders.deliveredAt, since7d)),
    );

  const [count7dRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.orders)
    .where(
      and(eq(schema.orders.status, "delivered"), gte(schema.orders.deliveredAt, since7d)),
    );

  const byOrgRows = await db
    .select({
      slug: schema.orders.charityOrg,
      pledged_ore: sql<number>`coalesce(sum(${schema.orders.charityAmountOre}), 0)::int`,
      transferred_ore: sql<number>`coalesce(sum(case when ${schema.orders.charityTransferredAt} is not null then ${schema.orders.charityAmountOre} else 0 end), 0)::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(schema.orders)
    .where(eq(schema.orders.status, "delivered"))
    .groupBy(schema.orders.charityOrg);

  const byOrgMap = new Map(byOrgRows.map((r) => [r.slug, r]));
  const byOrg = CHARITY_SLUGS.map((slug) => {
    const row = byOrgMap.get(slug);
    return {
      slug,
      name: CHARITY_CONFIG.orgs[slug].name,
      emoji: CHARITY_CONFIG.orgs[slug].emoji,
      pledged_ore: row?.pledged_ore ?? 0,
      transferred_ore: row?.transferred_ore ?? 0,
      count: row?.count ?? 0,
    };
  });

  return c.json(
    {
      total_pledged_ore: pledged?.v ?? 0,
      total_transferred_ore: transferred?.v ?? 0,
      bloopy_count: countRow?.n ?? 0,
      pledged_7d_ore: pledged7d?.v ?? 0,
      bloopy_count_7d: count7dRow?.n ?? 0,
      agreement_signed: false,
      org_name: orgName,
      by_org: byOrg,
    },
    200,
    { "cache-control": "public, max-age=15, stale-while-revalidate=30" },
  );
});
