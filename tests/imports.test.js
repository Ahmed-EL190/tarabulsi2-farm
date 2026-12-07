// فحص ساكن: كل استيراد نسبي يشير لملف موجود، وكل اسم مستورد مُصدَّر فعلاً (يلتقط ملفاً ناقصاً أو اسماً مغلوطاً قبل التشغيل).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs'; import path from 'node:path';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const FILES = walk('src').filter((f) => /\.jsx?$/.test(f));
const resolve = (from, spec) => { const base = path.resolve(path.dirname(from), spec); return [base, `${base}.js`, `${base}.jsx`, path.join(base, 'index.js'), path.join(base, 'index.jsx')].find((p) => fs.existsSync(p) && fs.statSync(p).isFile()); };
const exportsOf = (file) => { const t = fs.readFileSync(file, 'utf8'); const names = new Set(); let star = false; const def = /export default/.test(t);
  for (const m of t.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of t.matchAll(/export\s*\{([^}]*)\}/g)) m[1].split(',').forEach((x) => { const n = x.trim().split(/\s+as\s+/).pop(); if (n) names.add(n); });
  if (/export\s*\*\s*from/.test(t)) star = true; return { names, star, def }; };
describe('الاستيرادات سليمة', () => {
  it('كل استيراد نسبي يشير لملف موجود وأسماؤه مُصدَّرة', () => {
    const bad = [];
    for (const f of FILES) {
      const t = fs.readFileSync(f, 'utf8');
      for (const m of t.matchAll(/import\s+([^'";]*?)\s+from\s+['"](\.[^'"]+)['"]/g)) {
        const target = resolve(f, m[2]); if (!target) { bad.push(`${f}: ملف غير موجود ← ${m[2]}`); continue; }
        if (!/\.jsx?$/.test(target)) continue; const ex = exportsOf(target);
        const clause = m[1]; const named = clause.match(/\{([\s\S]*)\}/); const defaultPart = clause.replace(/\{[\s\S]*\}/, '').replace(/,/g, '').trim();
        if (defaultPart && !defaultPart.startsWith('*') && !ex.def) bad.push(`${f}: ${m[2]} لا يملك تصديراً افتراضياً`);
        if (named && !ex.star) for (const raw of named[1].split(',')) { const n = raw.trim().split(/\s+as\s+/)[0].trim(); if (n && n !== 'default' && !ex.names.has(n)) bad.push(`${f}: «${n}» غير مُصدَّر من ${m[2]}`); }
      }
      for (const m of t.matchAll(/import\(\s*['"](\.[^'"]+)['"]\s*\)(?:\s*,\s*['"]([A-Za-z0-9_]+)['"])?/g)) {
        const target = resolve(f, m[1]); if (!target) { bad.push(`${f}: ملف غير موجود ← ${m[1]}`); continue; }
        if (m[2] && !exportsOf(target).names.has(m[2])) bad.push(`${f}: الصفحة «${m[2]}» غير مُصدَّرة من ${m[1]}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
describe('قواعد Firestore', () => {
  it('كل مجموعة يستخدمها الكود مغطاة بقاعدة صريحة أو بالقائمة العامة (وإلا تُرفض الكتابة في الموقع الحي)', () => {
    const rules = fs.readFileSync('firestore.rules', 'utf8'); const used = new Set();
    for (const f of FILES) { const t = fs.readFileSync(f, 'utf8');
      for (const m of t.matchAll(/(?:useCol|saveRecord\([^,)]+,|col:|collection\([A-Za-z]+,)\s*'([A-Za-z]+)'/g)) used.add(m[1]); for (const m of t.matchAll(/col="([A-Za-z]+)"/g)) used.add(m[1]); }
    const explicit = new Set([...rules.matchAll(/match \/([A-Za-z]+)\/\{id\}/g)].map((m) => m[1]));
    const gen = rules.match(/allow create: if canCreate\(\) && col in \[([^\]]*)\]/); const generic = new Set([...(gen ? gen[1] : '').matchAll(/'([A-Za-z]+)'/g)].map((m) => m[1]));
    expect([...used].filter((u) => !explicit.has(u) && !generic.has(u)).sort()).toEqual([]);
  });
});
