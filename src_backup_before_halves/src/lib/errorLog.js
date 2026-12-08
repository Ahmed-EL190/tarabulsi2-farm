// مراقبة الأخطاء بلا خدمة خارجية: أي خطأ غير متوقع في الموقع يُسجَّل في مجموعة errorLogs ليراه المدير.
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';

const IGNORE = /ResizeObserver loop|Script error\.?$|Loading chunk|Failed to fetch dynamically imported/i; // ضجيج لا يخص المزرعة
let sent = 0; const seen = new Set(); const MAX = 5;
export const resetErrorReporter = () => { sent = 0; seen.clear(); };
export function shapeError(err, extra = {}) {
  const message = String(err?.message || err || 'خطأ غير معروف').slice(0, 500);
  return { message, stack: String(err?.stack || '').slice(0, 1500), page: typeof location !== 'undefined' ? location.pathname : '', userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 160) : '', ...extra };
}
/** يرسل الخطأ للمدير (بحد أقصى 5 في الجلسة، وبلا تكرار لنفس الرسالة). */
export function reportError(user, err, extra = {}) {
  if (!user?.uid) return null; const rec = shapeError(err, extra);
  if (IGNORE.test(rec.message)) return null; const key = rec.message.slice(0, 120);
  if (seen.has(key) || sent >= MAX) return null; seen.add(key); sent += 1;
  return Promise.resolve(addDoc(collection(db, 'errorLogs'), { ...rec, uid: user.uid, userName: user.name || user.email || '', at: serverTimestamp() })).catch(() => {});
}
export function installGlobalErrorHandlers(getUser) {
  const onErr = (e) => reportError(getUser(), e.error || e.message, { kind: 'window' });
  const onRej = (e) => reportError(getUser(), e.reason, { kind: 'promise' });
  window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onRej);
  return () => { window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej); };
}
