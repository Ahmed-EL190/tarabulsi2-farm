import { describe, it, expect } from 'vitest';
import { buildAlerts, daysBetween } from '../src/lib/alerts.js';
const T = '2026-11-20';
const ids = (r) => r.map((a) => a.id);
describe('مركز التنبيهات', () => {
  it('مخزون: نفد (أحمر)، تحت الحد (أصفر)، يكفي أياماً قليلة بحسب الاستهلاك، وسليم لا ينبّه', () => {
    const items = [{ id: 'a', name: 'علف', unit: 'كغ', minLevel: 50 }, { id: 'b', name: 'تبن', unit: 'كغ' }, { id: 'c', name: 'ملح', unit: 'كغ', minLevel: 10 }, { id: 'd', name: 'نخالة', unit: 'كغ' }];
    const mv = [
      { itemId: 'a', type: 'in', qty: 100, date: '2026-11-01' }, { itemId: 'a', type: 'out', qty: 60, date: '2026-11-10' }, // متبقي 40 < حد 50
      { itemId: 'b', type: 'in', qty: 100, date: '2026-11-01' }, { itemId: 'b', type: 'out', qty: 100, date: '2026-11-15' },  // نفد
      { itemId: 'c', type: 'in', qty: 100, date: '2026-10-01' },                                                            // سليم
      { itemId: 'd', type: 'in', qty: 100, date: '2026-11-01' }, { itemId: 'd', type: 'out', qty: 90, date: '2026-11-10' },  // 10 باقية، 3/يوم ← 3 أيام
    ];
    const r = buildAlerts({ stockItems: items, stockMovements: mv }, T);
    expect(r.find((x) => x.id === 'stock-b').level).toBe('red'); expect(r.find((x) => x.id === 'stock-a').level).toBe('amber'); expect(r.find((x) => x.id === 'stock-d').title).toContain('يكفي 3 يوماً');
    expect(ids(r)).not.toContain('stock-c'); expect(r[0].level).toBe('red');
  });
  it('عميل عليه رصيد ولم يدفع منذ 45 يوماً (أصفر) وبعد 70 (أحمر)؛ ومن دفع حديثاً لا ينبّه', () => {
    const base = { customers: [{ id: 'c1', name: 'عميل 1' }, { id: 'c2', name: 'عميل 2' }, { id: 'c3', name: 'عميل 3' }],
      agreements: ['c1', 'c2', 'c3'].map((c) => ({ id: `A${c}`, customerId: c, pricePerLiter: 10, currency: 'SYP' })),
      deliveries: ['c1', 'c2', 'c3'].map((c) => ({ id: `D${c}`, agreementId: `A${c}`, date: '2026-08-01', qty: 100 })),
      customerPayments: [{ customerId: 'c1', date: '2026-10-06', amount: 100, currency: 'SYP' }, { customerId: 'c2', date: '2026-09-11', amount: 100, currency: 'SYP' }, { customerId: 'c3', date: '2026-11-18', amount: 100, currency: 'SYP' }] };
    const r = buildAlerts(base, T); expect(r.find((x) => x.id === 'cust-c1').level).toBe('amber'); expect(r.find((x) => x.id === 'cust-c2').level).toBe('red'); expect(ids(r)).not.toContain('cust-c3');
  });
  it('ولادة قريبة/متأخرة وحيوان مريض', () => {
    const animals = [{ id: 'a', tag: 'A1', pregnant: 'yes', daysToBirth: 100, acquisitionDate: '2026-08-20' }, { id: 'b', tag: 'B1', pregnant: 'yes', daysToBirth: 70, acquisitionDate: '2026-08-20' }, { id: 'c', tag: 'C1', healthStatus: 'sick' }];
    const events = animals.map((x) => ({ animalId: x.id, type: 'purchase', date: '2026-08-20' }));
    const r = buildAlerts({ animals, events }, T);
    expect(r.find((x) => x.id === 'calv-a').title).toContain('بعد 8 يوم'); expect(r.find((x) => x.id === 'calv-b').level).toBe('red'); expect(r.find((x) => x.id === 'sick').detail).toBe('C1');
  });
  it('جرد: لم يُجرَد، قديم، بفرق لم يُسوَّ؛ والحديث المطابق لا ينبّه', () => {
    const accounts = [{ id: 'a1', name: 'الرئيسي' }, { id: 'a2', name: 'الثاني' }, { id: 'a3', name: 'الثالث' }, { id: 'a4', name: 'الرابع' }];
    const cashTransactions = accounts.map((a) => ({ accountId: a.id, currency: 'SYP', direction: 'in', amount: 1000, type: 'opening_balance', date: '2026-01-01' }));
    const cashCounts = [{ accountId: 'a2', currency: 'SYP', date: '2026-11-01', difference: 0 }, { accountId: 'a3', currency: 'SYP', date: '2026-11-19', difference: -50, adjusted: false }, { accountId: 'a4', currency: 'SYP', date: '2026-11-19', difference: 0 }];
    const r = buildAlerts({ cashAccounts: accounts, cashTransactions, cashCounts }, T);
    expect(ids(r)).toEqual(expect.arrayContaining(['cnt-a1|SYP', 'cnt-a2|SYP', 'cnt-open-a3|SYP'])); expect(ids(r).some((i) => i.endsWith('a4|SYP'))).toBe(false);
  });
  it('تسوية الشهر الماضي: تنبّه بعد اليوم الخامس إن كان فيه نشاط ولم تُعتمد، ولا تنبّه إن اعتُمدت', () => {
    const d = { expenses: [{ id: 'E', date: '2026-10-10', amount: 5, currency: 'SYP' }] };
    expect(ids(buildAlerts(d, '2026-11-20'))).toContain('settle'); expect(ids(buildAlerts(d, '2026-11-03'))).not.toContain('settle');
    expect(ids(buildAlerts({ ...d, settlements: [{ to: '2026-10-31', currency: 'SYP' }] }, '2026-11-20'))).not.toContain('settle');
    expect(ids(buildAlerts({ expenses: [] }, '2026-11-20'))).not.toContain('settle');
  });
  it('مصروفات آجلة متأخرة', () => {
    const r = buildAlerts({ expenses: [{ id: 'E1', date: '2026-09-01', amount: 100, currency: 'SYP' }, { id: 'E2', date: '2026-11-15', amount: 50, currency: 'SYP' }, { id: 'E3', date: '2026-08-01', amount: 40, currency: 'SYP' }], expensePayments: [{ expenseId: 'E3', amount: 40 }] }, T);
    expect(r.find((x) => x.id === 'payables')).toMatchObject({ title: expect.stringContaining('1 مصروف'), detail: expect.stringContaining('100') });
  });
  it('فرق الأيام', () => { expect(daysBetween('2026-11-01', '2026-11-20')).toBe(19); });
});

describe('تنبيهات الموازنة والنقد والأخطاء', () => {
  it('الموازنة: بند تجاوز (أحمر) وبند يُتوقع تجاوزه (أصفر) ولا تنبيه بدون موازنة', () => {
    const d = { expenses: [{ id: 'E1', date: '2026-11-10', amount: 1200000, currency: 'SYP', category: 'feed' }, { id: 'E2', date: '2026-11-12', amount: 400000, currency: 'SYP', category: 'labor' }] };
    const over = buildAlerts({ ...d, budgetLines: { feed: 1000000, labor: 5000000 } }, '2026-11-15');
    expect(over.find((x) => x.id === 'budget-over')).toMatchObject({ level: 'red', detail: expect.stringContaining('120%') });
    const warn = buildAlerts({ ...d, budgetLines: { feed: 5000000, labor: 600000 } }, '2026-11-15');
    expect(warn.find((x) => x.id === 'budget-warn')).toBeTruthy(); expect(ids(warn)).not.toContain('budget-over');
    expect(ids(buildAlerts(d, '2026-11-15'))).not.toContain('budget-over');
  });
  it('توقع النقد: ينبّه لو الصندوق سينفد خلال شهر', () => {
    const d = { cashTransactions: [{ accountId: 'a', currency: 'SYP', direction: 'in', amount: 1000000, type: 'opening_balance', date: '2026-01-01' }], expenses: [{ id: 'E', date: '2026-11-05', amount: 20000000, currency: 'SYP', category: 'labor' }], expensePayments: [] };
    expect(buildAlerts(d, '2026-11-20').find((x) => x.id === 'cash-forecast')).toMatchObject({ level: 'red' });
  });
  it('الأخطاء التقنية: خلال 7 أيام فقط', () => {
    const at = (day) => ({ seconds: Date.parse(`${day}T12:00:00Z`) / 1000 });
    const r = buildAlerts({ errorLogs: [{ id: 'a', message: 'boom', at: at('2026-11-18') }, { id: 'b', message: 'old', at: at('2026-10-01') }] }, '2026-11-20');
    expect(r.find((x) => x.id === 'errors')).toMatchObject({ title: expect.stringContaining('1 خطأ'), link: '/errors' });
    expect(buildAlerts({ errorLogs: [{ id: 'b', message: 'old', at: at('2026-10-01') }] }, '2026-11-20').some((x) => x.id === 'errors')).toBe(false);
  });
});
