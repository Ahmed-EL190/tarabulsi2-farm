// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
const t = new Date().toISOString().slice(0, 10);
const DATA = { expenses: [{ id: 'E1', date: t, amount: 1200000, currency: 'SYP', category: 'feed' }, { id: 'E2', date: t, amount: 100000, currency: 'SYP', category: 'labor' }],
  cashTransactions: [{ id: 'T', accountId: 'a', currency: 'SYP', direction: 'in', amount: 500000, type: 'opening_balance', date: '2026-01-01' }] };
let SETTINGS = {}; let ROLE = 'admin'; const saveRecord = vi.fn(async () => {});
vi.mock('../src/data/db', () => ({ useCol: (c) => ({ rows: DATA[c] || [], loading: false }), useSettings: () => SETTINGS, saveRecord: (...a) => saveRecord(...a) }));
vi.mock('../src/data/auth', () => ({ useAuth: () => ({ user: { uid: 'u', role: ROLE }, can: (a) => ROLE === 'admin' || a === 'create' }) }));
vi.mock('recharts', () => { const C = ({ children }) => React.createElement('div', null, children); return { ResponsiveContainer: C, AreaChart: C, Area: C, XAxis: C, YAxis: C, Tooltip: C, CartesianGrid: C }; });
vi.mock('firebase/firestore', () => ({ serverTimestamp: () => 'TS', writeBatch: vi.fn() })); vi.mock('../src/lib/firebase', () => ({ db: {} }));
const { Budget } = await import('../src/pages/Budget.jsx');
const view = () => render(React.createElement(MemoryRouter, null, React.createElement(Budget)));
beforeEach(() => { saveRecord.mockClear(); SETTINGS = {}; ROLE = 'admin'; });
describe('صفحة الموازنة', () => {
  it('بلا موازنة: دعوة لوضعها، والمدير يحفظها كأرقام في الإعدادات', async () => {
    view(); expect(document.body.textContent).toContain('لم تُوضع موازنة بعد');
    fireEvent.click(screen.getByText('وضع الموازنة'));
    const inputs = document.querySelectorAll('input[inputmode="decimal"]'); fireEvent.change(inputs[0], { target: { value: '1000000' } });
    fireEvent.click(screen.getByText('حفظ الموازنة')); await waitFor(() => expect(saveRecord).toHaveBeenCalled());
    const [, col, data, id] = saveRecord.mock.calls[0]; expect(col).toBe('settings'); expect(id).toBe('main'); expect(Object.values(data.budgetLines)).toContain(1000000); expect(Object.values(data.budgetLines).every((v) => typeof v === 'number')).toBe(true);
    cleanup();
  });
  it('مع موازنة: يعرض التجاوز، وغير المدير لا يرى زر التعديل', () => {
    SETTINGS = { budgetLines: { feed: 1000000, labor: 5000000 } }; ROLE = 'accountant'; view();
    expect(document.body.textContent).toContain('تجاوزت'); expect(document.body.textContent).toContain('120%'); expect(screen.queryByText('تعديل الموازنة')).toBeNull(); cleanup();
  });
  it('توقع النقد: يعرض الأرصدة والتنبيه لو الصندوق سينفد', () => {
    view(); fireEvent.click(screen.getByText('توقع النقد'));
    expect(document.body.textContent).toContain('رصيد الصندوق الآن'); expect(document.body.textContent).toMatch(/قد ينفد الصندوق|يبقى موجباً/); cleanup();
  });
});
