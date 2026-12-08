// قواعد «الإدخال السريع» — نفس قواعد الصفحات الأصلية حتى لا تختلف النتيجة.
export const SHIFTS = [['morning', 'صباحاً'], ['evening', 'مساءً'], ['all', 'إجمالي اليوم']];
const shiftAr = (k) => (SHIFTS.find(([x]) => x === k) || [])[1] || k;

/** لا نخلط «صباح/مساء» مع «إجمالي اليوم» في نفس اليوم، ولا نكرّر الوردية (للإدخال على مستوى القطيع كله). → رسالة أو null */
export function productionConflict({ date, shift }, prod = []) {
  const same = prod.filter((p) => !p.voided && p.date === date && !(p.animalId || p.group));
  if (same.some((p) => (p.shift === 'all') !== (shift === 'all'))) return 'هذا اليوم مسجّل فيه إنتاج بنظام مختلف: إمّا «صباحاً/مساءً» أو «إجمالي اليوم». لا تخلط الاثنين حتى لا يتكرر الإنتاج.';
  if (same.some((p) => p.shift === shift)) return `يوجد تسجيل «${shiftAr(shift)}» لهذا اليوم. اطلب من المحاسب تعديله بدل تكراره.`;
  return null;
}
export const stockLevel = (movements = [], itemId) => Math.round(movements.filter((m) => !m.voided && m.itemId === itemId).reduce((t, m) => t + (m.type === 'in' ? Number(m.qty) : -Number(m.qty)), 0) * 100) / 100;
/** صرف علف: لا يزيد عن المتوفر (حتى لا يصير المخزون بالسالب). */
export const feedOutError = (qty, level) => (!(Number(qty) > 0) ? 'أدخل كمية أكبر من صفر' : Number(qty) > level + 0.005 ? `الكمية أكبر من المتوفر في المخزون (${level})` : null);
export const remainingQty = (agreement, deliveries = []) => Math.round((Number(agreement.agreedQty) - deliveries.filter((d) => d.agreementId === agreement.id && !d.voided).reduce((t, d) => t + Number(d.qty), 0)) * 100) / 100;
export const openAgreements = (agreements = [], deliveries = []) => agreements.filter((a) => !a.voided && a.status === 'open' && remainingQty(a, deliveries) > 0);
