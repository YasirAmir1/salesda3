import React, { forwardRef } from 'react';
import { VisitRecord } from '../types';
import { formatDate, formatNumber } from '../utils/formatters';

interface Props {
  visit: VisitRecord;
  mode?: 'print' | 'capture' | 'preview';
}

export const PrintableVisitReport = forwardRef<HTMLDivElement, Props>(
  ({ visit, mode = 'print' }, ref) => {
    const reportCode = visit.id.slice(0, 8).toUpperCase();
    const printDate = new Date().toISOString().split('T')[0];
    const unavailableItems = visit.unavailableItems || [];

    const containerClass =
      mode === 'capture'
        ? 'bg-white text-slate-900 p-6 text-right font-sans w-[794px]'
        : mode === 'preview'
        ? 'bg-white text-slate-900 p-4 sm:p-6 text-right font-sans border border-slate-200 rounded-2xl shadow-xs'
        : 'hidden print-only bg-white text-slate-900 p-0 text-right font-sans';

    return (
      <div ref={ref} dir="rtl" className={containerClass}>
      {/* Top Official Accent Strip & Letterhead */}
      <div className="border-b-2 border-slate-950 pb-4 mb-5">
        <div className="h-1.5 w-full bg-indigo-800 rounded-full mb-4" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/SDA_d8507cf2.JPG"
              alt="شعار SDA"
              className="w-12 h-12 rounded-xl object-cover border border-slate-400 shrink-0"
            />
            <div>
              <div className="text-[11px] font-extrabold text-indigo-900">
                منطقة المتابعة والجرد الميداني المركزية (SDA)
              </div>
              <h1 className="text-xl font-black text-slate-950 mt-0.5">
                تقرير زيارة وجرد مخزون الزبون
              </h1>
              <div className="text-[11px] font-semibold text-slate-700 mt-0.5">
                نطاق التغطية: تكريت · الأنبار · ديالى
              </div>
            </div>
          </div>

          <div className="text-left text-[11px] bg-slate-100 border border-slate-400 rounded-xl px-3.5 py-2.5 space-y-1 shrink-0 tabular-nums">
            <div>
              <span className="text-slate-700 font-semibold">رقم المرجع: </span>
              <strong className="font-mono text-slate-950 font-black">{reportCode}</strong>
            </div>
            <div>
              <span className="text-slate-700 font-semibold">تاريخ الزيارة: </span>
              <strong className="text-slate-950 font-black">{formatDate(visit.date)}</strong>
            </div>
            <div>
              <span className="text-slate-700 font-semibold">تاريخ الطباعة: </span>
              <strong className="text-slate-900 font-bold">{printDate}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Customer & Visit Information Table-Grid */}
      <div className="print-avoid-break mb-5 border border-slate-400 rounded-xl overflow-hidden bg-white">
        <div className="bg-slate-900 border-b border-slate-900 px-3.5 py-2 text-xs font-black text-white">
          بيانات المحل والزيارة الميدانية
        </div>
        <div className="grid grid-cols-2 divide-y divide-slate-300 text-xs">
          <div className="px-3.5 py-2.5 border-l border-slate-300 flex items-center justify-between gap-2">
            <span className="text-slate-700 font-bold">اسم المحل / الزبون:</span>
            <strong className="text-slate-950 font-black">{visit.customerName}</strong>
          </div>
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-slate-700 font-bold">نوع المحل / النشاط:</span>
            <span className="px-2.5 py-0.5 rounded bg-indigo-100 border border-indigo-400 text-indigo-950 font-black">
              {visit.storeType}
            </span>
          </div>
          <div className="px-3.5 py-2.5 border-l border-slate-300 flex items-center justify-between gap-2">
            <span className="text-slate-700 font-bold">المحافظة:</span>
            <strong className="text-slate-950 font-black">محافظة {visit.province}</strong>
          </div>
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-slate-700 font-bold">مدير المبيعات المسؤول:</span>
            <strong className="text-indigo-950 font-black">{visit.managerName}</strong>
          </div>
          <div className="px-3.5 py-2.5 border-l border-slate-300 flex items-center justify-between gap-2">
            <span className="text-slate-700 font-bold">صاحب المحل / المسؤول:</span>
            <strong className="text-slate-950 font-bold">{visit.ownerName || 'غير محدد'}</strong>
          </div>
          <div className="px-3.5 py-2.5 border-l border-slate-300 flex items-center justify-between gap-2">
            <span className="text-slate-700 font-bold">رقم الهاتف:</span>
            <strong className="text-slate-950 font-bold tabular-nums" dir="ltr">
              {visit.phone || 'غير مسجل'}
            </strong>
          </div>
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-slate-700 font-bold">تصنيف الزبون:</span>
            <span className="px-2.5 py-0.5 rounded bg-emerald-100 border border-emerald-400 text-emerald-950 font-black">
              {visit.customerGrade || 'جيد'}
            </span>
          </div>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="print-avoid-break grid grid-cols-4 gap-3 mb-5">
        <div className="border border-slate-400 rounded-xl p-3 bg-slate-100 text-center">
          <div className="text-[11px] font-extrabold text-slate-800">الأصناف المتوفرة</div>
          <div className="text-lg font-black text-slate-950 mt-0.5 tabular-nums">
            {formatNumber(visit.items.length, 0)} صنف
          </div>
        </div>
        <div className="border border-emerald-400 rounded-xl p-3 bg-emerald-50 text-center">
          <div className="text-[11px] font-extrabold text-emerald-950">إجمالي القطع المتوفرة</div>
          <div className="text-lg font-black text-emerald-950 mt-0.5 tabular-nums">
            {formatNumber(visit.totalItemsCount, 0)} قطعة
          </div>
        </div>
        <div className="border border-indigo-400 rounded-xl p-3 bg-indigo-50 text-center">
          <div className="text-[11px] font-extrabold text-indigo-950">إجمالي الوزن (كغم)</div>
          <div className="text-lg font-black text-indigo-950 mt-0.5 tabular-nums">
            {formatNumber(visit.totalWeightKg, 2)} كغم
          </div>
        </div>
        <div className="border border-rose-400 rounded-xl p-3 bg-rose-50 text-center">
          <div className="text-[11px] font-extrabold text-rose-950">الأصناف غير المتوفرة</div>
          <div className="text-lg font-black text-rose-950 mt-0.5 tabular-nums">
            {formatNumber(unavailableItems.length, 0)} صنف
          </div>
        </div>
      </div>

      {/* Available Inventory Items Table */}
      <div className="mb-5">
        <div className="text-xs font-black text-slate-950 mb-2">
          أولاً: الأصناف المتوفرة لدى المحل
        </div>
        <table className="w-full text-right text-xs border-collapse border border-slate-400">
          <thead className="bg-slate-900 text-white">
            <tr>
              <th className="py-2 px-2.5 border border-slate-700 text-center w-10">ت</th>
              <th className="py-2 px-2.5 border border-slate-700">صنف المنتج</th>
              <th className="py-2 px-2.5 border border-slate-700">اسم المنتج</th>
              <th className="py-2 px-2.5 border border-slate-700 text-center">القطع المتوفرة</th>
              <th className="py-2 px-2.5 border border-slate-700 text-center">بالكرتون</th>
              <th className="py-2 px-2.5 border border-slate-700 text-center">وزن القطعة</th>
              <th className="py-2 px-2.5 border border-slate-700 text-center">إجمالي الوزن</th>
            </tr>
          </thead>
          <tbody>
            {visit.items.length > 0 ? (
              visit.items.map((item, idx) => (
                <tr key={item.productId} className="even:bg-slate-100/70">
                  <td className="py-2 px-2.5 border border-slate-300 text-center tabular-nums font-bold text-slate-700">
                    {formatNumber(idx + 1, 0)}
                  </td>
                  <td className="py-2 px-2.5 border border-slate-300 text-slate-800 font-bold">
                    {item.category}
                  </td>
                  <td className="py-2 px-2.5 border border-slate-300 font-black text-slate-950">
                    {item.productName}
                  </td>
                  <td className="py-2 px-2.5 border border-slate-300 text-center font-black text-indigo-950 tabular-nums">
                    {formatNumber(item.qty, 0)} قطعة
                  </td>
                  <td className="py-2 px-2.5 border border-slate-300 text-center font-semibold text-slate-800 tabular-nums">
                    {item.unitsPerCarton ? formatNumber(item.unitsPerCarton, 0) : '-'}
                  </td>
                  <td className="py-2 px-2.5 border border-slate-300 text-center font-semibold text-slate-800 tabular-nums">
                    {formatNumber(item.unitWeightKg, 3)} كغم
                  </td>
                  <td className="py-2 px-2.5 border border-slate-300 text-center font-black text-slate-950 tabular-nums">
                    {formatNumber(item.totalWeightKg, 2)} كغم
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="py-3 px-3 border border-slate-300 text-center font-semibold text-slate-700">
                  لا توجد أصناف متوفرة مسجلة في هذه الزيارة
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="bg-indigo-100 font-black text-indigo-950">
              <td colSpan={3} className="py-2.5 px-3 border border-slate-400 text-right tabular-nums">
                الإجمالي الكلي للأصناف المتوفرة ({formatNumber(visit.items.length, 0)} صنف)
              </td>
              <td className="py-2.5 px-2.5 border border-slate-400 text-center tabular-nums">
                {formatNumber(visit.totalItemsCount, 0)} قطعة
              </td>
              <td colSpan={2} className="py-2.5 px-2.5 border border-slate-400 text-center text-slate-700">
                -
              </td>
              <td className="py-2.5 px-2.5 border border-slate-400 text-center tabular-nums">
                {formatNumber(visit.totalWeightKg, 2)} كغم
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Unavailable Items & Reasons Table */}
      <div className="print-avoid-break mb-5">
        <div className="text-xs font-black text-rose-950 mb-2">
          ثانياً: الأصناف غير المتوفرة وأسباب عدم توفرها
        </div>
        <table className="w-full text-right text-xs border-collapse border border-rose-400">
          <thead className="bg-rose-900 text-white">
            <tr>
              <th className="py-2 px-2.5 border border-rose-800 text-center w-10">ت</th>
              <th className="py-2 px-2.5 border border-rose-800">صنف المنتج</th>
              <th className="py-2 px-2.5 border border-rose-800">اسم المنتج</th>
              <th className="py-2 px-2.5 border border-rose-800">السبب الذي جعل الصنف غير متوفر</th>
            </tr>
          </thead>
          <tbody>
            {unavailableItems.length > 0 ? (
              unavailableItems.map((item, idx) => (
                <tr key={`${item.productId}-${idx}`} className="even:bg-rose-50/70">
                  <td className="py-2 px-2.5 border border-rose-300 text-center tabular-nums font-bold text-slate-700">
                    {formatNumber(idx + 1, 0)}
                  </td>
                  <td className="py-2 px-2.5 border border-rose-300 text-slate-800 font-bold">
                    {item.category}
                  </td>
                  <td className="py-2 px-2.5 border border-rose-300 font-black text-slate-950">
                    {item.productName || 'غير محدد (على مستوى الصنف)'}
                  </td>
                  <td className="py-2 px-2.5 border border-rose-300 text-rose-950 font-bold">
                    {item.reason}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="py-3 px-3 border border-rose-300 text-center font-semibold text-slate-700">
                  كافة الأصناف متوفرة ولا توجد نواقص مسجلة في هذه الزيارة
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Notes Section */}
      <div className="print-avoid-break mb-5 border border-slate-400 rounded-xl p-3.5 bg-slate-100/80">
        <div className="text-[11px] font-black text-slate-950 mb-1">
          ملاحظات مدير المبيعات والتوصيات الميدانية:
        </div>
        <p className="text-xs font-medium text-slate-900 leading-relaxed">
          {visit.notes || 'لا توجد ملاحظات إضافية مسجلة خلال هذه الزيارة.'}
        </p>
      </div>

      {/* Visit Photos Documentation */}
      {((visit.availablePhotos?.length || 0) > 0 ||
        (visit.unavailablePhotos?.length || 0) > 0 ||
        (visit.visitPhotos?.length || 0) > 0) && (
        <div className="mb-5 space-y-3">
          <div className="text-xs font-black text-slate-950 border-b border-slate-300 pb-1">
            ثالثاً: التوثيق المصوّر للزيارة الميدانية
          </div>
          {[
            {
              title: 'صور الأصناف المتوفرة لدى المحل',
              photos: visit.availablePhotos || [],
              borderClass: 'border-indigo-400',
              headerClass: 'bg-indigo-100 text-indigo-950 border-indigo-400',
            },
            {
              title: 'صور الأصناف غير المتوفرة ومنتجات الشركات المنافسة',
              photos: visit.unavailablePhotos || [],
              borderClass: 'border-rose-400',
              headerClass: 'bg-rose-100 text-rose-950 border-rose-400',
            },
            {
              title: 'صور الزيارة الميدانية العامة',
              photos: visit.visitPhotos || [],
              borderClass: 'border-emerald-400',
              headerClass: 'bg-emerald-100 text-emerald-950 border-emerald-400',
            },
          ]
            .filter((g) => g.photos.length > 0)
            .map((group) => (
              <div key={group.title} className="print-avoid-break space-y-1.5">
                <div
                  className={`inline-block px-2.5 py-0.5 rounded border text-[10px] font-black ${group.headerClass}`}
                >
                  {group.title} ({formatNumber(group.photos.length, 0)})
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {group.photos.map((photo, idx) => (
                    <div
                      key={photo.id}
                      className={`print-avoid-break rounded-lg border overflow-hidden bg-white ${group.borderClass}`}
                    >
                      <div className="h-28 bg-slate-100 overflow-hidden">
                        <img
                          src={photo.dataUrl}
                          alt={photo.caption || `${group.title} ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="px-2 py-1 bg-slate-100 border-t border-slate-300 text-[10px] font-bold text-slate-900 leading-tight">
                        {formatNumber(idx + 1, 0)}. {photo.caption || 'صورة موثقة'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Footer note */}
      <div className="mt-6 pt-3 border-t border-slate-300 flex items-center justify-between text-[10px] font-semibold text-slate-700">
        <span>صادر عن منطقة SDA لإدارة الزيارات والجرد الميداني</span>
        <span>تصميم وبرمجة ياسر عامر</span>
      </div>
    </div>
  );
  }
);
PrintableVisitReport.displayName = 'PrintableVisitReport';
