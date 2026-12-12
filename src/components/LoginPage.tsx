import React, { useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { useApp } from '../context/AppContext';
import { INITIAL_USERS } from '../data/mockData';

const FIREBASE_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

export const LoginPage: React.FC = () => {
  const { isAuthInitialized, authNotice, clearAuthNotice, login, bootstrapAuth } = useApp();

  // Standard Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run Bootstrap Passwords state
  const [bootstrapPasswords, setBootstrapPasswords] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const u of INITIAL_USERS) {
      initial[u.id] = '';
    }
    return initial;
  });
  const [showBootstrapPasswords, setShowBootstrapPasswords] = useState<Record<string, boolean>>({});

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsProviderEnable, setNeedsProviderEnable] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNeedsProviderEnable(false);

    if (!username.trim() || !password) {
      setErrorMsg('يرجى إدخال اسم المستخدم وكلمة المرور');
      return;
    }

    setSubmitting(true);
    const result = await login(username, password);
    setSubmitting(false);

    if (!result.ok) {
      if (result.code === 'auth/operation-not-allowed') {
        setNeedsProviderEnable(true);
      }
      setErrorMsg(result.error || 'تعذر تسجيل الدخول');
    }
  };

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNeedsProviderEnable(false);

    for (const u of INITIAL_USERS) {
      const pw = (bootstrapPasswords[u.id] || '').trim();
      if (pw.length < 6) {
        setErrorMsg(`يرجى إدخال كلمة مرور لا تقل عن 6 أحرف أو أرقام لحساب "${u.name}"`);
        return;
      }
    }

    setSubmitting(true);
    const result = await bootstrapAuth(bootstrapPasswords);
    setSubmitting(false);

    if (!result.ok) {
      if (result.code === 'auth/operation-not-allowed') {
        setNeedsProviderEnable(true);
      }
      setErrorMsg(result.error || 'تعذر حفظ كلمات المرور الأولية');
    }
  };

  const roleBadgeLabel = (role: string, province: string) => {
    if (role === 'super_admin') return 'مدير التطبيق (صلاحية كاملة)';
    if (role === 'sda_manager') return 'مدير مبيعات منطقة SDA';
    return `مدير مبيعات فرع ${province}`;
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-slate-50 flex flex-col justify-center py-4 sm:py-8 px-3 sm:px-6 lg:px-8"
    >
      <div className="max-w-4xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        {/* Identity Panel */}
        <div className="lg:col-span-5 bg-indigo-700 text-white rounded-2xl p-5 sm:p-7 flex flex-col justify-between shadow-lg">
          <div className="space-y-3 sm:space-y-4">
            <div className="inline-flex items-center gap-2.5">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center font-black text-sm sm:text-base shrink-0">
                SDA
              </div>
              <div>
                <div className="text-sm sm:text-base font-black tracking-tight">
                  منطقة زيارات وجرد SDA
                </div>
                <div className="text-[11px] sm:text-xs text-indigo-100">تكريت · الأنبار · ديالى</div>
              </div>
            </div>

            <div className="pt-1 sm:pt-2 space-y-1.5 sm:space-y-2">
              <h1 className="text-lg sm:text-xl font-black leading-snug">
                نظام متابعة المبيعات الميدانية وتقارير الأفرع
              </h1>
              <p className="text-xs text-indigo-100 leading-relaxed">
                بوابة الدخول لإدارة التطبيق ومدراء المبيعات في المحافظات الثلاث (تكريت، ديالى، الأنبار) باستخدام اسم المستخدم وكلمة المرور المعتمدة من الإدارة، مع مزامنة سحابية فورية عبر جميع الأجهزة.
              </p>
            </div>
          </div>

          <div className="hidden lg:block mt-6 pt-5 border-t border-white/15 space-y-2">
            <div className="text-[11px] font-bold text-indigo-100 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>منطقة المتابعة والجرد الميداني الآمنة</span>
            </div>
            <p className="text-[11px] text-indigo-100/90 leading-relaxed">
              يرجى إدخال اسم المستخدم وكلمة المرور المحفوظة من قبل مدير التطبيق للمتابعة.
            </p>
          </div>
        </div>

        {/* Auth Panel */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-8 flex flex-col justify-center">
          {!isAuthInitialized ? (
            <form onSubmit={handleBootstrapSubmit} className="space-y-4">
              <div className="border-b border-slate-100 pb-3.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 mb-1">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>التهيئة الأولى للنظام</span>
                </div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900">
                  تعيين كلمات المرور الأولية لحسابات SDA
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  أدخل كلمة مرور (6 أحرف أو أرقام على الأقل) لكل حساب أدناه ليتم حفظها سحابياً، ويمكنك تعديلها أو إضافة مدراء جدد لاحقاً من لوحة الحسابات.
                </p>
              </div>

              <div className="space-y-2.5">
                {INITIAL_USERS.map((u) => {
                  const isVisible = Boolean(showBootstrapPasswords[u.id]);
                  return (
                    <div
                      key={u.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900">{u.name}</div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span>{roleBadgeLabel(u.role, u.province)}</span>
                          <span>·</span>
                          <span dir="ltr" className="font-mono font-bold text-indigo-700">
                            {u.username}
                          </span>
                        </div>
                      </div>

                      <div className="relative w-full sm:w-52 shrink-0">
                        <input
                          type={isVisible ? 'text' : 'password'}
                          required
                          minLength={6}
                          dir="ltr"
                          value={bootstrapPasswords[u.id] || ''}
                          onChange={(e) =>
                            setBootstrapPasswords((prev) => ({
                              ...prev,
                              [u.id]: e.target.value,
                            }))
                          }
                          placeholder="كلمة مرور (٦ أحرف+)"
                          aria-label={`كلمة مرور ${u.name}`}
                          className="w-full min-h-[40px] px-3 pl-9 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-mono placeholder:font-sans placeholder:text-right placeholder:[direction:rtl] focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setShowBootstrapPasswords((prev) => ({
                              ...prev,
                              [u.id]: !isVisible,
                            }))
                          }
                          aria-label={isVisible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                          className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                        >
                          {isVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {needsProviderEnable && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                  <div className="font-black">خطوة مطلوبة مرة واحدة في لوحة Firebase:</div>
                  <p className="leading-relaxed">
                    افتح صفحة طرق تسجيل الدخول في مشروع Firebase، ثم فعّل خيار{' '}
                    <strong dir="ltr">Email/Password</strong> واضغط حفظ، ثم أعد الضغط على زر الاعتماد أدناه.
                  </p>
                  <a
                    href={FIREBASE_PROVIDERS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold text-indigo-700 hover:text-indigo-900 underline"
                  >
                    <span>فتح إعدادات Sign-in method في Firebase</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-black shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {submitting ? 'جاري حفظ كلمات المرور...' : 'اعتماد كلمات المرور والدخول كمدير التطبيق'}
                </span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-5">
              <div className="border-b border-slate-100 pb-4">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 mb-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>تسجيل الدخول المعتمد</span>
                </div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900">
                  تسجيل الدخول إلى منطقة SDA
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  أدخل اسم المستخدم وكلمة المرور المحفوظة لك من قبل مدير التطبيق للوصول إلى لوحة المتابعة وتقارير فرعك.
                </p>
              </div>

              {authNotice && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 flex items-start justify-between gap-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                    <span>{authNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={clearAuthNotice}
                    className="text-[11px] text-amber-700 hover:text-amber-950 underline shrink-0 cursor-pointer min-h-[32px] px-1"
                  >
                    إغلاق
                  </button>
                </div>
              )}

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    اسم المستخدم
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      dir="ltr"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="yasser.amer"
                      className="w-full min-h-[46px] px-3.5 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                    <UserCheck className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    كلمة المرور
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[46px] px-3.5 pr-10 pl-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                    <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1.5 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {needsProviderEnable && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                  <div className="font-black">تفعيل الدخول بكلمة المرور في Firebase:</div>
                  <p className="leading-relaxed">
                    فعّل خيار <strong dir="ltr">Email/Password</strong> في إعدادات Sign-in method داخل لوحة Firebase ثم أعد المحاولة.
                  </p>
                  <a
                    href={FIREBASE_PROVIDERS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold text-indigo-700 hover:text-indigo-900 underline"
                  >
                    <span>فتح إعدادات Sign-in method</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-black shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>{submitting ? 'جاري التحقق والدخول...' : 'تسجيل الدخول'}</span>
              </button>

              <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                يتم حفظ وإدارة أسماء المستخدمين وكلمات المرور مباشرة بواسطة مدير التطبيق من لوحة الحسابات والمدراء.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
