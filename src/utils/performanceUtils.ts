export class RequestTimeoutError extends Error {
  readonly isTimeout = true;
  constructor(message = 'انتهت مهلة الاتصال بالخادم، يرجى التحقق من الشبكة والمحاولة مجدداً') {
    super(message);
    this.name = 'RequestTimeoutError';
  }
}

/**
 * Race any async operation against an explicit timeout and clear the timer on completion.
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs = 12000,
  timeoutMessage = 'انتهت مهلة الاتصال بالسحابة، يرجى التحقق من الإنترنت والمحاولة مجدداً'
): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return promise;
  }

  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timerId = setTimeout(() => {
      reject(new RequestTimeoutError(timeoutMessage));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

/**
 * Deduplicate simultaneous async operations sharing the same logical key.
 */
export function dedupeInFlight<T>(
  registry: Map<string, Promise<T>>,
  key: string,
  task: () => Promise<T>
): Promise<T> {
  const existing = registry.get(key);
  if (existing) {
    return existing;
  }
  const promise = (async () => {
    try {
      return await task();
    } finally {
      registry.delete(key);
    }
  })();
  registry.set(key, promise);
  return promise;
}

export interface PaginationResult<T> {
  items: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
  startIndex: number;
  endIndex: number;
  hasPrev: boolean;
  hasNext: boolean;
}

/**
 * Deterministically slice any collection for client or server-assisted pagination.
 */
export function paginateItems<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize: number
): PaginationResult<T> {
  const totalItems = items.length;
  const safeSize = pageSize <= 0 ? Math.max(1, totalItems) : Math.max(1, Math.floor(pageSize));
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.min(Math.max(1, Math.floor(requestedPage || 1)), totalPages);
  const startIndex = totalItems === 0 ? 0 : (currentPage - 1) * safeSize;
  const endIndex = Math.min(totalItems, startIndex + safeSize);

  return {
    items: items.slice(startIndex, endIndex),
    totalItems,
    totalPages,
    currentPage,
    pageSize: safeSize,
    startIndex,
    endIndex,
    hasPrev: currentPage > 1,
    hasNext: currentPage < totalPages,
  };
}

export interface VirtualWindowInput {
  totalItems: number;
  itemHeight: number;
  containerHeight: number;
  scrollTop: number;
  overscan?: number;
}

export interface VirtualWindowRange {
  startIndex: number;
  endIndex: number;
  paddingTop: number;
  paddingBottom: number;
  totalHeight: number;
}

/**
 * Compute visible row window and spacer heights for virtualized tables and lists.
 */
export function computeVirtualWindow({
  totalItems,
  itemHeight,
  containerHeight,
  scrollTop,
  overscan = 5,
}: VirtualWindowInput): VirtualWindowRange {
  if (totalItems <= 0 || itemHeight <= 0) {
    return {
      startIndex: 0,
      endIndex: 0,
      paddingTop: 0,
      paddingBottom: 0,
      totalHeight: 0,
    };
  }

  const safeScrollTop = Math.max(0, scrollTop);
  const safeContainerHeight = Math.max(itemHeight, containerHeight);
  const visibleCount = Math.ceil(safeContainerHeight / itemHeight);

  const rawStart = Math.floor(safeScrollTop / itemHeight);
  const startIndex = Math.max(0, rawStart - overscan);
  const endIndex = Math.min(totalItems, rawStart + visibleCount + overscan);

  const totalHeight = totalItems * itemHeight;
  const paddingTop = startIndex * itemHeight;
  const paddingBottom = Math.max(0, totalHeight - endIndex * itemHeight);

  return {
    startIndex,
    endIndex,
    paddingTop,
    paddingBottom,
    totalHeight,
  };
}

/**
 * Resolve root-relative public asset URL.
 */
export function buildPublicAssetUrl(relativePath: string): string {
  return relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
}

/**
 * Pick WebP when the canvas encoder genuinely supports it, otherwise fall back safely to JPEG.
 */
export function encodeCanvasOptimizedDataUrl(
  canvas: HTMLCanvasElement,
  quality = 0.68
): string {
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
  } catch {
    // Fall back to JPEG
  }
  return canvas.toDataURL('image/jpeg', quality);
}
