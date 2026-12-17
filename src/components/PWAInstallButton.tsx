import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { buildPublicAssetUrl } from '../utils/performanceUtils';

export const PWAInstallButton: React.FC = React.memo(() => {
  const { isInstalled, isIOS, actionMode, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [isPrompting, setIsPrompting] = useState(false);

  // Hide install UI when already launched as an installed standalone mobile app
  if (isInstalled || actionMode === 'hidden') {
    return null;
  }

  const handleInstallClick = async () => {
    if (actionMode === 'native_prompt') {
      setIsPrompting(true);
      try {
        const accepted = await install();
        if (!accepted) {
          setShowGuideModal(true);
        }
      } finally {
        setIsPrompting(false);
      }
      return;
    }

    setShowGuideModal(true);
  };

  return (
    <>
      <section
        aria-label="تثبيت تطبيق الموبايل"
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
      >
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={buildPublicAssetUrl('/pwa-192x192.png')}
            alt="أيقونة تطبيق متابعة SDA"
            loading="lazy"
            decoding="async"
            className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-800 dark:text-indigo-400">
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>تطبيق الموبايل</span>
            </div>
            <h2 className="text-sm sm:text-base font-black text-slate-950 dark:text-slate-100">
              تنصيب الموقع كتطبيق على موبايل المدير
            </h2>
            <p className="text-[11.5px] font-semibold text-slate-600 dark:text-slate-400 leading-snug">
              أضف التطبيق إلى الشاشة الرئيسية للهاتف للدخول السريع بواجهة تطبيق كاملة دون شريط المتصفح.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleInstallClick()}
          disabled={isPrompting}
          data-testid="dashboard-pwa-install-btn"
          className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs sm:text-sm font-black shadow-xs transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>
            {isPrompting ? 'جاري فتح نافذة التثبيت...' : 'تنصيب التطبيق على الموبايل'}
          </span>
        </button>
      </section>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-5 text-right space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <img
                  src={buildPublicAssetUrl('/pwa-192x192.png')}
                  alt="شعار متابعة SDA"
                  loading="lazy"
                  decoding="async"
                  className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="font-black text-base text-slate-950 dark:text-white"
                  >
                    تنصيب تطبيق متابعة SDA على الموبايل
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isIOS
                      ? 'خطوات التثبيت على هواتف iPhone و iPad (Safari)'
                      : 'خطوات التثبيت على هواتف Android أو المتصفح'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="إغلاق نافذة تعليمات التثبيت"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                <li className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="w-6 h-6 rounded-lg bg-indigo-700 text-white font-black text-xs flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="space-y-0.5">
                    <div className="font-black flex items-center gap-1.5">
                      <span>اضغط على زر المشاركة</span>
                      <Share className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      موجود في شريط متصفح Safari أسفل أو أعلى الشاشة.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="w-6 h-6 rounded-lg bg-indigo-700 text-white font-black text-xs flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="space-y-0.5">
                    <div className="font-black">اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen)</div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      ثم اضغط «إضافة» (Add) ليظهر التطبيق بأيقونة SDA على شاشة موبايلك.
                    </p>
                  </div>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                <li className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="w-6 h-6 rounded-lg bg-indigo-700 text-white font-black text-xs flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="space-y-0.5">
                    <div className="font-black flex items-center gap-1.5">
                      <span>افتح قائمة المتصفح</span>
                      <MoreVertical className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      اضغط على النقاط الثلاث أعلى يسار أو يمين متصفح Chrome.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="w-6 h-6 rounded-lg bg-indigo-700 text-white font-black text-xs flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="space-y-0.5">
                    <div className="font-black flex items-center gap-1.5">
                      <span>اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»</span>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      أكّد التثبيت ليتم تنصيب التطبيق وتشغيله مباشرة من شاشة الهاتف.
                    </p>
                  </div>
                </li>
              </ol>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-slate-900 dark:bg-indigo-700 hover:bg-slate-800 dark:hover:bg-indigo-800 text-white text-xs font-black cursor-pointer"
              >
                فهمت، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
});
PWAInstallButton.displayName = 'PWAInstallButton';
