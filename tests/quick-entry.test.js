// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { productionConflict, stockLevel, feedOutError, openAgreements, remainingQty } from '../src/lib/quickEntry.js';
const t = new Date().toISOString().slice(0, 10);
let DATA; let ROLE = 'data_entry'; const saveRecord = vi.fn(async () => {}); const commit = vi.fn(async () => []);
const fresh = () => ({
  milkProduction: [], stockItems: [{ id: 'I', name: 'علف مركز', unit: 'كغ' }], stockMovements: [{ id: 'm', itemId: 'I', type: 'in', qty: 100, date: '2026-01-01' }],
  animals: [{ id: 'a1', tag: 'A1' }, { id: 'a2', tag: 'A2' }], animalEvents: [{ id: 'e', animalId: 'a1', type: 'purchase', date: '2026-01-01' }, { id: 'e2', animalId: 'a2', type: 'purchase', date: '2026-01-01' }, { id: 'e3', animalId: 'a2', type: 'death', date: '2026-02-01' }],
  milkSales: [{ id: 'G', customerId: 'c1', number: 'AG-1', status: 'open', agreedQty: 500, pricePerLiter: 5000, currency: 'SYP' }], milkDeliveries: [{ id: 'd0', agreementId: 'G', qty: 100, date: '2026-01-02' }], customers: [{ id: 'c1', name: 'عميل الحليب' }],
});
vi.mock('../src/data/db', () => ({ useCol: (c) => ({ rows: DATA[c] || [], loading: false }), saveRecord: (...a) => saveRecord(...a), commit: (...a) => commit(...a), newId: (c) => `${c}#1`, nextNumber: async () => 'AG-2' }));
vi.mock('../src/data/auth', () => ({ useAuth: () => ({ user: { uid: 'u1', name: 'عامل', role: ROLE }, can: (a) => (ROLE === 'viewer' ? false : a === 'create' || ROLE === 'admin') }) }));
vi.mock('firebase/firestore', () => ({ serverTimestamp: () => 'TS', writeBatch: vi.fn() })); vi.mock('../src/lib/firebase', () => ({ db: {} }));
const { QuickEntry } = await import('../src/pages/QuickEntry.jsx');
beforeEach(() => { DATA = fresh(); ROLE = 'data_entry'; saveRecord.mockClear(); commit.mockClear(); });

describe('قواعد الإدخال السريع', () => {
  it('لا خلط صباح/مساء مع إجمالي، ولا تكرار وردية، ويُتجاهل ما على بقرة بعينها', () => {
    const prod = [{ date: t, shift: 'morning' }];
    expect(productionConflict({ date: t, shift: 'evening' }, prod)).toBeNull(); expect(productionConflict({ date: t, shift: 'morning' }, prod)).toMatch(/يوجد تسجيل/); expect(productionConflict({ date: t, shift: 'all' }, prod)).toMatch(/نظام مختلف/);
    expect(productionConflict({ date: t, shift: 'morning' }, [{ date: t, shift: 'morning', animalId: 'x' }])).toBeNull(); expect(productionConflict({ date: t, shift: 'morning' }, [{ date: t, shift: 'morning', voided: true }])).toBeNull();
  });
  it('مخزون ومتبقي الاتفاقية', () => {
    expect(stockLevel([{ itemId: 'I', type: 'in', qty: 100 }, { itemId: 'I', type: 'out', qty: 30 }, { itemId: 'I', type: 'out', qty: 5, voided: true }, { itemId: 'Z', type: 'in', qty: 9 }], 'I')).toBe(70);
    expect(feedOutError(80, 70)).toMatch(/أكبر من المتوفر/); expect(feedOutError(70, 70)).toBeNull(); expect(feedOutError(0, 70)).toMatch(/أكبر من صفر/);
    const ag = { id: 'G', agreedQty: 500, status: 'open' }; expect(remainingQty(ag, [{ agreementId: 'G', qty: 100 }, { agreementId: 'G', qty: 50, voided: true }])).toBe(400);
    expect(openAgreements([ag, { id: 'H', agreedQty: 10, status: 'open' }, { id: 'K', agreedQty: 5, status: 'closed' }], [{ agreementId: 'H', qty: 10 }]).map((a) => a.id)).toEqual(['G']);
  });
});

describe('صفحة الإدخال السريع', () => {
  it('إنتاج الحليب: وردية + كمية ← سجل واحد على مستوى القطيع', async () => {
    render(React.createElement(QuickEntry)); fireEvent.click(screen.getByText('إنتاج الحليب'));
    fireEvent.click(screen.getByText('مساءً')); fireEvent.change(document.querySelector('input[inputmode="decimal"]'), { target: { value: '120.5' } }); fireEvent.click(screen.getByText('حفظ'));
    await waitFor(() => expect(saveRecord).toHaveBeenCalled()); const [, col, rec] = saveRecord.mock.calls[0];
    expect(col).toBe('milkProduction'); expect(rec).toMatchObject({ date: t, shift: 'evening', liters: 120.5, animalId: '', group: '', recordedBy: 'عامل' }); expect(document.body.textContent).toContain('تم تسجيل 120.5 لتر');
    cleanup();
  });
  it('إنتاج الحليب: وردية مسجلة اليوم تُرفض برسالة عربية', async () => {
    DATA.milkProduction = [{ id: 'p', date: t, shift: 'morning', liters: 50 }]; render(React.createElement(QuickEntry)); fireEvent.click(screen.getByText('إنتاج الحليب'));
    fireEvent.click(screen.getByText('صباحاً')); fireEvent.change(document.querySelector('input[inputmode="decimal"]'), { target: { value: '10' } }); fireEvent.click(screen.getByText('حفظ'));
    await waitFor(() => expect(document.body.textContent).toContain('يوجد تسجيل «صباحاً»')); expect(saveRecord).not.toHaveBeenCalled(); cleanup();
  });
  it('صرف علف: أكبر من المتوفر مرفوض، وضمن المتوفر يُسجَّل صادراً', async () => {
    render(React.createElement(QuickEntry)); fireEvent.click(screen.getByText('صرف علف'));
    fireEvent.change(document.querySelector('select'), { target: { value: 'I' } }); fireEvent.change(document.querySelector('input[inputmode="decimal"]'), { target: { value: '150' } }); fireEvent.click(screen.getByText('حفظ'));
    await waitFor(() => expect(document.body.textContent).toContain('أكبر من المتوفر في المخزون (100)')); expect(saveRecord).not.toHaveBeenCalled();
    fireEvent.change(document.querySelector('input[inputmode="decimal"]'), { target: { value: '40' } }); fireEvent.click(screen.getByText('حفظ'));
    await waitFor(() => expect(saveRecord).toHaveBeenCalled()); expect(saveRecord.mock.calls[0].slice(1)).toEqual(['stockMovements', expect.objectContaining({ itemId: 'I', itemName: 'علف مركز', type: 'out', qty: 40, date: t })]); cleanup();
  });
  it('تسليم حليب: يأخذ سعر الاتفاقية، ويُرفض ما يزيد عن المتبقي', async () => {
    render(React.createElement(QuickEntry)); fireEvent.click(screen.getByText('تسليم حليب'));
    fireEvent.change(document.querySelector('select'), { target: { value: 'c1' } }); fireEvent.change(document.querySelector('input[inputmode="decimal"]'), { target: { value: '450' } }); fireEvent.click(screen.getByText('حفظ'));
    await waitFor(() => expect(document.body.textContent).toContain('أكبر من المتبقي في الاتفاقية (400 لتر)'));
    fireEvent.change(document.querySelector('input[inputmode="decimal"]'), { target: { value: '300' } }); fireEvent.click(screen.getByText('حفظ'));
    await waitFor(() => expect(saveRecord).toHaveBeenCalled()); expect(saveRecord.mock.calls[0].slice(1)).toEqual(['milkDeliveries', { agreementId: 'G', customerId: 'c1', date: t, qty: 300, pricePerLiter: 5000, currency: 'SYP' }]); cleanup();
  });
  it('تسليم حليب: كل العملاء يظهرون في القائمة، وعميل بلا اتفاقية مفتوحة يُنشأ له بيع جديد بسعر يدخله', async () => {
    DATA.customers = [...DATA.customers, { id: 'c2', name: 'عميل جديد' }, { id: 'c3', name: 'ملغى', voided: true }];
    render(React.createElement(QuickEntry)); fireEvent.click(screen.getByText('تسليم حليب'));
    const opts = [...document.querySelector('select').options].map((o) => o.textContent); expect(opts).toContain('عميل جديد'); expect(opts).not.toContain('ملغى');
    fireEvent.change(document.querySelector('select'), { target: { value: 'c2' } });
    expect(document.body.textContent).toContain('لا توجد اتفاقية مفتوحة لهذا العميل');
    const [price, qty] = document.querySelectorAll('input[inputmode="decimal"]'); fireEvent.change(price, { target: { value: '6000' } }); fireEvent.change(qty, { target: { value: '80' } }); fireEvent.click(screen.getByText('حفظ'));
    await waitFor(() => expect(commit).toHaveBeenCalled()); const ops = commit.mock.calls[0][1];
    expect(ops[0]).toMatchObject({ col: 'milkSales', id: 'milkSales#1', data: { customerId: 'c2', agreedQty: 80, pricePerLiter: 6000, currency: 'SYP', number: 'AG-2', status: 'open' } });
    expect(ops[1]).toMatchObject({ col: 'milkDeliveries', data: { agreementId: 'milkSales#1', customerId: 'c2', qty: 80, pricePerLiter: 6000, currency: 'SYP' } }); cleanup();
  });
  it('نفوق: يُسجَّل حدث نفوق للحيوان النشط فقط', async () => {
    render(React.createElement(QuickEntry)); fireEvent.click(screen.getByText('نفوق حيوان'));
    const input = document.querySelector('input[placeholder]'); fireEvent.focus(input); fireEvent.change(input, { target: { value: 'A1' } });
    await waitFor(() => expect(screen.getAllByText(/A1/).length).toBeGreaterThan(0)); fireEvent.click(screen.getAllByText(/A1/).pop()); fireEvent.click(screen.getByText('حفظ'));
    await waitFor(() => expect(commit).toHaveBeenCalled()); const ops = commit.mock.calls[0][1]; expect(ops[0]).toMatchObject({ col: 'animalEvents', data: { animalId: 'a1', tag: 'A1', type: 'death', date: t } }); cleanup();
  });
  it('المشاهد لا يرى الأزرار، وما سجّلته اليوم يظهر في القائمة', () => {
    ROLE = 'viewer'; render(React.createElement(QuickEntry)); expect(document.body.textContent).toContain('لا تملك صلاحية الإضافة'); cleanup();
    ROLE = 'data_entry'; DATA.milkProduction = [{ id: 'p', date: t, shift: 'morning', liters: 77, createdBy: 'u1' }, { id: 'q', date: t, shift: 'evening', liters: 5, createdBy: 'other' }];
    render(React.createElement(QuickEntry)); expect(document.body.textContent).toContain('إنتاج حليب — صباحاً: 77 لتر'); expect(document.body.textContent).not.toContain('5 لتر'); cleanup();
  });
});
