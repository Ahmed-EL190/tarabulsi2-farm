// فحص الأخطاء البرمجية الشائعة (متغير غير معرّف، استيراد JSX ناقص…) — يعمل في CI وبأمر npm run lint.
import globals from 'globals';
import react from 'eslint-plugin-react';

export default [
  { ignores: ['dist/**', 'node_modules/**', '_backup_*/**', 'src_backup_*/**', 'public/**'] },
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.browser }, parserOptions: { ecmaFeatures: { jsx: true } } },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    plugins: { react },
    rules: { 'no-undef': 'error', 'react/jsx-uses-vars': 'error', 'react/jsx-no-undef': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-const-assign': 'error' },
  },
];
