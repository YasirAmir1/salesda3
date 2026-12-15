import { useCallback, useEffect, useState } from 'react';
import {
  detectDevicePlatform,
  resolveInstallAction,
  resolveStandaloneState,
  type DevicePlatform,
} from '../utils/pwaInstall';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [platform, setPlatform] = useState<DevicePlatform>('desktop');

  useEffect(() => {
    const standaloneMedia = window.matchMedia('(display-mode: standalone)');
    const navStandalone = (
      window.navigator as unknown as { standalone?: boolean }
    ).standalone;

    const updateInstalledState = () => {
      setIsInstalled(
        resolveStandaloneState(standaloneMedia.matches, navStandalone)
      );
    };

    updateInstalledState();
    setPlatform(
      detectDevicePlatform(
        window.navigator.userAgent,
        window.navigator.maxTouchPoints || 0
      )
    );

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    standaloneMedia.addEventListener?.('change', updateInstalledState);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
      standaloneMedia.removeEventListener?.('change', updateInstalledState);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const actionMode = resolveInstallAction({
    isInstalled,
    hasDeferredPrompt: Boolean(deferredPrompt),
    platform,
  });

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS: platform === 'ios',
    platform,
    actionMode,
    install,
  };
}
