import { RefreshCw, WifiOff } from 'lucide-react';
import { UI_COPY } from '../shared/mstarData.ts';
import type { Language } from '../shared/types.ts';

interface OfflineBannerProps {
  lang: Language;
  isChecking: boolean;
  onRetry: () => void;
}

export function OfflineBanner({ lang, isChecking, onRetry }: OfflineBannerProps) {
  const copy = UI_COPY[lang];

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-banner"
      className="fixed bottom-[70px] md:bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-1.5rem)] px-3.5 py-2 rounded-2xl bg-[#141F36]/95 backdrop-blur-md border border-[#F2C15A]/35 shadow-[0_12px_32px_rgba(0,0,0,0.45)] flex items-center gap-3"
    >
      <span className="flex items-center gap-2 text-xs font-medium text-[#F4F1EA] whitespace-nowrap">
        <WifiOff className="w-3.5 h-3.5 text-[#F2C15A] shrink-0" />
        <span>{copy.wsOffline}</span>
      </span>
      <button
        type="button"
        onClick={onRetry}
        disabled={isChecking}
        data-testid="offline-retry-button"
        className="min-h-[30px] px-2.5 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] disabled:opacity-60 text-[#0B1221] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#F4F1EA]"
      >
        <RefreshCw className={`w-3 h-3 ${isChecking ? 'animate-spin' : ''}`} />
        <span>{copy.networkRetry}</span>
      </button>
    </div>
  );
}
