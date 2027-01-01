import { listRooms, type UserRoom } from './roomsService.ts';
import { readContinueWatching, type ContinueWatchingEntry } from '../utils/continueWatching.ts';
import { isStandaloneDisplayMode } from '../utils/pwaDetect.ts';
import type { SimpleStorage } from '../utils/ownerMode.ts';

export type InstallMode = 'standalone' | 'browser';

export interface AdminStats {
  totalUsers: number;
  usernames: string[];
  totalRooms: number;
  rooms: UserRoom[];
  totalClips: number;
  clipNames: string[];
  continueWatching: ContinueWatchingEntry | null;
  installMode: InstallMode;
  /** Reserved for Supabase Presence later (null when running locally). */
  onlineNow: number | null;
}

const DISPLAY_NAME_KEY = 'mstar_display_name';
const CLIPS_KEY = 'mstar_clips';

interface StoredClipLike {
  title?: unknown;
  isUploaded?: unknown;
}

function getDefaultStorage(): SimpleStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readSavedUsernames(storage?: SimpleStorage | null): string[] {
  const store = storage ?? getDefaultStorage();
  if (!store) return [];

  try {
    const rawName = store.getItem(DISPLAY_NAME_KEY)?.trim();
    if (!rawName) return [];
    return [rawName];
  } catch {
    return [];
  }
}

export function readUploadedClipNames(storage?: SimpleStorage | null): string[] {
  const store = storage ?? getDefaultStorage();
  if (!store) return [];

  try {
    const raw = store.getItem(CLIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((item): item is StoredClipLike => Boolean(item) && typeof item === 'object')
      .filter((item) => item.isUploaded === true && typeof item.title === 'string' && item.title.trim().length > 0)
      .map((item) => (item.title as string).trim());
  } catch {
    return [];
  }
}

export interface StatsServiceOptions {
  storage?: SimpleStorage | null;
  listRoomsFn?: () => Promise<UserRoom[]>;
  detectStandaloneFn?: () => boolean;
}

function detectStandaloneBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const matchMediaStandalone =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false;
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { standalone?: boolean }) : undefined;
  return isStandaloneDisplayMode(matchMediaStandalone, nav?.standalone);
}

/**
 * Swappable stats data layer.
 * Currently reads real local state from localStorage + roomsService.
 * Swap `getStats` to query Supabase for all users, all rooms, and online presence later.
 */
export async function getStats(options?: StatsServiceOptions): Promise<AdminStats> {
  const storage = options?.storage ?? getDefaultStorage();
  const roomsLoader = options?.listRoomsFn ?? listRooms;
  const detectStandalone = options?.detectStandaloneFn ?? detectStandaloneBrowser;

  const usernames = readSavedUsernames(storage);
  const rooms = await roomsLoader();
  const clipNames = readUploadedClipNames(storage);
  const continueWatching = readContinueWatching(storage);

  let standalone = false;
  try {
    standalone = Boolean(detectStandalone());
  } catch {
    standalone = false;
  }

  return {
    totalUsers: usernames.length,
    usernames,
    totalRooms: rooms.length,
    rooms,
    totalClips: clipNames.length,
    clipNames,
    continueWatching,
    installMode: standalone ? 'standalone' : 'browser',
    onlineNow: null,
  };
}

export const statsService = {
  getStats,
};
