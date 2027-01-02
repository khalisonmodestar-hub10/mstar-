import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initPWAInstallCapture } from './hooks/usePWAInstall.ts';
import {
  readLastReloadedScript,
  shouldReloadOnControllerChange,
  writeLastReloadedScript,
} from './utils/swUpdate.ts';

initPWAInstallCapture();

const SW_UPDATE_INTERVAL_MS = 30 * 60 * 1000;

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const hadControllerAtStart = Boolean(navigator.serviceWorker.controller);
  let hasReloadedInMemory = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const nextScriptUrl = navigator.serviceWorker.controller?.scriptURL || '';
    const lastReloadedScriptUrl = readLastReloadedScript();
    if (
      shouldReloadOnControllerChange({
        hadControllerAtStart,
        hasReloadedInMemory,
        nextScriptUrl,
        lastReloadedScriptUrl,
      })
    ) {
      hasReloadedInMemory = true;
      writeLastReloadedScript(nextScriptUrl);
      window.location.reload();
    }
  });

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      void registration.update().catch(() => undefined);

      window.setInterval(() => {
        void registration.update().catch(() => undefined);
      }, SW_UPDATE_INTERVAL_MS);

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void registration.update().catch(() => undefined);
        }
      });
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
