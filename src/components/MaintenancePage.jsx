
function MaintenancePage() {
  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#f3f6f5] flex items-center justify-center p-5 relative overflow-hidden"
    >
      {/* Background decoration */}
      <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-emerald-100/50 blur-3xl" />
      <div className="absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-green-100/50 blur-3xl" />

      <div className="relative w-full max-w-xl">

        {/* Brand */}
        <div className="flex items-center justify-center gap-3 mb-7">
          <div className="h-14 w-14 rounded-2xl bg-[#0d3b2b] flex items-center justify-center shadow-lg shadow-green-900/10">
            <svg
              viewBox="0 0 48 48"
              fill="none"
              className="w-9 h-9"
            >
              <path
                d="M10 18L7 9L17 14C21 11 27 11 31 14L41 9L38 18C41 24 39 34 32 37H16C9 34 7 24 10 18Z"
                stroke="#6ee7b7"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <circle cx="18" cy="24" r="2" fill="white" />
              <circle cx="30" cy="24" r="2" fill="white" />
              <path
                d="M19 31Q24 35 29 31"
                stroke="white"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div>
            <h1 className="text-xl font-extrabold text-[#0d3b2b]">
              مزرعة آل الطرابلسي
            </h1>
            <p className="text-xs text-emerald-700 mt-1">
              إنتاج الحليب - جودة - استدامة
            </p>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-xl shadow-slate-200/60 overflow-hidden">

          {/* Green Header */}
          <div className="bg-gradient-to-l from-[#0b3024] to-[#14543d] px-7 py-9 sm:px-10 sm:py-11 text-white relative overflow-hidden">

            <div className="absolute -left-10 -top-16 w-52 h-52 rounded-full border border-white/10" />
            <div className="absolute -left-2 -top-8 w-36 h-36 rounded-full border border-white/10" />

            <div className="relative">
              <div className="inline-flex items-center gap-2 text-emerald-300 text-sm font-medium mb-4">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                نعود إليكم قريباً
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold leading-relaxed">
                نعمل على تطوير النظام
              </h2>

              <p className="text-sm text-emerald-100/80 mt-2 leading-7">
                نقوم حالياً بإجراء بعض التحسينات والتحديثات
                لضمان تقديم تجربة أفضل.
              </p>
            </div>
          </div>

          {/* Content */}
          <div className="px-7 py-9 sm:px-10">

            {/* Icon */}
            <div className="flex justify-center mb-6">
              <div className="w-24 h-24 rounded-3xl bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                <svg
                  viewBox="0 0 48 48"
                  fill="none"
                  className="w-12 h-12 text-[#0d7650]"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M27 8a11 11 0 0 0-12 14L7 30a5 5 0 0 0 7 7l8-8a11 11 0 0 0 14-12l-7 7-8-8 6-8Z" />
                  <path d="M9 35l4-4" />
                </svg>
              </div>
            </div>

            <div className="text-center">
              <h3 className="text-xl font-extrabold text-slate-800 mb-3">
                النظام متوقف مؤقتاً
              </h3>

              <p className="text-sm leading-8 text-slate-500 max-w-sm mx-auto">
                نعتذر عن عدم إمكانية استخدام النظام في الوقت الحالي.
                فريقنا يعمل على الانتهاء من أعمال الصيانة
                في أقرب وقت ممكن.
              </p>
            </div>

            {/* Status */}
            <div className="mt-8 flex items-center justify-center">
              <div className="flex items-center gap-3 rounded-xl bg-amber-50 border border-amber-100 px-5 py-3">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 animate-ping opacity-60" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
                </span>

                <span className="text-sm font-bold text-amber-800">
                  جاري إجراء الصيانة
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="mt-9 pt-6 border-t border-slate-100 text-center">
              <p className="text-xs text-slate-400">
                نشكركم على ثقتكم وتفهمكم
              </p>
              <p className="text-xs font-bold text-[#14543d] mt-2">
                مزرعة آل الطرابلسي
              </p>
            </div>

          </div>
        </div>

        <p className="text-center text-[11px] text-slate-400 mt-6">
          © {new Date().getFullYear()} جميع الحقوق محفوظة
        </p>

      </div>
    </div>
  );
}
