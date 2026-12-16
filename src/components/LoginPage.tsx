import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import firestoreRulesText from '../../firestore.rules?raw';
import {
  FIREBASE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  FIREBASE_PROVIDERS_URL,
  FIRESTORE_CONSOLE_URL,
} from '../firebase';
import { useApp } from '../context/AppContext';
import { INITIAL_USERS } from '../data/mockData';
import { buildPublicAssetUrl } from '../utils/performanceUtils';

export const LoginPage: React.FC = () => {
  const {
    isAuthInitialized,
    isFirestoreMissing,
    isFirestoreRulesMissing,
    authNotice,
    clearAuthNotice,
    refreshAuthStatus,
    login,
    bootstrapAuth,
    theme,
    toggleTheme,
  } = useApp();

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
  const [copiedRules, setCopiedRules] = useState(false);
  const [showRulesBox, setShowRulesBox] = useState(false);

  const handleCopyRules = async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(firestoreRulesText);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = firestoreRulesText;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedRules(true);
      setTimeout(() => setCopiedRules(false), 2500);
    } else {
      setShowRulesBox((prev) => !prev);
    }
  };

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
      className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center py-2 sm:py-8 px-2.5 sm:px-6 lg:px-8 transition-colors"
    >
      <div className="max-w-4xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-6 items-stretch">
        {/* Identity Panel */}
        <div className="lg:col-span-5 bg-indigo-700 dark:bg-indigo-900 text-white rounded-2xl p-4 sm:p-7 flex flex-col justify-between shadow-lg">
          <div className="space-y-2 sm:space-y-4">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={buildPublicAssetUrl('/assets/aistudio/SDA_d8507cf2.JPG')}
                  alt="شعار SDA"
                  decoding="async"
                  className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl object-cover border border-white/30 shadow-sm shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-base font-black tracking-tight truncate">
                    منطقة زيارات وجرد SDA
                  </div>
                  <div className="text-[10px] sm:text-xs text-indigo-100 truncate">تكريت · الأنبار · ديالى</div>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
                title={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
                className="min-w-[38px] min-h-[38px] rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            <div className="space-y-1">
              <h1 className="text-base sm:text-xl font-black leading-snug">
                نظام متابعة المبيعات الميدانية
              </h1>
              <p className="text-[11px] sm:text-xs text-indigo-100/90 leading-relaxed">
                بوابة دخول آمنة لإدارة التقارير والجرد الميداني لمدراء المبيعات في المحافظات الثلاث مع مزامنة سحابية فورية.
              </p>
            </div>
          </div>

          <div className="hidden lg:block mt-6 pt-5 border-t border-white/15 space-y-2">
            <div className="text-[11px] font-bold text-indigo-100 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>منطقة المتابعة والجرد الميداني الآمنة</span>
            </div>
            <p className="text-[11px] text-indigo-100/90 leading-relaxed">
              يرجى إدخال بيانات الدخول المعتمدة للمتابعة.
            </p>
          </div>
        </div>

        {/* Auth Panel */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-8 flex flex-col justify-center">
          {(isFirestoreMissing || isFirestoreRulesMissing) && (
            <div className="mb-4 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100 space-y-2">
              <div className="font-black flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>
                  {isFirestoreRulesMissing
                    ? `مطلوب نشر قواعد الحماية (Firestore Rules) في مشروع (${FIREBASE_PROJECT_ID})`
                    : `قاعدة بيانات Firestore غير مهيأة بعد في مشروع (${FIREBASE_PROJECT_ID})`}
                </span>
              </div>
              <p className="leading-relaxed">
                {isFirestoreRulesMissing
                  ? <>قاعدة البيانات <strong dir="ltr">{FIREBASE_DATABASE_ID}</strong> متصلة لكن قواعد الحماية ترفض الوصول حالياً. افتح تبويب Rules في Firestore، الصق قواعد الحماية واضغط Publish، وتأكد أيضاً من تفعيل Email/Password.</>
                  : <>افتح لوحة Firestore في مشروعك لقاعدة البيانات <strong dir="ltr">{FIREBASE_DATABASE_ID}</strong> وانشر قواعد الحماية، ثم فعّل دخول <strong dir="ltr">Email/Password</strong>.</>}
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handleCopyRules()}
                  className="inline-flex items-center gap-1.5 font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-lg cursor-pointer transition-colors"
                >
                  {copiedRules ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>تم نسخ قواعد الحماية</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ قواعد الحماية (Rules)</span>
                    </>
                  )}
                </button>
                <a
                  href={FIRESTORE_CONSOLE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 underline"
                >
                  <span>فتح Firestore في Firebase</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={FIREBASE_PROVIDERS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 underline"
                >
                  <span>تفعيل Email/Password</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => void refreshAuthStatus()}
                  className="font-bold text-amber-900 dark:text-amber-100 bg-amber-100 dark:bg-amber-900/60 hover:bg-amber-200 dark:hover:bg-amber-900 px-2.5 py-1.5 rounded-lg cursor-pointer"
                >
                  إعادة فحص الاتصال
                </button>
              </div>
              {showRulesBox && (
                <textarea
                  readOnly
                  dir="ltr"
                  value={firestoreRulesText}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full h-36 p-2.5 text-[11px] font-mono bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-hidden"
                />
              )}
            </div>
          )}

          {!isAuthInitialized ? (
            <form onSubmit={handleBootstrapSubmit} className="space-y-3">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-400 mb-0.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>التهيئة الأولى للنظام</span>
                </div>
                <h2 className="text-base sm:text-xl font-black text-slate-900 dark:text-slate-100">
                  تعيين كلمات المرور الأولية لحسابات SDA
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  أدخل كلمة مرور (6 أحرف فأكثر) لكل حساب أدناه لحفظها سحابياً وبدء العمل فوراً.
                </p>
              </div>

              <div className="space-y-2">
                {INITIAL_USERS.map((u) => {
                  const isVisible = Boolean(showBootstrapPasswords[u.id]);
                  return (
                    <div
                      key={u.id}
                      className="p-2 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 dark:text-slate-100">{u.name}</div>
                        <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                          <span>{roleBadgeLabel(u.role, u.province)}</span>
                          <span>·</span>
                          <span dir="ltr" className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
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
                          className="w-full min-h-[38px] sm:min-h-[40px] px-3 pl-9 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:text-right placeholder:[direction:rtl] focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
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
                          className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 p-1 cursor-pointer"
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
                  className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {needsProviderEnable && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100 space-y-1.5">
                  <div className="font-black">خطوة مطلوبة في لوحة Firebase:</div>
                  <p className="leading-relaxed">
                    فعّل خيار <strong dir="ltr">Email/Password</strong> في إعدادات Sign-in method ثم أعد المحاولة.
                  </p>
                  <a
                    href={FIREBASE_PROVIDERS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 underline"
                  >
                    <span>فتح إعدادات Firebase</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] sm:min-h-[48px] py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs sm:text-sm font-black shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {submitting ? 'جاري الحفظ...' : 'اعتماد كلمات المرور والدخول'}
                </span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-5">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-400 mb-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>تسجيل الدخول المعتمد</span>
                </div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100">
                  تسجيل الدخول إلى منطقة SDA
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  أدخل اسم المستخدم وكلمة المرور المحفوظة لك من قبل مدير التطبيق للوصول إلى لوحة المتابعة وتقارير فرعك.
                </p>
              </div>

              {authNotice && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-900 dark:text-amber-200 flex items-start justify-between gap-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                    <span>{authNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={clearAuthNotice}
                    className="text-[11px] text-amber-700 dark:text-amber-300 hover:text-amber-950 dark:hover:text-amber-100 underline shrink-0 cursor-pointer min-h-[32px] px-1"
                  >
                    إغلاق
                  </button>
                </div>
              )}

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    اسم المستخدم أو البريد الإلكتروني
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
                      className="w-full min-h-[46px] px-3.5 pr-10 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                    <UserCheck className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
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
                      className="w-full min-h-[46px] px-3.5 pr-10 pl-10 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                    <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 p-1.5 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {needsProviderEnable && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100 space-y-2">
                  <div className="font-black">تفعيل الدخول بكلمة المرور في Firebase:</div>
                  <p className="leading-relaxed">
                    فعّل خيار <strong dir="ltr">Email/Password</strong> في إعدادات Sign-in method داخل لوحة Firebase ثم أعد المحاولة.
                  </p>
                  <a
                    href={FIREBASE_PROVIDERS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 underline"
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

              <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center leading-relaxed">
                يتم حفظ وإدارة أسماء المستخدمين وكلمات المرور مباشرة بواسطة مدير التطبيق من لوحة الحسابات والمدراء.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
