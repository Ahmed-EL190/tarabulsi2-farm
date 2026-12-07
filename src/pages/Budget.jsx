// الموازنة مقابل الفعلي + توقع رصيد الصندوق.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';
import { Card, Stat, Table, Badge, Modal, Empty, PageHeader, money, fmt, today } from '../components/ui';
import { useCol, useSettings, saveRecord } from '../data/db';
import { useAuth } from '../data/auth';
import { allExpenseCategories, catLabel } from '../lib/constants';
import { milkEconomics, monthLabel, round2, NON_OPERATING } from '../lib/finance';
import { budgetVsActual, cashForecast, monthBounds } from '../lib/budget';
import { numOf, lightNum } from '../lib/num';

const labelOf = (k) => (k === '_stock' ? 'علف مستهلك من المخزون' : catLabel(k) || k);
const STATUS = { ok: ['ضمن الموازنة', 'green'], warn: ['متوقَّع يتجاوزها', 'amber'], over: ['تجاوزت', 'red'], unbudgeted: ['بلا موازنة', 'gray'] };

function BudgetEditor({ lines, onClose }) {
  const { user } = useAuth();
  const keys = [...allExpenseCategories().map(([k]) => k).filter((k) => !NON_OPERATING.has(k)), '_stock'];
  const [v, setV] = useState(Object.fromEntries(keys.map((k) => [k, lines[k] ? String(lines[k]) : ''])));
  const [err, setErr] = useState('');
  const save = async () => { try { await saveRecord(user, 'settings', { budgetLines: Object.fromEntries(keys.map((k) => [k, numOf(v[k]) || 0])) }, 'main'); onClose(); } catch (e) { setErr(e.message); } };
  return (<Modal open onClose={onClose} title="الموازنة الشهرية">
    <div className="space-y-3 text-sm">
      {err && <div className="rounded-lg bg-rose-50 p-2 font-bold text-rose-700">{err}</div>}
      <div className="text-xs text-slate-500">اكتب المبلغ الذي تخطط لإنفاقه شهرياً على كل بند (بالليرة). يُطبَّق على كل شهر. اترك الفارغ لبلا موازنة.</div>
      <div className="grid max-h-[55vh] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">{keys.map((k) => <label key={k} className="block"><span className="mb-1 block text-xs font-bold text-slate-500">{labelOf(k)}</span><input type="text" inputMode="decimal" dir="ltr" className="input" value={v[k]} onChange={(e) => setV((x) => ({ ...x, [k]: lightNum(e.target.value) }))} /></label>)}</div>
      <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={onClose}>إلغاء</button><button className="btn btn-primary" onClick={save}>حفظ الموازنة</button></div>
    </div></Modal>);
}

export function Budget() {
  const { can } = useAuth(); const s = useSettings(); const t = today();
  const [tab, setTab] = useState('budget'); const [ym, setYm] = useState(t.slice(0, 7)); const [editing, setEditing] = useState(false);
  const [collectDays, setCollectDays] = useState(30); const [payDays, setPayDays] = useState(30);
  const data = {
    cashTransactions: useCol('cashTransactions').rows, customers: useCol('customers').rows, agreements: useCol('milkSales').rows, deliveries: useCol('milkDeliveries').rows, customerPayments: useCol('customerPayments').rows,
    expenses: useCol('expenses').rows, expensePayments: useCol('expensePayments').rows, events: useCol('animalEvents').rows, animals: useCol('animals').rows, stockMovements: useCol('stockMovements').rows, production: useCol('milkProduction').rows, cash: [],
  };
  data.cash = data.cashTransactions;
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(`${t.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - i); return d.toISOString().slice(0, 7); });
  const mb = monthBounds(ym); const isCur = ym === t.slice(0, 7); const elapsed = isCur ? Number(t.slice(8, 10)) : mb.days;
  const eco = useMemo(() => milkEconomics(data, { from: mb.from, to: mb.to, currency: 'SYP', stockCostingMode: s.stockCostingMode }), [data.expenses, data.stockMovements, data.deliveries, data.agreements, data.production, ym, s.stockCostingMode]);
  const bv = useMemo(() => budgetVsActual(s.budgetLines || {}, eco.costByCategory, { daysElapsed: elapsed, daysInMonth: mb.days }), [s.budgetLines, eco, elapsed, mb.days]);
  const f = useMemo(() => cashForecast(data, t, { collectDays, payDays }), [data.cashTransactions, data.customers, data.agreements, data.deliveries, data.customerPayments, data.expenses, data.expensePayments, data.events, data.animals, data.stockMovements, collectDays, payDays, t]);
  const hasBudget = bv.totalBudget > 0;
  return (<div>
    <PageHeader title="الموازنة وتوقع النقد" subtitle="ما خطّطت لإنفاقه مقابل ما أنفقته فعلاً، وما سيكون عليه رصيد الصندوق في الأشهر القادمة" />
    <div className="mb-4 flex gap-1.5">{[['budget', 'الموازنة مقابل الفعلي'], ['cash', 'توقع النقد']].map(([k, l]) => <button key={k} className={`btn ${tab === k ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab(k)}>{l}</button>)}</div>

    {tab === 'budget' && <>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <label className="block"><span className="mb-1 block text-xs font-bold text-slate-500">الشهر</span><select className="input sm:w-48" value={ym} onChange={(e) => setYm(e.target.value)}>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></label>
        {can('finalizeSettlement') && <button className="btn btn-ghost" onClick={() => setEditing(true)}>{hasBudget ? 'تعديل الموازنة' : 'وضع الموازنة'}</button>}
      </div>
      {!hasBudget ? <Card><Empty title="لم تُوضع موازنة بعد" hint={can('finalizeSettlement') ? 'اضغط «وضع الموازنة» وحدد مبلغاً شهرياً لكل بند (علف، أجور…).' : 'يضعها مدير النظام.'} /></Card> : <>
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="الموازنة الشهرية" value={<span className="text-base sm:text-xl">{money(bv.totalBudget)}</span>} /><Stat label="الفعلي حتى الآن" value={<span className="text-base sm:text-xl">{money(bv.totalActual)}</span>} tone={bv.totalActual > bv.totalBudget ? 'red' : 'green'} />
          <Stat label="المتبقي" value={<span className="text-base sm:text-xl">{money(round2(bv.totalBudget - bv.totalActual))}</span>} tone={bv.totalBudget - bv.totalActual < 0 ? 'red' : undefined} />
          <Stat label={isCur ? 'التوقع بنهاية الشهر' : 'إجمالي الشهر'} value={<span className="text-base sm:text-xl">{money(bv.totalProjected)}</span>} tone={bv.totalProjected > bv.totalBudget ? 'amber' : 'green'} /></div>
        <Card title={`البنود — ${monthLabel(ym)}${isCur ? ` (مضى ${elapsed} من ${mb.days} يوماً)` : ''}`}>
          <Table rows={bv.rows.map((r) => ({ id: r.key, ...r }))} empty={<Empty title="لا توجد بنود" />} columns={[
            { key: 'k', label: 'البند', render: (r) => <b>{labelOf(r.key)}</b> },
            { key: 'budget', label: 'الموازنة', render: (r) => <span className="num">{r.budget ? fmt(r.budget) : '—'}</span> },
            { key: 'actual', label: 'الفعلي', render: (r) => <b className="num">{fmt(r.actual)}</b> },
            { key: 'bar', label: 'المستخدم', render: (r) => (r.usedPct === null ? '—' : <div className="w-36"><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full ${r.status === 'over' ? 'bg-rose-500' : r.status === 'warn' ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, r.usedPct)}%` }} /></div><div className="num mt-0.5 text-[11px] text-slate-500">{r.usedPct}%</div></div>) },
            { key: 'rem', label: 'المتبقي', render: (r) => (r.budget ? <span className={`num ${r.remaining < 0 ? 'font-bold text-rose-600' : ''}`}>{fmt(r.remaining)}</span> : '—') },
            { key: 'proj', label: isCur ? 'متوقع بنهاية الشهر' : 'الإجمالي', hideMobile: true, render: (r) => <span className="num">{fmt(r.projected)}</span> },
            { key: 'st', label: 'الحالة', render: (r) => <Badge tone={STATUS[r.status][1]}>{STATUS[r.status][0]}</Badge> }]} />
          <p className="mt-2 text-xs text-slate-500">الفعلي = المصروفات التشغيلية بتاريخها، والعلف المرتبط بالمخزون بتكلفة ما استُهلك. التوقع = المصروف حتى اليوم موزَّعاً على أيام الشهر.</p>
        </Card></>}
    </>}

    {tab === 'cash' && <>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
        <label className="block"><span className="mb-1 block text-xs font-bold text-slate-500">تحصيل ذمم العملاء خلال</span><select className="input sm:w-40" value={collectDays} onChange={(e) => setCollectDays(Number(e.target.value))}>{[15, 30, 45, 60].map((x) => <option key={x} value={x}>{x} يوماً</option>)}</select></label>
        <label className="block"><span className="mb-1 block text-xs font-bold text-slate-500">سداد المستحقات خلال</span><select className="input sm:w-40" value={payDays} onChange={(e) => setPayDays(Number(e.target.value))}>{[15, 30, 45, 60].map((x) => <option key={x} value={x}>{x} يوماً</option>)}</select></label>
      </div>
      {f.firstNegative ? <div className="mb-3 rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-700">تنبيه: قد ينفد الصندوق بعد {f.firstNegative.day} يوماً (حوالي {f.firstNegative.date})، وأدنى رصيد متوقع {money(f.low.balance)}. أجّل مصروفاً أو حصّل ديناً قبل ذلك.</div>
        : <div className="mb-3 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-700">الرصيد المتوقع يبقى موجباً خلال 90 يوماً. أدنى رصيد متوقع {money(f.low.balance)} (بعد {f.low.day} يوماً).</div>}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="رصيد الصندوق الآن (ل.س)" value={<span className="text-base sm:text-xl">{money(f.start)}</span>} /><Stat label="ذمم عملاء ستُحصَّل" value={<span className="text-base sm:text-xl">{money(f.receivables)}</span>} tone="green" />
        <Stat label="مستحقات ستُسدَّد" value={<span className="text-base sm:text-xl">{money(f.payables)}</span>} tone="red" /><Stat label="صافي التشغيل اليومي المعتاد" value={<span className="text-base sm:text-xl">{money(f.runRate)}</span>} tone={f.runRate >= 0 ? 'green' : 'red'} /></div>
      <Card title="الرصيد المتوقع">
        <div style={{ width: '100%', height: 240 }} dir="ltr"><ResponsiveContainer><AreaChart data={f.points}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} minTickGap={28} /><YAxis tickFormatter={(v) => (Math.abs(v) >= 1e6 ? `${Math.round(v / 1e6)}م` : v)} width={48} /><Tooltip formatter={(v) => fmt(v)} labelFormatter={(d) => d} /><Area type="monotone" dataKey="balance" stroke="#2f7bd9" fill="#dbeafe" /></AreaChart></ResponsiveContainer></div>
        <div className="mt-3"><Table rows={f.milestones.map((m) => ({ id: m.day, ...m }))} columns={[{ key: 'day', label: 'بعد', render: (r) => `${r.day} يوماً` }, { key: 'date', label: 'التاريخ' }, { key: 'balance', label: 'الرصيد المتوقع', render: (r) => <b className={`num ${r.balance < 0 ? 'text-rose-600' : ''}`}>{fmt(r.balance)}</b> }, { key: 'chg', label: 'التغيّر عن اليوم', render: (r) => <span className={`num ${r.balance - f.start < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{fmt(round2(r.balance - f.start))}</span> }]} /></div>
        <p className="mt-2 text-xs text-slate-500">الرصيد المتوقع = رصيد الصندوق بالليرة الآن + ذمم العملاء (تُحصَّل بالتساوي خلال المدة المختارة) − المستحقات غير المسدَّدة (تُسدَّد خلال مدتها) + صافي التشغيل اليومي المعتاد (إيراد الحليب − المصروفات بتاريخ شرائها، لآخر 30 يوماً) × الأيام. تقدير يتغيّر بتغيّر بياناتك، وليس تعهداً. لا يشمل شراء الحيوانات المخطَّط ولا سحوبات الشركاء. <Link to="/customers" className="font-bold text-brand">ذمم العملاء</Link></p>
      </Card></>}
    {editing && <BudgetEditor lines={s.budgetLines || {}} onClose={() => setEditing(false)} />}
  </div>);
}
