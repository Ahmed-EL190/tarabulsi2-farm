import { describe, it, expect } from 'vitest';
import { allocateProfitByHalves, capitalStatus, partnerInvestment, effectiveProfitShares, operatingExpenses, profitGroupOf, profitAndLoss } from '../src/lib/finance.js';

const P = [
  { id: 'w', name: 'أبو وليد', ownershipPct: 50, profitSharePct: 0 },
  { id: 'a', name: 'عمار', ownershipPct: 50, profitSharePct: 0 },
  { id: 'g', name: 'أبو غفير', ownershipPct: 0, profitSharePct: 50 },
  { id: 's', name: 'سعيد', ownershipPct: 0, profitSharePct: 50 },
];
const sum = (r) => Math.round(r.allocations.reduce((x, a) => x + a.amount, 0) * 100) / 100;
const amt = (r, id) => r.allocations.find((a) => a.partnerId === id).amount;

describe('رأس المال تلقائياً', () => {
  const ledger = [
    { partnerId: 'w', type: 'animal_purchase_paid', amount: 6000, currency: 'SYP', date: '2026-01-01', animalId: 'A1' },
    { partnerId: 'a', type: 'animal_purchase_paid', amount: 2000, currency: 'SYP', date: '2026-01-02', animalId: 'A2' },
    { partnerId: 'a', type: 'expense_paid_personally', amount: 2000, currency: 'SYP', date: '2026-01-03', expenseId: 'E1' },
    { partnerId: 'a', type: 'expense_paid_personally', amount: 999, currency: 'SYP', date: '2026-01-03', expenseId: 'E2' }, // علف: ليس رأس مال
    { partnerId: 'w', type: 'animal_purchase_paid', amount: 500, currency: 'SYP', date: '2026-01-04', animalId: 'GONE' }, // حيوان ملغى
    { partnerId: 'w', type: 'animal_purchase_paid', amount: 700, currency: 'SYP', date: '2026-03-01', animalId: 'A3' }, // بعد تاريخ القطع
  ];
  const expenses = [{ id: 'E1', category: 'equipment' }, { id: 'E2', category: 'feed' }];
  const animals = [{ id: 'GONE', voided: true }];
  it('بقر + معدات فقط، يتجاهل الملغى والمصروفات العادية', () => {
    expect(partnerInvestment('w', { ledger, expenses, animals }, { to: '2026-02-01' })).toEqual({ cows: 6000, equipment: 0, total: 6000 });
    expect(partnerInvestment('a', { ledger, expenses, animals }, { to: '2026-02-01' })).toEqual({ cows: 2000, equipment: 2000, total: 4000 });
  });
  it('المعدات ليست مصروف تشغيل', () => {
    const ex = [{ id: 1, date: 'd', amount: 100, currency: 'SYP', category: 'feed' }, { id: 2, date: 'd', amount: 900, currency: 'SYP', category: 'equipment' }];
    expect(operatingExpenses(ex).length).toBe(1);
  });
});

describe('توزيع الأرباح: 50% لشركاء الربح فقط و50% للملاك بنسبة رأس المال', () => {
  it('ربح 900: 225 لأبو غفير و225 لسعيد، و450 لأبو وليد وعمار بنسبة رأس المال (60/40)', () => {
    const r = allocateProfitByHalves(900, P, { w: 6000, a: 4000 });
    expect(amt(r, 'g')).toBe(225); expect(amt(r, 's')).toBe(225);
    expect(amt(r, 'w')).toBe(270); expect(amt(r, 'a')).toBe(180);
    expect(r.breakdown).toMatchObject({ mode: 'halves', sideHalf: 450, ownersHalf: 450, ownersBasis: 'capital' });
    expect(sum(r)).toBe(900);
  });
  it('مثال المستخدم: ربح 100 مليون، عمار دفع 15م وأبو وليد 35م ← عمار 15م وأبو وليد 35م وأبو غفير وسعيد 25م لكل واحد', () => {
    const r = allocateProfitByHalves(100000000, P, { a: 15000000, w: 35000000 });
    expect(amt(r, 'a')).toBe(15000000); expect(amt(r, 'w')).toBe(35000000);
    expect(amt(r, 'g')).toBe(25000000); expect(amt(r, 's')).toBe(25000000);
    expect(effectiveProfitShares(P, { a: 15000000, w: 35000000 })).toEqual({ w: 35, a: 15, g: 25, s: 25 });
  });
  it('المجموع يطابق الربح دائماً حتى مع القروش والخسارة', () => {
    for (const np of [100, 1000.01, -250.5, 0, 7, -333.33]) expect(sum(allocateProfitByHalves(np, P, { w: 3333, a: 6667 }))).toBe(np);
  });
  it('الخسارة تُوزَّع بنفس النسب', () => {
    const r = allocateProfitByHalves(-900, P, { w: 6000, a: 4000 });
    expect(amt(r, 'g')).toBe(-225); expect(amt(r, 's')).toBe(-225); expect(amt(r, 'w')).toBe(-270); expect(amt(r, 'a')).toBe(-180);
  });
  it('بدون رأس مال: يرجع لنسبة الملكية ثم للتساوي', () => {
    expect(allocateProfitByHalves(900, P, {}).breakdown.ownersBasis).toBe('ownership');
    const eq = allocateProfitByHalves(900, P.map((p) => ({ ...p, ownershipPct: 0, profitGroup: p.id === 'g' || p.id === 's' ? 'side' : 'owners' })), {});
    expect(eq.breakdown.ownersBasis).toBe('equal'); expect(amt(eq, 'w')).toBe(225);
  });
  it('نسبة داخلية غير متساوية لشريكي الربح فقط (نصفهما يُقسم 75/25)', () => {
    const r = allocateProfitByHalves(800, [P[0], P[1], { ...P[2], profitSharePct: 75 }, { ...P[3], profitSharePct: 25 }], { w: 1, a: 1 });
    expect(amt(r, 'g')).toBe(300); expect(amt(r, 's')).toBe(100);
  });
  it('بدون شركاء ربح فقط: الملاك يأخذون الكل؛ وبدون ملاك: خطأ', () => {
    expect(sum(allocateProfitByHalves(900, [P[0], P[1]], { w: 1, a: 1 }))).toBe(900);
    expect(() => allocateProfitByHalves(900, [P[2], P[3]], {})).toThrow();
  });
  it('النسب الفعلية من إجمالي الأرباح', () => {
    expect(effectiveProfitShares(P, { w: 6000, a: 4000 })).toEqual({ w: 30, a: 20, g: 25, s: 25 });
  });
  it('تحديد المجموعة تلقائياً أو يدوياً', () => {
    expect(profitGroupOf({ ownershipPct: 50 })).toBe('owners'); expect(profitGroupOf({ ownershipPct: 0 })).toBe('side');
    expect(profitGroupOf({ ownershipPct: 0, profitGroup: 'owners' })).toBe('owners');
  });
});

describe('سجل «المزرعة» لا يأخذ أرباحاً', () => {
  const withFarm = [...P, { id: 'f', name: 'المزرعة', ownershipPct: 0, profitSharePct: 33.33 }];
  it('يُتعرَّف عليه بالاسم أو بالاختيار، ويُستبعد من التوزيع', () => {
    expect(profitGroupOf({ name: 'المزرعة', ownershipPct: 0 })).toBe('farm'); expect(profitGroupOf({ name: 'x', profitGroup: 'farm' })).toBe('farm');
    const r = allocateProfitByHalves(900, withFarm, { w: 6000, a: 4000 });
    expect(r.allocations.find((a) => a.partnerId === 'f')).toBeUndefined();
    expect(amt(r, 'g')).toBe(225); expect(amt(r, 's')).toBe(225); expect(amt(r, 'w')).toBe(270); expect(amt(r, 'a')).toBe(180); expect(sum(r)).toBe(900);
  });
  it('أرقام حقيقية: أبو وليد 489.5م وعمار 83م وأبو غفير وسعيد 25% لكل واحد', () => {
    expect(effectiveProfitShares(withFarm, { w: 489500000, a: 83000000 })).toEqual({ w: 42.75, a: 7.25, g: 25, s: 25 });
  });
  it('الاسم يتغلّب على «شريك ربح فقط» المحفوظ بالخطأ، والاختيار الصريح «ملكية» لا يُلغى', () => {
    const ps = [...P, { id: 'f', name: 'المزرعة', ownershipPct: 0, profitSharePct: 50, profitGroup: 'side' }];
    expect(profitGroupOf(ps[4])).toBe('farm');
    expect(allocateProfitByHalves(900, ps, { w: 6000, a: 4000 }).allocations.some((a) => a.partnerId === 'f')).toBe(false);
    expect(profitGroupOf({ name: 'المزرعة', profitGroup: 'owners' })).toBe('owners');
  });
});

describe('حالة رأس المال', () => {
  it('المستثمَر وما بقي مستحقاً، ويُعتبر مسدَّداً عند الصفر', () => {
    const led = [{ partnerId: 'w', type: 'animal_purchase_paid', amount: 1000, date: 'd', currency: 'SYP' }, { partnerId: 'a', type: 'animal_purchase_paid', amount: 500, date: 'd', currency: 'SYP' }];
    expect(capitalStatus(P, { ledger: led })).toMatchObject({ invested: 1500, owed: 1500, repaid: false });
    expect(capitalStatus(P, { ledger: [...led, { partnerId: 'w', type: 'animal_purchase_repaid', amount: 1000, date: 'd', currency: 'SYP' }, { partnerId: 'a', type: 'animal_purchase_repaid', amount: 500, date: 'd', currency: 'SYP' }] })).toMatchObject({ owed: 0, repaid: true });
  });
});

describe('بنود الإيرادات الأخرى', () => {
  it('الإيراد الآخر يتفصّل حسب البند في الأرباح والخسائر، ومن لا بند له يُعدّ «other»', () => {
    const cash = [{ date: '2026-01-05', amount: 100, currency: 'SYP', category: 'manure' }, { date: '2026-01-06', amount: 50, currency: 'SYP', category: 'manure' }, { date: '2026-01-07', amount: 30, currency: 'SYP' }, { date: '2026-01-08', amount: 9, currency: 'USD', category: 'manure' }];
    const pl = profitAndLoss({ otherIncome: cash, from: '2026-01-01', to: '2026-01-31', currency: 'SYP' });
    expect(pl.otherIncome).toBe(180); expect(pl.revenue).toBe(180);
    expect(pl.otherIncomeByCat).toEqual([{ category: 'manure', amount: 150 }, { category: 'other', amount: 30 }]);
  });
});
