import type { MoodId } from '../shared/types.ts';

export interface RoomInviteTarget {
  moodId: MoodId;
  movieId?: string;
}

const MOOD_DEFAULT_SLUG: Record<MoodId, string> = {
  lonely: 'bahari-ya-nyota',
  thoughts: 'mvua-dirishani',
  sleep: 'treni-ya-usiku',
  laugh: 'moto-wa-jioni',
  friends: 'chumba-cha-marafiki',
};

const SLUG_TO_TARGET: Record<string, RoomInviteTarget> = {
  // Mood IDs
  lonely: { moodId: 'lonely', movieId: 'coastal-night' },
  thoughts: { moodId: 'thoughts', movieId: 'rooftop-rain' },
  sleep: { moodId: 'sleep', movieId: 'midnight-train' },
  laugh: { moodId: 'laugh', movieId: 'campfire-stories' },
  friends: { moodId: 'friends', movieId: 'coastal-night' },
  // Swahili room / movie slugs
  'bahari-ya-nyota': { moodId: 'lonely', movieId: 'coastal-night' },
  'chumba-cha-utulivu': { moodId: 'lonely', movieId: 'coastal-night' },
  'coastal-night': { moodId: 'lonely', movieId: 'coastal-night' },
  'mvua-dirishani': { moodId: 'thoughts', movieId: 'rooftop-rain' },
  'chumba-cha-kutua-moyo': { moodId: 'thoughts', movieId: 'rooftop-rain' },
  'rooftop-rain': { moodId: 'thoughts', movieId: 'rooftop-rain' },
  'treni-ya-usiku': { moodId: 'sleep', movieId: 'midnight-train' },
  'chumba-cha-usiku-mrefu': { moodId: 'sleep', movieId: 'midnight-train' },
  'midnight-train': { moodId: 'sleep', movieId: 'midnight-train' },
  'moto-wa-jioni': { moodId: 'laugh', movieId: 'campfire-stories' },
  'chumba-cha-tabasamu': { moodId: 'laugh', movieId: 'campfire-stories' },
  'campfire-stories': { moodId: 'laugh', movieId: 'campfire-stories' },
  'chumba-cha-marafiki': { moodId: 'friends', movieId: 'coastal-night' },
};

const MOVIE_TO_SLUG: Record<string, string> = {
  'coastal-night': 'bahari-ya-nyota',
  'rooftop-rain': 'mvua-dirishani',
  'campfire-stories': 'moto-wa-jioni',
  'midnight-train': 'treni-ya-usiku',
};

export function normalizeRoomSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function getRoomSlug(moodId: MoodId, movieId?: string): string {
  if (movieId && MOVIE_TO_SLUG[movieId]) {
    return MOVIE_TO_SLUG[movieId];
  }
  return MOOD_DEFAULT_SLUG[moodId];
}

export function buildRoomInviteUrl(origin: string, slug: string): string {
  const base = origin.endsWith('/') ? origin.slice(0, -1) : origin;
  const cleanSlug = normalizeRoomSlug(slug) || 'bahari-ya-nyota';
  return `${base}/?room=${encodeURIComponent(cleanSlug)}`;
}

export function resolveRoomInvite(rawParam: string | null | undefined): RoomInviteTarget | null {
  if (!rawParam) return null;
  const slug = normalizeRoomSlug(rawParam);
  if (!slug) return null;
  return SLUG_TO_TARGET[slug] ?? null;
}
