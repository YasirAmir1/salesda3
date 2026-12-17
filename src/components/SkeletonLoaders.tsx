import React from 'react';

const SkeletonPulse: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    className={`animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800/80 ${className}`}
    aria-hidden="true"
  />
);

export const DashboardSkeleton: React.FC = () => (
  <div className="space-y-4 sm:space-y-5" role="status" aria-label="جاري تحميل لوحة المتابعة">
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-2">
          <SkeletonPulse className="h-3.5 w-44" />
          <SkeletonPulse className="h-7 w-72 max-w-full" />
        </div>
        <SkeletonPulse className="h-10 w-32" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonPulse key={i} className="h-10 w-full" />
        ))}
      </div>
    </div>

    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <SkeletonPulse className="h-3.5 w-24" />
            <SkeletonPulse className="h-9 w-9" />
          </div>
          <SkeletonPulse className="h-8 w-28" />
          <SkeletonPulse className="h-3 w-full" />
        </div>
      ))}
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
        <SkeletonPulse className="h-5 w-48" />
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonPulse key={i} className="h-14 w-full" />
        ))}
      </div>
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
        <SkeletonPulse className="h-5 w-40" />
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonPulse key={i} className="h-16 w-full" />
        ))}
      </div>
    </div>
  </div>
);

export const CatalogSkeleton: React.FC = () => (
  <div className="space-y-4 sm:space-y-6" role="status" aria-label="جاري تحميل كتالوج الأصناف">
    <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-2">
        <SkeletonPulse className="h-3.5 w-36" />
        <SkeletonPulse className="h-7 w-72 max-w-full" />
      </div>
      <div className="flex gap-2">
        <SkeletonPulse className="h-10 w-32" />
        <SkeletonPulse className="h-10 w-28" />
      </div>
    </div>
    <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex gap-2 overflow-hidden">
      {Array.from({ length: 6 }).map((_, i) => (
        <SkeletonPulse key={i} className="h-9 w-24 shrink-0" />
      ))}
    </div>
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
      <SkeletonPulse className="h-10 w-full sm:w-80" />
      {Array.from({ length: 7 }).map((_, i) => (
        <SkeletonPulse key={i} className="h-12 w-full" />
      ))}
    </div>
  </div>
);

export const ViewTabSkeleton: React.FC<{ variant?: 'dashboard' | 'catalog' | 'form' }> = ({
  variant = 'form',
}) => {
  if (variant === 'dashboard') return <DashboardSkeleton />;
  if (variant === 'catalog') return <CatalogSkeleton />;

  return (
    <div className="space-y-4" role="status" aria-label="جاري تحميل الواجهة">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-3">
        <SkeletonPulse className="h-4 w-36" />
        <SkeletonPulse className="h-7 w-64 max-w-full" />
        <SkeletonPulse className="h-3.5 w-96 max-w-full" />
      </div>
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonPulse key={i} className="h-12 w-full" />
          ))}
        </div>
        <SkeletonPulse className="h-40 w-full" />
      </div>
    </div>
  );
};
