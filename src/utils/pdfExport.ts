import { domToCanvas } from 'modern-screenshot';
import { jsPDF } from 'jspdf';

export interface PdfExportOptions {
  filename: string;
  orientation?: 'portrait' | 'landscape';
  fitSinglePage?: boolean;
  pageSelector?: string;
}

/**
 * Wait until all <img> descendants inside an element are decoded before rasterizing.
 */
async function waitForImages(root: HTMLElement): Promise<void> {
  const images = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    images.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        window.setTimeout(done, 2500);
      });
    })
  );
}

interface AvoidBreakBand {
  topPx: number;
  bottomPx: number;
}

function measureAvoidBreakBands(root: HTMLElement, scale: number): AvoidBreakBand[] {
  const rootRect = root.getBoundingClientRect();
  if (!rootRect.width || !rootRect.height) return [];

  const nodes = Array.from(root.querySelectorAll<HTMLElement>('.print-avoid-break'));
  return nodes
    .map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        topPx: (rect.top - rootRect.top) * scale,
        bottomPx: (rect.bottom - rootRect.top) * scale,
      };
    })
    .filter((b) => b.bottomPx > b.topPx)
    .sort((a, b) => a.topPx - b.topPx);
}

/**
 * Compute a clean page cut position that avoids slicing through `.print-avoid-break` cards or photos.
 */
function findCleanPageCutPx(
  yOffsetPx: number,
  maxSliceHeightPx: number,
  totalHeightPx: number,
  bands: AvoidBreakBand[]
): number {
  const idealEnd = Math.min(totalHeightPx, yOffsetPx + maxSliceHeightPx);
  if (idealEnd >= totalHeightPx) return totalHeightPx;

  let adjustedEnd = idealEnd;
  for (const band of bands) {
    const bandHeight = band.bottomPx - band.topPx;
    // Skip giant containers taller than a single page so we still make forward progress
    if (bandHeight > maxSliceHeightPx * 0.85) continue;

    if (band.topPx < adjustedEnd && band.bottomPx > adjustedEnd) {
      const candidate = Math.floor(band.topPx) - 6;
      if (candidate > yOffsetPx + 60) {
        adjustedEnd = candidate;
      }
    }
  }

  return Math.max(yOffsetPx + 60, adjustedEnd);
}

async function appendElementPagesToPdf(
  pdf: jsPDF,
  target: HTMLElement,
  orientation: 'portrait' | 'landscape',
  fitSinglePage: boolean,
  isFirstDocumentPage: boolean
): Promise<boolean> {
  const captureScale = 2;
  const avoidBreakBands = measureAvoidBreakBands(target, captureScale);

  const canvas = await domToCanvas(target, {
    scale: captureScale,
    backgroundColor: '#ffffff',
  });

  if (!canvas || canvas.width === 0 || canvas.height === 0) {
    return isFirstDocumentPage;
  }

  const pageWidthMm = orientation === 'landscape' ? 297 : 210;
  const pageHeightMm = orientation === 'landscape' ? 210 : 297;
  const marginMm = 8;
  const usableWidthMm = pageWidthMm - marginMm * 2;
  const usableHeightMm = pageHeightMm - marginMm * 2;

  const naturalHeightAtUsableWidthMm = (canvas.height * usableWidthMm) / canvas.width;

  // If the report fits on one page (or fitSinglePage is requested and it fits cleanly within ~1.65x)
  if (
    naturalHeightAtUsableWidthMm <= usableHeightMm ||
    (fitSinglePage && naturalHeightAtUsableWidthMm <= usableHeightMm * 1.65)
  ) {
    if (!isFirstDocumentPage) {
      pdf.addPage('a4', orientation);
    }
    const scaleDown =
      naturalHeightAtUsableWidthMm > usableHeightMm
        ? usableHeightMm / naturalHeightAtUsableWidthMm
        : 1;
    const renderWidth = usableWidthMm * scaleDown;
    const renderHeight = naturalHeightAtUsableWidthMm * scaleDown;
    const offsetX = marginMm + (usableWidthMm - renderWidth) / 2;
    const imgData = canvas.toDataURL('image/jpeg', 0.97);

    pdf.addImage(imgData, 'JPEG', offsetX, marginMm, renderWidth, renderHeight, undefined, 'FAST');
    return false;
  }

  // Multi-page A4 slicing with break-aware page cuts so cards/photos never split mid-image
  const pxPerMm = canvas.width / usableWidthMm;
  const maxSliceHeightPx = Math.max(1, Math.floor(usableHeightMm * pxPerMm));
  let yOffsetPx = 0;
  let localFirst = true;

  while (yOffsetPx < canvas.height) {
    const nextCutPx = findCleanPageCutPx(
      yOffsetPx,
      maxSliceHeightPx,
      canvas.height,
      avoidBreakBands
    );
    const currentSlicePx = Math.max(1, nextCutPx - yOffsetPx);

    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvas.width;
    pageCanvas.height = currentSlicePx;
    const ctx = pageCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      ctx.drawImage(
        canvas,
        0,
        yOffsetPx,
        canvas.width,
        currentSlicePx,
        0,
        0,
        canvas.width,
        currentSlicePx
      );
    }

    const sliceHeightMm = currentSlicePx / pxPerMm;
    if (!isFirstDocumentPage || !localFirst) {
      pdf.addPage('a4', orientation);
    }
    const imgData = pageCanvas.toDataURL('image/jpeg', 0.97);
    pdf.addImage(imgData, 'JPEG', marginMm, marginMm, usableWidthMm, sliceHeightMm, undefined, 'FAST');

    yOffsetPx = nextCutPx;
    localFirst = false;
  }

  return false;
}

/**
 * Capture a rendered HTML report node (including full Arabic RTL shaping and Tailwind v4 colors)
 * into a crisp A4 PDF document and trigger a direct browser download.
 */
export async function exportElementToA4Pdf(
  element: HTMLElement,
  { filename, orientation = 'portrait', fitSinglePage = false, pageSelector }: PdfExportOptions
): Promise<void> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  await waitForImages(element);

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  if (pageSelector) {
    const pageNodes = Array.from(element.querySelectorAll<HTMLElement>(pageSelector));
    if (pageNodes.length > 0) {
      let isFirstPage = true;
      for (const pageNode of pageNodes) {
        isFirstPage = await appendElementPagesToPdf(
          pdf,
          pageNode,
          orientation,
          fitSinglePage,
          isFirstPage
        );
      }
      if (isFirstPage) {
        throw new Error('تعذر التقاط محتوى التقرير لتصدير PDF');
      }
      pdf.save(filename);
      return;
    }
  }

  const stillFirst = await appendElementPagesToPdf(
    pdf,
    element,
    orientation,
    fitSinglePage,
    true
  );
  if (stillFirst) {
    throw new Error('تعذر التقاط محتوى التقرير لتصدير PDF');
  }
  pdf.save(filename);
}
