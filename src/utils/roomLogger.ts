export type LogCategory =
  | 'file'
  | 'video'
  | 'error'
  | 'keyboard'
  | 'room'
  | 'member'
  | 'chat';

export interface RoomLogEntry {
  id: number;
  timestamp: string;
  category: LogCategory;
  message: string;
}

export const MAX_LOG_ENTRIES = 200;
export const KEYBOARD_HEIGHT_THRESHOLD = 100;

const MEDIA_ERROR_NAMES: Record<number, string> = {
  1: 'MEDIA_ERR_ABORTED',
  2: 'MEDIA_ERR_NETWORK',
  3: 'MEDIA_ERR_DECODE',
  4: 'MEDIA_ERR_SRC_NOT_SUPPORTED',
};

export function formatLogTimestamp(date: Date = new Date()): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(
    date.getMilliseconds(),
    3,
  )}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatLogDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
}

export function formatTimeAndDuration(currentTime: number, duration: number): string {
  const cur = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;
  const dur = Number.isFinite(duration) && duration >= 0 ? duration : 0;
  return `${formatLogDuration(cur)} / ${formatLogDuration(dur)} (${cur.toFixed(1)}s / ${dur.toFixed(1)}s)`;
}

export function describeMediaError(
  error: { code?: number | null; message?: string | null } | null | undefined,
): string {
  if (!error) {
    return 'code=UNKNOWN message=Video playback failed with no MediaError details';
  }
  const code = typeof error.code === 'number' ? error.code : 0;
  const codeName = MEDIA_ERROR_NAMES[code] ?? 'MEDIA_ERR_UNKNOWN';
  const rawMessage = typeof error.message === 'string' ? error.message.trim() : '';
  const message = rawMessage.length > 0 ? rawMessage : 'No error message provided by browser';
  return `code=${code} (${codeName}) message=${message}`;
}

export function appendLogEntry(
  entries: RoomLogEntry[],
  next: Omit<RoomLogEntry, 'id' | 'timestamp'> & { id: number; timestamp?: string },
  maxEntries: number = MAX_LOG_ENTRIES,
): RoomLogEntry[] {
  const entry: RoomLogEntry = {
    id: next.id,
    timestamp: next.timestamp ?? formatLogTimestamp(),
    category: next.category,
    message: next.message,
  };
  const updated = [...entries, entry];
  if (updated.length <= maxEntries) {
    return updated;
  }
  return updated.slice(updated.length - maxEntries);
}

export function formatLogAsText(entries: RoomLogEntry[], roomLabel?: string): string {
  const header = roomLabel
    ? `Mstar Room Debug Log — ${roomLabel} (${entries.length} entries)`
    : `Mstar Room Debug Log (${entries.length} entries)`;
  if (entries.length === 0) {
    return `${header}\n(empty)`;
  }
  const lines = entries.map(
    (entry) => `[${entry.timestamp}] [${entry.category.toUpperCase()}] ${entry.message}`,
  );
  return `${header}\n${lines.join('\n')}`;
}

export interface KeyboardTransitionInput {
  baselineHeight: number;
  prevHeight: number;
  nextHeight: number;
  wasOpen: boolean;
  isInputFocused: boolean;
  threshold?: number;
}

export interface KeyboardTransitionResult {
  isOpen: boolean;
  nextBaselineHeight: number;
  event: 'opened' | 'closed' | null;
  logMessage: string | null;
}

export function detectKeyboardTransition({
  baselineHeight,
  prevHeight,
  nextHeight,
  wasOpen,
  isInputFocused,
  threshold = KEYBOARD_HEIGHT_THRESHOLD,
}: KeyboardTransitionInput): KeyboardTransitionResult {
  const nextBaselineHeight = Math.max(baselineHeight, nextHeight);
  const dropFromBaseline = nextBaselineHeight - nextHeight;
  const effectiveThreshold = isInputFocused ? Math.min(threshold, 60) : threshold;
  const isOpen = dropFromBaseline >= effectiveThreshold;

  if (isOpen && !wasOpen) {
    const delta = nextHeight - prevHeight;
    return {
      isOpen: true,
      nextBaselineHeight,
      event: 'opened',
      logMessage: `Keyboard opened: height ${prevHeight}px -> ${nextHeight}px (delta ${delta}px)`,
    };
  }

  if (!isOpen && wasOpen) {
    const delta = nextHeight - prevHeight;
    const sign = delta >= 0 ? '+' : '';
    return {
      isOpen: false,
      nextBaselineHeight,
      event: 'closed',
      logMessage: `Keyboard closed: height ${prevHeight}px -> ${nextHeight}px (delta ${sign}${delta}px)`,
    };
  }

  return {
    isOpen,
    nextBaselineHeight,
    event: null,
    logMessage: null,
  };
}
