import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectDevicePlatform,
  resolveInstallAction,
  resolveStandaloneState,
} from './pwaInstall';

test('detectDevicePlatform distinguishes iOS, iPadOS, Android, and desktop user agents', () => {
  assert.equal(
    detectDevicePlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15'
    ),
    'ios'
  );
  assert.equal(
    detectDevicePlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5),
    'ios'
  );
  assert.equal(
    detectDevicePlatform(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36'
    ),
    'android'
  );
  assert.equal(
    detectDevicePlatform(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0'
    ),
    'desktop'
  );
});

test('resolveStandaloneState detects standalone display mode across Android and iOS', () => {
  assert.equal(resolveStandaloneState(true, false), true);
  assert.equal(resolveStandaloneState(false, true), true);
  assert.equal(resolveStandaloneState(false, false), false);
});

test('resolveInstallAction hides button only when installed and selects native or guided flow', () => {
  assert.equal(
    resolveInstallAction({
      isInstalled: true,
      hasDeferredPrompt: true,
      platform: 'android',
    }),
    'hidden'
  );
  assert.equal(
    resolveInstallAction({
      isInstalled: false,
      hasDeferredPrompt: true,
      platform: 'android',
    }),
    'native_prompt'
  );
  assert.equal(
    resolveInstallAction({
      isInstalled: false,
      hasDeferredPrompt: false,
      platform: 'ios',
    }),
    'ios_guide'
  );
  assert.equal(
    resolveInstallAction({
      isInstalled: false,
      hasDeferredPrompt: false,
      platform: 'android',
    }),
    'browser_guide'
  );
});
