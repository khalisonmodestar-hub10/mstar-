import type { MoodId } from '../shared/types.ts';

export const CONTINUE_WATCHING_KEY = 'mstar_continue_watching';

export interface ContinueWatchingEntry {
  title: string;
  movieId?: string;
  roomMoodId: MoodId;
  positionSec: number;
  durationSec: number;
  isLocalFile?: boolean;
  updatedAt: number;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function getSafeStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function sanitizeContinueWatching(value: unknown): ContinueWatchingEntry | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;

  const validMoods = new Set<MoodId>(['lonely', 'thoughts', 'sleep', 'laugh', 'friends']);
  const roomMoodId: MoodId =
    typeof raw.roomMoodId === 'string' && validMoods.has(raw.roomMoodId as MoodId)
      ? (raw.roomMoodId as MoodId)
      : 'lonely';

  const positionSec =
    typeof raw.positionSec === 'number' && Number.isFinite(raw.positionSec) && raw.positionSec >= 0
      ? Math.floor(raw.positionSec)
      : 0;
  const durationSec =
    typeof raw.durationSec === 'number' && Number.isFinite(raw.durationSec) && raw.durationSec >= 0
      ? Math.floor(raw.durationSec)
      : 0;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now();

  return {
    title,
    movieId: typeof raw.movieId === 'string' && raw.movieId ? raw.movieId : undefined,
    roomMoodId,
    positionSec,
    durationSec,
    isLocalFile: raw.isLocalFile === true,
    updatedAt,
  };
}

export function readContinueWatching(storage?: StorageLike | null): ContinueWatchingEntry | null {
  const store = getSafeStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(CONTINUE_WATCHING_KEY);
    if (!raw) return null;
    return sanitizeContinueWatching(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeContinueWatching(
  entry: ContinueWatchingEntry,
  storage?: StorageLike | null,
): ContinueWatchingEntry | null {
  const clean = sanitizeContinueWatching(entry);
  if (!clean) return null;
  const store = getSafeStorage(storage);
  if (store) {
    try {
      store.setItem(CONTINUE_WATCHING_KEY, JSON.stringify(clean));
    } catch {
      // Ignore quota or private-mode errors
    }
  }
  return clean;
}

export function formatResumeTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function getResumeProgressPct(positionSec: number, durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 0;
  if (!Number.isFinite(positionSec) || positionSec <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((positionSec / durationSec) * 100)));
}
