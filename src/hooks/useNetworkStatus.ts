import { useCallback, useEffect, useRef, useState } from 'react';
import { PING_INTERVAL_MS, pingAppOrigin } from '../utils/networkStatus.ts';

export interface NetworkStatusState {
  isOnline: boolean;
  isChecking: boolean;
  checkNow: () => Promise<boolean>;
}

/**
 * Monitors real internet reachability by pinging the app origin with HEAD
 * on load, every 15 seconds, on window online/offline events, and when the tab
 * returns to the foreground. Only marks Offline when the ping actually fails.
 */
export function useNetworkStatus(): NetworkStatusState {
  // Start optimistically online so we never flash "Offline mode" before the first ping completes.
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);

  const checkNow = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') {
      return true;
    }

    const seq = ++requestSeqRef.current;
    if (mountedRef.current) {
      setIsChecking(true);
    }

    const reachable = await pingAppOrigin(
      (input, init) => fetch(input, init),
      { origin: window.location.origin },
    );

    if (mountedRef.current && seq === requestSeqRef.current) {
      setIsOnline(reachable);
      setIsChecking(false);
    }
    return reachable;
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    // Immediate ping on load
    void checkNow();

    // Poll every 15 seconds
    const intervalId = window.setInterval(() => {
      void checkNow();
    }, PING_INTERVAL_MS);

    // React instantly to browser online/offline events by verifying via real HEAD ping
    const handleOnline = () => {
      void checkNow();
    };
    const handleOffline = () => {
      void checkNow();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkNow();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      mountedRef.current = false;
      window.clearInterval(intervalId);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [checkNow]);

  return { isOnline, isChecking, checkNow };
}
