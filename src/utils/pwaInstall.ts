export type DevicePlatform = 'ios' | 'android' | 'desktop';

export type InstallActionMode =
  | 'hidden'
  | 'native_prompt'
  | 'ios_guide'
  | 'browser_guide';

export function detectDevicePlatform(
  userAgent: string,
  maxTouchPoints = 0
): DevicePlatform {
  const ua = (userAgent || '').toLowerCase();
  const isIOSUA = /iphone|ipad|ipod/.test(ua);
  // Modern iPadOS reports Macintosh in UA with touch support
  const isIPadOS = /macintosh/.test(ua) && maxTouchPoints > 1;
  if (isIOSUA || isIPadOS) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

export function resolveStandaloneState(
  matchStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchStandalone || navigatorStandalone === true);
}

export function resolveInstallAction(params: {
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  platform: DevicePlatform;
}): InstallActionMode {
  if (params.isInstalled) {
    return 'hidden';
  }
  if (params.hasDeferredPrompt) {
    return 'native_prompt';
  }
  if (params.platform === 'ios') {
    return 'ios_guide';
  }
  return 'browser_guide';
}
