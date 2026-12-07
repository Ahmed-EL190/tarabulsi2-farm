import { describe, it, expect } from 'vitest';
import { monthBounds, budgetVsActual, cashForecast, addDaysISO } from '../src/lib/budget.js';

describe('الموازنة مقابل الفعلي', () => {
  it('حدود الأشهر (28 و30 و31 يوماً)', () => {
    expect(monthBounds('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28', days: 28 }); expect(monthBounds('2026-11').days).toBe(30); expect(monthBounds('2026-12').to).toBe('2026-12-31');
    expect(addDaysISO('2026-11-30', 1)).toBe('2026-12-01');
  });
  it('حالات البنود: ضمن الموازنة، متوقع تجاوزه، تجاوز فعلاً، وبلا موازنة', () => {
    const r = budgetVsActual({ feed: 1000, labor: 600, vet: 100, rent: 500 }, [{ category: 'feed', amount: 1200 }, { category: 'labor', amount: 400 }, { category: 'vet', amount: 30 }, { category: 'misc', amount: 50 }], { daysElapsed: 15, daysInMonth: 30 });
    const by = Object.fromEntries(r.rows.map((x) => [x.key, x]));
    expect(by.feed).toMatchObject({ status: 'over', remaining: -200, usedPct: 120, projected: 2400 });
    expect(by.labor).toMatchObject({ status: 'warn', projected: 800 });
    expect(by.vet).toMatchObject({ status: 'ok', projected: 60 });
    expect(by.misc.status).toBe('unbudgeted'); expect(by.rent).toMatchObject({ status: 'ok', actual: 0 });
    expect(r.totalBudget).toBe(2200); expect(r.totalActual).toBe(1680);
  });
  it('شهر منتهٍ: التوقع = الفعلي', () => {
    const r = budgetVsActual({ feed: 1000 }, [{ category: 'feed', amount: 900 }], { daysElapsed: 30, daysInMonth: 30 }); expect(r.rows[0]).toMatchObject({ projected: 900, status: 'ok' });
  });
});

describe('توقع النقد', () => {
  const T = '2026-11-30';
  const d = {
    cashTransactions: [{ accountId: 'a', currency: 'SYP', direction: 'in', amount: 10000000, type: 'opening_balance', date: '2026-01-01' }, { accountId: 'u', currency: 'USD', direction: 'in', amount: 999, type: 'opening_balance', date: '2026-01-01' }],
    customers: [{ id: 'c1', name: 'عميل' }], agreements: [{ id: 'A', customerId: 'c1', pricePerLiter: 5000, currency: 'SYP' }],
    deliveries: [{ id: 'D', agreementId: 'A', date: '2026-11-10', qty: 3000 }],
    customerPayments: [{ id: 'P', customerId: 'c1', date: '2026-11-20', amount: 3000000, currency: 'SYP' }],
    expenses: [{ id: 'E1', date: '2026-11-05', amount: 6000000, currency: 'SYP', category: 'labor' }, { id: 'E2', date: '2026-11-06', amount: 3000000, currency: 'SYP', category: 'feed' }],
    expensePayments: [{ expenseId: 'E2', amount: 3000000, date: '2026-11-06' }],
  };
  it('الرصيد الآن + ذمم − مستحقات + صافي التشغيل اليومي', () => {
    const f = cashForecast(d, T);
    expect(f).toMatchObject({ start: 10000000, receivables: 12000000, payables: 6000000, runRate: 200000 });
    expect(f.points[0].balance).toBe(10000000);
    expect(f.points[30].balance).toBe(10000000 + 12000000 - 6000000 + 200000 * 30);
    expect(f.points[90].balance).toBe(10000000 + 12000000 - 6000000 + 200000 * 90);
    expect(f.milestones.map((x) => x.day)).toEqual([30, 60, 90]);
  });
  it('تنبيه نفاد الصندوق: أول يوم بالسالب وأدنى رصيد', () => {
    const bad = { ...d, customers: [], expenses: [{ id: 'E', date: '2026-11-05', amount: 30000000, currency: 'SYP', category: 'labor' }], expensePayments: [] };
    const f = cashForecast(bad, T, { payDays: 10 }); expect(f.firstNegative).not.toBeNull(); expect(f.firstNegative.balance).toBeLessThan(0); expect(f.low.balance).toBeLessThanOrEqual(f.firstNegative.balance);
    expect(cashForecast(d, T).firstNegative).toBeNull();
  });
  it('الدولار والسجلات الملغاة لا تدخل الحساب', () => {
    const f = cashForecast({ ...d, expenses: [...d.expenses, { id: 'X', date: '2026-11-07', amount: 9e9, currency: 'SYP', voided: true }, { id: 'Y', date: '2026-11-07', amount: 9e9, currency: 'USD' }] }, T);
    expect(f.payables).toBe(6000000); expect(f.start).toBe(10000000);
  });
  it('بلا بيانات: كلها أصفار ولا أخطاء', () => { const f = cashForecast({}, T); expect(f).toMatchObject({ start: 0, receivables: 0, payables: 0, runRate: 0 }); expect(f.points).toHaveLength(91); });
});
