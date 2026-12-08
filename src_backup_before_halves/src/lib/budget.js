// الموازنة الشهرية مقابل الفعلي + توقع رصيد الصندوق للأشهر القادمة.
import { round2, periodProfit, netCustomerBalance, expensePosition, cashBalances } from './finance';

const n = (v) => Number(v) || 0;
const dayN = (d) => Math.floor(Date.parse(`${String(d).slice(0, 10)}T00:00:00Z`) / 86400000);
const iso = (dn) => new Date(dn * 86400000).toISOString().slice(0, 10);
export const addDaysISO = (d, k) => iso(dayN(d) + k);

/** حدود شهر 'YYYY-MM' → { from, to, days } */
export function monthBounds(ym) {
  const [y, m] = String(ym).split('-').map(Number); const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(days).padStart(2, '0')}`, days };
}

/** الموازنة مقابل الفعلي لكل بند. lines = { بند: مبلغ شهري }، actual = [{category, amount}] (من milkEconomics.costByCategory).
 *  daysElapsed/daysInMonth لتوقع نهاية الشهر. status: ok | warn (متوقع يتجاوز) | over (تجاوز فعلاً) | unbudgeted (بلا موازنة) */
export function budgetVsActual(lines = {}, actual = [], { daysElapsed = 0, daysInMonth = 0 } = {}) {
  const act = Object.fromEntries(actual.map((a) => [a.category, n(a.amount)]));
  const keys = [...new Set([...Object.keys(lines).filter((k) => n(lines[k]) > 0), ...Object.keys(act)])];
  const partial = daysElapsed > 0 && daysInMonth > 0 && daysElapsed < daysInMonth;
  const rows = keys.map((key) => {
    const budget = n(lines[key]); const a = round2(act[key] || 0); const projected = partial ? round2(a / daysElapsed * daysInMonth) : a;
    const status = budget <= 0 ? (a > 0 ? 'unbudgeted' : 'ok') : a > budget ? 'over' : projected > budget ? 'warn' : 'ok';
    return { key, budget, actual: a, remaining: round2(budget - a), usedPct: budget > 0 ? round2(a / budget * 100) : null, projected, status };
  }).sort((x, y) => y.actual - x.actual);
  const sum = (f) => round2(rows.reduce((t, r) => t + f(r), 0));
  return { rows, totalBudget: sum((r) => r.budget), totalActual: sum((r) => r.actual), totalProjected: sum((r) => r.projected) };
}

/** توقع رصيد الصندوق (بالليرة) لأيام قادمة:
 *  الرصيد اليوم + ذمم العملاء تُحصَّل خطياً خلال collectDays − مستحقات تُسدَّد خطياً خلال payDays + صافي التشغيل اليومي المعتاد × الأيام.
 *  صافي التشغيل اليومي = (إيراد الحليب + دخل آخر − المصروفات بتاريخ شرائها) في آخر lookback يوماً ÷ lookback.
 *  d = { cashTransactions, customers, agreements, deliveries, customerPayments, expenses, expensePayments, events, animals, stockMovements } */
export function cashForecast(d = {}, today, { horizon = 90, collectDays = 30, payDays = 30, lookback = 30 } = {}) {
  const live = (a = []) => a.filter((x) => !x.voided);
  const bal = cashBalances(live(d.cashTransactions)); const start = round2(Object.entries(bal).filter(([k]) => k.endsWith('|SYP')).reduce((t, [, v]) => t + v, 0));
  const ags = live(d.agreements), dls = live(d.deliveries), pays = live(d.customerPayments);
  const receivables = round2(live(d.customers).reduce((t, c) => { const b = netCustomerBalance(c.id, { agreements: ags.filter((x) => (x.currency || 'SYP') === 'SYP'), deliveries: dls, payments: pays.filter((x) => (x.currency || 'SYP') === 'SYP') }, c.openingBalance); return t + (b > 0 ? b : 0); }, 0));
  const payables = round2(live(d.expenses).filter((e) => (e.currency || 'SYP') === 'SYP').reduce((t, e) => t + Math.max(0, expensePosition(e, d.expensePayments || []).outstanding), 0));
  const pl = periodProfit({ ...d, cash: d.cash || d.cashTransactions }, { from: addDaysISO(today, -(lookback - 1)), to: today, currency: 'SYP', stockCostingMode: 'purchase' });
  const runRate = round2((pl.milkRevenue + pl.otherIncome - pl.operatingExpenses) / lookback);
  const at = (day) => round2(start + receivables * Math.min(day, collectDays) / collectDays - payables * Math.min(day, payDays) / payDays + runRate * day);
  const points = []; for (let day = 0; day <= horizon; day++) points.push({ day, date: addDaysISO(today, day), balance: at(day) });
  const low = points.reduce((m, p) => (p.balance < m.balance ? p : m), points[0]); const firstNegative = points.find((p) => p.balance < 0) || null;
  return { start, receivables, payables, runRate, points, milestones: [30, 60, 90].filter((x) => x <= horizon).map((x) => points[x]), low, firstNegative };
}
