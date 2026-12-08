// الإدخال السريع للعمال: شاشة بأزرار كبيرة لأكثر ما يُسجَّل كل يوم.
import { useState } from 'react';
import { Milk, Wheat, TriangleAlert, Truck } from 'lucide-react';
import { Modal, PageHeader, Empty, Card, fmt, today } from '../components/ui';
import AnimalPicker from '../components/AnimalPicker';
import { useCol, saveRecord, commit, nextNumber, newId } from '../data/db';
import { useAuth } from '../data/auth';
import { recordAnimalEvent } from '../data/ops';
import { herdState } from '../lib/finance';
import { numOf, lightNum } from '../lib/num';
import { CURRENCIES } from '../lib/constants';
import { SHIFTS, productionConflict, stockLevel, feedOutError, openAgreements, remainingQty } from '../lib/quickEntry';

const BIG = 'input !py-3 text-lg';
function Field({ label, children }) { return <label className="block"><span className="mb-1 block text-sm font-bold text-slate-600">{label}</span>{children}</label>; }

export function QuickEntry() {
  const { user, can } = useAuth(); const [task, setTask] = useState(null); const [done, setDone] = useState(''); const [err, setErr] = useState('');
  const prod = useCol('milkProduction').rows, items = useCol('stockItems').rows.filter((i) => !i.voided), mv = useCol('stockMovements').rows;
  const animals = useCol('animals').rows, events = useCol('animalEvents').rows, ags = useCol('milkSales').rows, dls = useCol('milkDeliveries').rows, custs = useCol('customers').rows;
  const [f, setF] = useState({}); const set = (k, v) => setF((x) => ({ ...x, [k]: v })); const t = today();
  const herd = herdState(events, animals); const alive = (a) => !!herd[a.id]?.active;
  const open = (k, init = {}) => { setTask(k); setErr(''); setF({ date: t, ...init }); };
  const name = (id) => custs.find((c) => c.id === id)?.name || '—';
  const mine = (r) => r.createdBy === user.uid && (r.date === t);
  const todayRows = [
    ...prod.filter((r) => !r.voided && mine(r)).map((r) => ({ k: `p${r.id}`, text: `إنتاج حليب — ${SHIFTS.find(([x]) => x === r.shift)?.[1] || r.shift}: ${fmt(r.liters)} لتر` })),
    ...mv.filter((r) => !r.voided && mine(r) && r.type === 'out').map((r) => ({ k: `m${r.id}`, text: `صرف علف — ${r.itemName}: ${fmt(r.qty)}` })),
    ...events.filter((r) => !r.voided && mine(r) && r.type === 'death').map((r) => ({ k: `e${r.id}`, text: `نفوق — ${r.tag}` })),
    ...dls.filter((r) => !r.voided && mine(r)).map((r) => ({ k: `d${r.id}`, text: `تسليم حليب — ${name(r.customerId)}: ${fmt(r.qty)} لتر` })),
  ];
  const save = async () => {
    try {
      if (task === 'prod') {
        const liters = numOf(f.liters); if (!(liters > 0)) throw new Error('أدخل كمية أكبر من صفر'); if (!f.shift) throw new Error('اختر الوردية');
        const c = productionConflict({ date: f.date, shift: f.shift }, prod); if (c) throw new Error(c);
        await saveRecord(user, 'milkProduction', { date: f.date, shift: f.shift, animalId: '', group: '', liters, notes: f.notes || '', animalTag: '', recordedBy: user.name || user.email || '' }); setDone(`تم تسجيل ${fmt(liters)} لتر حليب`);
      } else if (task === 'feed') {
        const it = items.find((i) => i.id === f.itemId); if (!it) throw new Error('اختر الصنف'); const e = feedOutError(f.qty, stockLevel(mv, it.id)); if (e) throw new Error(e);
        await saveRecord(user, 'stockMovements', { itemId: it.id, itemName: it.name, date: f.date, type: 'out', qty: numOf(f.qty), notes: f.notes || 'إدخال سريع' }); setDone(`تم صرف ${fmt(numOf(f.qty))} ${it.unit || ''} من ${it.name}`);
      } else if (task === 'death') {
        const a = animals.find((x) => x.id === f.animalId); if (!a) throw new Error('اختر الحيوان'); if (!alive(a)) throw new Error('هذا الحيوان غير موجود ضمن القطيع النشط');
        await recordAnimalEvent(user, { animalId: a.id, tag: a.tag, type: 'death', date: f.date, value: 0, currency: 'SYP', motherId: '', notes: f.notes || '' }, null, null); setDone(`تم تسجيل نفوق ${a.tag}`);
      } else if (task === 'deliver') {
        const cu = custs.find((x) => x.id === f.customerId && !x.voided); if (!cu) throw new Error('اختر العميل'); const q = numOf(f.qty); if (!(q > 0)) throw new Error('أدخل كمية أكبر من صفر');
        const mineAgs = openAgreements(ags.filter((a) => !a.voided && a.customerId === cu.id), dls);
        const ag = mineAgs.find((x) => x.id === f.agreementId) || (mineAgs.length === 1 ? mineAgs[0] : null);
        if (mineAgs.length > 1 && !ag) throw new Error('اختر الاتفاقية');
        if (ag) { // عنده اتفاقية مفتوحة: التسليم عليها بسعرها
          const rem = remainingQty(ag, dls); if (q > rem + 0.005) throw new Error(`الكمية أكبر من المتبقي في الاتفاقية (${fmt(rem)} لتر)`);
          await saveRecord(user, 'milkDeliveries', { agreementId: ag.id, customerId: ag.customerId, date: f.date, qty: q, pricePerLiter: ag.pricePerLiter, currency: ag.currency });
        } else { // بلا اتفاقية مفتوحة: تُنشأ اتفاقية بيع بنفس الكمية مع التسليم (مثل «بيع فوري»)، والدفع يُسجَّل لاحقاً من مبيعات الحليب
          const price = numOf(f.price); if (!(price > 0)) throw new Error('أدخل سعر اللتر'); const cur = f.currency || 'SYP';
          const number = await nextNumber('agreement', 'AG'); const id = newId('milkSales');
          await commit(user, [{ col: 'milkSales', id, data: { customerId: cu.id, date: f.date, agreedQty: q, pricePerLiter: price, currency: cur, number, status: 'open', notes: 'إدخال سريع' } },
            { col: 'milkDeliveries', data: { agreementId: id, customerId: cu.id, date: f.date, qty: q, pricePerLiter: price, currency: cur } }]);
        }
        setDone(`تم تسجيل تسليم ${fmt(q)} لتر لـ ${cu.name}`);
      }
      setTask(null); setErr('');
    } catch (e) { setErr(e.message); }
  };
  const cards = [['prod', 'إنتاج الحليب', 'صباحاً أو مساءً', Milk, 'bg-sky-50 text-sky-800 border-sky-200'], ['feed', 'صرف علف', 'من المخزون', Wheat, 'bg-amber-50 text-amber-800 border-amber-200'], ['deliver', 'تسليم حليب', 'لعميل', Truck, 'bg-emerald-50 text-emerald-800 border-emerald-200'], ['death', 'نفوق حيوان', 'تسجيل نفوق', TriangleAlert, 'bg-rose-50 text-rose-800 border-rose-200']];
  const custList = custs.filter((c) => !c.voided).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
  const custAgs = f.customerId ? openAgreements(ags.filter((a) => !a.voided && a.customerId === f.customerId), dls) : [];
  if (!can('create')) return <div><PageHeader title="الإدخال السريع" /><Empty title="لا تملك صلاحية الإضافة" /></div>;
  return (<div>
    <PageHeader title="الإدخال السريع" subtitle="أكثر ما تسجّله كل يوم في ضغطتين" />
    {done && <div className="mb-3 rounded-xl bg-emerald-50 p-3 text-base font-bold text-emerald-800" onClick={() => setDone('')}>✓ {done}</div>}
    <div className="grid grid-cols-2 gap-3">{cards.map(([k, t1, t2, Icon, cls]) => (
      <button key={k} className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 p-5 text-center active:scale-95 ${cls}`} onClick={() => { setDone(''); open(k, k === 'prod' ? { shift: new Date().getHours() < 14 ? 'morning' : 'evening' } : {}); }}>
        <Icon size={34} /><b className="text-lg">{t1}</b><span className="text-xs opacity-80">{t2}</span></button>))}</div>
    <Card title="ما سجّلته اليوم" className="mt-4">{todayRows.length ? <ul className="space-y-1.5 text-sm">{todayRows.map((r) => <li key={r.k} className="rounded-lg bg-slate-50 p-2">✓ {r.text}</li>)}</ul> : <div className="text-sm text-slate-500">لم تسجّل شيئاً اليوم بعد.</div>}
      <div className="mt-2 text-xs text-slate-400">لتصحيح خطأ بعد الحفظ اطلب من المحاسب.</div></Card>
    {task && <Modal open onClose={() => setTask(null)} title={cards.find(([k]) => k === task)[1]}>
      <div className="space-y-4">
        {err && <div className="rounded-xl bg-rose-50 p-3 text-base font-bold text-rose-700">{err}</div>}
        <Field label="التاريخ"><input type="date" dir="ltr" className={BIG} value={f.date} onChange={(e) => set('date', e.target.value)} /></Field>
        {task === 'prod' && <>
          <div className="grid grid-cols-3 gap-2">{SHIFTS.map(([k, l]) => <button key={k} type="button" className={`rounded-xl border-2 p-3 text-base font-bold ${f.shift === k ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-white text-slate-600'}`} onClick={() => set('shift', k)}>{l}</button>)}</div>
          <Field label="الكمية (لتر)"><input type="text" inputMode="decimal" dir="ltr" autoFocus className={BIG} value={f.liters || ''} onChange={(e) => set('liters', lightNum(e.target.value))} /></Field></>}
        {task === 'feed' && <>
          <Field label="الصنف"><select className={BIG} value={f.itemId || ''} onChange={(e) => set('itemId', e.target.value)}><option value="">— اختر —</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name} (المتوفر {fmt(stockLevel(mv, i.id))} {i.unit || ''})</option>)}</select></Field>
          <Field label="الكمية المصروفة"><input type="text" inputMode="decimal" dir="ltr" className={BIG} value={f.qty || ''} onChange={(e) => set('qty', lightNum(e.target.value))} /></Field></>}
        {task === 'death' && <Field label="الحيوان النافق"><AnimalPicker animals={animals} value={f.animalId || null} onChange={(v) => set('animalId', v)} filter={alive} autoFocus /></Field>}
        {task === 'deliver' && <>
          <Field label="العميل"><select className={BIG} value={f.customerId || ''} onChange={(e) => setF((x) => ({ ...x, customerId: e.target.value, agreementId: '' }))}><option value="">— اختر —</option>{custList.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          {custAgs.length > 1 && <Field label="الاتفاقية"><select className={BIG} value={f.agreementId || ''} onChange={(e) => set('agreementId', e.target.value)}><option value="">— اختر —</option>{custAgs.map((a) => <option key={a.id} value={a.id}>{a.number} — سعر اللتر {fmt(a.pricePerLiter)} (المتبقي {fmt(remainingQty(a, dls))} لتر)</option>)}</select></Field>}
          {custAgs.length === 1 && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">اتفاقية {custAgs[0].number} — سعر اللتر {fmt(custAgs[0].pricePerLiter)} {custAgs[0].currency} (المتبقي {fmt(remainingQty(custAgs[0], dls))} لتر)</div>}
          {f.customerId && !custAgs.length && <><div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">لا توجد اتفاقية مفتوحة لهذا العميل — سيُسجَّل التسليم كبيع جديد (تُنشأ اتفاقية تلقائياً) والدفع يُسجَّل لاحقاً من «مبيعات الحليب».</div>
            <div className="grid grid-cols-3 gap-2"><div className="col-span-2"><Field label="سعر اللتر"><input type="text" inputMode="decimal" dir="ltr" className={BIG} value={f.price || ''} onChange={(e) => set('price', lightNum(e.target.value))} /></Field></div>
              <Field label="العملة"><select className={BIG} value={f.currency || 'SYP'} onChange={(e) => set('currency', e.target.value)}>{CURRENCIES.map(([v]) => <option key={v}>{v}</option>)}</select></Field></div></>}
          <Field label="الكمية (لتر)"><input type="text" inputMode="decimal" dir="ltr" className={BIG} value={f.qty || ''} onChange={(e) => set('qty', lightNum(e.target.value))} /></Field>
          </>}
        {(task === 'death' || task === 'feed') && <Field label="ملاحظة (اختياري)"><input className={BIG} value={f.notes || ''} onChange={(e) => set('notes', e.target.value)} placeholder={task === 'death' ? 'السبب إن عرفته' : ''} /></Field>}
        <div className="grid grid-cols-3 gap-2"><button className="btn btn-ghost !py-3 text-base" onClick={() => setTask(null)}>إلغاء</button><button className="btn btn-primary col-span-2 !py-3 text-lg" onClick={save}>حفظ</button></div>
      </div></Modal>}
  </div>);
}
