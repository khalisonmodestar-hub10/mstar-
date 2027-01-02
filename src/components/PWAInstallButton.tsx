import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, MoreVertical, PlusSquare, Share, X } from 'lucide-react';
import type { Language } from '../shared/types.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  lang: Language;
  className?: string;
}

const INSTALL_COPY = {
  sw: {
    label: 'Install App',
    iosTitle: 'Install App (iPhone)',
    iosStep1: 'Bonyeza Share chini ya Safari.',
    iosStep2: 'Chagua Add to Home Screen.',
    androidTitle: 'Install App',
    androidStep1: 'Chrome menu ⋮ > Install app / Add to Home screen',
    androidStep2: 'Thibitisha ili Mstar ionekane kwenye skrini kuu.',
    close: 'Funga',
  },
  en: {
    label: 'Install App',
    iosTitle: 'Install App (iPhone)',
    iosStep1: 'Tap Share in Safari.',
    iosStep2: 'Choose Add to Home Screen.',
    androidTitle: 'Install App',
    androidStep1: 'Chrome menu ⋮ > Install app / Add to Home screen',
    androidStep2: 'Confirm to add Mstar to your home screen.',
    close: 'Close',
  },
} as const;

export function PWAInstallButton({ lang, className = '' }: PWAInstallButtonProps) {
  const { mode, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const copy = INSTALL_COPY[lang];

  useEffect(() => {
    if (!showGuide) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowGuide(false);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [showGuide]);

  if (mode === 'hidden') {
    return null;
  }

  const handleClick = () => {
    if (mode === 'prompt') {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  const isIOSGuide = mode === 'ios-guide';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label={copy.label}
        data-testid="pwa-install-button"
        data-install-mode={mode}
        className={`min-h-[42px] px-4 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F1EA] ${className}`}
      >
        <Download className="w-4 h-4 shrink-0" strokeWidth={2.3} />
        <span>{copy.label}</span>
      </button>

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#060A14]/80 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mstar-install-guide-title"
            data-testid="install-guide-dialog"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#141F36] border border-white/12 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_20px_50px_rgba(0,0,0,0.6)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <h2
                  id="mstar-install-guide-title"
                  className="font-display text-lg font-semibold text-[#F4F1EA] leading-snug"
                >
                  {isIOSGuide ? copy.iosTitle : copy.androidTitle}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label={copy.close}
                  className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 text-[#F4F1EA] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="space-y-3 text-sm text-[#E5E2DA]">
                <li className="flex items-center gap-3 rounded-2xl bg-[#0B1221]/85 border border-white/8 p-3">
                  <span className="w-9 h-9 rounded-xl bg-[#F2C15A]/15 text-[#F2C15A] flex items-center justify-center shrink-0">
                    {isIOSGuide ? (
                      <Share className="w-4 h-4" />
                    ) : (
                      <MoreVertical className="w-4 h-4" />
                    )}
                  </span>
                  <span className="leading-snug">
                    1. {isIOSGuide ? copy.iosStep1 : copy.androidStep1}
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-2xl bg-[#0B1221]/85 border border-white/8 p-3">
                  <span className="w-9 h-9 rounded-xl bg-[#F2C15A]/15 text-[#F2C15A] flex items-center justify-center shrink-0">
                    <PlusSquare className="w-4 h-4" />
                  </span>
                  <span className="leading-snug">
                    2. {isIOSGuide ? copy.iosStep2 : copy.androidStep2}
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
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
