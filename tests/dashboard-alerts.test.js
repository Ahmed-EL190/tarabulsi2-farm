// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
const DATA = {
  stockItems: [{ id: 'I', name: 'علف مركز', unit: 'كغ', minLevel: 50 }],
  stockMovements: [{ id: 'm1', itemId: 'I', type: 'in', qty: 20, date: '2026-11-01' }],
};
vi.mock('../src/data/db', () => ({ useCol: (c) => ({ rows: DATA[c] || [], loading: false }), useSettings: () => ({ farmName: 'مزرعة' }), useCustomLists: () => ({}), useStoreStatus: () => ({ loading: false }) }));
vi.mock('../src/data/auth', () => ({ useAuth: () => ({ user: { uid: 'u', name: 'أحمد', role: 'admin' }, can: () => true }) }));
vi.mock('firebase/firestore', () => ({ serverTimestamp: () => 'TS', writeBatch: vi.fn() }));
vi.mock('../src/lib/firebase', () => ({ db: {} }));
vi.mock('recharts', () => { const C = ({ children }) => React.createElement('div', null, children); return { ResponsiveContainer: C, AreaChart: C, Area: C, XAxis: C, YAxis: C, Tooltip: C, CartesianGrid: C, PieChart: C, Pie: C, Cell: C, BarChart: C, Bar: C, Legend: C }; });
const Dashboard = (await import('../src/pages/Dashboard.jsx')).default;
describe('الصفحة الرئيسية: التنبيهات وربح الشهر', () => {
  it('تعرض تنبيه المخزون برابطه، وبطاقة ربح الشهر', () => {
    render(React.createElement(MemoryRouter, null, React.createElement(Dashboard)));
    expect(document.body.textContent).toContain('تنبيهات تحتاج انتباهك'); expect(document.body.textContent).toContain('علف مركز: أقل من حد التنبيه');
    expect(document.querySelector('a[href="/inventory"]')).not.toBeNull(); expect(document.body.textContent).toContain('ربح هذا الشهر');
    cleanup();
  });
  it('تعرض اقتصاديات الحليب وتحذّر عند البيع بأقل من التكلفة', () => {
    const t = new Date().toISOString().slice(0, 10);
    DATA.milkSales = [{ id: 'A', customerId: 'c', pricePerLiter: 1000, currency: 'SYP' }]; DATA.milkDeliveries = [{ id: 'D', agreementId: 'A', date: t, qty: 100 }];
    DATA.milkProduction = [{ id: 'P', date: t, shift: 'all', liters: 100 }]; DATA.expenses = [{ id: 'E', date: t, amount: 150000, currency: 'SYP', category: 'labor' }];
    render(React.createElement(MemoryRouter, null, React.createElement(Dashboard)));
    expect(document.body.textContent).toContain('اقتصاديات الحليب هذا الشهر'); expect(document.body.textContent).toContain('تكلفة اللتر'); expect(document.body.textContent).toContain('تبيع اللتر بأقل من تكلفته بـ 500');
    cleanup();
  });
  it('تشرح مصدر التكلفة وتحذّر لو الإنتاج غير مسجَّل كل الأيام', () => {
    const t = new Date().toISOString().slice(0, 10); const day = Number(t.slice(8, 10));
    DATA.milkSales = [{ id: 'A', customerId: 'c', pricePerLiter: 1000, currency: 'SYP' }]; DATA.milkDeliveries = [{ id: 'D', agreementId: 'A', date: t, qty: 100 }];
    DATA.milkProduction = [{ id: 'P', date: t, shift: 'all', liters: 100 }]; DATA.expenses = [{ id: 'E', date: t, amount: 150000, currency: 'SYP', category: 'labor' }];
    render(React.createElement(MemoryRouter, null, React.createElement(Dashboard)));
    expect(document.body.textContent).toContain('من أين تأتي التكلفة؟');
    if (day > 1) expect(document.body.textContent).toContain('إنتاج الحليب مسجَّل لـ 1 يوماً فقط');
    cleanup();
  });
});
