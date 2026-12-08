
import { lazy, useEffect, useRef } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './data/auth';
import { firebaseConfigured } from './lib/firebase';
import Layout from './components/Layout';
import Login from './pages/Login';
import ErrorBoundary from './components/ErrorBoundary';
import { installGlobalErrorHandlers } from './lib/errorLog';

// ==========================================
// MAINTENANCE MODE
// true  = الموقع متوقف مؤقتاً
// false = الموقع يعمل بشكل طبيعي
// ==========================================
const MAINTENANCE_MODE =
  import.meta.env.VITE_MAINTENANCE_MODE === 'true';

// صفحة الصيانة
function MaintenancePage() {
  return (
    <div
      dir="rtl"
      className="min-h-screen flex items-center justify-center bg-slate-950 px-6 text-white"
    >
      <div className="max-w-md w-full text-center">

        <div className="mb-8 flex justify-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-amber-500/10">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-12 w-12 text-amber-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11.42 15.17l-5.3 5.3a2.12 2.12 0 01-3-3l5.3-5.3m2.99-2.99l2.83-2.83a4.5 4.5 0 016.36 6.36l-2.83 2.83m-5.65-5.65l5.65 5.65"
              />
            </svg>
          </div>
        </div>

        <h1 className="mb-4 text-3xl font-extrabold">
          الموقع تحت الصيانة
        </h1>

        <p className="mb-8 leading-8 text-slate-400">
          نعمل حالياً على إجراء بعض التحديثات والتحسينات
          على النظام.
          <br />
          سنعود للعمل قريباً، شكراً لصبركم.
        </p>

        <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/20 bg-amber-500/10 px-5 py-3 text-sm text-amber-300">
          <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
          النظام متوقف مؤقتاً
        </div>

        <p className="mt-10 text-xs text-slate-600">
          شكراً لتفهمكم ❤️
        </p>

      </div>
    </div>
  );
}

// كل صفحة تُحمَّل عند فتحها فقط
const page = (loader, name) =>
  lazy(() => loader().then((m) => ({ default: name ? m[name] : m.default })));

const Dashboard = page(() => import('./pages/Dashboard'));
const MilkSales = page(() => import('./pages/MilkSales'));
const Reports = page(() => import('./pages/Reports'));
const Cash = page(() => import('./pages/Finance'), 'Cash');
const Expenses = page(() => import('./pages/Finance'), 'Expenses');
const Loans = page(() => import('./pages/Finance'), 'Loans');
const Settlements = page(() => import('./pages/Finance'), 'Settlements');
const Production = page(() => import('./pages/modules'), 'Production');
const Customers = page(() => import('./pages/modules'), 'Customers');
const Partners = page(() => import('./pages/modules'), 'Partners');
const Livestock = page(() => import('./pages/modules'), 'Livestock');
const Inventory = page(() => import('./pages/modules'), 'Inventory');
const Users = page(() => import('./pages/Admin'), 'Users');
const Settings = page(() => import('./pages/Admin'), 'Settings');
const Audit = page(() => import('./pages/Admin'), 'Audit');
const Integrity = page(() => import('./pages/Integrity'));
const Budget = page(() => import('./pages/Budget'), 'Budget');
const QuickEntry = page(() => import('./pages/QuickEntry'), 'QuickEntry');
const ErrorLog = page(() => import('./pages/Admin'), 'ErrorLog');

function Gate() {
  const { user, loading } = useAuth();
  const loc = useLocation();
  const userRef = useRef(null);

  userRef.current = user;

  useEffect(
    () => installGlobalErrorHandlers(() => userRef.current),
    []
  );

  if (loading) {
    return (
      <div className="grid h-full place-items-center text-slate-500">
        جارٍ التحميل…
      </div>
    );
  }

  if (!user) return <Login />;

  if (!user.active) {
    return (
      <div className="grid h-full place-items-center text-slate-600">
        حسابك موقوف. تواصل مع المدير.
      </div>
    );
  }

  return (
    <ErrorBoundary user={user} resetKey={loc.pathname}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="production" element={<Production />} />
          <Route path="milk-sales" element={<MilkSales />} />
          <Route path="customers" element={<Customers />} />
          <Route path="cash" element={<Cash />} />
          <Route path="expenses" element={<Expenses />} />
          <Route path="partners" element={<Partners />} />
          <Route path="loans" element={<Loans />} />
          <Route path="settlements" element={<Settlements />} />
          <Route path="animals" element={<Livestock />} />
          <Route path="animal-events" element={<Livestock initial="events" />} />
          <Route path="exchange" element={<Livestock initial="exchange" />} />
          <Route path="calves" element={<Livestock initial="fatten" />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="reports" element={<Reports />} />
          <Route path="users" element={<Users />} />
          <Route path="settings" element={<Settings />} />
          <Route path="audit" element={<Audit />} />
          <Route path="budget" element={<Budget />} />
          <Route path="quick" element={<QuickEntry />} />
          <Route path="errors" element={<ErrorLog />} />
          <Route path="integrity" element={<Integrity />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}

export default function App() {

  // وضع الصيانة
  if (MAINTENANCE_MODE) {
    return <MaintenancePage />;
  }

  if (!firebaseConfigured) {
    return (
      <div
        dir="rtl"
        className="grid h-full place-items-center p-6"
      >
        <div className="max-w-md rounded-2xl bg-white p-6 text-center shadow-card">
          <h1 className="mb-2 text-xl font-extrabold">
            إعداد Firebase مطلوب
          </h1>

          <p className="text-sm text-slate-600">
            انسخ .env.example إلى .env وأدخل مفاتيح مشروع Firebase،
            ثم أعد تشغيل npm run dev.
            التفاصيل في README.md.
          </p>
        </div>
      </div>
    );
  }

  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
