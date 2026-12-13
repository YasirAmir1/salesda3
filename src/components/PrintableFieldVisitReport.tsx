import React, { forwardRef } from 'react';
import { Camera, Plus, X } from 'lucide-react';
import type { FieldVisitReport } from '../types';
import {
  MATRIX_CELL_META,
  MATRIX_STATUS_ORDER,
  resolveStoreFieldReport,
} from '../utils/fieldVisitLogic';
import { formatNumber } from '../utils/formatters';

interface Props {
  report: FieldVisitReport;
  orientation?: 'portrait' | 'landscape';
  mode?: 'preview' | 'print' | 'capture';
  onUploadStorePhoto?: (storeId: string, files: FileList | null, slotIdx?: number) => void;
  onRemoveStorePhoto?: (storeId: string, photoId: string) => void;
}

export const PrintableFieldVisitReport = forwardRef<HTMLDivElement, Props>(
  (
    {
      report,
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
        ? `bg-white text-slate-900 text-right font-sans text-[9.5px] leading-tight space-y-4 ${
            orientation === 'landscape' ? 'w-[960px]' : 'w-[720px]'
          }`
        : `w-full min-w-0 text-slate-900 text-right font-sans text-[10px] leading-snug mx-auto space-y-3 sm:space-y-4 ${
            orientation === 'landscape'
              ? 'lg:min-w-[780px] max-w-[900px]'
              : 'md:min-w-[540px] max-w-[660px]'
          }`;

    const pageCardClass =
      mode === 'print'
        ? 'bg-white text-slate-900 p-0 text-right font-sans text-[9.5px] leading-tight'
        : mode === 'capture'
        ? 'bg-white text-slate-900 p-3 text-right font-sans text-[9.5px] leading-tight'
        : 'bg-white text-slate-900 border border-slate-300 shadow-sm rounded-xl p-2.5 sm:p-3.5 overflow-hidden';

    const stores = report.stores || [];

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

        {stores.length === 0 ? (
          <div
            data-store-report-page="true"
            className={pageCardClass}
          >
            <div className="border-b-2 border-slate-950 pb-1.5 mb-2">
              <div className="h-1 w-full bg-indigo-800 rounded-full mb-1.5" />
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <img
                    src="/assets/aistudio/SDA_d8507cf2.JPG"
                    alt="شعار SDA"
                    className="w-8 h-8 rounded-lg object-cover border border-slate-400 shrink-0"
                  />
                  <div>
                    <div className="text-[9.5px] font-extrabold text-indigo-900 leading-tight">
                      تقارير المتابعة والزيارات الميدانية في منطقة (SDA)
                    </div>
                    <div className="text-[10.5px] font-black text-slate-900 leading-tight">
                      تقرير زيارة مدير المبيعات الميداني
                    </div>
                    <h1 className="text-sm sm:text-base font-black text-slate-950 leading-tight">
                      {report.title || 'تقرير الجولة الميدانية'}
                    </h1>
                  </div>
                </div>
                <div className="text-left text-[9.5px] bg-slate-100 border border-slate-400 rounded-lg px-2.5 py-1 space-y-0 shrink-0 tabular-nums">
                  <div>
                    <span className="text-slate-700 font-semibold">التاريخ: </span>
                    <strong className="text-slate-950 font-black">{report.date}</strong>
                  </div>
                  <div>
                    <span className="text-slate-700 font-semibold">مُعدّ التقرير: </span>
                    <strong className="text-slate-950 font-black">{report.authorName}</strong>
                  </div>
                </div>
              </div>
            </div>
            <div className="py-6 text-center text-xs font-semibold text-slate-700 border border-dashed border-slate-400 rounded-xl">
              لم تتم إضافة محلات لهذا التقرير بعد. أضف محلاً لعرض تقريره المنفصل في ورقة مستقلة.
            </div>
          </div>
        ) : (
          stores.map((store, storeIdx) => {
            const resolved = resolveStoreFieldReport(report, store);
            const hasMorePages = storeIdx < stores.length - 1;
            const statusBadges = [
              store.hasOrderOrInvoice ? 'تم تحصيل طلب / فاتورة' : null,
              store.isReactivated ? 'زبون معاد تفعيله' : null,
              store.hasReturnsOrCompetition ? 'ملاحظة / مرتجع / منافسة' : null,
            ].filter(Boolean) as string[];

            return (
              <div
                key={store.id}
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
                <div className="border-b-2 border-slate-950 pb-1.5 mb-2 print-avoid-break">
                  <div className="h-1 w-full bg-indigo-800 rounded-full mb-1.5" />
                  <div
                    className={
                      mode === 'preview'
                        ? 'flex flex-col sm:flex-row sm:items-start justify-between gap-2'
                        : 'flex items-start justify-between gap-2.5'
                    }
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src="/assets/aistudio/SDA_d8507cf2.JPG"
                        alt="شعار SDA"
                        className="w-8 h-8 rounded-lg object-cover border border-slate-400 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-[9.5px] font-extrabold text-indigo-900 leading-tight">
                          تقارير المتابعة والزيارات الميدانية في منطقة (SDA)
                        </div>
                        <div className="text-[10.5px] font-black text-slate-900 leading-tight">
                          تقرير زيارة مدير المبيعات الميداني
                        </div>
                        <h1 className="text-sm sm:text-base font-black text-slate-950 leading-tight break-words">
                          {store.storeName}
                        </h1>
                        <div className="text-[9.5px] text-slate-700 font-bold mt-0.5 flex flex-wrap items-center gap-x-1.5">
                          <span>
                            الجولة: <strong className="text-slate-950">{report.title || 'تقرير الجولة الميدانية'}</strong>
                          </span>
                          <span>·</span>
                          <span>
                            المحافظة: <strong className="text-slate-950">{report.province}</strong>
                          </span>
                          {report.routeName && (
                            <>
                              <span>·</span>
                              <span>
                                المسار: <strong className="text-slate-950">{report.routeName}</strong>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div
                      className={
                        mode === 'preview'
                          ? 'text-right sm:text-left text-[9.5px] bg-slate-100 border border-slate-400 rounded-lg px-2.5 py-1 flex flex-wrap sm:block items-center justify-between gap-x-3 gap-y-0.5 shrink-0 tabular-nums leading-snug'
                          : 'text-left text-[9.5px] bg-slate-100 border border-slate-400 rounded-lg px-2.5 py-1 space-y-0 shrink-0 tabular-nums leading-snug'
                      }
                    >
                      <div>
                        <span className="text-slate-700 font-semibold">تاريخ الزيارة: </span>
                        <strong className="text-slate-950 font-black">{resolved.visitDate}</strong>
                      </div>
                      <div>
                        <span className="text-slate-700 font-semibold">مُعدّ التقرير: </span>
                        <strong className="text-slate-950 font-black">{report.authorName}</strong>
                      </div>
                      <div>
                        <span className="text-slate-700 font-semibold">تقرير المحل: </span>
                        <strong className="text-indigo-950 font-black">
                          {formatNumber(storeIdx + 1, 0)} من {formatNumber(stores.length, 0)}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 1: بيانات المحل وتاريخ الزيارة */}
                <div className="print-avoid-break mb-2 border border-slate-400 rounded-lg overflow-hidden bg-white">
                  <div className="bg-slate-900 text-white px-2.5 py-1 text-[10px] font-black flex items-center justify-between gap-2">
                    <span>أولاً: بيانات المحل وتاريخ الزيارة</span>
                    <span className="text-[9px] font-bold text-indigo-100 tabular-nums">
                      تاريخ الزيارة: {resolved.visitDate}
                    </span>
                  </div>
                  {mode === 'preview' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 text-[9.5px] leading-tight">
                      <div className="px-2 py-1 border-b sm:border-l border-slate-300 flex items-center justify-between gap-1.5">
                        <span className="text-slate-700 font-bold">اسم المحل / الزبون:</span>
                        <strong className="text-slate-950 font-black">{store.storeName}</strong>
                      </div>
                      <div className="px-2 py-1 border-b sm:border-l border-slate-300 flex items-center justify-between gap-1.5">
                        <span className="text-slate-700 font-bold">نوع المحل:</span>
                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 border border-indigo-400 text-indigo-950 font-black whitespace-nowrap">
                          {resolved.storeType}
                        </span>
                      </div>
                      <div className="px-2 py-1 border-b border-slate-300 flex items-center justify-between gap-1.5">
                        <span className="text-slate-700 font-bold">تاريخ الزيارة:</span>
                        <strong className="text-slate-950 font-black tabular-nums">{resolved.visitDate}</strong>
                      </div>
                      <div className="px-2 py-1 border-b sm:border-b-0 sm:border-l border-slate-300 flex items-center justify-between gap-1.5">
                        <span className="text-slate-700 font-bold">صاحب المحل / المسؤول:</span>
                        <strong className="text-slate-950 font-bold">{resolved.ownerName || 'غير محدد'}</strong>
                      </div>
                      <div className="px-2 py-1 border-b sm:border-b-0 sm:border-l border-slate-300 flex items-center justify-between gap-1.5">
                        <span className="text-slate-700 font-bold">رقم الهاتف:</span>
                        <strong className="text-slate-950 font-bold tabular-nums" dir="ltr">
                          {resolved.phone || 'غير مسجل'}
                        </strong>
                      </div>
                      <div className="px-2 py-1 flex items-center justify-between gap-1.5">
                        <span className="text-slate-700 font-bold">الحالة:</span>
                        <strong className="text-indigo-950 font-black text-[9px] text-left">
                          {statusBadges.length > 0 ? statusBadges.join(' · ') : 'زيارة متابعة'}
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <table className="w-full text-[9.5px] border-collapse leading-tight">
                      <tbody>
                        <tr>
                          <td className="px-2 py-1 border-b border-l border-slate-300 w-1/3">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-slate-700 font-bold">اسم المحل / الزبون:</span>
                              <strong className="text-slate-950 font-black">{store.storeName}</strong>
                            </div>
                          </td>
                          <td className="px-2 py-1 border-b border-l border-slate-300 w-1/3">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-slate-700 font-bold">نوع المحل:</span>
                              <span className="px-1.5 py-0.5 rounded bg-indigo-100 border border-indigo-400 text-indigo-950 font-black whitespace-nowrap">
                                {resolved.storeType}
                              </span>
                            </div>
                          </td>
                          <td className="px-2 py-1 border-b border-slate-300 w-1/3">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-slate-700 font-bold">تاريخ الزيارة:</span>
                              <strong className="text-slate-950 font-black tabular-nums">{resolved.visitDate}</strong>
                            </div>
                          </td>
                        </tr>
                        <tr>
                          <td className="px-2 py-1 border-l border-slate-300">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-slate-700 font-bold">صاحب المحل / المسؤول:</span>
                              <strong className="text-slate-950 font-bold">{resolved.ownerName || 'غير محدد'}</strong>
                            </div>
                          </td>
                          <td className="px-2 py-1 border-l border-slate-300">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-slate-700 font-bold">رقم الهاتف:</span>
                              <strong className="text-slate-950 font-bold tabular-nums" dir="ltr">
                                {resolved.phone || 'غير مسجل'}
                              </strong>
                            </div>
                          </td>
                          <td className="px-2 py-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-slate-700 font-bold">الحالة:</span>
                              <strong className="text-indigo-950 font-black text-[9px]">
                                {statusBadges.length > 0 ? statusBadges.join(' · ') : 'زيارة متابعة'}
                              </strong>
                            </div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  )}
                  {store.note.trim() && (
                    <div className="px-2.5 py-1 bg-slate-100 border-t border-slate-300 text-[9.5px] text-slate-900 leading-tight">
                      <strong className="text-slate-950">ملاحظة المحل: </strong>
                      <span>{store.note.trim()}</span>
                    </div>
                  )}
                </div>

                {/* Section 2: 3 Narrative Cards per Store */}
                <div className="mb-2">
                  <div className="text-[10px] font-black text-slate-950 mb-1">
                    ثانياً: ملخص النشاطات والتهديدات والتوصيات الخاصة بالمحل
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="border border-emerald-400 rounded-lg overflow-hidden print-avoid-break bg-emerald-50/40">
                      <div className="bg-emerald-900 text-white px-2 py-1 text-[9.5px] font-black">
                        1. ملخص النشاطات وأبرز الإنجازات
                      </div>
                      <div className="p-2">
                        {resolved.activities.length > 0 ? (
                          <ol className="space-y-1 text-[9.5px] leading-snug text-slate-950 font-medium">
                            {resolved.activities.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-1">
                                <span className="font-black text-emerald-900 tabular-nums shrink-0">
                                  {formatNumber(idx + 1, 0)}.
                                </span>
                                <span>{item}</span>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-[9.5px] font-semibold text-slate-700">لا توجد نقاط مسجلة لهذا المحل</p>
                        )}
                      </div>
                    </div>

                    <div className="border border-amber-400 rounded-lg overflow-hidden print-avoid-break bg-amber-50/40">
                      <div className="bg-amber-900 text-white px-2 py-1 text-[9.5px] font-black">
                        2. التهديدات والمنافسة في السوق
                      </div>
                      <div className="p-2">
                        {resolved.threats.length > 0 ? (
                          <ol className="space-y-1 text-[9.5px] leading-snug text-slate-950 font-medium">
                            {resolved.threats.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-1">
                                <span className="font-black text-amber-900 tabular-nums shrink-0">
                                  {formatNumber(idx + 1, 0)}.
                                </span>
                                <span>{item}</span>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-[9.5px] font-semibold text-slate-700">لا توجد تهديدات مسجلة لهذا المحل</p>
                        )}
                      </div>
                    </div>

                    <div className="border border-indigo-400 rounded-lg overflow-hidden print-avoid-break bg-indigo-50/40">
                      <div className="bg-indigo-900 text-white px-2 py-1 text-[9.5px] font-black">
                        3. التوصيات والمقترحات التنفيذية
                      </div>
                      <div className="p-2">
                        {resolved.recommendations.length > 0 ? (
                          <ol className="space-y-1 text-[9.5px] leading-snug text-slate-950 font-medium">
                            {resolved.recommendations.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-1">
                                <span className="font-black text-indigo-900 tabular-nums shrink-0">
                                  {formatNumber(idx + 1, 0)}.
                                </span>
                                <span>{item}</span>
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

                {/* Section 3: الأصناف المتوفرة عند الزبون */}
                <div className="mb-2 print-avoid-break">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="text-[10px] font-black text-slate-950">
                      ثالثاً: الأصناف المتوفرة عند الزبون ({store.storeName})
                    </div>
                    <div className="text-[9px] font-extrabold text-indigo-950 tabular-nums">
                      {formatNumber(resolved.availableItems.length, 0)} صنف ·{' '}
                      {formatNumber(resolved.totalAvailableQty, 0)} قطعة ·{' '}
                      {formatNumber(resolved.totalAvailableWeightKg, 2)} كغم
                    </div>
                  </div>
                  <div className={mode === 'preview' ? 'overflow-x-auto' : ''}>
                  <table className="w-full text-right text-[8.5px] sm:text-[9px] leading-tight border-collapse border border-slate-400">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th className="py-1 px-1 sm:px-1.5 border border-slate-700 text-center w-6">ت</th>
                        <th className="py-1 px-1 sm:px-1.5 border border-slate-700">صنف المنتج</th>
                        <th className="py-1 px-1 sm:px-1.5 border border-slate-700">اسم المنتج</th>
                        <th className="py-1 px-1 sm:px-1.5 border border-slate-700 text-center">القطع المتوفرة</th>
                        <th className="py-1 px-1 sm:px-1.5 border border-slate-700 text-center">وزن القطعة</th>
                        <th className="py-1 px-1 sm:px-1.5 border border-slate-700 text-center">إجمالي الوزن</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {resolved.availableItems.length > 0 ? (
                        resolved.availableItems.map((item, idx) => (
                          <tr key={`${item.productId}-${idx}`} className="even:bg-slate-100/70">
                            <td className="py-0.5 px-1 sm:px-1.5 border border-slate-300 text-center font-bold text-slate-700">
                              {formatNumber(idx + 1, 0)}
                            </td>
                            <td className="py-0.5 px-1 sm:px-1.5 border border-slate-300 text-slate-800 font-bold">
                              {item.category}
                            </td>
                            <td className="py-0.5 px-1 sm:px-1.5 border border-slate-300 font-black text-slate-950">
                              {item.productName}
                            </td>
                            <td className="py-0.5 px-1 sm:px-1.5 border border-slate-300 text-center font-black text-indigo-950 whitespace-nowrap">
                              {formatNumber(item.qty, 0)} قطعة
                            </td>
                            <td className="py-0.5 px-1 sm:px-1.5 border border-slate-300 text-center font-semibold text-slate-800 whitespace-nowrap">
                              {formatNumber(item.unitWeightKg, 3)} كغم
                            </td>
                            <td className="py-0.5 px-1 sm:px-1.5 border border-slate-300 text-center font-black text-slate-950 whitespace-nowrap">
                              {formatNumber(item.totalWeightKg, 2)} كغم
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-1.5 px-1.5 border border-slate-300 text-center font-semibold text-slate-700"
                          >
                            لم تُسجّل أصناف متوفرة لهذا المحل
                          </td>
                        </tr>
                      )}
                    </tbody>
                    {resolved.availableItems.length > 0 && (
                      <tfoot>
                        <tr className="bg-indigo-100 font-black text-indigo-950 tabular-nums">
                          <td colSpan={3} className="py-1 px-1 sm:px-1.5 border border-slate-400 text-right">
                            الإجمالي الكلي للأصناف المتوفرة
                          </td>
                          <td className="py-1 px-1 sm:px-1.5 border border-slate-400 text-center whitespace-nowrap">
                            {formatNumber(resolved.totalAvailableQty, 0)} قطعة
                          </td>
                          <td className="py-1 px-1 sm:px-1.5 border border-slate-400 text-center">-</td>
                          <td className="py-1 px-1 sm:px-1.5 border border-slate-400 text-center whitespace-nowrap">
                            {formatNumber(resolved.totalAvailableWeightKg, 2)} كغم
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                  </div>
                </div>

                {/* Section 4: الأصناف غير المتوفرة في المحل وأسباب عدم توفرها */}
                <div className="mb-2 print-avoid-break">
                  <div className="text-[10px] font-black text-rose-950 mb-1">
                    رابعاً: الأصناف غير المتوفرة في المحل وأسباب عدم توفرها ({formatNumber(resolved.unavailableItems.length, 0)})
                  </div>
                  <div className={mode === 'preview' ? 'overflow-x-auto' : ''}>
                  <table className="w-full text-right text-[8.5px] sm:text-[9px] leading-tight border-collapse border border-rose-400">
                    <thead className="bg-rose-900 text-white">
                      <tr>
                        <th className="py-1 px-1 sm:px-1.5 border border-rose-800 text-center w-6">ت</th>
                        <th className="py-1 px-1 sm:px-1.5 border border-rose-800">اسم المنتج</th>
                        <th className="py-1 px-1 sm:px-1.5 border border-rose-800">السبب الذي جعل الصنف غير متوفر</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {resolved.unavailableItems.length > 0 ? (
                        resolved.unavailableItems.map((u, idx) => (
                          <tr key={`${u.productId}-${idx}`} className="even:bg-rose-50/70">
                            <td className="py-0.5 px-1 sm:px-1.5 border border-rose-300 text-center font-bold text-slate-700">
                              {formatNumber(idx + 1, 0)}
                            </td>
                            <td className="py-0.5 px-1 sm:px-1.5 border border-rose-300 font-black text-slate-950">
                              {u.productName || 'صنف غير متوفر'}
                            </td>
                            <td className="py-0.5 px-1 sm:px-1.5 border border-rose-300 text-rose-950 font-bold">
                              {u.reason}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={3}
                            className="py-1.5 px-1.5 border border-rose-300 text-center font-semibold text-slate-700"
                          >
                            لا توجد أصناف غير متوفرة مسجلة لهذا المحل
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  </div>
                </div>

                {/* Section 5 (Optional if marked): Per-Store Shelf Status Summary with non-overlapping Legend */}
                {resolved.shelfStatuses.length > 0 && (
                  <div className="mb-2 print-avoid-break">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-1.5">
                      <div className="text-[10px] font-black text-slate-900">
                        خامساً: حالة الأصناف على الرف في المحل
                      </div>
                      <div className="flex flex-wrap items-center gap-1 text-[8.5px]">
                        {MATRIX_STATUS_ORDER.map((status) => {
                          const meta = MATRIX_CELL_META[status];
                          return (
                            <span
                              key={status}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-bold whitespace-nowrap shrink-0 leading-normal ${meta.printClass}`}
                            >
                              <span>{meta.symbol}</span>
                              <span>{meta.shortLabel}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 text-[9px]">
                      {resolved.shelfStatuses.map((cell) => {
                        const meta = MATRIX_CELL_META[cell.status];
                        return (
                          <div
                            key={cell.rowId}
                            className="flex items-center justify-between gap-1.5 px-2 py-0.5 rounded border border-slate-200 bg-slate-50/70"
                          >
                            <span className="font-bold text-slate-900 truncate">
                              {cell.productName}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[8.5px] font-black whitespace-nowrap shrink-0 ${meta.printClass}`}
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

                {/* Section 6: صور الزيارة للمحل الحالي (5 مربعات) */}
                {(mode === 'preview' || resolved.photos.length > 0) && (
                  <div className="mb-2 print-avoid-break">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="text-[10px] font-black text-slate-900 flex items-center gap-1">
                        <Camera className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                        <span>صور الزيارة للمحل الحالي ({store.storeName})</span>
                      </div>
                      <span className="text-[9px] font-bold text-indigo-800 tabular-nums">
                        {formatNumber(resolved.photos.length, 0)} / 5 صور
                      </span>
                    </div>

                    <div
                      className={
                        mode === 'preview'
                          ? 'grid grid-cols-2 sm:grid-cols-5 gap-2'
                          : 'grid grid-cols-5 gap-2'
                      }
                    >
                      {(mode === 'preview' ? [0, 1, 2, 3, 4] : resolved.photos.map((_, idx) => idx)).map(
                        (slotIdx) => {
                          const photo = resolved.photos[slotIdx];
                          if (photo) {
                            return (
                              <div
                                key={photo.id}
                                className="relative border border-slate-300 rounded-lg overflow-hidden bg-white"
                              >
                                <div className={mode === 'preview' ? 'h-[104px] sm:h-[116px] bg-slate-100 overflow-hidden' : 'h-[108px] bg-slate-100 overflow-hidden'}>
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
                                  <div className="px-1.5 py-0.5 text-[8.5px] font-semibold text-slate-700 truncate border-t border-slate-200 bg-slate-50">
                                    {photo.caption.trim()}
                                  </div>
                                )}
                              </div>
                            );
                          }

                          return (
                            <label
                              key={`preview-slot-${store.id}-${slotIdx}`}
                              className="h-[104px] sm:h-[116px] border border-dashed border-slate-300 hover:border-indigo-500 hover:bg-indigo-50/50 rounded-lg flex flex-col items-center justify-center gap-1 text-[9px] font-bold text-slate-500 hover:text-indigo-700 cursor-pointer transition-colors text-center px-1"
                            >
                              <Plus className="w-4 h-4" />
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
                        }
                      )}
                    </div>
                  </div>
                )}

                {/* Footer note (without المدير العام: ياسر عامر) */}
                <div className="mt-2.5 pt-1.5 border-t border-slate-300 flex items-center justify-between text-[9px] font-semibold text-slate-700">
                  <span>صادر عن منطقة SDA لإدارة الزيارات والجرد الميداني</span>
                  <span>تصميم وبرمجة ياسر عامر</span>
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
