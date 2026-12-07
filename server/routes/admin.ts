import { Hono } from "hono";
import { eq, sql, gte } from "drizzle-orm";
import { db, hasDb, schema } from "../lib/db.js";

const ADMIN_TOKEN = process.env.ADMIN_TOKEN;

export const adminRoute = new Hono();

adminRoute.use("*", async (c, next) => {
  if (!ADMIN_TOKEN) return c.json({ error: "admin_not_configured" }, 503);
  const auth = c.req.header("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : c.req.query("token") ?? "";
  if (token !== ADMIN_TOKEN) return c.json({ error: "unauthorized" }, 401);
  await next();
});

adminRoute.get("/stats", async (c) => {
  if (!hasDb || !db) return c.json({ error: "no_db" }, 503);

  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - 7);
  const startOfMonth = new Date(now);
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [
    [totalRow],
    [todayRow],
    [weekRow],
    [monthRow],
    funnelRows,
    paymentMethodRows,
    recentOrders,
    charityRows,
  ] = await Promise.all([
    db.select({
      count: sql<number>`count(*)::int`,
      revenue_ore: sql<number>`coalesce(sum(amount_ore) filter (where status = 'delivered'), 0)::int`,
    }).from(schema.orders),

    db.select({
      count: sql<number>`count(*) filter (where status = 'delivered')::int`,
      revenue_ore: sql<number>`coalesce(sum(amount_ore) filter (where status = 'delivered'), 0)::int`,
    }).from(schema.orders).where(gte(schema.orders.createdAt, startOfDay)),

    db.select({
      count: sql<number>`count(*) filter (where status = 'delivered')::int`,
      revenue_ore: sql<number>`coalesce(sum(amount_ore) filter (where status = 'delivered'), 0)::int`,
    }).from(schema.orders).where(gte(schema.orders.createdAt, startOfWeek)),

    db.select({
      count: sql<number>`count(*) filter (where status = 'delivered')::int`,
      revenue_ore: sql<number>`coalesce(sum(amount_ore) filter (where status = 'delivered'), 0)::int`,
    }).from(schema.orders).where(gte(schema.orders.createdAt, startOfMonth)),

    db.select({
      status: schema.orders.status,
      count: sql<number>`count(*)::int`,
    }).from(schema.orders).groupBy(schema.orders.status),

    db.select({
      method: sql<string>`case when stripe_payment_intent_id is not null then 'stripe' else 'vipps' end`,
      count: sql<number>`count(*)::int`,
      revenue_ore: sql<number>`coalesce(sum(amount_ore), 0)::int`,
    }).from(schema.orders).where(eq(schema.orders.status, "delivered")).groupBy(sql`1`),

    db.select({
      id: schema.orders.id,
      status: schema.orders.status,
      variant: schema.orders.variant,
      relation: schema.orders.relation,
      amount_ore: schema.orders.amountOre,
      charity_org: schema.orders.charityOrg,
      charity_amount_ore: schema.orders.charityAmountOre,
      payment_method: sql<string>`case when stripe_payment_intent_id is not null then 'stripe' else 'vipps' end`,
      created_at: schema.orders.createdAt,
      paid_at: schema.orders.paidAt,
      delivered_at: schema.orders.deliveredAt,
    }).from(schema.orders).orderBy(sql`created_at desc`).limit(50),

    db.select({
      charity_org: schema.orders.charityOrg,
      count: sql<number>`count(*)::int`,
      total_ore: sql<number>`coalesce(sum(charity_amount_ore), 0)::int`,
    }).from(schema.orders).where(eq(schema.orders.status, "delivered")).groupBy(schema.orders.charityOrg),
  ]);

  const funnel = Object.fromEntries(funnelRows.map((r) => [r.status, r.count]));

  return c.json({
    revenue: {
      today_ore: todayRow?.revenue_ore ?? 0,
      week_ore: weekRow?.revenue_ore ?? 0,
      month_ore: monthRow?.revenue_ore ?? 0,
      total_ore: totalRow?.revenue_ore ?? 0,
    },
    orders: {
      today: todayRow?.count ?? 0,
      week: weekRow?.count ?? 0,
      month: monthRow?.count ?? 0,
      total: totalRow?.count ?? 0,
    },
    funnel: {
      generated: funnel.generated ?? 0,
      payment_started: funnel.payment_started ?? 0,
      paid: funnel.paid ?? 0,
      delivered: funnel.delivered ?? 0,
      failed: funnel.failed ?? 0,
    },
    payment_methods: paymentMethodRows,
    charity: charityRows,
    recent: recentOrders,
  });
});
