import React, { forwardRef } from 'react';
import { Camera, Plus, X } from 'lucide-react';
import type { FieldVisitReport } from '../types';
import {
  MATRIX_CELL_META,
  MATRIX_STATUS_ORDER,
  computeStorePhotoPlacement,
  formatFieldReportBadgeTitle,
  resolveStoreFieldReport,
} from '../utils/fieldVisitLogic';
import { formatNumber } from '../utils/formatters';

interface Props {
  report: FieldVisitReport;
  reports?: FieldVisitReport[];
  orientation?: 'portrait' | 'landscape';
  mode?: 'preview' | 'print' | 'capture';
  onUploadStorePhoto?: (storeId: string, files: FileList | null, slotIdx?: number) => void;
  onRemoveStorePhoto?: (storeId: string, photoId: string) => void;
}

function renderTextWithNoWrapDates(text: string): React.ReactNode {
  const parts = String(text || '').split(/(\d{4}-\d{2}-\d{2})/g);
  if (parts.length <= 1) return text;
  return parts.map((part, idx) =>
    /^\d{4}-\d{2}-\d{2}$/.test(part) ? (
      <span key={idx} dir="ltr" className="inline-block whitespace-nowrap tabular-nums">
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const PrintableFieldVisitReport = forwardRef<HTMLDivElement, Props>(
  (
    {
      report,
      reports,
      orientation = 'portrait',
      mode = 'preview',
      onUploadStorePhoto,
      onRemoveStorePhoto,
    },
    ref
  ) => {
    const outerClass =
      mode === 'print'
        ? 'hidden print-only bg-white text-slate-900 p-0 text-right font-sans text-[9.5px] leading-tight'
        : mode === 'capture'
        ? `bg-white text-slate-900 text-right font-sans text-[10px] leading-snug space-y-4 ${
            orientation === 'landscape' ? 'w-[1180px]' : 'w-[940px]'
          }`
        : `w-full min-w-0 text-slate-900 text-right font-sans text-[10px] leading-snug mx-auto space-y-3 sm:space-y-4 ${
            orientation === 'landscape'
              ? 'lg:min-w-[880px] max-w-[1180px]'
              : 'md:min-w-[700px] max-w-[940px]'
          }`;

    const pageCardClass =
      mode === 'print'
        ? 'bg-white text-slate-900 p-0 text-right font-sans text-[9.5px] leading-tight'
        : mode === 'capture'
        ? 'bg-white text-slate-900 px-2 pt-1.5 pb-3 text-right font-sans text-[10px] leading-snug'
        : 'bg-white text-slate-900 border border-slate-300 shadow-sm rounded-xl p-2.5 sm:p-3.5 overflow-hidden';

    const isMultiTourMode = Boolean(reports && reports.length > 0);
    const sourceReports = isMultiTourMode ? reports! : [report];
    const flattenedEntries = sourceReports.flatMap((rep, repIdx) =>
      (rep.stores || []).map((store) => ({
        report: rep,
        tourLabel: isMultiTourMode
          ? formatFieldReportBadgeTitle(repIdx + 1, rep.province, rep.date)
          : rep.title || formatFieldReportBadgeTitle(1, rep.province, rep.date),
        store,
      }))
    );

    return (
      <div
        ref={ref}
        dir="rtl"
        className={outerClass}
        data-testid={`printable-field-report-${mode}`}
      >
        {mode === 'print' && (
          <style>{`@media print { @page { size: A4 ${orientation}; margin: 5mm; } }`}</style>
        )}

        {flattenedEntries.length === 0 ? (
          <div
            data-store-report-page="true"
            className={pageCardClass}
          >
            <div className="border-b-2 border-slate-950 pb-2 mb-2.5">
              <div className="h-1.5 w-full bg-indigo-800 rounded-full mb-2" />
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/assets/aistudio/SDA_d8507cf2.JPG"
                    alt="شعار SDA"
                    className="w-11 h-11 rounded-lg object-cover border border-slate-400 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[10.5px] sm:text-[11px] font-extrabold text-indigo-900 leading-snug">
                      تقارير المتابعة والزيارات الميدانية في منطقة (SDA)
                    </div>
                    <div className="text-xs sm:text-[13px] font-black text-slate-900 leading-snug">
                      تقرير زيارة مدير المبيعات الميداني
                    </div>
                    <h1 className="text-base sm:text-lg font-black text-slate-950 leading-snug">
                      {isMultiTourMode ? 'التقرير الكلي للمدير (جميع الجولات)' : renderTextWithNoWrapDates(report.title || 'تقرير الجولة الميدانية')}
                    </h1>
                  </div>
                </div>
                <div
                  data-pdf-meta-card="true"
                  className="text-[11px] sm:text-xs bg-slate-100 border border-slate-400 rounded-xl px-3.5 py-2.5 space-y-1.5 shrink-0 min-w-[210px] tabular-nums leading-normal"
                >
                  <div className="flex items-center justify-between gap-3 whitespace-nowrap">
                    <span className="text-slate-700 font-bold">التاريخ:</span>
                    <strong dir="ltr" className="text-slate-950 font-black whitespace-nowrap">
                      {report.date}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-3 whitespace-nowrap">
                    <span className="text-slate-700 font-bold">مُعدّ التقرير:</span>
                    <strong className="text-indigo-950 font-black text-xs sm:text-[13px] whitespace-nowrap">
                      {report.authorName}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
            <div className="py-6 text-center text-xs font-semibold text-slate-700 border border-dashed border-slate-400 rounded-xl">
              لم تتم إضافة محلات لهذا التقرير بعد. أضف محلاً لعرض تقريره المنفصل في ورقة مستقلة.
            </div>
          </div>
        ) : (
          flattenedEntries.map((entry, globalIdx) => {
            const entryReport = entry.report;
            const store = entry.store;
            const resolved = resolveStoreFieldReport(entryReport, store);
            const hasMorePages = globalIdx < flattenedEntries.length - 1;
            const interactivePhotoSlots = mode === 'preview' && Boolean(onUploadStorePhoto);
            const photoPlacement = computeStorePhotoPlacement({
              availableCount: resolved.availableItems.length,
              unavailableCount: resolved.unavailableItems.length,
              interactiveSlots: interactivePhotoSlots,
              uploadedCount: resolved.photos.length,
              shelfStatusCount: resolved.shelfStatuses.length,
            });

            const bottomGridClass = (() => {
              const cols = photoPlacement.bottomColumns;
              if (cols === 1) return 'grid-cols-1';
              if (cols === 2) return mode === 'preview' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2';
              if (cols === 3) return mode === 'preview' ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-3';
              if (cols === 4) return mode === 'preview' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-4';
              return mode === 'preview' ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-5';
            })();

            const renderPhotoSlot = (slotIdx: number, placement: 'under' | 'bottom') => {
              const photo = resolved.photos[slotIdx];
              const isUnder = placement === 'under';
              const heightClass = isUnder
                ? mode === 'preview'
                  ? 'h-[170px] sm:h-[195px]'
                  : 'h-[190px]'
                : photoPlacement.isEnlargedLayout
                ? mode === 'preview'
                  ? 'h-[136px] sm:h-[156px]'
                  : 'h-[142px]'
                : mode === 'preview'
                ? 'h-[116px] sm:h-[128px]'
                : 'h-[116px]';

              if (photo) {
                return (
                  <div
                    key={photo.id}
                    className="relative border border-slate-300 rounded-lg overflow-hidden bg-white flex flex-col"
                  >
                    <div
                      data-pdf-keep-height="true"
                      className={`${
                        isUnder
                          ? mode === 'preview'
                            ? 'h-[164px] sm:h-[186px]'
                            : 'h-[182px]'
                          : heightClass
                      } bg-slate-100 overflow-hidden`}
                    >
                      <img
                        src={photo.dataUrl}
                        alt={photo.caption || `صورة ${slotIdx + 1} - ${store.storeName}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    {mode === 'preview' && onRemoveStorePhoto && (
                      <button
                        type="button"
                        onClick={() => onRemoveStorePhoto(store.id, photo.id)}
                        title="حذف الصورة"
                        className="absolute top-1 left-1 w-6 h-6 flex items-center justify-center rounded bg-slate-900/75 hover:bg-rose-600 text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {photo.caption.trim() && (
                      <div className="px-1.5 py-0.5 text-[8.5px] font-semibold text-slate-700 truncate border-t border-slate-200 bg-slate-50 shrink-0">
                        {photo.caption.trim()}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <label
                  key={`preview-slot-${placement}-${store.id}-${slotIdx}`}
                  data-pdf-keep-height="true"
                  className={`${heightClass} border border-dashed border-slate-300 hover:border-indigo-500 hover:bg-indigo-50/50 rounded-lg flex flex-col items-center justify-center gap-1.5 text-[10px] font-bold text-slate-500 hover:text-indigo-700 cursor-pointer transition-colors text-center px-2`}
                >
                  <Plus className={isUnder || photoPlacement.isEnlargedLayout ? 'w-5 h-5' : 'w-4 h-4'} />
                  <span>إضافة صورة {formatNumber(slotIdx + 1, 0)}</span>
                  {onUploadStorePhoto && (
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        onUploadStorePhoto(store.id, e.target.files, slotIdx);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  )}
                </label>
              );
            };

            return (
              <div
                key={`${entryReport.id}-${store.id}-${globalIdx}`}
                data-store-report-page="true"
                data-store-name={store.storeName}
                className={pageCardClass}
                style={
                  mode === 'print' && hasMorePages
                    ? { pageBreakAfter: 'always', breakAfter: 'page' }
                    : undefined
                }
              >
                {/* Official Letterhead */}
                <div className="border-b-2 border-slate-950 pb-2 mb-2.5 print-avoid-break">
                  <div className="h-1.5 w-full bg-indigo-800 rounded-full mb-2" />
                  <div
                    className={
                      mode === 'preview'
                        ? 'flex flex-col sm:flex-row sm:items-start justify-between gap-3'
                        : 'flex items-start justify-between gap-3'
                    }
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src="/assets/aistudio/SDA_d8507cf2.JPG"
                        alt="شعار SDA"
                        className="w-11 h-11 rounded-lg object-cover border border-slate-400 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-[10.5px] sm:text-[11px] font-extrabold text-indigo-900 leading-snug">
                          تقارير المتابعة والزيارات الميدانية في منطقة (SDA)
                        </div>
                        <div className="text-xs sm:text-[13px] font-black text-slate-900 leading-snug">
                          تقرير زيارة مدير المبيعات الميداني
                        </div>
                        <h1 className="text-base sm:text-lg font-black text-slate-950 leading-snug break-words">
                          {store.storeName}
                        </h1>
                        <div className="text-[10px] sm:text-[10.5px] text-slate-800 font-bold mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
                          <span>
                            الجولة:{' '}
                            <strong className="text-slate-950">
                              {renderTextWithNoWrapDates(entry.tourLabel)}
                            </strong>
                          </span>
                          <span>·</span>
                          <span className="whitespace-nowrap">
                            المحافظة: <strong className="text-slate-950">{entryReport.province}</strong>
                          </span>
                          {entryReport.routeName && (
                            <>
                              <span>·</span>
                              <span>
                                المسار: <strong className="text-slate-950">{entryReport.routeName}</strong>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div
                      data-pdf-meta-card="true"
                      className={
                        mode === 'preview'
                          ? 'text-[11px] sm:text-xs bg-slate-100 border border-slate-400 rounded-xl px-3.5 py-2.5 flex flex-wrap sm:flex-col items-stretch justify-between gap-x-4 gap-y-1.5 shrink-0 sm:min-w-[215px] tabular-nums leading-normal'
                          : 'text-[11px] bg-slate-100 border border-slate-400 rounded-xl px-3.5 py-2.5 space-y-1.5 shrink-0 min-w-[215px] tabular-nums leading-normal'
                      }
                    >
                      <div className="flex items-center justify-between gap-3 whitespace-nowrap">
                        <span className="text-slate-700 font-bold">تاريخ الزيارة:</span>
                        <strong dir="ltr" className="text-slate-950 font-black whitespace-nowrap">
                          {resolved.visitDate}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between gap-3 whitespace-nowrap">
                        <span className="text-slate-700 font-bold">مُعدّ التقرير:</span>
                        <strong className="text-indigo-950 font-black text-xs sm:text-[13px] whitespace-nowrap">
                          {entryReport.authorName}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between gap-3 whitespace-nowrap">
                        <span className="text-slate-700 font-bold">تقرير المحل:</span>
                        <strong className="text-indigo-950 font-black whitespace-nowrap">
                          {formatNumber(globalIdx + 1, 0)} من {formatNumber(flattenedEntries.length, 0)}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 1: بيانات المحل وتاريخ الزيارة */}
                <div className="print-avoid-break mb-2 border border-slate-400 rounded-lg bg-white">
                  <div className="bg-slate-900 text-white px-2.5 py-1 text-[10px] font-black flex items-center justify-between gap-2 rounded-t-[7px]">
                    <span>أولاً: بيانات المحل وتاريخ الزيارة</span>
                    <span className="text-[9px] font-bold text-indigo-100 tabular-nums whitespace-nowrap">
                      تاريخ الزيارة:{' '}
                      <span dir="ltr" className="inline-block whitespace-nowrap">
                        {resolved.visitDate}
                      </span>
                    </span>
                  </div>
                  {mode === 'preview' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-[1.6fr_0.9fr_1.1fr] text-[9.5px] leading-snug">
                      <div className="px-2.5 py-1.5 border-b sm:border-b-0 sm:border-l border-slate-300 flex items-center justify-between gap-2">
                        <span className="text-slate-700 font-bold whitespace-nowrap shrink-0">اسم المحل / الزبون:</span>
                        <strong className="text-slate-950 font-black whitespace-nowrap">{store.storeName}</strong>
                      </div>
                      <div className="px-2.5 py-1.5 border-b sm:border-b-0 sm:border-l border-slate-300 flex items-center justify-between gap-2">
                        <span className="text-slate-700 font-bold whitespace-nowrap shrink-0">نوع المحل:</span>
                        <span className="px-2 py-0.5 rounded bg-indigo-100 border border-indigo-400 text-indigo-950 font-black whitespace-nowrap shrink-0">
                          {resolved.storeType}
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                        <span className="text-slate-700 font-bold whitespace-nowrap shrink-0">تاريخ الزيارة:</span>
                        <strong dir="ltr" className="text-slate-950 font-black tabular-nums whitespace-nowrap shrink-0">
                          {resolved.visitDate}
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <table className="w-full text-[9.5px] border-collapse leading-snug">
                      <tbody>
                        <tr>
                          <td className="px-2.5 py-1.5 border-l border-slate-300 w-[46%]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-700 font-bold whitespace-nowrap shrink-0">اسم المحل / الزبون:</span>
                              <strong className="text-slate-950 font-black whitespace-nowrap">{store.storeName}</strong>
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 border-l border-slate-300 w-[24%]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-700 font-bold whitespace-nowrap shrink-0">نوع المحل:</span>
                              <span className="px-2 py-0.5 rounded bg-indigo-100 border border-indigo-400 text-indigo-950 font-black whitespace-nowrap shrink-0">
                                {resolved.storeType}
                              </span>
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 w-[30%]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-700 font-bold whitespace-nowrap shrink-0">تاريخ الزيارة:</span>
                              <strong dir="ltr" className="text-slate-950 font-black tabular-nums whitespace-nowrap shrink-0">
                                {resolved.visitDate}
                              </strong>
                            </div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Section 2: 3 Narrative Cards per Store */}
                <div className="mb-2">
                  <div className="text-[10px] font-black text-slate-950 mb-1">
                    ثانياً: ملخص النشاطات والتهديدات والتوصيات الخاصة بالمحل
                  </div>
                  <div data-pdf-auto-size="true" className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-stretch">
                    <div className="border border-emerald-400 rounded-lg print-avoid-break bg-emerald-50/40">
                      <div className="bg-emerald-900 text-white px-2.5 py-1.5 text-[9.5px] font-black rounded-t-[7px] whitespace-nowrap">
                        1. ملخص النشاطات وأبرز الإنجازات
                      </div>
                      <div className="p-2.5">
                        {resolved.activities.length > 0 ? (
                          <ol className="space-y-1.5 text-[9.5px] leading-relaxed text-slate-950 font-medium">
                            {resolved.activities.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-1.5 leading-relaxed">
                                <span className="font-black text-emerald-900 tabular-nums shrink-0 whitespace-nowrap">
                                  {formatNumber(idx + 1, 0)}.
                                </span>
                                <span className="leading-relaxed">{item}</span>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-[9.5px] font-semibold text-slate-700">لا توجد نقاط مسجلة لهذا المحل</p>
                        )}
                      </div>
                    </div>

                    <div className="border border-amber-400 rounded-lg print-avoid-break bg-amber-50/40">
                      <div className="bg-amber-900 text-white px-2.5 py-1.5 text-[9.5px] font-black rounded-t-[7px] whitespace-nowrap">
                        2. التهديدات والمنافسة في السوق
                      </div>
                      <div className="p-2.5">
                        {resolved.threats.length > 0 ? (
                          <ol className="space-y-1.5 text-[9.5px] leading-relaxed text-slate-950 font-medium">
                            {resolved.threats.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-1.5 leading-relaxed">
                                <span className="font-black text-amber-900 tabular-nums shrink-0 whitespace-nowrap">
                                  {formatNumber(idx + 1, 0)}.
                                </span>
                                <span className="leading-relaxed">{item}</span>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-[9.5px] font-semibold text-slate-700">لا توجد تهديدات مسجلة لهذا المحل</p>
                        )}
                      </div>
                    </div>

                    <div className="border border-indigo-400 rounded-lg print-avoid-break bg-indigo-50/40">
                      <div className="bg-indigo-900 text-white px-2.5 py-1.5 text-[9.5px] font-black rounded-t-[7px] whitespace-nowrap">
                        3. التوصيات والمقترحات التنفيذية
                      </div>
                      <div className="p-2.5">
                        {resolved.recommendations.length > 0 ? (
                          <ol className="space-y-1.5 text-[9.5px] leading-relaxed text-slate-950 font-medium">
                            {resolved.recommendations.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-1.5 leading-relaxed">
                                <span className="font-black text-indigo-900 tabular-nums shrink-0 whitespace-nowrap">
                                  {formatNumber(idx + 1, 0)}.
                                </span>
                                <span className="leading-relaxed">{item}</span>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-[9.5px] font-semibold text-slate-700">لا توجد توصيات مسجلة لهذا المحل</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sections 3 & 4 Side-by-Side Boxes in PDF: الأصناف المتوفرة ومجاورها المنتجات غير المتوفرة */}
                <div
                  data-testid="pdf-available-unavailable-grid"
                  data-pdf-auto-size="true"
                  className={`mb-2 grid gap-2.5 items-start ${
                    mode === 'preview' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2'
                  }`}
                >
                  {/* Box 1: الأصناف المتوفرة عند الزبون (بدون القطع / وزن القطعة / إجمالي الوزن) */}
                  <div
                    data-testid="pdf-available-box"
                    data-pdf-auto-size="true"
                    className="border border-slate-400 rounded-lg bg-white"
                  >
                    <div className="bg-slate-900 text-white px-2.5 py-1.5 text-[9.5px] font-black flex items-center justify-between gap-2 rounded-t-[7px]">
                      <span className="leading-snug">ثالثاً: الأصناف المتوفرة عند الزبون ({store.storeName})</span>
                      <span className="text-[8.5px] font-bold bg-slate-800 border border-slate-700 px-2 py-0.5 rounded tabular-nums shrink-0 whitespace-nowrap">
                        {formatNumber(resolved.availableItems.length, 0)} صنف
                      </span>
                    </div>
                    <div>
                      <table className="w-full text-right text-[8.5px] sm:text-[9px] leading-tight border-collapse">
                        <thead className="bg-slate-100 text-slate-900 border-b border-slate-300">
                          <tr>
                            <th className="py-1 px-1 sm:px-1.5 border-l border-slate-300 text-center w-6 font-black">ت</th>
                            <th className="py-1 px-1 sm:px-1.5 border-l border-slate-300 font-black">صنف المنتج</th>
                            <th className="py-1 px-1 sm:px-1.5 font-black">اسم المنتج</th>
                          </tr>
                        </thead>
                        <tbody className="tabular-nums divide-y divide-slate-200">
                          {resolved.availableItems.length > 0 ? (
                            resolved.availableItems.map((item, idx) => (
                              <tr key={`${item.productId}-${idx}`} className="even:bg-slate-50/80 print-avoid-break">
                                <td className="py-1 px-1 sm:px-1.5 border-l border-slate-200 text-center font-bold text-slate-700">
                                  {formatNumber(idx + 1, 0)}
                                </td>
                                <td className="py-1 px-1 sm:px-1.5 border-l border-slate-200 text-slate-800 font-bold">
                                  {item.category}
                                </td>
                                <td className="py-1 px-1 sm:px-1.5 font-black text-slate-950">
                                  {item.productName}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td
                                colSpan={3}
                                className="py-2.5 px-2 text-center font-semibold text-slate-600"
                              >
                                لم تُسجّل أصناف متوفرة لهذا المحل
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Left Column: رابعاً + خامساً + up to 2 enlarged photos underneath when space allows */}
                  <div data-pdf-auto-size="true" className="flex flex-col gap-2">
                    <div
                      data-testid="pdf-unavailable-box"
                      data-pdf-auto-size="true"
                      className="border border-rose-400 rounded-lg bg-white shrink-0 print-avoid-break"
                    >
                      <div className="bg-rose-900 text-white px-2.5 py-1.5 text-[9.5px] font-black flex items-center justify-between gap-2 rounded-t-[7px]">
                        <span>رابعاً: المنتجات غير المتوفرة في المحل</span>
                        <span className="text-[8.5px] font-bold bg-rose-950 border border-rose-800 px-2 py-0.5 rounded tabular-nums shrink-0 whitespace-nowrap">
                          {formatNumber(resolved.unavailableItems.length, 0)} منتج
                        </span>
                      </div>
                      <div>
                        <table className="w-full text-right text-[8.5px] sm:text-[9px] leading-tight border-collapse">
                          <thead className="bg-rose-50 text-rose-950 border-b border-rose-300">
                            <tr>
                              <th className="py-1 px-1 sm:px-1.5 border-l border-rose-200 text-center w-6 font-black">ت</th>
                              <th className="py-1 px-1 sm:px-1.5 border-l border-rose-200 font-black">اسم المنتج</th>
                              <th className="py-1 px-1 sm:px-1.5 font-black">سبب عدم التوفر</th>
                            </tr>
                          </thead>
                          <tbody className="tabular-nums divide-y divide-rose-200">
                            {resolved.unavailableItems.length > 0 ? (
                              resolved.unavailableItems.map((u, idx) => (
                                <tr key={`${u.productId}-${idx}`} className="even:bg-rose-50/60 print-avoid-break">
                                  <td className="py-1 px-1 sm:px-1.5 border-l border-rose-200 text-center font-bold text-slate-700">
                                    {formatNumber(idx + 1, 0)}
                                  </td>
                                  <td className="py-1 px-1 sm:px-1.5 border-l border-rose-200 font-black text-slate-950">
                                    {u.productName || 'صنف غير متوفر'}
                                  </td>
                                  <td className="py-1 px-1 sm:px-1.5 text-rose-950 font-bold">
                                    {u.reason}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td
                                  colSpan={3}
                                  className="py-2.5 px-2 text-center font-semibold text-slate-600"
                                >
                                  لا توجد منتجات غير متوفرة مسجلة لهذا المحل
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Section 5: حالة الأصناف على الرف في المحل (في المربع الأحمر تحت رابعاً) */}
                    {resolved.shelfStatuses.length > 0 && (
                      <div
                        data-testid="pdf-shelf-status-box"
                        data-pdf-auto-size="true"
                        className="border border-slate-400 rounded-lg bg-white shrink-0 print-avoid-break"
                      >
                        <div className="bg-slate-900 text-white px-2.5 py-1.5 flex flex-col gap-1.5 rounded-t-[7px]">
                          <span className="text-[9.5px] font-black">
                            خامساً: حالة الأصناف على الرف في المحل
                          </span>
                          <div className="flex flex-wrap items-center gap-1 text-[8px]">
                            {MATRIX_STATUS_ORDER.map((status) => {
                              const meta = MATRIX_CELL_META[status];
                              return (
                                <span
                                  key={status}
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border font-bold whitespace-nowrap shrink-0 leading-tight ${meta.printClass}`}
                                >
                                  <span>{meta.symbol}</span>
                                  <span>{meta.shortLabel}</span>
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        <div className="p-1.5 grid grid-cols-2 gap-1 text-[8.5px]">
                          {resolved.shelfStatuses.map((cell) => {
                            const meta = MATRIX_CELL_META[cell.status];
                            return (
                              <div
                                key={cell.rowId}
                                className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border border-slate-200 bg-slate-50/80"
                              >
                                <span className="font-bold text-slate-900 truncate">
                                  {cell.productName}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[8px] font-black whitespace-nowrap shrink-0 ${meta.printClass}`}
                                >
                                  <span>{meta.symbol}</span>
                                  <span>{meta.shortLabel}</span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {photoPlacement.underUnavailableIndices.length > 0 && (
                      <div
                        data-testid="pdf-photos-under-unavailable"
                        className="flex flex-col gap-2 print-avoid-break"
                      >
                        {photoPlacement.underUnavailableIndices.map((slotIdx) =>
                          renderPhotoSlot(slotIdx, 'under')
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Section 6: صور الزيارة للمحل الحالي (المتبقية مكبّرة تحت التقرير) */}
                {photoPlacement.bottomIndices.length > 0 && (
                  <div className="mb-2 print-avoid-break" data-testid="pdf-photos-bottom-section">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="text-[10px] font-black text-slate-900 flex items-center gap-1">
                        <Camera className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                        <span>صور الزيارة للمحل الحالي ({store.storeName})</span>
                      </div>
                      <span className="text-[9px] font-bold text-indigo-800 tabular-nums">
                        {formatNumber(resolved.photos.length, 0)} / 5 صور
                      </span>
                    </div>

                    <div className={`grid gap-2 ${bottomGridClass}`}>
                      {photoPlacement.bottomIndices.map((slotIdx) =>
                        renderPhotoSlot(slotIdx, 'bottom')
                      )}
                    </div>
                  </div>
                )}

                {/* Footer note (without المدير العام: ياسر عامر) */}
                <div className="mt-3 pt-2 pb-1.5 border-t border-slate-400 flex items-center justify-between gap-3 text-[11px] font-extrabold text-slate-900 print-avoid-break">
                  <span className="whitespace-nowrap">صادر عن منطقة SDA لإدارة الزيارات والجرد الميداني</span>
                  <span className="whitespace-nowrap">تصميم وبرمجة ياسر عامر</span>
                </div>
              </div>
            );
          })
        )}

      </div>
    );
  }
);
PrintableFieldVisitReport.displayName = 'PrintableFieldVisitReport';
