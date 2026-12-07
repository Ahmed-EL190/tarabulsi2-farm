import { Link } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { Users, Milk, ShoppingCart, Wallet, Receipt, PawPrint, Droplets, UserPlus, FileText, Plus, CalendarDays, TrendingUp, Bell, Zap } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, BarChart, Bar, Legend } from 'recharts';
import { Card, Stat, Empty, Table, Badge, fmt, money, today } from '../components/ui';
import { useCol, useSettings, useCustomLists, useStoreStatus } from '../data/db';
import { catLabel } from '../lib/constants';
import { buildAlerts } from '../lib/alerts';
import { useAuth } from '../data/auth';
import { herdState, cashBalances, sumByCurrency, partnerLedger, partnerDebt, herdValue, operatingExpenses, salesLedger, salesTotals, round2, longDateAr, periodProfit, milkEconomics } from '../lib/finance';

const COLORS = ['#2f7bd9', '#8b6fd6', '#f2a23a', '#4caf6a', '#ef5b5b', '#14b8a6'];

// ───────── Period filter ─────────
const PRESETS = [['all', 'كل الأيام'], ['today', 'اليوم'], ['7', 'آخر 7 أيام'], ['30', 'آخر 30 يوم'], ['month', 'هذا الشهر'], ['custom', 'تحديد الأيام']];
const addDays = (iso, n) => { const x = new Date(`${iso}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 86400000) + 1;

function PeriodFilter({ preset, setPreset, cFrom, setCFrom, cTo, setCTo, label }) {
  return (
    <Card>
      <div className="flex items-center gap-2 text-sm font-extrabold text-slate-700"><CalendarDays size={18} className="text-brand" />عرض بيانات:<span className="min-w-0 truncate font-bold text-brand">{label}</span></div>
      <div className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map(([k, l]) => <button key={k} type="button" onClick={() => setPreset(k)} className={`btn !px-3 !py-1.5 ${preset === k ? 'btn-primary' : 'btn-ghost'}`}>{l}</button>)}
      </div>
      {preset === 'custom' && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:max-w-md">
          <label className="block"><span className="mb-1 block text-xs font-bold text-slate-500">من يوم</span><input type="date" dir="ltr" className="input" value={cFrom} max={cTo || undefined} onChange={(e) => setCFrom(e.target.value)} /></label>
          <label className="block"><span className="mb-1 block text-xs font-bold text-slate-500">إلى يوم</span><input type="date" dir="ltr" className="input" value={cTo} min={cFrom || undefined} onChange={(e) => setCTo(e.target.value)} /></label>
          <div className="col-span-2 text-xs text-slate-500">لعرض يوم واحد اختر نفس التاريخ في الخانتين.</div>
        </div>
      )}
    </Card>
  );
}

export default function Dashboard() {
  const s = useSettings(); useCustomLists(); const loadSt = useStoreStatus();
  const prodAll = useCol('milkProduction').rows.filter((r) => !r.voided);
  const ags = useCol('milkSales').rows; const dls = useCol('milkDeliveries').rows;
  const custs = useCol('customers').rows; const exps = useCol('expenses').rows;
  const cash = useCol('cashTransactions').rows; const partners = useCol('partners').rows.filter((p) => !p.voided);
  const ledger = useCol('partnerCapitalTransactions').rows; const events = useCol('animalEvents').rows; const animalsAll = useCol('animals').rows;
  const t = today();
  const stockMv = useCol('stockMovements').rows;
  // معاينة ربح الشهر الحالي والماضي بنفس معادلة التسوية (دالة واحدة مشتركة)
  const prof = useMemo(() => {
    const mFrom = `${t.slice(0, 7)}-01`; const pd = new Date(`${mFrom}T00:00:00Z`); pd.setUTCMonth(pd.getUTCMonth() - 1);
    const data = { agreements: ags, deliveries: dls, expenses: exps, cash, events, animals: animalsAll, stockMovements: stockMv, production: prodAll }; const opt = { currency: 'SYP', stockCostingMode: s.stockCostingMode };
    return { mFrom, cur: periodProfit(data, { ...opt, from: mFrom, to: t }), prev: periodProfit(data, { ...opt, from: pd.toISOString().slice(0, 10), to: addDays(mFrom, -1) }),
      eco: milkEconomics(data, { ...opt, from: mFrom, to: t }), ecoPrev: milkEconomics(data, { ...opt, from: pd.toISOString().slice(0, 10), to: addDays(mFrom, -1) }) };
  }, [ags, dls, exps, cash, events, animalsAll, stockMv, prodAll, s.stockCostingMode, t]);

  // مركز التنبيهات: ما يحتاج انتباهك الآن
  const { can: canDo } = useAuth(); const errLogs = useCol('errorLogs').rows;
  const stockItems = useCol('stockItems').rows; const custPays = useCol('customerPayments').rows; const expPays = useCol('expensePayments').rows;
  const cashAcc = useCol('cashAccounts').rows; const cashCnt = useCol('cashCounts').rows; const settl = useCol('settlements').rows; const [allAlerts, setAllAlerts] = useState(false);
  const alerts = useMemo(() => buildAlerts({ stockItems, stockMovements: stockMv, customers: custs, agreements: ags, deliveries: dls, customerPayments: custPays, expenses: exps, expensePayments: expPays, animals: animalsAll, events, cashAccounts: cashAcc, cashTransactions: cash, cashCounts: cashCnt, settlements: settl, budgetLines: s.budgetLines, production: prodAll, stockCostingMode: s.stockCostingMode, errorLogs: canDo('manageUsers') ? errLogs : [] }, t),
    [stockItems, stockMv, custs, ags, dls, custPays, exps, expPays, animalsAll, events, cashAcc, cash, cashCnt, settl, prodAll, s.budgetLines, s.stockCostingMode, errLogs, canDo, t]);

  // الافتراضي: كل الأيام
  const [preset, setPreset] = useState('all');
  const [cFrom, setCFrom] = useState(''); const [cTo, setCTo] = useState('');
  const [from, to] = useMemo(() => {
    if (preset === 'today') return [t, t];
    if (preset === '7') return [addDays(t, -6), t];
    if (preset === '30') return [addDays(t, -29), t];
    if (preset === 'month') return [`${t.slice(0, 7)}-01`, t];
    if (preset === 'custom') return [cFrom, cTo];
    return ['', ''];
  }, [preset, cFrom, cTo, t]);
  const inR = (date) => !!date && (!from || date >= from) && (!to || date <= to);
  const periodLabel = preset === 'all' ? 'كل الأيام' : preset === 'today' ? 'اليوم' : from && to ? (from === to ? from : `${from} ← ${to}`) : from ? `من ${from}` : to ? `حتى ${to}` : 'كل الأيام';
  const isAll = !from && !to;

  const d = useMemo(() => {
    const prod = prodAll.filter((p) => inR(p.date));
    // ── trend: daily when the span is short, monthly when long ──
    const dates = prodAll.map((p) => p.date).filter(Boolean).sort();
    const spanFrom = from || dates[0] || t; const spanTo = to || (dates.length && dates[dates.length - 1] > t ? dates[dates.length - 1] : t);
    const monthly = daysBetween(spanFrom, spanTo) > 45;
    const keys = []; if (monthly) { let y = +spanFrom.slice(0, 4), m = +spanFrom.slice(5, 7); const ey = +spanTo.slice(0, 4), em = +spanTo.slice(5, 7); while (y < ey || (y === ey && m <= em)) { keys.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } } } else { for (let i = 0; i < daysBetween(spanFrom, spanTo); i++) keys.push(addDays(spanFrom, i)); }
    const kOf = (date) => (monthly ? date.slice(0, 7) : date);
    const tm = Object.fromEntries(keys.map((k) => [k, { day: monthly ? k : k.slice(5), morning: 0, evening: 0, all: 0 }]));
    prod.forEach((p) => { const b = tm[kOf(p.date)]; if (b && ['morning', 'evening', 'all'].includes(p.shift)) b[p.shift] += Number(p.liters) || 0; });
    const trend = keys.map((k) => tm[k]);

    const priceOf = (x) => Number(x.pricePerLiter ?? ags.find((a) => a.id === x.agreementId)?.pricePerLiter ?? 0);
    const live = dls.filter((x) => !x.voided && inR(x.date));
    // المبيعات كلها: حليب + حيوانات + إيرادات أخرى (نفس تعريف تقرير المبيعات)
    const slRows = salesLedger({ deliveries: dls, agreements: ags, animalEvents: events.filter((e) => !animalsAll.find((a) => a.id === e.animalId)?.voided), cashTransactions: cash, customers: custs }, { from: from || undefined, to: to || undefined, currency: 'SYP' });
    const stt = salesTotals(slRows); const salesMilk = round2(stt.byKind.milk.SYP || 0), salesAnimal = round2(stt.byKind.animal.SYP || 0), salesOther = round2(stt.byKind.other.SYP || 0); const salesTotal = round2(stt.total.SYP || 0);
    const byCust = {}; slRows.filter((r) => r.kind === 'milk').forEach((r) => { const c = r.party || '—'; byCust[c] = (byCust[c] || 0) + r.amount; });
    const sales = [...Object.entries(byCust).map(([name, value]) => ({ name: `حليب: ${name}`, value: round2(value) })).sort((a, b) => b.value - a.value).slice(0, 4), ...(salesAnimal > 0 ? [{ name: 'بيع حيوانات', value: salesAnimal }] : []), ...(salesOther > 0 ? [{ name: 'إيرادات أخرى', value: salesOther }] : [])];
    const cat = {}; operatingExpenses(exps, { currency: 'SYP', from: from || undefined, to: to || undefined }).forEach((e) => { cat[e.category] = (cat[e.category] || 0) + Number(e.amount); });
    const expCat = Object.entries(cat).map(([k, v]) => ({ name: catLabel(k), value: v }));
    const bal = cashBalances(cash);
    const byCur = {}; Object.entries(bal).forEach(([k, v]) => { const c = k.split('|')[1]; byCur[c] = round2((byCur[c] || 0) + v); });
    const sh = (n) => prod.filter((p) => p.shift === n).reduce((a, p) => a + Number(p.liters || 0), 0);
    return { trend, monthly, sales, salesTotal, salesMilk, salesAnimal, salesOther, expCat, bal: byCur, morning: sh('morning'), evening: sh('evening'), allday: sh('all'),
      expPeriod: sumByCurrency(operatingExpenses(exps, { from: from || undefined, to: to || undefined }), (e) => e.amount),
      herd: Object.values(herdState(events, animalsAll)).filter((x) => x.active).length, herdCost: herdValue(animalsAll, events).byCurrency.SYP || 0,
      pBal: partners.map((p) => ({ ...p, bal: partnerLedger(p.id, ledger, { currency: 'SYP' }).closing })),
      owed: round2(partners.reduce((a, p) => a + partnerDebt(p.id, ledger).total, 0)),
      recent: [...cash].filter((c) => !c.voided && inR(c.date)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5) };
  }, [prodAll, ags, dls, custs, exps, cash, partners, ledger, events, animalsAll, t, from, to]); // eslint-disable-line
  const cashLine = Object.keys(d.bal).length ? Object.entries(d.bal).map(([c, v]) => money(v, c)).join('  |  ') : money(0);
  const hasProd = d.trend.some((x) => x.morning || x.evening || x.all);
  const long = longDateAr();
  const quick = [['/quick', 'إدخال سريع', Zap], ['/milk-sales', 'تسجيل مبيعات الحليب', ShoppingCart], ['/expenses', 'إضافة مصروف', Receipt], ['/partners', 'تسجيل شريك جديد', UserPlus], ['/animals', 'إضافة حيوان', PawPrint], ['/reports', 'عرض التقارير', FileText]];
  const sfx = isAll ? '' : ` (${preset === 'today' ? 'اليوم' : 'الفترة'})`;
  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="relative overflow-hidden rounded-2xl bg-forest-900 bg-cover bg-center p-4 text-white shadow-card sm:p-6" style={{ backgroundImage: "linear-gradient(90deg,rgba(11,42,29,.88),rgba(11,42,29,.35)),url('/banner.jpg')" }}>
        <div className="text-xs text-emerald-200 sm:text-sm">مرحباً بك في</div>
        <h2 className="text-2xl font-extrabold sm:text-3xl">{s.farmName}</h2>
        <p className="mt-1 text-xs text-emerald-50/90 sm:text-sm">إدارة متكاملة لإنتاج الحليب وتربية الماشية</p>
        <div className="mt-3 inline-block rounded-xl border border-white/25 bg-black/25 px-3 py-1.5 text-xs sm:mt-4 sm:px-4 sm:py-2 sm:text-sm">{long}</div>
      </div>

      {loadSt.loading > 0 && <div className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-800">جارٍ تحميل البيانات… الأرقام ستكتمل خلال لحظات.</div>}
      <Card title={alerts.length ? `تنبيهات تحتاج انتباهك (${alerts.length})` : 'التنبيهات'} icon={Bell}>
        {!alerts.length ? <div className="text-sm font-bold text-emerald-700">لا توجد تنبيهات الآن — كل شيء ضمن الحدود.</div> : <>
          <div className="space-y-2">{(allAlerts ? alerts : alerts.slice(0, 6)).map((a) => { const tone = { red: ['border-rose-200 bg-rose-50 text-rose-900', 'bg-rose-500'], amber: ['border-amber-200 bg-amber-50 text-amber-900', 'bg-amber-500'], blue: ['border-sky-200 bg-sky-50 text-sky-900', 'bg-sky-500'] }[a.level];
            return <Link key={a.id} to={a.link} className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-sm ${tone[0]}`}><span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${tone[1]}`} /><span className="min-w-0"><b>{a.title}</b><span className="block text-xs opacity-80">{a.detail}</span></span></Link>; })}</div>
          {alerts.length > 6 && <button type="button" className="mt-2 text-xs font-bold text-brand" onClick={() => setAllAlerts((x) => !x)}>{allAlerts ? 'إظهار الأهم فقط' : `عرض كل التنبيهات (${alerts.length})`}</button>}</>}
      </Card>
      {(() => {
        const pc = prof.cur, pp = prof.prev; const diff = round2(pc.netProfit - pp.netProfit);
        const lines = [['إيراد الحليب', pc.milkRevenue, true], ['ربح/خسارة بيع المواشي', pc.animalSales], ['دخل آخر', pc.otherIncome], ['المصروفات التشغيلية', -pc.operatingExpenses, true], ['علف/مخزون مستهلك', -pc.stockConsumption], ['خسارة نفوق', pc.deathLoss], ['نتيجة التبادل', pc.exchangeResult]].filter(([, v, always]) => always || v);
        return (<Card title="ربح هذا الشهر (معاينة لحظية)" icon={TrendingUp} action={<Link to="/settlements" className="text-sm font-bold text-brand">فتح التسويات</Link>}>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
            <div><div className={`num text-3xl font-extrabold ${pc.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{money(pc.netProfit)}</div><div className="text-xs text-slate-500">من {prof.mFrom} إلى اليوم</div></div>
            <div className="text-sm text-slate-600">الشهر الماضي: <b className="num">{money(pp.netProfit)}</b> — {diff === 0 ? 'بلا فرق' : diff > 0 ? `هذا الشهر أعلى بـ ${money(diff)}` : `هذا الشهر أقل بـ ${money(-diff)}`}</div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">{lines.map(([k, v]) => <div key={k} className="rounded-lg bg-slate-50 p-2"><div className="text-[11px] text-slate-500">{k}</div><b className={`num text-sm ${v < 0 ? 'text-rose-600' : ''}`}>{fmt(v)}</b></div>)}</div>
          <div className="mt-2 text-xs text-slate-500">معاينة بنفس معادلة التسوية (حليب + بيع المواشي بالنتيجة − المصروفات − نفوق ± تبادل). غير معتمدة ولا تحرك نقداً.{pc.unconsumed > 0 ? ` علف مخزَّن لم يُستهلك: ${money(pc.unconsumed)} (لا يدخل الربح حتى تسجّل استهلاكه).` : ''}</div>
        </Card>);
      })()}
      {(() => {
        const e = prof.eco, pe = prof.ecoPrev; if (e.basisLiters <= 0) return null;
        const dCost = e.costPerLiter !== null && pe.costPerLiter !== null ? round2(e.costPerLiter - pe.costPerLiter) : null;
        const tiles = [['تكلفة اللتر', e.costPerLiter, false], ['متوسط سعر بيع اللتر', e.avgPrice, false], ['هامش الربح للتر', e.margin, true], ['علف لكل لتر', e.feedPerLiter, false]];
        return (<Card title="اقتصاديات الحليب هذا الشهر" icon={Droplets}>
          {e.margin !== null && e.margin < 0 && <div className="mb-3 rounded-lg bg-rose-50 p-2.5 text-sm font-bold text-rose-700">تبيع اللتر بأقل من تكلفته بـ {fmt(-e.margin)} {'ل.س'} — راجع الأسعار أو المصروفات.</div>}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{tiles.map(([k, v, tone]) => <div key={k} className="rounded-lg bg-slate-50 p-2.5"><div className="text-[11px] text-slate-500">{k}</div><b className={`num text-lg ${tone && v !== null ? (v >= 0 ? 'text-emerald-700' : 'text-rose-600') : ''}`}>{v === null ? '—' : fmt(v)}</b></div>)}</div>
          <div className="mt-2 text-xs text-slate-600">
            {e.marginPct !== null && <>الهامش <b className="num">{e.marginPct}%</b> من سعر البيع. </>}{e.feedSharePct !== null && <>العلف <b className="num">{e.feedSharePct}%</b> من التكلفة. </>}
            {dCost !== null && <>مقارنة بالشهر الماضي ({fmt(pe.costPerLiter)}): تكلفة اللتر {dCost === 0 ? 'ثابتة' : dCost > 0 ? <b className="text-rose-600">أعلى بـ {fmt(dCost)}</b> : <b className="text-emerald-700">أقل بـ {fmt(-dCost)}</b>}.</>}
          </div>
          {e.costByCategory.length > 0 && <div className="mt-2 text-xs text-slate-600"><b>من أين تأتي التكلفة؟</b> {e.costByCategory.slice(0, 4).map((c) => `${c.category === '_stock' ? 'علف مستهلك من المخزون' : catLabel(c.category)} ${fmt(c.amount)} (${e.totalCost > 0 ? Math.round(c.amount / e.totalCost * 100) : 0}%)`).join(' · ')}</div>}
          {e.produced > 0 && e.daysElapsed > 0 && e.productionDays < e.daysElapsed * 0.8 && <div className="mt-2 rounded-lg bg-amber-50 p-2 text-xs font-bold text-amber-800">إنتاج الحليب مسجَّل لـ {e.productionDays} يوماً فقط من {e.daysElapsed} يوماً مضت هذا الشهر. الأيام الناقصة تقلّل اللترات وتجعل تكلفة اللتر تبدو أعلى من الحقيقة.</div>}
          <div className="mt-1 text-xs text-slate-400">التكلفة = كل المصروفات التشغيلية (والعلف المستهلك) ÷ {prof.eco.produced > 0 ? `${fmt(e.produced)} لتر منتَجة` : `${fmt(e.delivered)} لتر مباعة (لا يوجد إنتاج مسجَّل)`}. لا تدخل شراء الحيوانات ولا المعدات.</div>
        </Card>);
      })()}
      <PeriodFilter preset={preset} setPreset={setPreset} cFrom={cFrom} setCFrom={setCFrom} cTo={cTo} setCTo={setCTo} label={periodLabel} />

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="شركاء المزرعة" value={partners.length} sub={`مستحق للشركاء (سلف + ثمن بقر): ${money(d.owed)}`} icon={Users} />
        <Stat label={`المصروفات${sfx}`} value={<span className="text-base sm:text-xl">{Object.keys(d.expPeriod).length ? Object.entries(d.expPeriod).map(([c, v]) => money(v, c)).join(' | ') : money(0)}</span>} sub="تشغيلية — بدون سلف الشركاء وسداد القروض" icon={Receipt} tone="red" />
        <Stat className="col-span-2 md:col-span-1" label="الرصيد النقدي (الحالي)" value={<span className="text-base sm:text-lg">{cashLine}</span>} sub="الفعلي في الصندوق: الوارد − الصادر (لكل عملة)" icon={Wallet} tone="amber" />
        <Stat className="col-span-2 md:col-span-1" label={`إجمالي المبيعات${sfx}`} value={money(d.salesTotal)} sub={`حليب ${fmt(d.salesMilk)} + حيوانات ${fmt(d.salesAnimal)}${d.salesOther ? ` + أخرى ${fmt(d.salesOther)}` : ''} (قيمة وليست النقد المقبوض)`} icon={ShoppingCart} tone="purple" />
        <Stat label={isAll ? 'إجمالي إنتاج الحليب' : `إنتاج الحليب${sfx}`} value={`${fmt(d.morning + d.evening + d.allday)} لتر`} sub={`الصباح ${fmt(d.morning)} · المساء ${fmt(d.evening)}${d.allday ? ` · على مدار اليوم ${fmt(d.allday)}` : ''}`} icon={Droplets} tone="green" />
        <Stat label="عدد الأبقار النشطة" value={d.herd} sub={`بالتكلفة: ${money(d.herdCost)}`} icon={PawPrint} tone="blue" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title={`إنتاج الحليب (${isAll ? 'كل الأيام' : periodLabel})${d.monthly ? ' — شهرياً' : ''}`} icon={Milk}>
          {!hasProd ? <Empty title="لا يوجد إنتاج مسجّل" hint={isAll ? 'سجّل أول إنتاج ليظهر الرسم البياني.' : 'لا يوجد إنتاج في هذه الفترة.'}><Link className="btn btn-primary" to="/production"><Plus size={14} />تسجيل إنتاج</Link></Empty> :
            <div className="h-52 sm:h-60" dir="ltr"><ResponsiveContainer><AreaChart data={d.trend} margin={{ left: -18, right: 6, top: 4 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={18} /><YAxis tick={{ fontSize: 11 }} width={44} /><Tooltip /><Legend />
              <Area dataKey="morning" name="الصباح" stroke="#2f7bd9" fill="#2f7bd933" /><Area dataKey="evening" name="المساء" stroke="#4caf6a" fill="#4caf6a33" /><Area dataKey="all" name="على مدار اليوم" stroke="#f2a23a" fill="#f2a23a33" /></AreaChart></ResponsiveContainer></div>}
        </Card>
        <Card title="توزيع المبيعات (حليب + حيوانات + أخرى)">
          {!d.sales.length ? <Empty title="لا توجد عمليات تسليم" hint={isAll ? 'ستظهر المبيعات بعد تسجيل أول تسليم.' : 'لا توجد تسليمات في هذه الفترة.'} /> :
            <div className="h-56 sm:h-60" dir="ltr"><ResponsiveContainer><PieChart><Pie data={d.sales} dataKey="value" nameKey="name" innerRadius={45} outerRadius={72}>{d.sales.map((_, i) => <Cell key={i} fill={COLORS[i % 6]} />)}</Pie><Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></div>}
        </Card>
        <Card title="المصروفات حسب الفئات">
          {!d.expCat.length ? <Empty title="لا توجد مصروفات" hint={isAll ? 'أضف أول مصروف.' : 'لا توجد مصروفات في هذه الفترة.'} /> :
            <div className="h-52 sm:h-60" dir="ltr"><ResponsiveContainer><BarChart data={d.expCat} margin={{ left: -10, right: 6, top: 4 }}><CartesianGrid vertical={false} strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} /><YAxis tick={{ fontSize: 11 }} width={48} /><Tooltip /><Bar dataKey="value" name="المبلغ" fill="#10a36a" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="أحدث المعاملات" action={<Link to="/cash" className="text-sm font-bold text-brand">عرض الكل</Link>}>
          <Table rows={d.recent} empty={<Empty title="لا توجد معاملات" hint={isAll ? 'ستظهر حركات الصندوق هنا.' : 'لا توجد معاملات في هذه الفترة.'} />} columns={[
            { key: 'date', label: 'التاريخ' }, { key: 'type', label: 'النوع', render: (r) => <Badge tone={r.direction === 'in' ? 'green' : 'red'}>{r.type}</Badge> },
            { key: 'description', label: 'الوصف' }, { key: 'amount', label: 'المبلغ', render: (r) => <span className="num font-bold">{money(r.amount, r.currency)}</span> }]} />
        </Card>
        <Card title="أرصدة الشركاء (ل.س)" action={<Link to="/partners" className="text-sm font-bold text-brand">عرض الكل</Link>}>
          <Table rows={d.pBal} empty={<Empty title="لا يوجد شركاء" hint="سجّل الشركاء أولاً."><Link className="btn btn-primary" to="/partners">إضافة شريك</Link></Empty>} columns={[
            { key: 'name', label: 'الشريك' }, { key: 'bal', label: 'الرصيد (مستحق للشريك)', render: (r) => <span className="num font-bold">{money(r.bal)}</span> }]} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 xl:grid-cols-5">
        {quick.map(([to, label, Icon]) => <Link key={to} to={to} className="flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50/60 px-4 py-3 text-sm font-bold text-forest-800 hover:bg-emerald-100">{label}<Icon size={20} /></Link>)}
      </div>
    </div>
  );
}
