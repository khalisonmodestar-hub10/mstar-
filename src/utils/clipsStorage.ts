export const CLIPS_STORAGE_KEY = 'mstar_clips';
export const CLIPS_SOUND_STORAGE_KEY = 'mstar_clips_sound';

export interface ClipComment {
  id: string;
  author: string;
  text: string;
  timestamp: string;
}

export interface ClipMetadata {
  id: string;
  title: string;
  author: string;
  posterUrl?: string;
  isUploaded: boolean;
  likes: number;
  likedByMe: boolean;
  comments: ClipComment[];
  createdAt: number;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

export const STARTER_CLIPS: ClipMetadata[] = [
  {
    id: 'starter-rain',
    title: 'Mvua ya Usiku',
    author: 'Mstar',
    posterUrl: '/src/assets/images/movie_rooftop_rain_1798533453015.jpg',
    isUploaded: false,
    likes: 24,
    likedByMe: false,
    comments: [
      {
        id: 'sc-1',
        author: 'Amani',
        text: 'Hii sauti ya mvua inatuliza sana.',
        timestamp: '22:14',
      },
    ],
    createdAt: 1,
  },
  {
    id: 'starter-sea',
    title: 'Bahari ya Nyota',
    author: 'Mstar',
    posterUrl: '/src/assets/images/movie_coastal_night_1798533452460.jpg',
    isUploaded: false,
    likes: 18,
    likedByMe: false,
    comments: [
      {
        id: 'sc-2',
        author: 'Zawadi',
        text: 'Anga zuri sana usiku huu.',
        timestamp: '23:02',
      },
    ],
    createdAt: 2,
  },
  {
    id: 'starter-fire',
    title: 'Moto wa Jioni',
    author: 'Mstar',
    posterUrl: '/src/assets/images/movie_campfire_stories_1798533453126.jpg',
    isUploaded: false,
    likes: 31,
    likedByMe: false,
    comments: [],
    createdAt: 3,
  },
];

function getSafeStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function deriveClipTitle(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  const cleaned = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || filename.trim() || 'Clip';
}

export function readClips(storage?: StorageLike | null): ClipMetadata[] {
  const store = getSafeStorage(storage);
  if (!store) return STARTER_CLIPS;
  try {
    const raw = store.getItem(CLIPS_STORAGE_KEY);
    if (!raw) return STARTER_CLIPS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return STARTER_CLIPS;
    const clean = parsed.filter(
      (item): item is ClipMetadata =>
        Boolean(item) && typeof item === 'object' && typeof item.id === 'string' && typeof item.title === 'string',
    );
    return clean.length > 0 ? clean : STARTER_CLIPS;
  } catch {
    return STARTER_CLIPS;
  }
}

export function writeClips(clips: ClipMetadata[], storage?: StorageLike | null): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(CLIPS_STORAGE_KEY, JSON.stringify(clips));
  } catch {
    // Ignore storage quota errors
  }
}

export function toggleClipLike(clips: ClipMetadata[], clipId: string): ClipMetadata[] {
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    const nextLiked = !clip.likedByMe;
    return {
      ...clip,
      likedByMe: nextLiked,
      likes: Math.max(0, clip.likes + (nextLiked ? 1 : -1)),
    };
  });
}

export function addClipComment(
  clips: ClipMetadata[],
  clipId: string,
  comment: ClipComment,
): ClipMetadata[] {
  return clips.map((clip) =>
    clip.id === clipId ? { ...clip, comments: [...clip.comments, comment] } : clip,
  );
}

/**
 * Clears any saved muted/off Clips sound preference from localStorage
 * so Clips always default to sound ON after the first user interaction.
 */
export function clearClipsMutedPref(storage?: StorageLike | null): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    const raw = store.getItem(CLIPS_SOUND_STORAGE_KEY)?.trim().toLowerCase();
    if (raw === 'off' || raw === 'false' || raw === 'muted' || raw === '0') {
      if (store.removeItem) {
        store.removeItem(CLIPS_SOUND_STORAGE_KEY);
      } else {
        store.setItem(CLIPS_SOUND_STORAGE_KEY, 'on');
      }
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Returns Clips sound preference. Clears any stale muted=true/off value
 * and defaults to true (sound on after first tap).
 */
export function readClipsSoundPref(storage?: StorageLike | null): boolean {
  clearClipsMutedPref(storage);
  return true;
}

export function writeClipsSoundPref(soundOn: boolean, storage?: StorageLike | null): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    if (soundOn) {
      store.setItem(CLIPS_SOUND_STORAGE_KEY, 'on');
    } else if (store.removeItem) {
      store.removeItem(CLIPS_SOUND_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Removes old uploaded clip entries that only have a saved name in localStorage
 * and no matching video Blob stored in IndexedDB.
 */
export function pruneBrokenUploadedClips(
  clips: ClipMetadata[],
  validBlobIds: Set<string>,
): ClipMetadata[] {
  return clips.filter((clip) => !clip.isUploaded || validBlobIds.has(clip.id));
}

/**
 * Detects hash-like or opaque camera/download filenames (e.g. long hex strings,
 * UUIDs, or long space-less alphanumeric IDs).
 */
export function isHashLikeTitle(title: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return true;

  // UUID format (with or without dashes)
  if (/^[a-f0-9]{8}-?[a-f0-9]{4}-?[a-f0-9]{4}-?[a-f0-9]{4}-?[a-f0-9]{12}$/i.test(trimmed)) {
    return true;
  }

  // Single token (no spaces) >= 16 chars made mostly of digits/hex/alphanumerics
  const compact = trimmed.replace(/[\s_-]+/g, '');
  if (!trimmed.includes(' ') && trimmed.length >= 16 && /^[a-z0-9_-]+$/i.test(trimmed) && /\d/.test(trimmed)) {
    return true;
  }

  // Multi-segment hash after separator cleanup (e.g. deriveClipTitle turning "a8f9_b2c4_d6e8_0123" into hex tokens)
  const tokens = trimmed.split(/\s+/);
  const longOpaqueHex = tokens.length <= 4 && compact.length >= 20 && /^[a-f0-9]+$/i.test(compact);
  if (longOpaqueHex) return true;

  // Pure digit/timestamp filename >= 12 digits (e.g. "1798533453015" or "20270101 123456789")
  if (compact.length >= 12 && /^\d+$/.test(compact)) {
    return true;
  }

  return false;
}

/**
 * Formats a clip's visible title; replaces hash-like filenames with "Clip ya @username".
 */
export function formatClipDisplayTitle(title: string, author: string): string {
  const cleanAuthor = author.trim() || 'Mstar';
  const cleanTitle = title.trim();
  if (isHashLikeTitle(cleanTitle)) {
    return `Clip ya @${cleanAuthor}`;
  }
  return cleanTitle;
}
