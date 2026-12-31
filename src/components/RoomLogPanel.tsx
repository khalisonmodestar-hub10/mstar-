import { useEffect, useRef, useState } from 'react';
import { Check, Copy, LogOut, Trash2, X } from 'lucide-react';
import type { Language } from '../shared/types.ts';
import {
  MAX_LOG_ENTRIES,
  formatLogAsText,
  type LogCategory,
  type RoomLogEntry,
} from '../utils/roomLogger.ts';

interface RoomLogPanelProps {
  open: boolean;
  lang: Language;
  roomLabel: string;
  entries: RoomLogEntry[];
  onClear: () => void;
  onClose: () => void;
  onExitOwner?: () => void;
}

const LOG_COPY = {
  sw: {
    title: 'Log ya Chumba',
    subtitle: `Maingizo ${MAX_LOG_ENTRIES} ya mwisho`,
    copy: 'Copy log',
    copied: 'Imenakiliwa',
    clear: 'Clear',
    close: 'Funga',
    empty: 'Hakuna kumbukumbu bado.',
    exitOwner: 'Toka Owner',
  },
  en: {
    title: 'Room Log',
    subtitle: `Last ${MAX_LOG_ENTRIES} entries`,
    copy: 'Copy log',
    copied: 'Copied',
    clear: 'Clear',
    close: 'Close',
    empty: 'No log entries yet.',
    exitOwner: 'Toka Owner',
  },
} as const;

const CATEGORY_STYLE: Record<LogCategory, string> = {
  file: 'text-[#F2C15A] border-[#F2C15A]/30 bg-[#F2C15A]/10',
  video: 'text-[#89C2FF] border-[#89C2FF]/30 bg-[#89C2FF]/10',
  error: 'text-[#FF8A8A] border-[#FF8A8A]/35 bg-[#FF8A8A]/12',
  keyboard: 'text-[#C3A6FF] border-[#C3A6FF]/30 bg-[#C3A6FF]/10',
  room: 'text-[#7BE0AD] border-[#7BE0AD]/30 bg-[#7BE0AD]/10',
  member: 'text-[#9ED9CC] border-[#9ED9CC]/30 bg-[#9ED9CC]/10',
  chat: 'text-[#C4CEE0] border-white/15 bg-white/8',
};

function copyTextFallback(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function RoomLogPanel({
  open,
  lang,
  roomLabel,
  entries,
  onClear,
  onClose,
  onExitOwner,
}: RoomLogPanelProps) {
  const copy = LOG_COPY[lang];
  const [copied, setCopied] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [open, entries.length]);

  useEffect(() => {
    if (!open) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!open) return null;

  const handleCopy = async () => {
    const text = formatLogAsText(entries, roomLabel);
    let success = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        success = true;
      } else {
        success = copyTextFallback(text);
      }
    } catch {
      success = copyTextFallback(text);
    }

    if (success) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#060A14]/75 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mstar-room-log-title"
      data-testid="room-log-panel"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl h-[78dvh] sm:h-[72dvh] max-h-[680px] rounded-t-3xl sm:rounded-3xl bg-[#0D1628] border border-white/12 shadow-[0_-12px_40px_rgba(0,0,0,0.6)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 bg-[#141F36] flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between shrink-0">
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <h2
                id="mstar-room-log-title"
                className="font-display text-base sm:text-lg font-semibold text-[#F4F1EA] leading-tight truncate"
              >
                {copy.title}
              </h2>
              <p className="text-[11px] text-[#9AA8C4] tabular-nums truncate">
                {entries.length} / {MAX_LOG_ENTRIES} · {copy.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={copy.close}
              className="sm:hidden w-8 h-8 rounded-full bg-white/8 hover:bg-white/15 text-[#F4F1EA] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              data-testid="copy-log-button"
              className="flex-1 sm:flex-none justify-center min-h-[34px] px-2.5 sm:px-3 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? copy.copied : copy.copy}</span>
            </button>
            <button
              type="button"
              onClick={onClear}
              data-testid="clear-log-button"
              className="flex-1 sm:flex-none justify-center min-h-[34px] px-2.5 sm:px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-[#E5E2DA] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#F7B267]" />
              <span>{copy.clear}</span>
            </button>
            {onExitOwner && (
              <button
                type="button"
                onClick={onExitOwner}
                data-testid="exit-owner-button"
                className="justify-center min-h-[34px] px-2.5 sm:px-3 rounded-xl bg-white/6 hover:bg-white/14 border border-white/10 text-[#C4CEE0] hover:text-[#F4F1EA] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5 text-[#9AA8C4]" />
                <span>{copy.exitOwner}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={copy.close}
              className="hidden sm:flex w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 text-[#F4F1EA] items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Log Entries */}
        <div
          className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 font-mono text-[11px] leading-relaxed space-y-1.5 mstar-scroll"
          data-testid="room-log-entries"
        >
          {entries.length === 0 ? (
            <p className="text-center text-xs font-sans text-[#9AA8C4] py-10">{copy.empty}</p>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg bg-[#101A30] border border-white/6 px-2.5 py-1.5 flex flex-col gap-0.5 sm:flex-row sm:items-start sm:gap-2"
              >
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[#9AA8C4] text-[10px] tabular-nums">{entry.timestamp}</span>
                  <span
                    className={`px-1.5 py-px rounded border text-[9px] font-semibold uppercase tracking-wide ${CATEGORY_STYLE[entry.category]}`}
                  >
                    {entry.category}
                  </span>
                </div>
                <span className="text-[#F4F1EA] min-w-0 flex-1 break-words [overflow-wrap:anywhere] whitespace-pre-wrap">
                  {entry.message}
                </span>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </div>
    </div>
  );
}
