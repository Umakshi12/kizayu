import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { HttpError, parse, wrap } from "../util";
import { notify } from "../services/notify";
import { addDays } from "./habits";

export const expensesRouter = Router();

export const CATEGORIES = ["food", "groceries", "transport", "fuel", "shopping", "bills", "rent", "health", "education", "entertainment", "travel", "personal", "gifts", "other"] as const;
type Category = (typeof CATEGORIES)[number];
const LABEL: Record<Category, string> = {
  food: "Food", groceries: "Groceries", transport: "Transport", fuel: "Fuel", shopping: "Shopping", bills: "Bills", rent: "Rent", health: "Health",
  education: "Education", entertainment: "Entertainment", travel: "Travel", personal: "Personal", gifts: "Gifts", other: "Other",
};
const MAX_MINOR = 1_000_000_000; // ₹1 crore per entry is plenty

// Words people type, mapped to a category. Used by quick add ("250 lunch", "uber 180").
const KEYWORDS: [Category, RegExp][] = [
  ["food", /\b(food|lunch|dinner|breakfast|snack|snacks|tea|chai|coffee|zomato|swiggy|pizza|burger|restaurant|cafe|meal|biryani|khana)\b/i],
  ["groceries", /\b(grocery|groceries|vegetables|veggies|sabzi|fruits|milk|doodh|blinkit|zepto|bigbasket|kirana|ration|dmart)\b/i],
  ["transport", /\b(transport|uber|ola|rapido|auto|cab|taxi|metro|bus|train ticket|parking|toll)\b/i],
  ["fuel", /\b(fuel|petrol|diesel|cng|gas station)\b/i],
  ["shopping", /\b(shopping|amazon|flipkart|myntra|ajio|clothes|shoes|shirt|meesho|mall)\b/i],
  ["bills", /\b(bills?|electricity|bijli|water bill|wifi|internet|broadband|recharge|mobile|dth|gas bill|emi|insurance)\b/i],
  ["rent", /\b(rent|kiraya|pg|hostel)\b/i],
  ["health", /\b(health|medicine|medicines|doctor|hospital|pharmacy|chemist|clinic|lab test|gym)\b/i],
  ["education", /\b(education|fees|fee|tuition|course|books?|stationery|coaching|exam)\b/i],
  ["entertainment", /\b(entertainment|movie|movies|netflix|spotify|hotstar|prime|game|games|concert|party)\b/i],
  ["travel", /\b(travel|flight|hotel|trip|holiday|irctc|train|booking)\b/i],
  ["personal", /\b(personal|salon|haircut|parlour|cosmetics|grooming|laundry)\b/i],
  ["gifts", /\b(gifts?|donation|shagun|present)\b/i],
];

/** "250 food lunch", "lunch 250", "₹1,200.50 amazon headphones" → amount, category and a short name. */
export function parseQuick(text: string): { amountMinor: number; category: Category; note: string } | null {
  const t = text.trim();
  const m = t.match(/(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?/i);
  if (!m) return null;
  const amountMinor = Number(m[1].replace(/,/g, "")) * 100 + (m[2] ? Number(m[2].padEnd(2, "0")) : 0);
  if (!amountMinor || amountMinor > MAX_MINOR) return null;
  const rest = (t.slice(0, m.index) + " " + t.slice(m.index! + m[0].length)).replace(/\s+/g, " ").trim();
  const words = rest.split(" ").filter(Boolean);
  // A word that is exactly a category name wins; otherwise guess from keywords.
  const exact = words.find(w => (CATEGORIES as readonly string[]).includes(w.toLowerCase()));
  const category = (exact?.toLowerCase() as Category) ?? KEYWORDS.find(([, re]) => re.test(rest))?.[0] ?? "other";
  const note = (exact ? words.filter(w => w !== exact) : words).join(" ").slice(0, 80);
  return { amountMinor, category, note };
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const view = (e: { id: string; amountMinor: number; category: string; note: string; date: string; source: string; createdAt: Date }) =>
  ({ id: e.id, amount: e.amountMinor / 100, category: e.category, label: LABEL[e.category as Category] ?? "Other", note: e.note, date: e.date, source: e.source, createdAt: e.createdAt });
const monthOf = (d: string) => d.slice(0, 7);
const rupees = (minor: number) => `₹${(minor / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** After a new expense: warn once a month at 80% and once when a limit is passed. */
async function checkLimits(userId: string, category: string, today: string) {
  const month = monthOf(today);
  const limits = await prisma.expenseLimit.findMany({ where: { userId, category: { in: ["all", category] } } });
  for (const l of limits) {
    const agg = await prisma.expense.aggregate({ where: { userId, date: { startsWith: month }, ...(l.category === "all" ? {} : { category: l.category }) }, _sum: { amountMinor: true } });
    const spent = agg._sum.amountMinor ?? 0;
    const name = l.category === "all" ? "monthly" : `${LABEL[l.category as Category] ?? l.category}`;
    if (spent >= l.amountMinor && l.alerted100 !== month) {
      const c = await prisma.expenseLimit.updateMany({ where: { id: l.id, OR: [{ alerted100: null }, { alerted100: { not: month } }] }, data: { alerted100: month, alerted80: month } });
      if (c.count) await notify([userId], { kind: "money", title: `You've gone over your ${name} limit`, body: `Spent ${rupees(spent)} of ${rupees(l.amountMinor)} this month.`, data: { screen: "/expenses" } });
    } else if (spent >= l.amountMinor * 0.8 && spent < l.amountMinor && l.alerted80 !== month) {
      const c = await prisma.expenseLimit.updateMany({ where: { id: l.id, OR: [{ alerted80: null }, { alerted80: { not: month } }] }, data: { alerted80: month } });
      if (c.count) await notify([userId], { kind: "money", title: `80% of your ${name} limit used`, body: `${rupees(spent)} of ${rupees(l.amountMinor)} spent. ${rupees(l.amountMinor - spent)} left this month.`, data: { screen: "/expenses" } });
    }
  }
}

async function create(userId: string, today: string, d: { amountMinor: number; category: Category; note: string; date?: string; source: string }) {
  const day = d.date ?? today;
  if (day > today) throw new HttpError(400, "That date is in the future");
  if (day < addDays(today, -366)) throw new HttpError(400, "That's more than a year ago");
  const e = await prisma.expense.create({ data: { userId, amountMinor: d.amountMinor, category: d.category, note: d.note, date: day, source: d.source } });
  if (monthOf(day) === monthOf(today)) await checkLimits(userId, d.category, today);
  return e;
}

const amount = z.number().positive("Enter an amount").max(MAX_MINOR / 100).transform(v => Math.round(v * 100));

expensesRouter.post("/expenses", wrap(async (req, res) => {
  const b = parse(z.object({ amount, category: z.enum(CATEGORIES), note: z.string().trim().max(80).default(""), date: date.optional() }), req.body);
  res.status(201).json(view(await create(req.userId, req.today, { amountMinor: b.amount, category: b.category, note: b.note, date: b.date, source: "app" })));
}));

// One line of text, from the quick add box or the notification bar.
expensesRouter.post("/expenses/quick", wrap(async (req, res) => {
  const b = parse(z.object({ text: z.string().trim().min(1).max(120), source: z.enum(["quick", "notification"]).default("quick") }), req.body);
  const p = parseQuick(b.text);
  if (!p) throw new HttpError(400, "Start with the amount, like: 250 food lunch");
  res.status(201).json(view(await create(req.userId, req.today, { ...p, source: b.source })));
}));

expensesRouter.patch("/expenses/:id", wrap(async (req, res) => {
  const b = parse(z.object({ amount: amount.optional(), category: z.enum(CATEGORIES).optional(), note: z.string().trim().max(80).optional(), date: date.optional() }), req.body);
  const own = await prisma.expense.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!own) throw new HttpError(404, "Expense not found");
  if (b.date && (b.date > req.today || b.date < addDays(req.today, -366))) throw new HttpError(400, "Pick a date within the last year");
  const e = await prisma.expense.update({ where: { id: own.id }, data: { amountMinor: b.amount, category: b.category, note: b.note, date: b.date } });
  res.json(view(e));
}));

expensesRouter.delete("/expenses/:id", wrap(async (req, res) => {
  const r = await prisma.expense.deleteMany({ where: { id: req.params.id, userId: req.userId } });
  if (!r.count) throw new HttpError(404, "Expense not found");
  res.status(204).end();
}));

expensesRouter.get("/expenses", wrap(async (req, res) => {
  const q = parse(z.object({ from: date.optional(), to: date.optional(), category: z.enum(CATEGORIES).optional() }), req.query);
  const rows = await prisma.expense.findMany({
    where: { userId: req.userId, date: { gte: q.from ?? addDays(req.today, -31), lte: q.to ?? req.today }, ...(q.category ? { category: q.category } : {}) },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 500,
  });
  res.json(rows.map(view));
}));

// ------------------------------------------------------------------ dashboard
/** The date range for "this week" (Monday to Sunday), "this month" or "this year", moved back by `offset` periods. */
export function periodRange(period: "week" | "month" | "year", today: string, offset = 0) {
  const d = new Date(`${today}T00:00:00Z`);
  if (period === "week") {
    const monday = addDays(today, -((d.getUTCDay() + 6) % 7) - 7 * offset);
    return { from: monday, to: addDays(monday, 6) };
  }
  if (period === "month") {
    const s = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - offset, 1));
    const e = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 0));
    return { from: s.toISOString().slice(0, 10), to: e.toISOString().slice(0, 10) };
  }
  const y = d.getUTCFullYear() - offset;
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

expensesRouter.get("/expenses/summary", wrap(async (req, res) => {
  const q = parse(z.object({ period: z.enum(["week", "month", "year"]).default("month"), offset: z.coerce.number().int().min(0).max(60).default(0) }), req.query);
  const r = periodRange(q.period, req.today, q.offset), prev = periodRange(q.period, req.today, q.offset + 1);
  const [rows, prevAgg, limits] = await Promise.all([
    prisma.expense.findMany({ where: { userId: req.userId, date: { gte: r.from, lte: r.to } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
    prisma.expense.aggregate({ where: { userId: req.userId, date: { gte: prev.from, lte: prev.to } }, _sum: { amountMinor: true } }),
    prisma.expenseLimit.findMany({ where: { userId: req.userId } }),
  ]);
  const total = rows.reduce((s, e) => s + e.amountMinor, 0);
  const byCat = new Map<string, { total: number; count: number }>();
  for (const e of rows) { const c = byCat.get(e.category) ?? { total: 0, count: 0 }; c.total += e.amountMinor; c.count++; byCat.set(e.category, c); }
  const categories = [...byCat.entries()].sort((a, b) => b[1].total - a[1].total)
    .map(([category, v]) => ({ category, label: LABEL[category as Category] ?? "Other", total: v.total / 100, count: v.count, percent: total ? Math.round((v.total / total) * 100) : 0 }));

  // Bars: one per day for a week or month, one per month for a year.
  const series: { key: string; total: number }[] = [];
  if (q.period === "year") {
    for (let m = 1; m <= 12; m++) {
      const key = `${r.from.slice(0, 4)}-${String(m).padStart(2, "0")}`;
      series.push({ key, total: rows.filter(e => e.date.startsWith(key)).reduce((s, e) => s + e.amountMinor, 0) / 100 });
    }
  } else {
    for (let day = r.from; day <= r.to; day = addDays(day, 1)) series.push({ key: day, total: rows.filter(e => e.date === day).reduce((s, e) => s + e.amountMinor, 0) / 100 });
  }
  const elapsedDays = q.offset === 0 ? Math.max(1, Math.round((Date.parse(req.today) - Date.parse(r.from)) / 86400e3) + 1) : series.length * (q.period === "year" ? 30.4 : 1);

  // Limits always show this calendar month, whatever period is being viewed.
  const month = monthOf(req.today);
  const monthRows = q.period === "month" && q.offset === 0 ? rows : await prisma.expense.findMany({ where: { userId: req.userId, date: { startsWith: month } }, select: { amountMinor: true, category: true } });
  const spentIn = (cat: string) => monthRows.filter(e => cat === "all" || e.category === cat).reduce((s, e) => s + e.amountMinor, 0);
  const limitView = limits.map(l => {
    const spent = spentIn(l.category);
    return { category: l.category, label: l.category === "all" ? "Monthly total" : LABEL[l.category as Category] ?? l.category, limit: l.amountMinor / 100, spent: spent / 100, percent: Math.round((spent / l.amountMinor) * 100), over: spent > l.amountMinor };
  }).sort((a, b) => (a.category === "all" ? -1 : b.category === "all" ? 1 : b.percent - a.percent));

  const biggest = rows.reduce<(typeof rows)[number] | null>((m, e) => (!m || e.amountMinor > m.amountMinor ? e : m), null);
  res.json({
    period: q.period, offset: q.offset, from: r.from, to: r.to,
    total: total / 100, previousTotal: (prevAgg._sum.amountMinor ?? 0) / 100, count: rows.length, perDay: Math.round(total / elapsedDays) / 100,
    categories, series, biggest: biggest ? view(biggest) : null, limits: limitView, recent: rows.slice(0, 30).map(view),
  });
}));

// ------------------------------------------------------------------ limits
expensesRouter.put("/expenses/limits", wrap(async (req, res) => {
  const b = parse(z.object({ category: z.enum(["all", ...CATEGORIES] as [string, ...string[]]), amount: z.number().positive().max(MAX_MINOR / 100).nullable() }), req.body);
  if (b.amount === null) await prisma.expenseLimit.deleteMany({ where: { userId: req.userId, category: b.category } });
  else {
    const minor = Math.round(b.amount * 100);
    await prisma.expenseLimit.upsert({ where: { userId_category: { userId: req.userId, category: b.category } }, update: { amountMinor: minor, alerted80: null, alerted100: null }, create: { userId: req.userId, category: b.category, amountMinor: minor } });
  }
  res.json((await prisma.expenseLimit.findMany({ where: { userId: req.userId } })).map(l => ({ category: l.category, limit: l.amountMinor / 100 })));
}));
