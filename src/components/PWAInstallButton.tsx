import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import type { Language } from '../shared/types.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  lang: Language;
}

const INSTALL_COPY = {
  sw: {
    labelFull: 'Sakinisha App',
    labelShort: 'Sakinisha',
    iosTitle: 'Sakinisha Mstar kwenye iPhone',
    iosStep1Prefix: 'Bonyeza kitufe cha',
    iosStep1Strong: 'Share',
    iosStep1Suffix: 'chini ya Safari.',
    iosStep2Prefix: 'Chagua',
    iosStep2Strong: 'Add to Home Screen',
    iosStep2Suffix: 'kisha bonyeza Add.',
    close: 'Funga',
  },
  en: {
    labelFull: 'Install App',
    labelShort: 'Install',
    iosTitle: 'Install Mstar on iPhone',
    iosStep1Prefix: 'Tap',
    iosStep1Strong: 'Share',
    iosStep1Suffix: 'in the Safari toolbar.',
    iosStep2Prefix: 'Tap',
    iosStep2Strong: 'Add to Home Screen',
    iosStep2Suffix: 'to add Mstar.',
    close: 'Close',
  },
} as const;

export function PWAInstallButton({ lang }: PWAInstallButtonProps) {
  const { mode, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const copy = INSTALL_COPY[lang];

  useEffect(() => {
    if (!showIOSGuide) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowIOSGuide(false);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [showIOSGuide]);

  if (mode === 'hidden') {
    return null;
  }

  const handleClick = () => {
    if (mode === 'prompt') {
      void install();
    } else if (mode === 'ios-guide') {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label={copy.labelFull}
        data-testid="pwa-install-button"
        data-install-mode={mode}
        className="min-h-[38px] px-2.5 sm:px-3.5 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F1EA]"
      >
        <Download className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
        <span className="sm:hidden">{copy.labelShort}</span>
        <span className="hidden sm:inline">{copy.labelFull}</span>
      </button>

      {showIOSGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#060A14]/80 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mstar-ios-install-title"
            data-testid="ios-install-guide"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#141F36] border border-white/12 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_20px_50px_rgba(0,0,0,0.6)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <h2
                  id="mstar-ios-install-title"
                  className="font-display text-lg font-semibold text-[#F4F1EA] leading-snug"
                >
                  {copy.iosTitle}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={copy.close}
                  className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 text-[#F4F1EA] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="space-y-3 text-sm text-[#E5E2DA]">
                <li className="flex items-center gap-3 rounded-2xl bg-[#0B1221]/85 border border-white/8 p-3">
                  <span className="w-9 h-9 rounded-xl bg-[#F2C15A]/15 text-[#F2C15A] flex items-center justify-center shrink-0">
                    <Share className="w-4 h-4" />
                  </span>
                  <span className="leading-snug">
                    1. {copy.iosStep1Prefix}{' '}
                    <strong className="font-semibold text-[#F4F1EA]">{copy.iosStep1Strong}</strong>{' '}
                    {copy.iosStep1Suffix}
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-2xl bg-[#0B1221]/85 border border-white/8 p-3">
                  <span className="w-9 h-9 rounded-xl bg-[#F2C15A]/15 text-[#F2C15A] flex items-center justify-center shrink-0">
                    <PlusSquare className="w-4 h-4" />
                  </span>
                  <span className="leading-snug">
                    2. {copy.iosStep2Prefix}{' '}
                    <strong className="font-semibold text-[#F4F1EA]">{copy.iosStep2Strong}</strong>{' '}
                    {copy.iosStep2Suffix}
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[44px] rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-sm font-semibold cursor-pointer transition-colors"
              >
                {copy.close}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
