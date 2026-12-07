import { Component } from 'react';
import { reportError } from '../lib/errorLog';

/** يمنع انهيار الصفحة كلها عند خطأ في جزء منها: رسالة عربية + إبلاغ تلقائي للمدير. يُعاد ضبطه عند تغيّر resetKey (الانتقال لصفحة أخرى). */
export default class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { reportError(this.props.user, error, { kind: 'react', componentStack: String(info?.componentStack || '').slice(0, 800) }); }
  componentDidUpdate(prev) { if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    return (<div className="mx-auto mt-10 max-w-md rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
      <h2 className="mb-1 text-lg font-extrabold text-rose-800">حدث خطأ غير متوقع في هذه الصفحة</h2>
      <p className="mb-4 text-sm text-rose-700">تم إبلاغ المدير تلقائياً. بياناتك المحفوظة لم تتأثر.</p>
      <div className="flex justify-center gap-2"><button className="btn btn-primary" onClick={() => window.location.reload()}>إعادة تحميل الصفحة</button><a className="btn btn-ghost" href="/">الرئيسية</a></div>
    </div>);
  }
}
