// مركز التنبيهات: ما يحتاج انتباهك الآن (مخزون، عملاء متأخرون، ولادات، جرد، تسوية، مستحقات).
import { herdState, animalProfile, netCustomerBalance, expensePosition, cashBalances, monthLabel, round2, milkEconomics } from './finance';
import { budgetVsActual, cashForecast, monthBounds } from './budget';
import { catLabel } from './constants';

const dayN = (d) => Math.floor(Date.parse(`${String(d).slice(0, 10)}T00:00:00Z`) / 86400000);
export const daysBetween = (a, b) => dayN(b) - dayN(a);
const num = (v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 1 });
const LEVEL_ORDER = { red: 0, amber: 1, blue: 2 };

/** d = { stockItems, stockMovements, customers, agreements, deliveries, customerPayments, expenses, expensePayments, animals, events, cashAccounts, cashTransactions, cashCounts, settlements }
 *  → [{ id, level: 'red'|'amber'|'blue', title, detail, link }] مرتبة بالأهم. */
export function buildAlerts(d = {}, today, o = {}) {
  const { customerDays = 30, payableDays = 30, countDays = 7, calvingDays = 14, stockDays = 7 } = o;
  const live = (a = []) => a.filter((x) => !x.voided); const out = [];
  const push = (a) => out.push(a);

  // ── المخزون: تحت حد التنبيه، أو يكفي أياماً قليلة بحسب استهلاك آخر 30 يوماً
  const mv = live(d.stockMovements);
  for (const it of live(d.stockItems)) {
    const m = mv.filter((x) => x.itemId === it.id); const level = round2(m.reduce((t, x) => t + (x.type === 'in' ? Number(x.qty) : -Number(x.qty)), 0));
    const used30 = m.filter((x) => x.type === 'out' && daysBetween(x.date, today) <= 30 && daysBetween(x.date, today) >= 0).reduce((t, x) => t + Number(x.qty), 0);
    const perDay = used30 / 30; const left = perDay > 0 ? level / perDay : null; const min = Number(it.minLevel) || 0; const u = it.unit || '';
    if (level <= 0 && (min > 0 || perDay > 0)) push({ id: `stock-${it.id}`, level: 'red', title: `${it.name}: نفد المخزون`, detail: `الكمية ${num(level)} ${u}`, link: '/inventory' });
    else if (min > 0 && level < min) push({ id: `stock-${it.id}`, level: 'amber', title: `${it.name}: أقل من حد التنبيه`, detail: `المتبقي ${num(level)} ${u} (الحد ${num(min)})${left !== null ? ` — يكفي حوالي ${Math.floor(left)} يوم` : ''}`, link: '/inventory' });
    else if (left !== null && left < stockDays) push({ id: `stock-${it.id}`, level: 'amber', title: `${it.name}: يكفي ${Math.floor(left)} يوماً فقط`, detail: `المتبقي ${num(level)} ${u} باستهلاك ${num(perDay)} ${u}/يوم`, link: '/inventory' });
  }

  // ── عملاء عليهم مبالغ ولم يدفعوا منذ مدة
  const ags = live(d.agreements), dls = live(d.deliveries), pays = live(d.customerPayments);
  for (const cu of live(d.customers)) {
    const bal = netCustomerBalance(cu.id, { agreements: ags.filter((x) => (x.currency || 'SYP') === 'SYP'), deliveries: dls, payments: pays.filter((x) => (x.currency || 'SYP') === 'SYP') }, cu.openingBalance);
    if (!(bal > 0)) continue;
    const mine = new Set(ags.filter((x) => x.customerId === cu.id).map((x) => x.id));
    const lastPay = pays.filter((p) => p.customerId === cu.id).map((p) => p.date).sort().pop();
    const firstDel = dls.filter((x) => mine.has(x.agreementId)).map((x) => x.date).sort()[0];
    const since = lastPay || firstDel; if (!since) continue;
    const days = daysBetween(since, today);
    if (days >= customerDays) push({ id: `cust-${cu.id}`, level: days >= customerDays * 2 ? 'red' : 'amber', title: `${cu.name}: عليه ${num(bal)}`, detail: lastPay ? `آخر دفعة قبل ${days} يوم` : `لم يدفع شيئاً منذ أول تسليم قبل ${days} يوم`, link: '/customers' });
  }

  // ── ولادات قريبة أو متأخرة + حيوانات مريضة
  const herd = herdState(d.events || [], d.animals || []); const alive = live(d.animals).filter((a) => herd[a.id]?.active);
  for (const a of alive) {
    const p = animalProfile(a, { events: d.events || [], production: [], expenses: [] }, today);
    if (p.daysToCalving !== null && p.daysToCalving <= calvingDays) push({ id: `calv-${a.id}`, level: p.daysToCalving < 0 ? 'red' : 'amber', title: `${a.tag}${a.name ? ` (${a.name})` : ''}: ${p.daysToCalving < 0 ? `ولادتها متأخرة ${-p.daysToCalving} يوم` : p.daysToCalving === 0 ? 'ولادتها المتوقعة اليوم' : `ولادتها بعد ${p.daysToCalving} يوم`}`, detail: `الموعد المتوقع ${p.expectedBirthDate}`, link: '/animals' });
  }
  const sick = alive.filter((a) => a.healthStatus === 'sick');
  if (sick.length) push({ id: 'sick', level: 'amber', title: `${sick.length} حيوان مريض`, detail: sick.slice(0, 6).map((a) => a.tag).join('، ') + (sick.length > 6 ? '…' : ''), link: '/animals' });

  // ── جرد الصندوق: لم يُجرَد منذ مدة، أو فرق لم يُسوَّ
  const bal = cashBalances(live(d.cashTransactions)); const counts = live(d.cashCounts);
  for (const a of live(d.cashAccounts)) {
    for (const k of Object.keys(bal).filter((x) => x.startsWith(`${a.id}|`))) {
      if (Math.abs(bal[k]) < 0.005) continue; const cur = k.split('|')[1];
      const last = counts.filter((c) => c.accountId === a.id && c.currency === cur).sort((p, q) => `${q.date}|${q.createdAt?.seconds || 0}`.localeCompare(`${p.date}|${p.createdAt?.seconds || 0}`))[0];
      if (last && Number(last.difference) !== 0 && !last.adjusted) push({ id: `cnt-open-${k}`, level: 'amber', title: `${a.name}: جرد بفرق لم يُسوَّ`, detail: `الفرق ${num(last.difference)} ${cur} بتاريخ ${last.date}`, link: '/cash' });
      else if (!last) push({ id: `cnt-${k}`, level: 'blue', title: `${a.name} (${cur}): لم يُجرَد بعد`, detail: `رصيد النظام ${num(bal[k])}`, link: '/cash' });
      else if (daysBetween(last.date, today) > countDays) push({ id: `cnt-${k}`, level: 'blue', title: `${a.name} (${cur}): آخر جرد قبل ${daysBetween(last.date, today)} يوم`, detail: `رصيد النظام ${num(bal[k])}`, link: '/cash' });
    }
  }

  // ── تسوية الشهر الماضي لم تُعتمد (بعد اليوم الخامس، وكان فيه نشاط)
  const dd = new Date(`${today}T00:00:00Z`); const prevEnd = new Date(Date.UTC(dd.getUTCFullYear(), dd.getUTCMonth(), 0)).toISOString().slice(0, 10); const prevStart = `${prevEnd.slice(0, 7)}-01`;
  const lastTo = live(d.settlements).filter((s) => (s.currency || 'SYP') === 'SYP').map((s) => s.to).sort().pop() || '';
  const active = [...dls, ...live(d.expenses)].some((x) => x.date >= prevStart && x.date <= prevEnd);
  if (dd.getUTCDate() >= 5 && lastTo < prevEnd && active) push({ id: 'settle', level: 'amber', title: `لم تُعتمد تسوية ${monthLabel(prevEnd.slice(0, 7))}`, detail: lastTo ? `آخر تسوية معتمدة حتى ${lastTo}` : 'لا توجد تسوية معتمدة بعد', link: '/settlements' });

  // ── مصروفات آجلة متأخرة
  const late = live(d.expenses).map((e) => ({ e, p: expensePosition(e, d.expensePayments || []) })).filter(({ e, p }) => p.outstanding > 0 && (e.currency || 'SYP') === 'SYP' && daysBetween(e.date, today) >= payableDays);
  if (late.length) push({ id: 'payables', level: 'amber', title: `${late.length} مصروف آجل متأخر (أكثر من ${payableDays} يوم)`, detail: `إجمالي غير المسدَّد ${num(round2(late.reduce((t, { p }) => t + p.outstanding, 0)))}`, link: '/expenses' });

  // ── أخطاء تقنية حديثة (للمدير)
  const errs = live(d.errorLogs).filter((e) => e.at?.seconds && (Date.parse(`${today}T23:59:59Z`) / 1000 - e.at.seconds) <= 7 * 86400);
  if (errs.length) push({ id: 'errors', level: 'amber', title: `${errs.length} خطأ تقني خلال آخر 7 أيام`, detail: String(errs[0].message || '').slice(0, 90), link: '/errors' });

  // ── الموازنة: بنود تجاوزت موازنة الشهر أو يُتوقع أن تتجاوزها
  if (d.budgetLines && Object.values(d.budgetLines).some((v) => Number(v) > 0)) {
    const mb = monthBounds(today.slice(0, 7)); const eco = milkEconomics(d, { from: mb.from, to: mb.to, currency: 'SYP', stockCostingMode: d.stockCostingMode });
    const bv = budgetVsActual(d.budgetLines, eco.costByCategory, { daysElapsed: Number(today.slice(8, 10)), daysInMonth: mb.days });
    const lab = (k) => (k === '_stock' ? 'علف مستهلك' : catLabel(k) || k); const over = bv.rows.filter((r) => r.status === 'over'), warn = bv.rows.filter((r) => r.status === 'warn');
    if (over.length) push({ id: 'budget-over', level: 'red', title: `${over.length} بند تجاوز موازنة هذا الشهر`, detail: over.slice(0, 3).map((r) => `${lab(r.key)} ${r.usedPct}%`).join('، '), link: '/budget' });
    else if (warn.length) push({ id: 'budget-warn', level: 'amber', title: `${warn.length} بند يُتوقع أن يتجاوز موازنته بنهاية الشهر`, detail: warn.slice(0, 3).map((r) => `${lab(r.key)}: متوقع ${num(r.projected)} من ${num(r.budget)}`).join('، '), link: '/budget' });
  }
  // ── توقع النقد: الصندوق قد ينفد
  const fc = cashForecast(d, today); if (fc.firstNegative) push({ id: 'cash-forecast', level: fc.firstNegative.day <= 30 ? 'red' : 'amber', title: `الصندوق قد ينفد بعد ${fc.firstNegative.day} يوماً`, detail: `أدنى رصيد متوقع ${num(fc.low.balance)} (حوالي ${fc.firstNegative.date})`, link: '/budget' });

  return out.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}
