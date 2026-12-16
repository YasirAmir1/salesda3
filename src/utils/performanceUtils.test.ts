import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicAssetUrl,
  computeVirtualWindow,
  dedupeInFlight,
  paginateItems,
  RequestTimeoutError,
  withTimeout,
} from './performanceUtils';

test('withTimeout resolves value before deadline and rejects cleanly after timeout', async () => {
  const fast = await withTimeout(Promise.resolve('ok'), 200);
  assert.equal(fast, 'ok');

  const slow = new Promise<string>((resolve) => {
    setTimeout(() => resolve('late'), 250);
  });

  await assert.rejects(
    () => withTimeout(slow, 30, 'انتهت المهلة'),
    (err: unknown) => err instanceof RequestTimeoutError && err.message === 'انتهت المهلة'
  );
});

test('dedupeInFlight shares concurrent promise per key and cleans up after completion', async () => {
  const registry = new Map<string, Promise<number>>();
  let calls = 0;

  const task = () => {
    const invocationId = ++calls;
    return new Promise<number>((resolve) => {
      setTimeout(() => resolve(invocationId), 25);
    });
  };

  const [a, b, c] = await Promise.all([
    dedupeInFlight(registry, 'cat:milk', task),
    dedupeInFlight(registry, 'cat:milk', task),
    dedupeInFlight(registry, 'cat:cheese', task),
  ]);

  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(calls, 2);
  assert.equal(registry.size, 0);

  const next = await dedupeInFlight(registry, 'cat:milk', task);
  assert.equal(next, 3);
});

test('paginateItems clamps pages cleanly and calculates accurate slices and flags', () => {
  const source = Array.from({ length: 55 }, (_, i) => i + 1);

  const p1 = paginateItems(source, 1, 20);
  assert.equal(p1.totalPages, 3);
  assert.equal(p1.currentPage, 1);
  assert.deepEqual(p1.items, source.slice(0, 20));
  assert.equal(p1.hasPrev, false);
  assert.equal(p1.hasNext, true);

  const p3 = paginateItems(source, 99, 20);
  assert.equal(p3.currentPage, 3);
  assert.equal(p3.items.length, 15);
  assert.equal(p3.startIndex, 40);
  assert.equal(p3.endIndex, 55);
  assert.equal(p3.hasPrev, true);
  assert.equal(p3.hasNext, false);

  const empty = paginateItems([], 2, 10);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.currentPage, 1);
  assert.equal(empty.items.length, 0);
});

test('computeVirtualWindow computes accurate visible slices and spacer heights', () => {
  const win = computeVirtualWindow({
    totalItems: 200,
    itemHeight: 48,
    containerHeight: 480,
    scrollTop: 480,
    overscan: 2,
  });

  // rawStart = 10 -> startIndex = 8; visible = 10 -> endIndex = 22
  assert.equal(win.startIndex, 8);
  assert.equal(win.endIndex, 22);
  assert.equal(win.paddingTop, 8 * 48);
  assert.equal(win.paddingBottom, (200 - 22) * 48);
  assert.equal(win.totalHeight, 200 * 48);

  const empty = computeVirtualWindow({
    totalItems: 0,
    itemHeight: 48,
    containerHeight: 480,
    scrollTop: 0,
  });
  assert.equal(empty.startIndex, 0);
  assert.equal(empty.endIndex, 0);
  assert.equal(empty.totalHeight, 0);
});

test('buildPublicAssetUrl resolves root-relative asset URLs', () => {
  assert.equal(
    buildPublicAssetUrl('/assets/aistudio/SDA_d8507cf2.JPG'),
    '/assets/aistudio/SDA_d8507cf2.JPG'
  );
  assert.equal(
    buildPublicAssetUrl('assets/aistudio/SDA_d8507cf2.JPG'),
    '/assets/aistudio/SDA_d8507cf2.JPG'
  );
});
