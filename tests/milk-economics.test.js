import { describe, it, expect } from 'vitest';
import { milkEconomics } from '../src/lib/finance.js';
const base = {
  agreements: [{ id: 'A', customerId: 'c', pricePerLiter: 5000, currency: 'SYP' }],
  deliveries: [{ id: 'D1', agreementId: 'A', date: '2026-11-05', qty: 500 }, { id: 'D2', agreementId: 'A', date: '2026-11-10', qty: 300 }, { id: 'D3', agreementId: 'A', date: '2026-10-10', qty: 999 }],
  production: [{ date: '2026-11-02', shift: 'morning', liters: 600 }, { date: '2026-11-02', shift: 'evening', liters: 400 }, { date: '2026-10-02', shift: 'all', liters: 5000 }, { date: '2026-11-03', shift: 'all', liters: 77, voided: true }],
  expenses: [
    { id: 'E1', date: '2026-11-01', amount: 1000000, currency: 'SYP', category: 'feed' },   // مرتبط بالمخزون: لا يدخل عند الشراء
    { id: 'E2', date: '2026-11-02', amount: 900000, currency: 'SYP', category: 'feed' },    // علف غير مرتبط: يدخل
    { id: 'E3', date: '2026-11-03', amount: 600000, currency: 'SYP', category: 'labor' },
    { id: 'E4', date: '2026-11-04', amount: 700000, currency: 'SYP', category: 'partner_advance' }, // غير تشغيلي
  ],
  stockMovements: [{ itemId: 'I', type: 'in', qty: 100, date: '2026-11-01', expenseId: 'E1' }, { itemId: 'I', type: 'out', qty: 40, date: '2026-11-06' }],
};
const o = { from: '2026-11-01', to: '2026-11-30', currency: 'SYP' };
describe('اقتصاديات الحليب', () => {
  it('تكلفة اللتر = (أجور 600,000 + علف 900,000 + مستهلك 400,000) ÷ 1000 لتر منتَجة', () => {
    const r = milkEconomics(base, o);
    expect(r).toMatchObject({ produced: 1000, delivered: 800, milkRevenue: 4000000, totalCost: 1900000, feedCost: 1300000, costPerLiter: 1900, avgPrice: 5000, margin: 3100, marginPct: 62, feedPerLiter: 1300, feedSharePct: 68.42 });
  });
  it('بلا إنتاج مسجَّل: تُحسب على لترات المبيع', () => {
    const r = milkEconomics({ ...base, production: [] }, o); expect(r.basisLiters).toBe(800); expect(r.costPerLiter).toBe(2375);
  });
  it('بلا لترات أصلاً: لا تقسيم على صفر', () => {
    const r = milkEconomics({ ...base, production: [], deliveries: [] }, o); expect(r).toMatchObject({ costPerLiter: null, avgPrice: null, margin: null, feedPerLiter: null });
  });
  it('خيار «عند الشراء»: يدخل مشتريات العلف كلها بدل المستهلك', () => {
    expect(milkEconomics(base, { ...o, stockCostingMode: 'purchase' }).totalCost).toBe(1000000 + 900000 + 600000);
  });
  it('بيع بأقل من التكلفة يعطي هامشاً سالباً', () => {
    const r = milkEconomics({ ...base, agreements: [{ id: 'A', pricePerLiter: 1000, currency: 'SYP' }] }, o); expect(r.margin).toBe(-900); expect(r.marginPct).toBe(-90);
  });
  it('بنود التكلفة مرتبة بالأكبر (والعلف المستهلك بند مستقل)، وأيام تسجيل الإنتاج', () => {
    const r = milkEconomics(base, o);
    expect(r.costByCategory).toEqual([{ category: 'feed', amount: 900000 }, { category: 'labor', amount: 600000 }, { category: '_stock', amount: 400000 }]);
    expect(r.productionDays).toBe(1); expect(r.daysElapsed).toBe(30);
  });
});
