import React, { forwardRef } from 'react';
import { VisitRecord } from '../types';
import { formatNumber } from '../utils/formatters';
import { buildCustomerInventoryDigest } from '../utils/visitLogic';

interface Props {
  customerName: string;
  visits: VisitRecord[];
  mode?: 'print' | 'capture';
}

/**
 * نموذج طباعة/حفظ PDF موحد في صفحة واحدة بمقاس A4 يحتوي على:
 * 1) تقرير الجرد الشامل للمحل
 * 2) ملخص الأصناف والفئات المتوفرة للمحل
 * 3) الأصناف المتوفرة لدى المحل
 * 4) الأصناف غير المتوفرة وأسبابها لدى المحل
 */
export const PrintableCustomerSummaryReport = forwardRef<HTMLDivElement, Props>(
  ({ customerName, visits, mode = 'print' }, ref) => {
    const digest = buildCustomerInventoryDigest(customerName, visits);
    const latest = digest.latestVisit;
    const printDate = new Date().toISOString().split('T')[0];

    if (!latest) return null;

    const containerClass =
      mode === 'capture'
        ? 'bg-white text-slate-900 p-6 text-right font-sans text-[10px] leading-snug w-[794px]'
        : 'hidden print-only bg-white text-slate-900 p-0 text-right font-sans text-[10px] leading-snug';

    return (
      <div ref={ref} dir="rtl" className={containerClass}>
      {/* Top Letterhead */}
      <div className="border-b-2 border-slate-900 pb-2 mb-2.5">
        <div className="h-1 w-full bg-indigo-700 rounded-full mb-2" />
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/SDA_d8507cf2.JPG"
              alt="شعار SDA"
              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
            />
            <div>
              <div className="text-[9px] font-bold text-indigo-700">
                منطقة المتابعة والجرد الميداني المركزية (SDA) — تكريت · الأنبار · ديالى
              </div>
              <h1 className="text-base font-black text-slate-900">
                تقرير الجرد الشامل للمحل (صفحة واحدة A4)
              </h1>
            </div>
          </div>

          <div className="text-left text-[9px] bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 space-y-0.5 shrink-0 tabular-nums">
            <div>
              <span className="text-slate-500">تاريخ التقرير: </span>
              <strong className="text-slate-900">{printDate}</strong>
            </div>
            <div>
              <span className="text-slate-500">آخر زيارة: </span>
              <strong className="text-slate-900">{latest.date}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Section 1: تقرير الجرد الشامل للمحل (بيانات المحل + الملخص الرقمي) */}
      <div className="print-avoid-break mb-2.5">
        <div className="bg-slate-800 text-white px-2.5 py-1 rounded-t-lg text-[10px] font-black">
          أولاً: تقرير الجرد الشامل للمحل — {customerName}
        </div>
        <div className="border border-t-0 border-slate-300 rounded-b-lg p-2 space-y-2 bg-white">
          <div className="grid grid-cols-3 gap-x-3 gap-y-1 text-[10px]">
            <div>
              <span className="text-slate-500">اسم المحل: </span>
              <strong className="text-slate-950">{customerName}</strong>
            </div>
            <div>
              <span className="text-slate-500">نوع المحل: </span>
              <strong className="text-indigo-900">{latest.storeType}</strong>
            </div>
            <div>
              <span className="text-slate-500">المحافظة: </span>
              <strong>{latest.province}</strong>
            </div>
            <div>
              <span className="text-slate-500">مدير المبيعات: </span>
              <strong>{latest.managerName}</strong>
            </div>
            <div>
              <span className="text-slate-500">المسؤول: </span>
              <strong>{latest.ownerName || 'غير محدد'}</strong>
            </div>
            <div>
              <span className="text-slate-500">الهاتف: </span>
              <strong className="tabular-nums" dir="ltr">
                {latest.phone || 'غير مسجل'}
              </strong>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-1 tabular-nums">
            <div className="border border-slate-200 rounded-md px-2 py-1 bg-slate-50 text-center">
              <div className="text-[9px] text-slate-500 font-bold">عدد الزيارات</div>
              <div className="text-xs font-black text-slate-900">
                {formatNumber(digest.visitsCount, 0)} زيارة
              </div>
            </div>
            <div className="border border-slate-200 rounded-md px-2 py-1 bg-slate-50 text-center">
              <div className="text-[9px] text-slate-500 font-bold">إجمالي القطع المتوفرة</div>
              <div className="text-xs font-black text-slate-900">
                {formatNumber(digest.totalItemsCount, 0)} قطعة
              </div>
            </div>
            <div className="border border-indigo-200 rounded-md px-2 py-1 bg-indigo-50 text-center">
              <div className="text-[9px] text-indigo-700 font-bold">إجمالي الوزن</div>
              <div className="text-xs font-black text-indigo-950">
                {formatNumber(digest.totalWeightKg, 2)} كغم ({formatNumber(digest.totalWeightTons, 3)} طن)
              </div>
            </div>
            <div className="border border-rose-200 rounded-md px-2 py-1 bg-rose-50 text-center">
              <div className="text-[9px] text-rose-700 font-bold">الأصناف غير المتوفرة</div>
              <div className="text-xs font-black text-rose-950">
                {formatNumber(digest.totalUnavailableCount, 0)} صنف
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: ملخص الأصناف والفئات المتوفرة للمحل */}
      <div className="print-avoid-break mb-2.5">
        <div className="text-[10px] font-black text-slate-900 mb-1">
          ثانياً: ملخص الأصناف والفئات المتوفرة للمحل
        </div>
        <table className="w-full text-right text-[10px] border-collapse border border-slate-300">
          <thead className="bg-slate-800 text-white">
            <tr>
              <th className="py-1 px-1.5 border border-slate-700 text-center w-7">ت</th>
              <th className="py-1 px-2 border border-slate-700">صنف المنتج</th>
              <th className="py-1 px-1.5 border border-slate-700 text-center">عدد البنود</th>
              <th className="py-1 px-1.5 border border-slate-700 text-center">إجمالي القطع المتوفرة</th>
              <th className="py-1 px-1.5 border border-slate-700 text-center">إجمالي الوزن (كغم)</th>
              <th className="py-1 px-1.5 border border-slate-700 text-center">إجمالي الوزن (طن)</th>
              <th className="py-1 px-1.5 border border-slate-700 text-center">النسبة</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {digest.categoryRows.map((cat, idx) => (
              <tr key={cat.category} className="even:bg-slate-50">
                <td className="py-1 px-1.5 border border-slate-300 text-center text-slate-500">
                  {formatNumber(idx + 1, 0)}
                </td>
                <td className="py-1 px-2 border border-slate-300 font-bold text-slate-900">
                  {cat.category}
                </td>
                <td className="py-1 px-1.5 border border-slate-300 text-center">
                  {formatNumber(cat.itemsCount, 0)}
                </td>
                <td className="py-1 px-1.5 border border-slate-300 text-center font-bold text-indigo-900">
                  {formatNumber(cat.qty, 0)}
                </td>
                <td className="py-1 px-1.5 border border-slate-300 text-center font-bold">
                  {formatNumber(cat.totalWeightKg, 2)}
                </td>
                <td className="py-1 px-1.5 border border-slate-300 text-center">
                  {formatNumber(cat.totalWeightTons, 3)}
                </td>
                <td className="py-1 px-1.5 border border-slate-300 text-center">
                  {formatNumber(cat.weightSharePct, 1)}%
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-indigo-50 font-black text-indigo-950 tabular-nums">
              <td colSpan={2} className="py-1 px-2 border border-slate-300">
                الإجمالي الكلي للفئات
              </td>
              <td className="py-1 px-1.5 border border-slate-300 text-center">
                {formatNumber(digest.availableRows.length, 0)}
              </td>
              <td className="py-1 px-1.5 border border-slate-300 text-center">
                {formatNumber(digest.totalItemsCount, 0)}
              </td>
              <td className="py-1 px-1.5 border border-slate-300 text-center">
                {formatNumber(digest.totalWeightKg, 2)}
              </td>
              <td className="py-1 px-1.5 border border-slate-300 text-center">
                {formatNumber(digest.totalWeightTons, 3)}
              </td>
              <td className="py-1 px-1.5 border border-slate-300 text-center">100%</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Section 3: الأصناف المتوفرة لدى المحل */}
      <div className="mb-2.5">
        <div className="text-[10px] font-black text-slate-900 mb-1">
          ثالثاً: الأصناف المتوفرة لدى محل ({customerName})
        </div>
        <table className="w-full text-right text-[10px] border-collapse border border-slate-300">
          <thead className="bg-slate-800 text-white">
            <tr>
              <th className="py-1 px-1.5 border border-slate-700 text-center w-7">ت</th>
              <th className="py-1 px-1.5 border border-slate-700">تاريخ الزيارة</th>
              <th className="py-1 px-2 border border-slate-700">مدير المبيعات</th>
              <th className="py-1 px-2 border border-slate-700">صنف المنتج</th>
              <th className="py-1 px-2 border border-slate-700">اسم المنتج</th>
              <th className="py-1 px-1.5 border border-slate-700 text-center">القطع</th>
              <th className="py-1 px-1.5 border border-slate-700 text-center">وزن القطعة</th>
              <th className="py-1 px-1.5 border border-slate-700 text-center">إجمالي الوزن</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {digest.availableRows.length > 0 ? (
              digest.availableRows.map((item, idx) => (
                <tr key={`${item.visitDate}-${item.productName}-${idx}`} className="even:bg-slate-50">
                  <td className="py-0.5 px-1.5 border border-slate-300 text-center text-slate-500">
                    {formatNumber(idx + 1, 0)}
                  </td>
                  <td className="py-0.5 px-1.5 border border-slate-300">{item.visitDate}</td>
                  <td className="py-0.5 px-2 border border-slate-300">{item.managerName}</td>
                  <td className="py-0.5 px-2 border border-slate-300 font-semibold">{item.category}</td>
                  <td className="py-0.5 px-2 border border-slate-300 font-bold text-slate-900">
                    {item.productName}
                  </td>
                  <td className="py-0.5 px-1.5 border border-slate-300 text-center font-bold text-indigo-900">
                    {formatNumber(item.qty, 0)}
                  </td>
                  <td className="py-0.5 px-1.5 border border-slate-300 text-center">
                    {formatNumber(item.unitWeightKg, 3)} كغم
                  </td>
                  <td className="py-0.5 px-1.5 border border-slate-300 text-center font-bold">
                    {formatNumber(item.totalWeightKg, 2)} كغم
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={8} className="py-1.5 px-2 border border-slate-300 text-center text-slate-500">
                  لا توجد أصناف متوفرة مسجلة
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Section 4: الأصناف غير المتوفرة وأسبابها لدى المحل */}
      <div className="print-avoid-break mb-3">
        <div className="text-[10px] font-black text-rose-900 mb-1">
          رابعاً: الأصناف غير المتوفرة وأسبابها لدى محل ({customerName})
        </div>
        <table className="w-full text-right text-[10px] border-collapse border border-rose-300">
          <thead className="bg-rose-800 text-white">
            <tr>
              <th className="py-1 px-1.5 border border-rose-700 text-center w-7">ت</th>
              <th className="py-1 px-1.5 border border-rose-700">تاريخ الزيارة</th>
              <th className="py-1 px-2 border border-rose-700">مدير المبيعات</th>
              <th className="py-1 px-2 border border-rose-700">صنف المنتج</th>
              <th className="py-1 px-2 border border-rose-700">اسم المنتج</th>
              <th className="py-1 px-2 border border-rose-700">السبب الذي جعل الصنف غير متوفر</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {digest.unavailableRows.length > 0 ? (
              digest.unavailableRows.map((u, idx) => (
                <tr key={`${u.visitDate}-${u.productName}-${idx}`} className="even:bg-rose-50/40">
                  <td className="py-0.5 px-1.5 border border-rose-200 text-center text-slate-500">
                    {formatNumber(idx + 1, 0)}
                  </td>
                  <td className="py-0.5 px-1.5 border border-rose-200">{u.visitDate}</td>
                  <td className="py-0.5 px-2 border border-rose-200">{u.managerName}</td>
                  <td className="py-0.5 px-2 border border-rose-200 font-semibold">{u.category}</td>
                  <td className="py-0.5 px-2 border border-rose-200 font-bold text-slate-900">
                    {u.productName || 'غير محدد (على مستوى الصنف)'}
                  </td>
                  <td className="py-0.5 px-2 border border-rose-200 text-rose-900 font-semibold">
                    {u.reason}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="py-1.5 px-2 border border-rose-200 text-center text-slate-500">
                  كافة الأصناف متوفرة ولا توجد نواقص مسجلة لهذا المحل
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Section 5: التوثيق المصوّر للزيارة والأصناف (عند وجود صور) */}
      {digest.photoRows.length > 0 && (
        <div className="mb-3 space-y-1.5">
          <div className="text-[10px] font-black text-slate-900">
            خامساً: التوثيق المصوّر للزيارة والأصناف المتوفرة وغير المتوفرة والمنافسين ({formatNumber(digest.photoRows.length, 0)} صورة)
          </div>
          <div className="grid grid-cols-3 gap-2">
            {digest.photoRows.map((entry, idx) => (
              <div
                key={`${entry.photo.id}-${idx}`}
                className="print-avoid-break border border-slate-300 rounded-lg overflow-hidden bg-white"
              >
                <div className="h-28 bg-slate-100 overflow-hidden">
                  <img
                    src={entry.photo.dataUrl}
                    alt={entry.photo.caption || entry.sectionLabel}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-1.5 border-t border-slate-200 bg-slate-50 space-y-0.5">
                  <div className="text-[8.5px] font-black text-indigo-800">
                    {entry.sectionLabel} · {entry.visitDate}
                  </div>
                  <div className="text-[9.5px] font-bold text-slate-900 leading-tight">
                    {entry.photo.caption || 'صورة موثقة'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer note */}
      <div className="mt-4 pt-2 border-t border-slate-200 flex items-center justify-between text-[9px] text-slate-400">
        <span>صادر عن منطقة SDA لإدارة الزيارات والجرد الميداني</span>
        <span>تصميم وبرمجة ياسر عامر</span>
      </div>
    </div>
  );
  }
);
PrintableCustomerSummaryReport.displayName = 'PrintableCustomerSummaryReport';
