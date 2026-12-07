// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
const addDoc = vi.fn(async () => ({}));
vi.mock('firebase/firestore', () => ({ addDoc: (...a) => addDoc(...a), collection: (_d, n) => n, serverTimestamp: () => 'TS' }));
vi.mock('../src/lib/firebase', () => ({ db: {} }));
const { reportError, shapeError, resetErrorReporter, installGlobalErrorHandlers } = await import('../src/lib/errorLog.js');
const ErrorBoundary = (await import('../src/components/ErrorBoundary.jsx')).default;
const U = { uid: 'u1', name: 'أحمد' };
beforeEach(() => { addDoc.mockClear(); resetErrorReporter(); });

describe('مراقبة الأخطاء', () => {
  it('يسجّل الخطأ مع المستخدم والصفحة، ويقصّ النصوص الطويلة', () => {
    reportError(U, new Error('boom'), { kind: 'react' }); expect(addDoc).toHaveBeenCalledTimes(1);
    const [col, rec] = addDoc.mock.calls[0]; expect(col).toBe('errorLogs'); expect(rec).toMatchObject({ message: 'boom', uid: 'u1', userName: 'أحمد', kind: 'react', at: 'TS' }); expect(rec.stack).toContain('boom');
    expect(shapeError('x'.repeat(2000)).message).toHaveLength(500);
  });
  it('لا يكرّر نفس الرسالة، ولا يزيد عن 5 في الجلسة، ويتجاهل الضجيج وغير المسجَّل دخوله', () => {
    for (let i = 0; i < 3; i++) reportError(U, new Error('same')); expect(addDoc).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 10; i++) reportError(U, new Error(`e${i}`)); expect(addDoc).toHaveBeenCalledTimes(5);
    resetErrorReporter(); addDoc.mockClear(); reportError(U, new Error('ResizeObserver loop limit exceeded')); reportError(null, new Error('anon')); expect(addDoc).not.toHaveBeenCalled();
  });
  it('أخطاء النافذة والوعود المرفوضة تُلتقط، وإزالة المراقب تُزيل المستمعين', () => {
    const add = vi.spyOn(window, 'addEventListener'); const rm = vi.spyOn(window, 'removeEventListener');
    const off = installGlobalErrorHandlers(() => U);
    const h = (type) => add.mock.calls.find((c) => c[0] === type)[1];
    h('error')({ error: new Error('win-err'), message: 'win-err' }); expect(addDoc.mock.calls[0][1].message).toBe('win-err');
    h('unhandledrejection')({ reason: new Error('rej') }); expect(addDoc.mock.calls[1][1]).toMatchObject({ message: 'rej', kind: 'promise' });
    off(); expect(rm).toHaveBeenCalledWith('error', h('error')); expect(rm).toHaveBeenCalledWith('unhandledrejection', h('unhandledrejection'));
    add.mockRestore(); rm.mockRestore();
  });
  it('حاجز الأخطاء: خطأ في مكوّن لا يُسقط الصفحة، ويُبلَّغ المدير، ويُعاد الضبط عند تغيّر الصفحة', () => {
    const Bomb = () => { throw new Error('render-fail'); }; const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(React.createElement(ErrorBoundary, { user: U, resetKey: '/a' }, React.createElement(Bomb)));
    expect(document.body.textContent).toContain('حدث خطأ غير متوقع في هذه الصفحة'); expect(addDoc.mock.calls[0][1]).toMatchObject({ message: 'render-fail', kind: 'react' });
    rerender(React.createElement(ErrorBoundary, { user: U, resetKey: '/b' }, React.createElement('div', null, 'صفحة سليمة'))); expect(document.body.textContent).toContain('صفحة سليمة');
    spy.mockRestore(); cleanup();
  });
});
