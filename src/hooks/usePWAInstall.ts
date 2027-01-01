import { useCallback, useEffect, useRef, useState } from 'react';
import { trackEvent } from '../utils/analytics.ts';
import {
  getInstallActionMode,
  isIOSSafariDevice,
  isStandaloneDisplayMode,
  type PWAInstallMode,
} from '../utils/pwaDetect.ts';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PWAInstallState {
  mode: PWAInstallMode;
  isInstalled: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  install: () => Promise<boolean>;
}

export function usePWAInstall(): PWAInstallState {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const trackedInstallRef = useRef(false);

  const trackInstalledOnce = useCallback(() => {
    if (trackedInstallRef.current) return;
    trackedInstallRef.current = true;
    trackEvent('app_installed');
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const navStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone;

    const syncInstalled = () => {
      setIsInstalled(isStandaloneDisplayMode(standaloneQuery.matches, navStandalone));
    };
    syncInstalled();

    setIsIOS(
      isIOSSafariDevice(
        window.navigator.userAgent,
        window.navigator.maxTouchPoints,
        window.navigator.platform,
      ),
    );

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      trackInstalledOnce();
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    standaloneQuery.addEventListener('change', syncInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      standaloneQuery.removeEventListener('change', syncInstalled);
    };
  }, [trackInstalledOnce]);

  const install = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      trackInstalledOnce();
      return true;
    }
    return false;
  }, [deferredPrompt, trackInstalledOnce]);

  const mode = getInstallActionMode({
    isInstalled,
    hasDeferredPrompt: Boolean(deferredPrompt),
    isIOS,
  });

  return {
    mode,
    isInstalled,
    isInstallable: Boolean(deferredPrompt),
    isIOS,
    install,
  };
}
