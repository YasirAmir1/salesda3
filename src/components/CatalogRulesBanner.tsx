import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, ExternalLink, X } from 'lucide-react';
import firestoreRulesText from '../../firestore.rules?raw';
import { FIREBASE_PROJECT_ID, FIRESTORE_CONSOLE_URL } from '../firebase';

export const CatalogRulesBanner: React.FC<{ mode?: 'catalog' | 'users' }> = React.memo(({
  mode = 'catalog',
}) => {
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showRaw, setShowRaw] = useState(false);

  if (dismissed) return null;

  const isUsersMode = mode === 'users';

  const handleCopy = async () => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(firestoreRulesText);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = firestoreRulesText;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } else {
      setShowRaw((prev) => !prev);
    }
  };

  return (
    <div
      className="no-print mb-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-2xl p-3.5 sm:p-4 space-y-2.5 text-xs"
      dir="rtl"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <div className="font-black text-amber-950 dark:text-amber-100">
              {isUsersMode
                ? `مزامنة حفظ وإظهار الأرقام السرية سحابياً تتطلب تحديث قواعد الحماية في مشروع (${FIREBASE_PROJECT_ID})`
                : `مزامنة الأصناف المخصصة تتطلب تحديث قواعد الحماية في مشروع (${FIREBASE_PROJECT_ID})`}
            </div>
            <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200/90 leading-relaxed">
              {isUsersMode
                ? 'تم حفظ الحساب وكلمة المرور لتسجيل الدخول؛ ولمزامنة إظهار الرقم السري وحفظه سحابياً في قاعدة البيانات عبر جميع الأجهزة، انسخ قواعد الحماية المحدثة واضغط Publish في Firestore Rules.'
                : 'يعمل الكتالوج الأساسي بشكل طبيعي للجميع حالياً؛ لمزامنة إضافة أو تعديل الأصناف وتصنيف الزبائن سحابياً، انسخ القواعد المحدثة وانشرها في Firestore Rules.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-black flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'تم النسخ!' : 'نسخ قواعد الحماية (Rules)'}</span>
          </button>

          <a
            href={FIRESTORE_CONSOLE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-700 font-bold flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>فتح قواعد Firestore</span>
          </a>

          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="إغلاق تنبيه قواعد الكتالوج"
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showRaw && (
        <textarea
          readOnly
          value={firestoreRulesText}
          dir="ltr"
          rows={6}
          className="w-full p-2.5 text-[11px] font-mono bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-xl text-slate-900 dark:text-slate-100"
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
});
CatalogRulesBanner.displayName = 'CatalogRulesBanner';
