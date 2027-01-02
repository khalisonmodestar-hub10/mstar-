import { useEffect, useMemo, useRef, useState } from 'react';
import { detectKeyboardTransition } from '../utils/roomLogger.ts';

export interface KeyboardTransitionInfo {
  event: 'opened' | 'closed' | null;
  isOpen: boolean;
  logMessage: string | null;
}

interface UseMobileKeyboardViewportOptions {
  /** Called whenever a keyboard open/close transition is detected. */
  onTransition?: (info: KeyboardTransitionInfo) => void;
  /** Called right after the viewport shrinks because the keyboard opened. */
  onKeyboardOpened?: () => void;
}

/**
 * Tracks mobile viewport height via `window.visualViewport` (falling back to
 * `100dvh`) so fixed room shells keep the video pinned at the top, shrink only
 * the chat list, and keep the composer directly above the soft keyboard.
 */
export function useMobileKeyboardViewport(
  options: UseMobileKeyboardViewportOptions = {},
) {
  const [isMobileLayout, setIsMobileLayout] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : true,
  );
  const [viewportMetrics, setViewportMetrics] = useState<{
    height: number | null;
    offsetTop: number;
  }>({ height: null, offsetTop: 0 });
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  const inputFocusedRef = useRef(false);
  const baselineHeightRef = useRef<number>(0);
  const prevHeightRef = useRef<number>(0);
  const prevWidthRef = useRef<number>(0);
  const keyboardOpenRef = useRef(false);
  const onTransitionRef = useRef(options.onTransition);
  onTransitionRef.current = options.onTransition;
  const onKeyboardOpenedRef = useRef(options.onKeyboardOpened);
  onKeyboardOpenedRef.current = options.onKeyboardOpened;

  // Track mobile (< 1024px) breakpoint so desktop layouts stay untouched
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileLayout(mql.matches);
    sync();
    mql.addEventListener('change', sync);
    return () => mql.removeEventListener('change', sync);
  }, []);

  // Lock document/body scrolling while a fixed mobile room view is active
  useEffect(() => {
    if (!isMobileLayout || typeof document === 'undefined') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    window.scrollTo(0, 0);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isMobileLayout]);

  // Monitor visualViewport API (with 100dvh CSS fallback) for keyboard open/close
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;

    const getWidth = () => Math.round(vv ? vv.width : window.innerWidth);
    const getHeight = () => Math.round(vv ? vv.height : window.innerHeight);
    const getOffsetTop = () => Math.round(vv ? vv.offsetTop : 0);

    const initWidth = getWidth();
    const initHeight = getHeight();
    prevWidthRef.current = initWidth;
    prevHeightRef.current = initHeight;
    baselineHeightRef.current = initHeight;
    setViewportMetrics({ height: initHeight, offsetTop: getOffsetTop() });

    const handleViewportUpdate = () => {
      const nextWidth = getWidth();
      const nextHeight = getHeight();
      const nextOffsetTop = getOffsetTop();
      const prevHeight = prevHeightRef.current;

      // Orientation change or window width resize resets the baseline height
      if (Math.abs(nextWidth - prevWidthRef.current) > 80) {
        prevWidthRef.current = nextWidth;
        baselineHeightRef.current = nextHeight;
        prevHeightRef.current = nextHeight;
        keyboardOpenRef.current = false;
        setIsKeyboardOpen(false);
        setViewportMetrics({ height: nextHeight, offsetTop: nextOffsetTop });
        return;
      }

      const result = detectKeyboardTransition({
        baselineHeight: baselineHeightRef.current,
        prevHeight,
        nextHeight,
        wasOpen: keyboardOpenRef.current,
        isInputFocused: inputFocusedRef.current,
      });

      baselineHeightRef.current = result.nextBaselineHeight;
      prevHeightRef.current = nextHeight;
      setViewportMetrics({ height: nextHeight, offsetTop: nextOffsetTop });

      if (result.isOpen !== keyboardOpenRef.current) {
        keyboardOpenRef.current = result.isOpen;
        setIsKeyboardOpen(result.isOpen);
      }

      if (result.logMessage || result.event) {
        onTransitionRef.current?.({
          event: result.event,
          isOpen: result.isOpen,
          logMessage: result.logMessage,
        });
        if (result.event === 'opened') {
          window.requestAnimationFrame(() => {
            onKeyboardOpenedRef.current?.();
          });
        }
      }
    };

    if (vv) {
      vv.addEventListener('resize', handleViewportUpdate);
      vv.addEventListener('scroll', handleViewportUpdate);
    }
    window.addEventListener('resize', handleViewportUpdate);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', handleViewportUpdate);
        vv.removeEventListener('scroll', handleViewportUpdate);
      }
      window.removeEventListener('resize', handleViewportUpdate);
    };
  }, []);

  const mobileShellStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!isMobileLayout) return undefined;
    return {
      height: viewportMetrics.height ? `${viewportMetrics.height}px` : '100dvh',
      top: `${viewportMetrics.offsetTop}px`,
    };
  }, [isMobileLayout, viewportMetrics.height, viewportMetrics.offsetTop]);

  const setInputFocused = (focused: boolean) => {
    inputFocusedRef.current = focused;
  };

  return {
    isMobileLayout,
    isKeyboardOpen,
    viewportHeight: viewportMetrics.height,
    mobileShellStyle,
    setInputFocused,
  };
}
