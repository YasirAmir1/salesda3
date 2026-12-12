import React, { useId, useRef, useState } from 'react';
import { AlertCircle, Camera, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import type { VisitPhoto } from '../types';
import { formatNumber } from '../utils/formatters';
import { resizeImageFileToDataUrl } from '../utils/imageCompression';

interface VisitPhotoCaptureBoxProps {
  title: string;
  subtitle: string;
  photos: VisitPhoto[];
  onChange: (next: VisitPhoto[]) => void;
  defaultCaption: string;
  captionPresets: string[];
  accent?: 'indigo' | 'rose' | 'emerald';
  disabled?: boolean;
  maxPhotos?: number;
  testIdPrefix?: string;
}

const ACCENT_MAP = {
  indigo: {
    container: 'bg-indigo-50/40 border-indigo-200',
    iconBg: 'bg-indigo-100 text-indigo-700',
    titleText: 'text-indigo-950',
    cameraBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    uploadBtn: 'bg-white hover:bg-indigo-50 text-indigo-800 border-indigo-300',
    badge: 'bg-indigo-100 text-indigo-800',
    presetBtn: 'bg-white hover:bg-indigo-50 text-indigo-800 border-indigo-200',
    focusRing: 'focus:border-indigo-500',
  },
  rose: {
    container: 'bg-rose-50/40 border-rose-200',
    iconBg: 'bg-rose-100 text-rose-700',
    titleText: 'text-rose-950',
    cameraBtn: 'bg-rose-600 hover:bg-rose-700 text-white',
    uploadBtn: 'bg-white hover:bg-rose-50 text-rose-800 border-rose-300',
    badge: 'bg-rose-100 text-rose-800',
    presetBtn: 'bg-white hover:bg-rose-50 text-rose-800 border-rose-200',
    focusRing: 'focus:border-rose-500',
  },
  emerald: {
    container: 'bg-emerald-50/40 border-emerald-200',
    iconBg: 'bg-emerald-100 text-emerald-700',
    titleText: 'text-emerald-950',
    cameraBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    uploadBtn: 'bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-300',
    badge: 'bg-emerald-100 text-emerald-800',
    presetBtn: 'bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-200',
    focusRing: 'focus:border-emerald-500',
  },
} as const;

export const VisitPhotoCaptureBox: React.FC<VisitPhotoCaptureBoxProps> = ({
  title,
  subtitle,
  photos,
  onChange,
  defaultCaption,
  captionPresets,
  accent = 'indigo',
  disabled = false,
  maxPhotos = 8,
  testIdPrefix = 'visit-photos',
}) => {
  const styles = ACCENT_MAP[accent];
  const datalistId = useId();
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFilesSelected = async (fileList: FileList | null) => {
    const files = Array.from(fileList || []);
    if (files.length === 0 || disabled) return;

    const remainingSlots = Math.max(0, maxPhotos - photos.length);
    if (remainingSlots === 0) {
      setUploadError(`الحد الأقصى هو ${formatNumber(maxPhotos, 0)} صور لهذه الفقرة`);
      return;
    }

    setUploadError(null);
    setIsProcessing(true);
    try {
      const added: VisitPhoto[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        const dataUrl = await resizeImageFileToDataUrl(file);
        added.push({
          id: `vph-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
          dataUrl,
          caption: defaultCaption,
        });
      }
      onChange([...photos, ...added]);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'تعذر قراءة إحدى الصور، يرجى اختيار ملف صورة صالح'
      );
    } finally {
      setIsProcessing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const handleUpdateCaption = (photoId: string, caption: string) => {
    onChange(photos.map((p) => (p.id === photoId ? { ...p, caption } : p)));
  };

  const handleRemovePhoto = (photoId: string) => {
    onChange(photos.filter((p) => p.id !== photoId));
    setUploadError(null);
  };

  return (
    <div
      className={`p-4 rounded-xl border space-y-3.5 transition-opacity ${styles.container} ${
        disabled ? 'opacity-60' : ''
      }`}
      data-testid={testIdPrefix}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${styles.iconBg}`}>
            <Camera className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className={`text-xs font-black ${styles.titleText}`}>{title}</h3>
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5">{subtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 xs:grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
          {/* Camera capture input (opens device camera on mobile/tablet) */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            disabled={disabled || isProcessing || photos.length >= maxPhotos}
            onChange={(e) => handleFilesSelected(e.target.files)}
            className="hidden"
            data-testid={`${testIdPrefix}-camera-input`}
          />
          <button
            type="button"
            disabled={disabled || isProcessing || photos.length >= maxPhotos}
            onClick={() => cameraInputRef.current?.click()}
            className={`min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl sm:rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 ${styles.cameraBtn}`}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>{isProcessing ? 'جاري المعالجة...' : 'التقاط صورة بالكاميرا'}</span>
          </button>

          {/* Gallery / File picker input (multiple images) */}
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            disabled={disabled || isProcessing || photos.length >= maxPhotos}
            onChange={(e) => handleFilesSelected(e.target.files)}
            className="hidden"
            data-testid={`${testIdPrefix}-upload-input`}
          />
          <button
            type="button"
            disabled={disabled || isProcessing || photos.length >= maxPhotos}
            onClick={() => galleryInputRef.current?.click()}
            className={`min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl sm:rounded-lg text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 ${styles.uploadBtn}`}
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>اختيار صور من الجهاز</span>
          </button>
        </div>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="p-2.5 bg-white border border-rose-300 rounded-lg text-xs font-bold text-rose-700 flex items-center gap-1.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}

      <datalist id={datalistId}>
        {captionPresets.map((preset) => (
          <option key={preset} value={preset} />
        ))}
      </datalist>

      {photos.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {photos.map((photo, idx) => (
            <div
              key={photo.id}
              className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs flex flex-col"
            >
              <div className="relative bg-slate-100 aspect-[4/3] overflow-hidden">
                <img
                  src={photo.dataUrl}
                  alt={photo.caption || `${title} ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-bold tabular-nums">
                  #{formatNumber(idx + 1, 0)}
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRemovePhoto(photo.id)}
                  aria-label={`حذف الصورة ${idx + 1} من ${title}`}
                  className="absolute top-2 left-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/95 hover:bg-rose-50 text-rose-600 border border-rose-200 shadow-xs cursor-pointer disabled:opacity-50"
                  title="حذف الصورة"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    وصف الصورة
                  </label>
                  <input
                    type="text"
                    disabled={disabled}
                    list={datalistId}
                    value={photo.caption}
                    onChange={(e) => handleUpdateCaption(photo.id, e.target.value)}
                    placeholder="أدخل وصفاً مختصراً للصورة..."
                    className={`w-full min-h-[42px] sm:min-h-[34px] px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl sm:rounded-lg text-sm sm:text-xs font-semibold text-slate-900 outline-none focus:bg-white ${styles.focusRing}`}
                  />
                </div>

                {captionPresets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {captionPresets.slice(0, 3).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleUpdateCaption(photo.id, preset)}
                        className={`min-h-[34px] sm:min-h-[26px] px-2.5 py-1 rounded-lg border text-[11px] sm:text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${styles.presetBtn}`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-4 bg-white/75 border border-dashed border-slate-300 rounded-lg text-center text-[11px] text-slate-500 flex items-center justify-center gap-2">
          <ImageIcon className="w-4 h-4 text-slate-400 shrink-0" />
          <span>لم تتم إضافة صور لهذه الفقرة بعد — يمكنك التقاط صورة مباشرة أو اختيار صور من جهازك</span>
        </div>
      )}
    </div>
  );
};
