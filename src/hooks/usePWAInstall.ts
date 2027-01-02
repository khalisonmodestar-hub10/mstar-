import { useCallback, useEffect, useState } from 'react';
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

// Shared module-level capture so beforeinstallprompt is never missed
// even if it fires while the user is still on the LanguageScreen.
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let cachedInstalled = false;
let hasTrackedInstall = false;
let listenersInitialized = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  for (const listener of subscribers) {
    listener();
  }
}

function trackInstalledOnce() {
  if (hasTrackedInstall) return;
  hasTrackedInstall = true;
  trackEvent('app_installed');
}

export function initPWAInstallCapture(): void {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;

  const standaloneQuery = window.matchMedia('(display-mode: standalone)');
  const navStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone;

  cachedInstalled = isStandaloneDisplayMode(standaloneQuery.matches, navStandalone);

  const handleBeforeInstallPrompt = (event: Event) => {
    event.preventDefault();
    cachedDeferredPrompt = event as BeforeInstallPromptEvent;
    notifySubscribers();
  };

  const handleAppInstalled = () => {
    cachedInstalled = true;
    cachedDeferredPrompt = null;
    trackInstalledOnce();
    notifySubscribers();
  };

  const handleStandaloneChange = () => {
    cachedInstalled = isStandaloneDisplayMode(standaloneQuery.matches, navStandalone);
    notifySubscribers();
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);
  standaloneQuery.addEventListener('change', handleStandaloneChange);
}

// Initialize immediately when module loads in the browser.
if (typeof window !== 'undefined') {
  initPWAInstallCapture();
}

export function usePWAInstall(): PWAInstallState {
  const [, setVersion] = useState(0);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    initPWAInstallCapture();

    setIsIOS(
      isIOSSafariDevice(
        window.navigator.userAgent,
        window.navigator.maxTouchPoints,
        window.navigator.platform,
      ),
    );

    const onUpdate = () => setVersion((v) => v + 1);
    subscribers.add(onUpdate);
    // Sync immediately in case prompt fired before mount
    onUpdate();
    return () => {
      subscribers.delete(onUpdate);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    const promptEvent = cachedDeferredPrompt;
    if (!promptEvent) return false;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      cachedDeferredPrompt = null;
      if (outcome === 'accepted') {
        cachedInstalled = true;
        trackInstalledOnce();
        notifySubscribers();
        return true;
      }
      notifySubscribers();
      return false;
    } catch {
      cachedDeferredPrompt = null;
      notifySubscribers();
      return false;
    }
  }, []);

  const mode = getInstallActionMode({
    isInstalled: cachedInstalled,
    hasDeferredPrompt: Boolean(cachedDeferredPrompt),
    isIOS,
  });

  return {
    mode,
    isInstalled: cachedInstalled,
    isInstallable: Boolean(cachedDeferredPrompt),
    isIOS,
    install,
  };
}
