import { useMemo, useState } from 'react';
import { ArrowLeftRight, Wallet, HandCoins, ListChecks, Pencil, Ban } from 'lucide-react';
import CrudPage, { FormModal } from '../components/CrudPage';
import ExportButtons from '../components/ExportButtons';
import { Card, Table, Badge, Empty, PageHeader, Stat, Modal, money, fmt, today } from '../components/ui';
import { useCol, useSettings, useCustomLists, saveRecord, commit, voidRecord } from '../data/db';
import { payExpense, addExpenseWithPayment, updateExpenseSynced, updateExpensePayment, voidExpensePayment, updateCustomerPayment, voidCustomerPayment, addCustomCategory, transferCash, addOtherIncome, createLoan, repayLoan, finalizeSettlement, partnerMovement, voidExpenseCascade, voidSettlement, voidDistribution, voidCashTransactions, linkExpensesToPartners, updateLedgerEntry, voidLedgerEntry, saveExpenseEdit, updateCashMovement, cashKind } from '../data/ops';
import { useAuth } from '../data/auth';
import { countDiff, countAdjustmentTx, periodProfit, monthLabel, capitalOf, stockCosting, allocateProfitByHalves, partnerInvestment, cashBalances, cashFlowSummary, expensePosition, loanPosition, partnerLedger, profitAndLoss, allocateProfit, validateShares, customerPosition, netCustomerBalance, animalPLInputs, findOrphanCash, round2, sumByCurrency } from '../lib/finance';
import { numOf, lightNum } from '../lib/num';
import { CURRENCIES, METHODS, allExpenseCategories, allIncomeCategories, incomeCatLabel, NEW_CAT, catLabel, CASH_AR, PARTNER_EXPENSE_CATS } from '../lib/constants';

const cur = { name: 'currency', label: 'العملة', type: 'select', options: CURRENCIES, required: true, default: 'SYP' };
const acct = { name: 'accountId', label: 'الصندوق / الحساب', type: 'rel', col: 'cashAccounts' };

// ───────── الصندوق والحسابات
/** جرد الصندوق: تعدّ ما في يدك فعلاً وتقارنه برصيد النظام؛ الفرق يُسجَّل، ومدير النظام يسوّيه بحركة صندوق معلَّمة. */
function CashCount({ accounts, bal }) {
  const { user, can } = useAuth(); const counts = useCol('cashCounts').rows.filter((x) => !x.voided);
  const [m, setM] = useState(null); const [counted, setCounted] = useState(''); const [notes, setNotes] = useState(''); const [adj, setAdj] = useState(false); const [err, setErr] = useState('');
  const items = Object.entries(bal).map(([k, v]) => { const [accountId, currency] = k.split('|'); return { key: k, accountId, currency, system: v, name: accounts.find((a) => a.id === accountId)?.name }; }).filter((x) => x.name);
  const tOf = (c) => `${c.date}|${String(c.createdAt?.seconds || 0).padStart(12, '0')}`;
  const lastOf = (a, cu) => counts.filter((x) => x.accountId === a && x.currency === cu).sort((p, q) => tOf(q).localeCompare(tOf(p)))[0];
  const daysAgo = (d) => Math.floor((Date.parse(`${today()}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 86400000);
  const diff = m && counted !== '' ? countDiff(numOf(counted), m.system) : null;
  const open = (it) => { setM(it); setCounted(''); setNotes(''); setAdj(false); setErr(''); };
  const save = async () => {
    try {
      if (counted === '' || !Number.isFinite(numOf(counted))) throw new Error('أدخل المبلغ الفعلي الموجود في الصندوق');
      const cn = numOf(counted); const d = countDiff(cn, m.system);
      const rec = { accountId: m.accountId, currency: m.currency, date: today(), countedAmount: cn, systemBalance: m.system, difference: d, notes, countedByName: user.name || user.email || '', adjusted: false };
      if (adj && d !== 0) { if (!can('finalizeSettlement')) throw new Error('تسوية الفرق لمدير النظام فقط'); await commit(user, [{ col: 'cashCounts', data: { ...rec, adjusted: true } }, { col: 'cashTransactions', data: countAdjustmentTx({ accountId: m.accountId, currency: m.currency, diff: d, date: today() }) }]); }
      else await saveRecord(user, 'cashCounts', rec);
      setM(null);
    } catch (e) { setErr(e.message); }
  };
  return (<>
    {!items.length ? <Card><Empty title="لا توجد صناديق" hint="أنشئ صندوقاً وأدخل رصيده من تبويب الحسابات." /></Card> :
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.map((it) => { const l = lastOf(it.accountId, it.currency); const old = !l || daysAgo(l.date) > 7;
        return (<div key={it.key} className={`rounded-xl border bg-white p-3 ${old ? 'border-amber-300' : 'border-slate-200'}`}>
          <div className="flex items-start justify-between gap-2"><b>{it.name}</b><span className="text-xs text-slate-400">{it.currency}</span></div>
          <div className="mt-1 text-xs text-slate-500">رصيد النظام</div><div className="num text-xl font-extrabold">{fmt(it.system)}</div>
          <div className={`mt-1 text-xs ${old ? 'font-bold text-amber-700' : 'text-slate-500'}`}>{l ? `آخر جرد ${l.date} (قبل ${daysAgo(l.date)} يوم): ${Number(l.difference) === 0 ? 'مطابق' : `فرق ${fmt(l.difference)}${l.adjusted ? ' — سُوّي' : ' — لم يُسوَّ'}`}` : 'لم يُجرَد بعد'}</div>
          {can('create') && <button className="btn btn-primary mt-2 w-full !py-1.5 text-sm" onClick={() => open(it)}>جرد الآن</button>}
        </div>); })}</div>}
    <Card title="سجل الجرد"><Table rows={[...counts].sort((p, q) => tOf(q).localeCompare(tOf(p)))} empty={<Empty title="لا يوجد جرد مسجَّل" hint="اعدّ النقد في يدك وسجّله لتكتشف أي عجز أو زيادة مبكراً." />} columns={[
      { key: 'date', label: 'التاريخ' }, { key: 'a', label: 'الصندوق', render: (r) => accounts.find((x) => x.id === r.accountId)?.name || '—' },
      { key: 'sys', label: 'رصيد النظام', render: (r) => <span className="num">{fmt(r.systemBalance)} {r.currency}</span> }, { key: 'cn', label: 'الفعلي', render: (r) => <b className="num">{fmt(r.countedAmount)}</b> },
      { key: 'df', label: 'الفرق', render: (r) => <Badge tone={Number(r.difference) === 0 ? 'green' : Number(r.difference) > 0 ? 'blue' : 'red'}><span className="num">{Number(r.difference) === 0 ? 'مطابق' : `${Number(r.difference) > 0 ? '+' : '−'}${fmt(Math.abs(r.difference))}`}</span></Badge> },
      { key: 'ad', label: 'التسوية', render: (r) => (Number(r.difference) === 0 ? '—' : r.adjusted ? 'سُوّي بحركة صندوق' : <span className="font-bold text-amber-700">لم يُسوَّ</span>) },
      { key: 'by', label: 'بواسطة', render: (r) => r.countedByName || '—' }, { key: 'n', label: 'ملاحظات', render: (r) => r.notes || '—' }]} /></Card>
    {m && <Modal open onClose={() => setM(null)} title={`جرد ${m.name} (${m.currency})`}>
      <div className="space-y-3 text-sm">
        {err && <div className="rounded-lg bg-rose-50 p-2 font-bold text-rose-700">{err}</div>}
        <div className="rounded-lg bg-slate-50 p-3">رصيد النظام الآن: <b className="num">{fmt(m.system)} {m.currency}</b></div>
        <label className="block"><span className="mb-1 block text-xs font-bold text-slate-500">المبلغ الفعلي الذي عددته في يدك *</span><input type="text" inputMode="decimal" dir="ltr" className="input" value={counted} onChange={(e) => setCounted(lightNum(e.target.value))} /></label>
        {diff !== null && <div className={`rounded-lg p-3 font-bold ${diff === 0 ? 'bg-emerald-50 text-emerald-700' : diff > 0 ? 'bg-sky-50 text-sky-800' : 'bg-rose-50 text-rose-700'}`}>{diff === 0 ? 'مطابق للنظام' : diff > 0 ? `زيادة في الصندوق: ${fmt(diff)}` : `عجز في الصندوق: ${fmt(-diff)}`}</div>}
        <label className="block"><span className="mb-1 block text-xs font-bold text-slate-500">ملاحظات (سبب الفرق إن عرفته)</span><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        {diff !== null && diff !== 0 && (can('finalizeSettlement') ? <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5"><input type="checkbox" className="mt-1" checked={adj} onChange={(e) => setAdj(e.target.checked)} /><span>سوِّ الفرق الآن بحركة صندوق ({diff > 0 ? 'داخل' : 'خارج'} {fmt(Math.abs(diff))}) ليصير رصيد النظام مساوياً للفعلي. تبقى الحركة ظاهرة ومعلَّمة «تسوية فرق جرد».</span></label> : <div className="text-xs text-slate-500">سيُسجَّل الفرق فقط. تسويته بحركة صندوق لمدير النظام.</div>)}
        <div className="flex justify-end gap-2 pt-1"><button className="btn btn-ghost" onClick={() => setM(null)}>إلغاء</button><button className="btn btn-primary" onClick={save}>حفظ الجرد</button></div>
      </div></Modal>}
  </>);
}

export function Cash() {
  const { user, can } = useAuth();
  const [tab, setTab] = useState('bal'); const [m, setM] = useState(null); const [ed, setEd] = useState(null); const lists = useCustomLists();
  const allTx = useCol('cashTransactions').rows; const custPays = useCol('customerPayments').rows; const expPays = useCol('expensePayments').rows; const expenses = useCol('expenses').rows; const ledgerRows = useCol('partnerCapitalTransactions').rows;
  const animalsAll = useCol('animals').rows; const eventsAll = useCol('animalEvents').rows; const loansAll = useCol('partnerLoans').rows; const repsAll = useCol('partnerLoanRepayments').rows; const [orphOpen, setOrphOpen] = useState(false); const [orphErr, setOrphErr] = useState('');
  const orphans = findOrphanCash({ cash: allTx, expensePays: expPays, expenses, custPays, animals: animalsAll, ledger: ledgerRows, events: eventsAll });
  const accounts = useCol('cashAccounts').rows.filter((a) => !a.voided); const txs = useCol('cashTransactions').rows.filter((t) => !t.voided);
  const bal = cashBalances(txs); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [c, setC] = useState('SYP'); const s = useSettings();
  const flow = cashFlowSummary(txs, { from, to, currency: c });
  const shown = txs.filter((t) => (!from || t.date >= from) && (!to || t.date <= to)).sort((a, b) => b.date.localeCompare(a.date));
  const acctName = (id) => accounts.find((a) => a.id === id)?.name || '—';
  // أي حركات يمكن تعديلها هنا؟ دفعات العملاء ودفعات المصروفات (تتحدّث مع أصلها)، والإيراد الآخر والرصيد الافتتاحي. الباقي يُعدَّل من صفحته.
  const kindOf = (t) => (t.customerPaymentId || t.expensePaymentId || t.ledgerEntryId || (t.type === 'loan_received' && t.loanId) ? cashKind(t) : (['other_income', 'opening_balance'].includes(t.type) ? 'direct' : null));
  const links = { cash: allTx, ledger: ledgerRows, reps: repsAll };
  const lctx = { ledger: ledgerRows, cash: allTx, loans: loansAll, reps: repsAll, events: eventsAll, animals: animalsAll, pays: expPays, expenses };
  const D = { name: 'date', label: 'التاريخ', type: 'date', required: true }, AM = { name: 'amount', label: 'المبلغ', type: 'number', required: true, positive: true }, AC = { ...acct, label: 'الصندوق / الحساب', required: true };
  // كل بيانات الحركة قابلة للتعديل (التاريخ، المبلغ، الصندوق، الطريقة، البيان) وتتزامن معها السجلات المرتبطة
  const edFields = { cust: [D, AM, AC, { name: 'method', label: 'طريقة الدفع', type: 'select', options: METHODS, default: 'cash' }, { name: 'note', label: 'ملاحظة / بيان', type: 'text' }],
    exp: [D, AM, AC, { name: 'note', label: 'ملاحظة / بيان', type: 'text' }], direct: [D, AM, AC, { name: 'category', label: 'بند الإيراد', type: 'select', options: allIncomeCategories(), showIf: () => ed?.type === 'other_income' }, { name: 'description', label: 'البيان', type: 'text' }],
    partner: [D, AM, AC, { name: 'note', label: 'ملاحظة / بيان', type: 'text' }], loan: [D, AM, AC, { name: 'note', label: 'ملاحظة / بيان', type: 'text' }] };
  const ledgerOf = (t) => (t.type === 'loan_received' ? ledgerRows.find((e) => !e.voided && e.type === 'loan_given' && e.loanId === t.loanId) : ledgerRows.find((e) => e.id === t.ledgerEntryId));
  const edDefaults = (t) => { const k = kindOf(t); const base = { date: t.date, amount: t.amount, accountId: t.accountId || '' };
    if (k === 'cust') { const p = custPays.find((x) => x.id === t.customerPaymentId); return { ...base, method: p?.method || t.method || 'cash', note: p?.note || t.description || '' }; }
    if (k === 'exp') { const p = expPays.find((x) => x.id === t.expensePaymentId); return { ...base, note: p?.note || t.description || '' }; }
    if (k === 'partner' || k === 'loan') return { ...base, note: ledgerOf(t)?.note || t.description || '' };
    return { ...base, description: t.description || '', ...(t.type === 'other_income' ? { category: t.category || 'other' } : {}) }; };
  const saveEd = (d) => updateCashMovement(user, ed, d, { custPays, expPays, expenses, ledger: ledgerRows, cash: allTx, loans: loansAll, reps: repsAll, events: eventsAll, animals: animalsAll });
  const voidEd = async (t) => { const why = prompt('سبب الإلغاء؟ (تبقى الحركة في سجل التدقيق)'); if (!why) return; const k = kindOf(t);
    if (k === 'cust') { const p = custPays.find((x) => x.id === t.customerPaymentId); return p ? voidCustomerPayment(user, p, allTx, why) : voidRecord(user, 'cashTransactions', t.id, why); }
    if (k === 'exp') { const p = expPays.find((x) => x.id === t.expensePaymentId); return p ? voidExpensePayment(user, p, links, why) : voidRecord(user, 'cashTransactions', t.id, why); }
    if (k === 'partner' || k === 'loan') { const le = ledgerOf(t); try { return le ? await voidLedgerEntry(user, le, lctx, why) : voidRecord(user, 'cashTransactions', t.id, why); } catch (e) { alert(e.message); return undefined; } }
    return voidRecord(user, 'cashTransactions', t.id, why); };
  const report = { farm: s.farmName, title: 'دفتر الصندوق', from, to, currency: c, columns: [{ key: 'date', label: 'التاريخ', type: 'date' }, { key: 'typeAr', label: 'النوع' }, { key: 'acct', label: 'الحساب' }, { key: 'description', label: 'البيان' }, { key: 'cur', label: 'العملة' }, { key: 'inAmt', label: 'وارد', type: 'money' }, { key: 'outAmt', label: 'صادر', type: 'money' }],
    rows: shown.filter((t) => t.currency === c).map((t) => ({ ...t, typeAr: t.type === 'other_income' && t.category && t.category !== 'other' ? `إيراد: ${incomeCatLabel(t.category)}` : (CASH_AR[t.type] || t.type), acct: acctName(t.accountId), cur: t.currency, inAmt: t.direction === 'in' ? Number(t.amount) : 0, outAmt: t.direction === 'out' ? Number(t.amount) : 0 })) };
  report.totals = { inAmt: round2(report.rows.reduce((a, r) => a + r.inAmt, 0)), outAmt: round2(report.rows.reduce((a, r) => a + r.outAmt, 0)) };
  return (
    <div>
      <PageHeader title="الصندوق والحسابات" subtitle="كل عملة وكل حساب برصيد منفصل — التحويلات الداخلية ليست دخلاً ولا مصروفاً">
        {can('create') && <><button className="btn btn-ghost" onClick={() => setM('transfer')}><ArrowLeftRight size={16} />تحويل بين حسابين</button><button className="btn btn-primary" onClick={() => setM('income')}>إيراد آخر</button></>}
      </PageHeader>
      <div className="mb-3 flex flex-wrap gap-2 [&>.btn]:flex-1 sm:[&>.btn]:flex-none">{[['bal', 'الأرصدة'], ['tx', 'الحركات'], ['count', 'جرد الصندوق'], ['acc', 'الحسابات']].map(([k, l]) => <button key={k} className={`btn ${tab === k ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      {orphans.length > 0 && <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm"><span className="font-bold text-red-700">{orphans.length} حركة في الصندوق أصلها (مصروف / دفعة / حيوان...) ملغى لكنها ما زالت تُحسب وتظهر في الكشف والـ PDF.</span>{can('voidFinancial') && <button className="btn btn-danger" onClick={() => setOrphOpen(true)}>مراجعة وإلغاء</button>}</div>}
      {orphOpen && <Modal open onClose={() => setOrphOpen(false)} title="حركات صندوق بلا أصل" wide>
        <p className="mb-2 text-xs text-slate-500">هذه حركات بقيت في الصندوق بعد إلغاء ما يخصّها. إلغاؤها يصحّح الرصيد ويختفي من الكشف.</p>
        {orphErr && <div className="mb-2 text-sm font-bold text-red-600">{orphErr}</div>}
        <Table rows={orphans.map((o) => ({ id: o.tx.id, date: o.tx.date, type: CASH_AR[o.tx.type] || o.tx.type, amount: o.tx.amount, cur: o.tx.currency, desc: o.tx.description || '', reason: o.reason }))} columns={[{ key: 'date', label: 'التاريخ' }, { key: 'type', label: 'النوع' }, { key: 'amount', label: 'المبلغ', render: (r) => <b className="num">{money(r.amount, r.cur)}</b> }, { key: 'desc', label: 'البيان', hideMobile: true }, { key: 'reason', label: 'السبب', render: (r) => <Badge tone="red">{r.reason}</Badge> }]} />
        <button className="btn btn-danger mt-3 w-full sm:w-auto" onClick={async () => { setOrphErr(''); try { if (confirm(`إلغاء ${orphans.length} حركة؟`)) { await voidCashTransactions(user, orphans.map((o) => o.tx), 'حركة يتيمة: أصلها ملغى'); setOrphOpen(false); } } catch (e) { setOrphErr(e.message); } }}>إلغاء كل الحركات اليتيمة ({orphans.length})</button>
      </Modal>}
      {tab === 'bal' && (accounts.length === 0 ? <Card><Empty title="لا توجد صناديق أو حسابات" hint="أنشئ أول صندوق وأدخل رصيده الافتتاحي من تبويب الحسابات." /></Card> :
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{accounts.flatMap((a) => { const keys = Object.keys(bal).filter((k) => k.startsWith(a.id + '|')); return (keys.length ? keys : [`${a.id}|SYP`]).map((k) => <Stat key={k} label={`${a.name} (${k.split('|')[1]})`} value={money(bal[k] || 0, k.split('|')[1])} icon={Wallet} />); })}</div>)}
      {tab === 'count' && <CashCount accounts={accounts} bal={bal} />}
      {tab === 'tx' && <Card>
        <div className="mb-3 flex flex-wrap items-end gap-2"><select className="input w-full sm:w-24" value={c} onChange={(e) => setC(e.target.value)}>{CURRENCIES.map(([v]) => <option key={v}>{v}</option>)}</select><input type="date" className="input w-full sm:w-40" value={from} onChange={(e) => setFrom(e.target.value)} /><input type="date" className="input w-full sm:w-40" value={to} onChange={(e) => setTo(e.target.value)} /><ExportButtons report={report} /></div>
        <div className="mb-3 grid gap-2 sm:grid-cols-3"><Stat label={`إجمالي الوارد ${c}`} value={fmt(flow.totalIn)} tone="green" /><Stat label={`إجمالي الصادر ${c}`} value={fmt(flow.totalOut)} tone="red" /><Stat label="الصافي" value={fmt(flow.net)} /></div>
        <div className="mb-3 rounded-xl border border-slate-100 p-3"><div className="mb-2 text-sm font-extrabold text-slate-700">تفصيل الوارد والصادر حسب النوع (هنا تعرف الرصيد جاي منين)</div>
          <Table rows={[...Object.entries(flow.inflow).map(([k, v]) => ({ id: 'i' + k, k, dir: 'وارد', v })), ...Object.entries(flow.outflow).map(([k, v]) => ({ id: 'o' + k, k, dir: 'صادر', v }))]} empty={<Empty title="لا توجد حركات في الفترة" />}
            columns={[{ key: 'k', label: 'النوع', render: (r) => CASH_AR[r.k] || r.k }, { key: 'dir', label: 'الاتجاه', render: (r) => <Badge tone={r.dir === 'وارد' ? 'green' : 'red'}>{r.dir}</Badge> }, { key: 'v', label: `المبلغ (${c})`, render: (r) => <b className="num">{fmt(r.v)}</b> }]} /></div>
        <Table rows={report.rows} empty={<Empty title="لا توجد حركات" />} columns={[...report.columns.map((x) => ({ ...x, render: x.type === 'money' ? (r) => <span className="num">{r[x.key] ? fmt(r[x.key]) : '—'}</span> : undefined })),
          { key: '_a', label: '', render: (r) => { const k = kindOf(r); if (!k) return <span className="text-xs text-slate-400" title="عدّلها من صفحتها الأصلية">من صفحتها</span>; return <div className="flex gap-1">{can('update') && <button className="rounded p-1.5 hover:bg-slate-100" title="تعديل" onClick={() => setEd(r)}><Pencil size={15} /></button>}{can('voidFinancial') && <button className="rounded p-1.5 text-rose-600 hover:bg-rose-50" title="إلغاء الحركة" onClick={() => voidEd(r)}><Ban size={15} /></button>}</div>; } }]} />
        {ed && <FormModal open onClose={() => setEd(null)} title={`تعديل حركة: ${CASH_AR[ed.type] || ed.type}`} fields={edFields[kindOf(ed)]} defaults={edDefaults(ed)} onSubmit={saveEd} />}</Card>}
      {tab === 'acc' && <CrudPage title="الحسابات" col="cashAccounts" searchKeys={['name']} fields={[{ name: 'name', label: 'اسم الصندوق / الحساب', type: 'text', required: true }, { name: 'kind', label: 'النوع', type: 'select', required: true, options: [['cash', 'صندوق نقدي'], ['bank', 'حساب بنكي']], default: 'cash' }, { name: 'openingBalance', label: 'رصيد افتتاحي (اختياري)', type: 'number', min: 0 }, { name: 'openingCurrency', label: 'عملة الرصيد الافتتاحي', type: 'select', options: CURRENCIES, default: 'SYP' }, { name: 'openingDate', label: 'تاريخ الرصيد الافتتاحي', type: 'date' }]}
        create={async (u, d) => { const { openingBalance, openingCurrency, openingDate, ...rest } = d; const [id] = await commit(u, [{ col: 'cashAccounts', data: rest }]);
          if (Number(openingBalance) > 0) await commit(u, [{ col: 'cashTransactions', data: { date: openingDate || today(), type: 'opening_balance', direction: 'in', amount: Number(openingBalance), currency: openingCurrency || 'SYP', accountId: id, description: 'رصيد افتتاحي' } }]); }}
        cols={() => [{ key: 'name', label: 'الاسم' }, { key: 'kind', label: 'النوع', render: (r) => (r.kind === 'bank' ? 'بنك' : 'صندوق') }]} />}
      <FormModal open={m === 'transfer'} onClose={() => setM(null)} title="تحويل بين حسابين" fields={[{ name: 'date', label: 'التاريخ', type: 'date', required: true }, { name: 'fromAccountId', label: 'من', type: 'rel', col: 'cashAccounts', required: true }, { name: 'toAccountId', label: 'إلى', type: 'rel', col: 'cashAccounts', required: true }, { name: 'amount', label: 'المبلغ', type: 'number', required: true, positive: true }, cur, { name: 'description', label: 'البيان', type: 'text' }]}
        defaults={{ date: today(), currency: 'SYP' }} onSubmit={(d) => { if (d.fromAccountId === d.toAccountId) throw new Error('اختر حسابين مختلفين'); return transferCash(user, d); }} />
      <FormModal open={m === 'income'} onClose={() => setM(null)} title="إيراد آخر" fields={[{ name: 'date', label: 'التاريخ', type: 'date', required: true }, { name: 'category', label: 'بند الإيراد', type: 'select', required: true, options: [...allIncomeCategories(), NEW_CAT], default: 'other' }, { name: 'newCategory', label: 'اسم بند الإيراد الجديد', type: 'text', showIf: (v) => v.category === '__new__' }, { ...acct, required: true }, { name: 'amount', label: 'المبلغ', type: 'number', required: true, positive: true }, cur, { name: 'description', label: 'البيان (اختياري — يظهر اسم البند لو تركته فارغاً)', type: 'text' }]}
        defaults={{ date: today(), currency: 'SYP', category: 'other' }} onSubmit={async (d) => { const { newCategory, ...rest } = d; if (rest.category === '__new__') rest.category = await addCustomCategory(user, 'income', newCategory, lists.income); return addOtherIncome(user, { ...rest, description: String(rest.description || '').trim() || incomeCatLabel(rest.category) }); }} />
    </div>
  );
}

// ───────── المصروفات
/** دفعات مصروف واحد: تعديل تاريخ/مبلغ أو إلغاء — حركة الصندوق ترافق التعديل تلقائياً. */
function ExpensePaymentsModal({ expense, onClose }) {
  const { user, can } = useAuth();
  const pays = useCol('expensePayments').rows; const cash = useCol('cashTransactions').rows; const ledger = useCol('partnerCapitalTransactions').rows;
  const accounts = useCol('cashAccounts').rows; const partners = useCol('partners').rows; const reps = useCol('partnerLoanRepayments').rows;
  const [ed, setEd] = useState(null);
  const mine = pays.filter((p) => p.expenseId === expense.id && !p.voided).sort((a, b) => a.date.localeCompare(b.date));
  const pos = expensePosition(expense, pays); const links = { cash, ledger, reps };
  return (
    <Modal open onClose={onClose} title={`دفعات: ${expense.description}`} wide>
      <div className="mb-3 grid grid-cols-3 gap-2"><Stat label="المستحق" value={<span className="text-base">{fmt(expense.amount)}</span>} /><Stat label="المدفوع" value={<span className="text-base">{fmt(pos.paid)}</span>} tone="green" /><Stat label="المتبقي" value={<span className="text-base">{fmt(pos.outstanding)}</span>} tone="red" /></div>
      <div className="mb-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">تاريخ المصروف: <b>{expense.date}</b> — تاريخ الدفع هو اللي بيظهر في «الصندوق والحسابات». عدّل تاريخ الدفعة هنا لو اتدفعت في يوم تاني.</div>
      <Table rows={mine} empty={<Empty title="لا توجد دفعات" hint="المصروف غير مدفوع بعد." />} columns={[
        { key: 'date', label: 'تاريخ الدفع' }, { key: 'amount', label: 'المبلغ', render: (p) => <b className="num">{fmt(p.amount)}</b> },
        { key: 'src', label: 'المصدر', render: (p) => (p.source === 'partner' ? `الشريك: ${partners.find((x) => x.id === p.partnerId)?.name || '—'}` : `الصندوق: ${accounts.find((x) => x.id === p.accountId)?.name || '—'}`) },
        { key: '_a', label: '', render: (p) => <div className="flex gap-1">
          {can('update') && <button className="rounded p-1.5 hover:bg-slate-100" title="تعديل" onClick={() => setEd(p)}><Pencil size={15} /></button>}
          {can('voidFinancial') && <button className="rounded p-1.5 text-rose-600 hover:bg-rose-50" title="إلغاء الدفعة" onClick={async () => { const why = prompt('سبب إلغاء الدفعة؟'); if (why) await voidExpensePayment(user, p, links, why); }}><Ban size={15} /></button>}</div> }]} />
      {ed && <FormModal open onClose={() => setEd(null)} title="تعديل دفعة مصروف" fields={[{ name: 'date', label: 'تاريخ الدفع', type: 'date', required: true }, { name: 'amount', label: 'المبلغ', type: 'number', required: true, positive: true }, ed.source === 'partner' ? { name: 'partnerId', label: 'الشريك الذي دفع', type: 'rel', col: 'partners', required: true } : { ...acct, label: 'الصندوق الذي دُفع منه', required: true }, { name: 'note', label: 'ملاحظة / بيان', type: 'text' }]}
        defaults={{ date: ed.date, amount: ed.amount, accountId: ed.accountId || '', partnerId: ed.partnerId || '', note: ed.note || '' }} onSubmit={(d) => updateExpensePayment(user, expense, pays, ed, links, d)} />}
    </Modal>
  );
}

/** مصروفات قديمة من نوع (سحب شريك / سلف شريك / سداد أصل قرض) لم تُقيَّد في حساب شريك ← اربطها بالشريك الصحيح. */
function LinkPartnerExpenses() {
  const { user, can } = useAuth(); const expenses = useCol('expenses').rows; const pays = useCol('expensePayments').rows; const ledger = useCol('partnerCapitalTransactions').rows; const loans = useCol('partnerLoans').rows; const reps = useCol('partnerLoanRepayments').rows; const partners = useCol('partners').rows.filter((p) => !p.voided);
  const [open, setOpen] = useState(false); const [sel, setSel] = useState({}); const [err, setErr] = useState('');
  const pending = expenses.filter((e) => !e.voided && PARTNER_EXPENSE_CATS[e.category] && !e.partnerAccountId && !ledger.some((l) => !l.voided && l.expenseId === e.id && Object.values(PARTNER_EXPENSE_CATS).includes(l.type))).sort((a, b) => a.date.localeCompare(b.date));
  if (!pending.length || !can('update')) return null;
  const guess = (e) => partners.find((p) => e.workerName && (p.name.includes(e.workerName) || e.workerName.includes(p.name)))?.id || (partners.length === 1 ? partners[0].id : '');
  const who = (e) => sel[e.id] ?? guess(e);
  const run = async (items) => { setErr(''); try { await linkExpensesToPartners(user, items, { pays, ledger, loans, repayments: reps }); } catch (e) { setErr(e.message); } };
  return (<><button className="btn btn-ghost" onClick={() => setOpen(true)}>ربط مصروفات الشركاء بحساباتهم ({pending.length})</button>
    {open && <Modal open onClose={() => setOpen(false)} title="مصروفات شركاء غير مقيّدة في حساباتهم" wide>
      <p className="mb-2 text-xs text-slate-500">سحب شريك ← يُقيَّد «سحب» في حسابه · سلفة شريك ← «سلفة أخذها» · سداد أصل قرض ← يُنقص أصل سلفته ويُقيَّد سداد. اختر الشريك لكل صف.</p>
      {err && <div className="mb-2 text-sm font-bold text-red-600">{err}</div>}
      <Table rows={pending} columns={[{ key: 'date', label: 'التاريخ' }, { key: 'category', label: 'النوع', render: (r) => catLabel(r.category) }, { key: 'description', label: 'البيان', hideMobile: true }, { key: 'amount', label: 'المبلغ', render: (r) => <b className="num">{money(r.amount, r.currency)}</b> },
        { key: 'p', label: 'الشريك', render: (r) => <select className="input !py-1" value={who(r)} onChange={(e) => setSel({ ...sel, [r.id]: e.target.value })}><option value="">— اختر —</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select> },
        { key: '_a', label: '', render: (r) => <button className="btn btn-ghost !px-2.5 !py-1 text-xs" onClick={() => run([{ expense: r, partnerId: who(r) }])}>ربط</button> }]} />
      <button className="btn btn-primary mt-3 w-full sm:w-auto" onClick={() => { if (confirm(`ربط ${pending.length} مصروف بحسابات الشركاء المختارين؟`)) run(pending.map((e) => ({ expense: e, partnerId: who(e) }))); }}>ربط الكل</button>
    </Modal>}</>);
}
export function Expenses() {
  const { user } = useAuth(); const [pay, setPay] = useState(null); const [pm, setPm] = useState(null); const lists = useCustomLists();
  const ctx = () => ({ pays: useCol('expensePayments').rows, cash: useCol('cashTransactions').rows, ledger: useCol('partnerCapitalTransactions').rows, loans: useCol('partnerLoans').rows, reps: useCol('partnerLoanRepayments').rows, stock: useCol('stockMovements').rows, items: useCol('stockItems').rows, customers: useCol('customers').rows });
  const months = [...new Set(useCol('expenses').rows.filter((r) => !r.voided && /^\d{4}-\d{2}/.test(r.date || '')).map((r) => r.date.slice(0, 7)))].sort().reverse().map((m) => [m, monthLabel(m)]);
  const stockNames = (c) => Object.fromEntries((c.items || []).map((i) => [i.id, i.name]));
  return (<>
    <CrudPage title="المصروفات" subtitle="فلتر بالفئة وحالة الدفع. المصروف المستحق ≠ المدفوع. الدفع من حساب أو من شريك (دون تكرار المصروف)" col="expenses" searchKeys={['description', 'supplierName']} useCtx={ctx} defaults={{ payDate: '' }} extraHeader={<LinkPartnerExpenses />}
      onVoid={(u, r, c, why) => voidExpenseCascade(u, r, c, why)}
      editIntro={(rec, c) => { const pos = expensePosition(rec, c.pays); const mv = (c.stock || []).find((m) => m.expenseId === rec.id && !m.voided); return <div className="grid grid-cols-2 gap-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 text-sm sm:grid-cols-4"><div><div className="text-xs text-slate-500">المبلغ</div><b className="num">{fmt(rec.amount)} {rec.currency}</b></div><div><div className="text-xs text-slate-500">المدفوع</div><b className="num">{fmt(pos.paid)}</b></div><div><div className="text-xs text-slate-500">المتبقي</div><b className="num">{fmt(pos.outstanding)}</b></div><div><div className="text-xs text-slate-500">المخزون المرتبط</div><b>{mv ? `${mv.itemName || ''} +${fmt(mv.qty)}` : '—'}</b></div></div>; }}
      filters={[{ key: '_m', label: 'الشهر', allLabel: 'كل الشهور', options: months, test: (r, v) => String(r.date || '').startsWith(v) }, { key: 'category', label: 'الفئة', options: allExpenseCategories(), allLabel: 'كل الفئات' }, { key: '_st', label: 'حالة الدفع', allLabel: 'الكل', options: [['paid', 'مدفوع'], ['partial', 'مدفوع جزئياً'], ['unpaid', 'غير مدفوع']], test: (r, v, c) => expensePosition(r, c.pays || []).status === v }]}
      summary={(rows, { pays = [] }) => { const lst = (o) => (Object.keys(o).length ? Object.entries(o).map(([c, v]) => money(v, c)).join(' | ') : money(0)); return rows.length ? <div className="mb-1 grid grid-cols-2 gap-3 sm:grid-cols-3"><Stat label="عدد المصروفات المعروضة" value={rows.length} /><Stat label="إجمالي المستحق" value={<span className="text-base sm:text-xl">{lst(sumByCurrency(rows, (r) => r.amount))}</span>} tone="red" /><Stat className="col-span-2 sm:col-span-1" label="غير المدفوع منها" value={<span className="text-base sm:text-xl">{lst(sumByCurrency(rows, (r) => expensePosition(r, pays).outstanding))}</span>} tone="amber" /></div> : null; }}
      fields={[{ name: 'date', label: 'تاريخ المصروف / الفاتورة', type: 'date', required: true }, { name: 'category', label: 'الفئة', type: 'select', required: true, options: [...allExpenseCategories(), NEW_CAT], default: 'feed' }, { name: 'newCategory', label: 'اسم الفئة الجديدة', type: 'text', showIf: (v) => v.category === '__new__' }, { name: 'description', label: 'الوصف', type: 'text', required: true }, { name: 'amount', label: 'المبلغ', type: 'number', required: true, positive: true }, cur,
        { name: 'stockItemId', label: 'صنف المخزون (اختياري — مثلاً شراء علف: تُضاف الكمية للمخزون تلقائياً)', type: 'rel', col: 'stockItems', optLabel: (r) => `${r.name}${r.unit ? ` (${r.unit})` : ''}`, showIf: (v) => !PARTNER_EXPENSE_CATS[v.category] },
        { name: 'stockQty', label: 'الكمية المشتراة (بوحدة الصنف)', type: 'number', min: 0, showIf: (v) => !PARTNER_EXPENSE_CATS[v.category] && !!v.stockItemId },
        { name: 'supplierId', label: 'المورّد من «العملاء والديون المدينة» (يظهر المصروف في كشف حسابه)', type: 'rel', col: 'customers' },
        { name: 'supplierName', label: 'مورّد آخر / المستلم (اسم حر — يُتجاهل لو اخترت مورّداً من القائمة)', type: 'text' }, { name: 'animalId', label: 'رقم الحيوان (للعلاج، اختياري)', type: 'rel', col: 'animals', optLabel: (r) => r.tag + (r.name ? ' - ' + r.name : '') }, { name: 'partnerAccountId', label: 'الشريك (يُقيَّد في حسابه — يُدفع فوراً من الصندوق)', type: 'rel', col: 'partners', showIf: (v) => !!PARTNER_EXPENSE_CATS[v.category] }, { name: 'workerName', label: 'اسم العامل / الشريك (للسلف)', type: 'text' }, { name: 'activity', label: 'النشاط المرتبط', type: 'text' }, { name: 'notes', label: 'ملاحظات', type: 'textarea' },
        { name: 'payNow', label: 'الدفع', type: 'select', required: true, default: 'no', options: [['no', 'غير مدفوع (آجل) — يُدفع لاحقاً'], ['full', 'مدفوع بالكامل الآن'], ['partial', 'مدفوع جزئياً الآن']] },
        { name: 'paidAmount', label: 'المبلغ المدفوع (للدفع الجزئي فقط)', type: 'number', min: 0 },
        { name: 'payDate', label: 'تاريخ الدفع الفعلي (اتركه فارغاً = نفس تاريخ المصروف)', type: 'date' },
        { name: 'source', label: 'مصدر الدفع (عند الدفع الآن)', type: 'select', default: 'account', options: [['account', 'من صندوق/حساب المزرعة'], ['partner', 'دفعه شريك من ماله']] },
        { ...acct, label: 'الصندوق (عند الدفع من المزرعة)' }, { name: 'partnerId', label: 'الشريك (إن دفع الشريك)', type: 'rel', col: 'partners' }]}
      createOnlyFields={['payNow', 'paidAmount', 'payDate', 'source', 'accountId', 'partnerId']}
      create={async (u, d, c) => { const { payNow, paidAmount, payDate, source, accountId, partnerId, newCategory, ...exp } = d; if (exp.supplierId) exp.supplierName = c.customers?.find((x) => x.id === exp.supplierId)?.name || exp.supplierName || ''; if (exp.category === '__new__') exp.category = await addCustomCategory(u, 'expense', newCategory, lists.expense); await addExpenseWithPayment(u, exp, { payNow, paidAmount, payDate, source, accountId, partnerId, loans: c.loans, repayments: c.reps, stockItemName: stockNames(c)[exp.stockItemId] || '' }); }}
      update={async (u, d, e, c) => { const { newCategory, ...rest } = d; if (rest.supplierId) rest.supplierName = c.customers?.find((x) => x.id === rest.supplierId)?.name || rest.supplierName || ''; if (rest.category === '__new__') rest.category = await addCustomCategory(u, 'expense', newCategory, lists.expense); return saveExpenseEdit(u, e, rest, { ...c, stockNames: stockNames(c) }); }}
      cols={({ pays }) => [{ key: 'date', label: 'التاريخ' }, { key: 'category', label: 'الفئة', render: (r) => catLabel(r.category) }, { key: 'description', label: 'الوصف' }, { key: 'supplierName', label: 'المورّد' }, { key: 'amount', label: 'المستحق', render: (r) => <span className="num">{money(r.amount, r.currency)}</span> },
        { key: 'paid', label: 'المدفوع', render: (r) => <span className="num">{fmt(expensePosition(r, pays).paid)}</span> }, { key: 'out', label: 'المتبقي', render: (r) => <b className="num">{fmt(expensePosition(r, pays).outstanding)}</b> },
        { key: 'st', label: 'الحالة', render: (r) => { const s = expensePosition(r, pays).status; return <Badge tone={s === 'paid' ? 'green' : s === 'partial' ? 'amber' : 'red'}>{{ paid: 'مدفوع', partial: 'جزئي', unpaid: 'غير مدفوع', overpaid: 'زائد' }[s]}</Badge>; } }]}
      rowActions={(r, ctx) => { const pays = ctx.pays; return <>
        {expensePosition(r, pays).outstanding > 0 && <button className="rounded p-1.5 hover:bg-slate-100" title="تسجيل دفعة" onClick={() => setPay({ e: r, pays, ctx })}><HandCoins size={15} /></button>}
        {expensePosition(r, pays).paid > 0 && <button className="rounded p-1.5 hover:bg-slate-100" title="الدفعات (تعديل التاريخ / إلغاء)" onClick={() => setPm(r)}><ListChecks size={15} /></button>}</>; }} />
    {pm && <ExpensePaymentsModal expense={pm} onClose={() => setPm(null)} />}
    {pay && <FormModal open onClose={() => setPay(null)} title={`دفع مصروف: ${pay.e.description}`} submitLabel="تسجيل الدفع" defaults={{ date: today(), source: 'account', amount: expensePosition(pay.e, pay.pays).outstanding }}
      fields={[{ name: 'date', label: 'تاريخ الدفع', type: 'date', required: true }, { name: 'amount', label: `المبلغ (المتبقي ${fmt(expensePosition(pay.e, pay.pays).outstanding)})`, type: 'number', required: true, positive: true }, { name: 'source', label: 'مصدر الدفع', type: 'select', required: true, options: [['account', 'من صندوق/حساب المزرعة'], ['partner', 'دفعه شريك من ماله الشخصي']] }, acct, { name: 'partnerId', label: 'الشريك (إن دفع الشريك)', type: 'rel', col: 'partners' }]}
      onSubmit={(d) => { if (d.source === 'account' && !d.accountId) throw new Error('اختر الصندوق'); if (d.source === 'partner' && !d.partnerId) throw new Error('اختر الشريك'); return payExpense(user, pay.e, pay.pays, d, { loans: pay.ctx?.loans, repayments: pay.ctx?.reps }); }} />}
  </>);
}

// ───────── سلف الشركاء للمزرعة (بلا فوائد)
export function Loans() {
  const { user, can } = useAuth(); const [rep, setRep] = useState(null); const [open, setOpen] = useState(false);
  const loans = useCol('partnerLoans').rows.filter((l) => !l.voided); const reps = useCol('partnerLoanRepayments').rows; const partners = useCol('partners').rows;
  const name = (id) => partners.find((p) => p.id === id)?.name || '—';
  const rows = loans.map((l) => ({ ...l, pos: loanPosition(l, reps) })).sort((a, b) => String(b.disbursementDate).localeCompare(String(a.disbursementDate)));
  const summary = partners.filter((p) => !p.voided).map((p) => { const ls = rows.filter((l) => l.partnerId === p.id && l.currency === 'SYP');
    return { id: p.id, name: p.name, borrowed: round2(ls.reduce((a, l) => a + Number(l.principal), 0)), repaid: round2(ls.reduce((a, l) => a + l.pos.principalRepaid, 0)), rem: round2(ls.reduce((a, l) => a + l.pos.outstandingPrincipal, 0)) }; }).filter((r) => r.borrowed > 0);
  return (
    <div>
      <PageHeader title="سلف الشركاء للمزرعة" subtitle="مبلغ نقدي يسلّفه الشريك للمزرعة ويستردّه لاحقاً — بلا فوائد. يدخل الصندوق ويُقيَّد في حسابه، وتسدّده من هنا أو من صفحة الشركاء.">{can('create') && <button className="btn btn-primary" onClick={() => setOpen(true)}>سلفة جديدة</button>}</PageHeader>
      {summary.length > 0 && <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{summary.map((r) => <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm"><b>{r.name}</b><div className="mt-1 text-xs text-slate-500">سلّف <span className="num">{fmt(r.borrowed)}</span> · سُدِّد <span className="num">{fmt(r.repaid)}</span></div><div className="mt-0.5 font-bold">المتبقي له: <span className={`num ${r.rem > 0 ? 'text-rose-600' : ''}`}>{fmt(r.rem)}</span></div></div>)}</div>}
      <Card title="السلف"><Table rows={rows} empty={<Empty title="لا توجد سلف" hint="اضغط «سلفة جديدة» عندما يسلّف شريك المزرعة مبلغاً." />} columns={[
        { key: 'p', label: 'الشريك', render: (r) => <b>{name(r.partnerId)}</b> }, { key: 'disbursementDate', label: 'التاريخ' },
        { key: 'principal', label: 'المبلغ', render: (r) => <span className="num">{money(r.principal, r.currency)}</span> },
        { key: 'rp', label: 'المسدّد', render: (r) => <span className="num">{fmt(r.pos.principalRepaid)}</span> },
        { key: 'op', label: 'المتبقي', render: (r) => <b className="num">{fmt(r.pos.outstandingPrincipal)}</b> },
        { key: 'st', label: 'الحالة', render: (r) => <Badge tone={r.pos.status === 'closed' ? 'gray' : 'green'}>{r.pos.status === 'closed' ? 'مسدَّدة' : 'قائمة'}</Badge> },
        { key: '_a', label: '', render: (r) => can('create') && r.pos.status === 'active' && <button className="btn btn-ghost py-1" onClick={() => setRep(r)}>سداد</button> }]} /></Card>
      <FormModal open={open} onClose={() => setOpen(false)} title="سلفة من شريك للمزرعة" fields={[{ name: 'partnerId', label: 'الشريك', type: 'rel', col: 'partners', required: true }, { name: 'disbursementDate', label: 'التاريخ', type: 'date', required: true }, { name: 'principal', label: 'المبلغ', type: 'number', required: true, positive: true }, cur, { ...acct, label: 'يدخل في صندوق', required: true }, { name: 'notes', label: 'ملاحظات', type: 'textarea' }]}
        defaults={{ disbursementDate: today(), currency: 'SYP' }} onSubmit={(d) => createLoan(user, { ...d, agreementDate: d.disbursementDate, interestRate: 0 })} />
      {rep && <FormModal open onClose={() => setRep(null)} title={`سداد سلفة ${name(rep.partnerId)}`} fields={[{ name: 'date', label: 'التاريخ', type: 'date', required: true }, { name: 'principalAmount', label: `المبلغ (المتبقي ${fmt(rep.pos.outstandingPrincipal)})`, type: 'number', required: true, positive: true }, { ...acct, label: 'يخرج من صندوق', required: true }]}
        defaults={{ date: today(), principalAmount: rep.pos.outstandingPrincipal }} onSubmit={(d) => { const p = Number(d.principalAmount || 0); if (p <= 0) throw new Error('أدخل مبلغاً'); if (p > rep.pos.outstandingPrincipal + 0.005) throw new Error('المبلغ أكبر من المتبقي'); return repayLoan(user, rep, { date: d.date, principalAmount: p, interestAmount: 0, accountId: d.accountId }); }} />}
    </div>
  );
}

// ───────── التسويات
/** حالة قفل الفترات (بعد اعتماد التسوية) + تعديله لمدير النظام. */
function LockBar() {
  const { user, can } = useAuth(); const st = useSettings(); const [open, setOpen] = useState(false);
  return (<>
    <div className={`mb-4 flex flex-wrap items-center gap-2 rounded-xl border p-3 text-sm ${st.lockedThrough ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
      <span>{st.lockedThrough ? <>الفترات حتى <b className="num">{st.lockedThrough}</b> مقفلة بعد اعتماد التسوية: لا يُضاف فيها سجل ولا يُعدَّل ولا يُلغى إلا بفتحها من مدير النظام.</> : 'لا توجد فترة مقفلة بعد. تُقفل الفترة تلقائياً عند اعتماد تسوية.'}</span>
      {can('finalizeSettlement') && <button className="btn btn-ghost ms-auto !py-1 text-xs" onClick={() => setOpen(true)}>تعديل القفل</button>}
    </div>
    {open && <FormModal open onClose={() => setOpen(false)} title="قفل الفترات" fields={[{ name: 'lockedThrough', label: 'مقفلة حتى تاريخ (اتركه فارغاً لفتح كل الفترات)', type: 'date' }, { name: 'lockNote', label: 'السبب (يُسجَّل في سجل التدقيق)', type: 'text', required: true }]}
      defaults={{ lockedThrough: st.lockedThrough || '', lockNote: '' }} onSubmit={async (d) => { await saveRecord(user, 'settings', { lockedThrough: d.lockedThrough || '', lockNote: d.lockNote }, 'main'); setOpen(false); }} />}
  </>);
}

export function Settlements() {
  const { user, can } = useAuth(); const s = useSettings(); useCustomLists();
  const [from, setFrom] = useState(`${new Date().getFullYear()}-01-01`); const [to, setTo] = useState(today()); const [c, setC] = useState('SYP'); const [err, setErr] = useState(''); const [dist, setDist] = useState(null); const [see, setSee] = useState(null);
  const partners = useCol('partners').rows.filter((p) => !p.voided && p.status !== 'inactive'); const led = useCol('partnerCapitalTransactions').rows; const hist = useCol('settlements').rows.filter((h) => !h.voided);
  const ags = useCol('milkSales').rows, dls = useCol('milkDeliveries').rows, exps = useCol('expenses').rows, epays = useCol('expensePayments').rows, pays = useCol('customerPayments').rows, custs = useCol('customers').rows;
  const cash = useCol('cashTransactions').rows, events = useCol('animalEvents').rows, animals = useCol('animals').rows, loans = useCol('partnerLoans').rows, reps = useCol('partnerLoanRepayments').rows;
  const stockMv = useCol('stockMovements').rows;
  const asExpense = s.animalPurchaseAsExpense !== false;
  const lastTo = hist.filter((h) => (h.currency || 'SYP') === c).map((h) => h.to).sort().pop() || '';
  const clash = hist.find((h) => (h.currency || 'SYP') === c && !(to < h.from || from > h.to));
  const calc = useMemo(() => {
    const ap = animalPLInputs(events, animals, asExpense);
    const pl = periodProfit({ agreements: ags, deliveries: dls, expenses: exps, cash, events, animals, stockMovements: stockMv }, { from, to, currency: c, stockCostingMode: s.stockCostingMode });
    const unconsumed = pl.unconsumed;
    // الذمم حتى تاريخ نهاية الفترة (وليس حتى اليوم)
    const cc = (x) => (x.currency || 'SYP') === c; const upTo = (x) => !x.date || x.date <= to;
    const nets = custs.map((cu) => netCustomerBalance(cu.id, { agreements: ags.filter((x) => cc(x) && upTo(x)), deliveries: dls.filter(upTo), payments: pays.filter((x) => cc(x) && upTo(x)) }, c === 'SYP' ? cu.openingBalance : 0));
    const recv = round2(nets.filter((v) => v > 0).reduce((a, v) => a + v, 0)); const custCredit = round2(-nets.filter((v) => v < 0).reduce((a, v) => a + v, 0)); // صافي كل عميل = كشف حسابه (بعد خصم دفعاته المقدمة)
    const payable = round2(exps.filter((e) => !e.voided && (e.currency || 'SYP') === c && e.date <= to).reduce((a, e) => a + expensePosition(e, epays.filter(upTo)).outstanding, 0));
    const loanBal = round2(loans.filter((l) => !l.voided && l.currency === c).reduce((a, l) => a + loanPosition(l, reps, to).outstandingPrincipal, 0));
    const shares = validateShares(partners); const prevDist = round2(led.filter((e) => e.type === 'profit_distribution' && e.currency === c && !e.voided && e.date <= to).reduce((a, e) => a + Number(e.amount), 0));
    const capital = round2(led.filter((e) => ['capital_contribution', 'additional_capital'].includes(e.type) && e.currency === c && !e.voided && e.date <= to).reduce((a, e) => a + Number(e.amount), 0));
    // رأس مال كل شريك = ثمن البقر + المعدات التي دفعها، مرجَّحاً بأيام وجوده في الفترة
    const inv = Object.fromEntries(partners.map((p) => [p.id, capitalOf(p.id, { ledger: led, expenses: exps, animals }, { currency: c, from, to })]));
    let alloc = null, allocErr = ''; try { if (partners.length) alloc = allocateProfitByHalves(pl.netProfit, partners, Object.fromEntries(Object.entries(inv).map(([k, v]) => [k, v.total]))); } catch (e) { allocErr = e.message; }
    return { pl, recv, custCredit, payable, loanBal, shares, prevDist, capital, alloc, allocErr, inv, unconsumed, capUnit: Object.values(inv)[0]?.unit || c };
  }, [ags, dls, exps, epays, pays, custs, cash, events, animals, loans, reps, led, partners, from, to, c, asExpense, s.stockCostingMode, stockMv]);
  const allPartners = useCol('partners').rows; const name = (id) => allPartners.find((p) => p.id === id)?.name || '—';
  const distributedFor = (stId, pid) => round2(led.filter((e) => e.type === 'profit_distribution' && e.settlementId === stId && e.partnerId === pid && !e.voided).reduce((a, e) => a + Number(e.amount), 0));
  const finalize = async () => { setErr(''); try { if (!confirm('تأكيد اعتماد التسوية؟ سيتم قيد تخصيص الأرباح في دفاتر الشركاء (بدون أي حركة نقدية).')) return; await finalizeSettlement(user, { from, to, currency: c, ...calc.pl, receivables: calc.recv, payables: calc.payable, loanBalances: calc.loanBal, capital: calc.capital, previousDistributions: calc.prevDist, allocBreakdown: calc.alloc.breakdown }, partners, hist, calc.alloc.allocations.map((a) => ({ partnerId: a.partnerId, amount: a.amount, group: a.group, capital: a.capital, ratioPct: a.ratioPct })), s.lockedThrough || ''); } catch (e) { setErr(e.message); } };
  const lines = [
    ['إيراد الحليب (التسليمات)', calc.pl.milkRevenue], ...((calc.pl.otherIncomeByCat || []).length > 1 || ((calc.pl.otherIncomeByCat || [])[0] && calc.pl.otherIncomeByCat[0].category !== 'other') ? calc.pl.otherIncomeByCat.map((x) => [`إيراد: ${incomeCatLabel(x.category)}`, x.amount]) : [['إيرادات أخرى', calc.pl.otherIncome]]), ['ربح/خسارة بيع المواشي (سعر البيع − سعر الشراء)', calc.pl.animalSales], ['إجمالي الإيراد', calc.pl.revenue, 'b'],
    ['مصروفات التشغيل (كلها — بدون شراء الحيوانات)', calc.pl.operatingExpenses], ['إجمالي المصروفات', calc.pl.totalExpenses, 'b'],
    ...(calc.pl.stockConsumption ? [['يضاف إلى المصروفات: علف/مخزون مستهلك بالمتوسط المرجّح (بدل شرائه)', calc.pl.stockConsumption, 'i']] : []),
    ...(calc.pl.exchangeResult ? [['نتيجة تبادل الحيوانات على المزرعة (ربح +/ خسارة −)', calc.pl.exchangeResult]] : []),
    ...(calc.pl.deathLoss ? [['خسارة نفوق الحيوانات (سعر شرائها)', calc.pl.deathLoss]] : []),
    ['صافي الربح / الخسارة', calc.pl.netProfit, 'net'],
    ['ذمم العملاء — عليهم لنا (صافي بعد خصم دفعاتهم المقدمة)', calc.recv, 'i'], ['أرصدة دائنة للعملاء — لهم علينا', calc.custCredit, 'i'], ['ذمم الموردين — مصروفات غير مسددة', calc.payable, 'i'], ['أرصدة قروض الشركاء (أصل)', calc.loanBal, 'i'], ['توزيعات نقدية سابقة', calc.prevDist, 'i']];
  const stDists = see ? led.filter((e) => e.type === 'profit_distribution' && e.settlementId === see.id && !e.voided).sort((a, b) => a.date.localeCompare(b.date)) : [];
  return (
    <div>
      <PageHeader title="تسويات وتوزيع الأرباح" subtitle="التخصيص (قيد محاسبي) منفصل عن التوزيع النقدي الفعلي" />
      <LockBar />
      <Card title="احتساب مقترح من السجلات الفعلية">
        <div className="mb-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
          <label className="block"><span className="mb-1 block text-xs font-bold text-slate-500">من</span><input type="date" dir="ltr" className="input sm:w-40" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="block"><span className="mb-1 block text-xs font-bold text-slate-500">إلى</span><input type="date" dir="ltr" className="input sm:w-40" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label className="col-span-2 block sm:col-span-1"><span className="mb-1 block text-xs font-bold text-slate-500">العملة</span><select className="input sm:w-24" value={c} onChange={(e) => setC(e.target.value)}>{CURRENCIES.map(([v]) => <option key={v}>{v}</option>)}</select></label>
        </div>
        {lastTo && <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">آخر تسوية معتمدة ({c}) حتى <b>{lastTo}</b><button type="button" className="btn btn-ghost !px-2.5 !py-1 text-xs" onClick={() => { const d = new Date(`${lastTo}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); setFrom(d.toISOString().slice(0, 10)); setTo(today()); }}>ابدأ من اليوم التالي لها</button></div>}
        {clash && <div className="mb-3 rounded-lg bg-red-50 p-3 text-sm font-bold text-red-700">هذه الفترة تتداخل مع تسوية معتمدة ({clash.from} ← {clash.to}). اعتمادها سيكرّر توزيع الأرباح على نفس الأيام، لذلك الاعتماد معطّل.</div>}
        <Table rows={lines.map(([l, v, k], i) => ({ id: i, l, v, k }))} columns={[{ key: 'l', label: 'البند', render: (r) => <span className={r.k === 'b' || r.k === 'net' ? 'font-extrabold' : r.k === 'i' ? 'text-slate-500' : ''}>{r.l}</span> }, { key: 'v', label: `المبلغ (${c})`, render: (r) => <b className={`num ${r.k === 'net' ? (r.v >= 0 ? 'text-emerald-700' : 'text-rose-600') : ''}`}>{fmt(r.v)}</b> }]} />
        <div className="mt-2 text-xs text-slate-500">صافي الربح = كل المبيعات (حليب + حيوانات + أخرى) − كل المصروفات التشغيلية. شراء الحيوانات لا يدخل في الأرباح.</div>
        {calc.unconsumed > 0 && <div className="mt-3 rounded-lg bg-sky-50 p-3 text-sm text-sky-900">مخزون مشترى لم يُستهلك بعد: <b className="num">{fmt(calc.unconsumed)} {c}</b> — لا يدخل الأرباح حتى تسجّل استهلاكه (صادر) من «الأعلاف والمخزون». إن لم تسجّل الاستهلاك بانتظام ستبدو الأرباح أعلى من الحقيقة.</div>}
        {calc.allocErr && <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-bold text-amber-800">{calc.allocErr} — حدّد «مجموعة الأرباح» للشريك من صفحة الشركاء.</div>}
        {calc.pl.netProfit < 0 && <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-bold text-amber-800">الفترة خاسرة: التخصيص سيُسجَّل بالسالب على حصص الشركاء (خصم من أرصدتهم) ولا يمكن توزيعه نقدياً.</div>}
        {calc.alloc && <><h4 className="mb-1 mt-4 font-bold">التخصيص المقترح (50% / 50%)</h4>
          <div className="mb-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-900">① نصف {calc.alloc.allocations.filter((a) => a.group === 'owners').map((a) => name(a.partnerId)).join(' و')}: <b className="num">{fmt(calc.alloc.breakdown.ownersHalf)}</b><div className="text-xs opacity-80">يُقسم بينهم بنسبة رأس مال كل واحد (بقر + معدات)</div></div>
            <div className="rounded-lg bg-slate-50 p-2">② نصف {calc.alloc.allocations.filter((a) => a.group === 'side').map((a) => name(a.partnerId)).join(' و') || 'شركاء الربح فقط'}: <b className="num">{fmt(calc.alloc.breakdown.sideHalf)}</b><div className="text-xs text-slate-500">يُقسم بينهم بالتساوي (25% لكل واحد من إجمالي الربح)</div></div>
          </div>
          <Table rows={calc.alloc.allocations.map((a) => ({ id: a.partnerId, ...a }))} columns={[
            { key: 'n', label: 'الشريك', render: (r) => name(r.partnerId) },
            { key: 'g', label: 'المجموعة', render: (r) => (r.group === 'owners' ? 'ملكية' : 'ربح فقط') },
            { key: 'cap', label: 'رأس ماله (متوسط مرجّح بالأيام)', render: (r) => (r.group === 'owners' ? <span className="num">{fmt(r.capital)}</span> : '—') },
            { key: 'pct', label: 'نسبته داخل نصف مجموعته', render: (r) => `${r.ratioPct}%` },
            { key: 'tot', label: 'من إجمالي الربح', render: (r) => <span className="num">{calc.pl.netProfit ? `${round2(r.amount / calc.pl.netProfit * 100)}%` : '—'}</span> },
            { key: 'amount', label: 'الحصة', render: (r) => <b className="num">{fmt(r.amount)}</b> }]} />
          {calc.alloc.breakdown.ownersBasis !== 'capital' && <div className="mt-2 rounded-lg bg-amber-50 p-2 text-xs font-bold text-amber-800">لا يوجد رأس مال مسجَّل لشركاء الملكية حتى {to} فالقسمة {calc.alloc.breakdown.ownersBasis === 'ownership' ? 'بحسب نسبة الملكية المسجَّلة' : 'بالتساوي'}. سجّل شراء البقر/المعدات على حساب الشريك لتُحسب النسبة تلقائياً.</div>}
          <div className="mt-2 text-xs text-slate-500">نسبة كل شريك ملكية = رأس ماله ÷ مجموع رأس مال الملاك (حتى نهاية الفترة). رأس المال = ثمن البقر + المعدات التي دفعها من ماله، محسوباً بمتوسط الأيام التي كان فيها داخل الفترة.</div></>}
        {err && <div className="mt-2 text-sm font-bold text-red-600">{err}</div>}
        <div className="mt-4">{can('finalizeSettlement') ? <button className="btn btn-primary w-full sm:w-auto" disabled={!calc.alloc || !!clash || from > to} onClick={finalize}>اعتماد التسوية (مدير النظام)</button> : <span className="text-sm text-slate-500">اعتماد التسوية متاح لمدير النظام فقط.</span>}</div>
      </Card>
      <Card title="سجل التسويات" className="mt-4"><Table rows={[...hist].sort((a, b) => (b.to || '').localeCompare(a.to || ''))} empty={<Empty title="لا توجد تسويات معتمدة" />} columns={[{ key: 'from', label: 'من' }, { key: 'to', label: 'إلى' }, { key: 'currency', label: 'العملة' }, { key: 'netProfit', label: 'صافي الربح', render: (r) => <span className="num">{fmt(r.netProfit)}</span> },
        { key: 'al', label: 'الحصص (الموزّع / المتبقي)', render: (r) => <div className="space-y-0.5">{(r.allocations || []).map((a) => { const d = distributedFor(r.id, a.partnerId); return <div key={a.partnerId} className="text-xs"><b>{name(a.partnerId)}</b>: <span className="num">{fmt(a.amount)}</span> — موزّع <span className="num">{fmt(d)}</span> — متبقٍ <b className="num">{fmt(round2(a.amount - d))}</b></div>; })}</div> },
        { key: '_a', label: '', render: (r) => <div className="flex flex-wrap gap-1">{can('create') && <button className="btn btn-ghost !px-2.5 !py-1 text-xs" onClick={() => setDist(r)}>توزيع نقدي</button>}<button className="btn btn-ghost !px-2.5 !py-1 text-xs" onClick={() => setSee(r)}>التوزيعات</button>
          {can('finalizeSettlement') && <button className="btn btn-danger !px-2.5 !py-1 text-xs" onClick={async () => { const why = prompt('سبب إلغاء التسوية؟ (يُلغى قيد تخصيص الأرباح)'); if (!why) return; try { await voidSettlement(user, r, led, why); } catch (e) { alert(e.message); } }}>إلغاء التسوية</button>}</div> }]} /></Card>
      {dist && (() => { const opts = (dist.allocations || []).map((a) => [a.partnerId, round2(a.amount - distributedFor(dist.id, a.partnerId))]).filter(([, rem]) => rem > 0);
        return <FormModal open onClose={() => setDist(null)} title={`توزيع نقدي من تسوية ${dist.from} ← ${dist.to}`} submitLabel="تسجيل التوزيع"
          fields={[{ name: 'partnerId', label: 'الشريك (المتبقي من حصته في هذه التسوية)', type: 'select', required: true, options: opts.length ? opts.map(([id, rem]) => [id, `${name(id)} — المتبقي ${fmt(rem)}`]) : [['', 'لا توجد حصص متبقية للتوزيع']] }, { name: 'date', label: 'التاريخ', type: 'date', required: true }, { name: 'amount', label: 'المبلغ', type: 'number', required: true, positive: true }, { ...acct, required: true }]} defaults={{ date: today(), partnerId: '', amount: '' }}
          onSubmit={(d) => { const al = (dist.allocations || []).find((a) => a.partnerId === d.partnerId); if (!al) throw new Error('الشريك ليس ضمن هذه التسوية'); const rem = round2(al.amount - distributedFor(dist.id, d.partnerId)); if (Number(d.amount) > rem + 0.005) throw new Error(`المبلغ أكبر من المتبقي من حصة الشريك في هذه التسوية (${fmt(rem)})`); return partnerMovement(user, { ...d, type: 'profit_distribution', currency: dist.currency, settlementId: dist.id }); }} />; })()}
      {see && <Modal open onClose={() => setSee(null)} title={`توزيعات تسوية ${see.from} ← ${see.to}`}>
        <Table rows={stDists} empty={<Empty title="لا توجد توزيعات نقدية بعد" />} columns={[{ key: 'date', label: 'التاريخ' }, { key: 'p', label: 'الشريك', render: (r) => name(r.partnerId) }, { key: 'amount', label: 'المبلغ', render: (r) => <b className="num">{fmt(r.amount)}</b> },
          { key: '_a', label: '', render: (r) => can('voidFinancial') && <button className="rounded p-1.5 text-rose-600 hover:bg-rose-50" title="إلغاء التوزيع" onClick={async () => { const why = prompt('سبب إلغاء التوزيع؟ (تُلغى حركة الصندوق أيضاً)'); if (why) await voidDistribution(user, r, cash, why); }}><Ban size={15} /></button> }]} />
      </Modal>}
    </div>
  );
}
