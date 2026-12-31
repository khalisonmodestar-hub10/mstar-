import type { ChatMessage, ChatTranslationMode, Language, RoomMember } from './types.ts';

const SWAHILI_MARKERS = [
  'habari',
  'mambo',
  'sana',
  'usiku',
  'pole',
  'asante',
  'rafiki',
  'marafiki',
  'nina',
  'karibu',
  'sijisikii',
  'kulala',
  'kucheka',
  'mawazo',
  'upweke',
  'ndiyo',
  'hapana',
  'kweli',
  'salama',
  'pamoja',
  'tuko',
  'nzuri',
  'kaka',
  'dada',
  'sijui',
  'kesho',
  'chai',
  'nyota',
  'mvua',
  'peke',
  'yako',
  'mimi',
  'wewe',
  'hapa',
  'nafurahi',
  'ninahisi',
  'nimetoka',
  'vipi',
  'poa',
  'hujambo',
  'sijambo',
  'tulivu',
  'mengi',
  'nataka',
  'tafuta',
  'tuzungumze',
];

const ENGLISH_MARKERS = [
  'the',
  'and',
  'you',
  'your',
  'tonight',
  'night',
  'lonely',
  'feel',
  'feeling',
  'sleep',
  'laugh',
  'friends',
  'friend',
  'hello',
  'hey',
  'good',
  'evening',
  'thoughts',
  'quiet',
  'calm',
  'movie',
  'watch',
  'thank',
  'thanks',
  'love',
  'glad',
  'here',
  'with',
  'from',
  'what',
  'how',
  'are',
  'this',
  'that',
  'just',
  'want',
  'like',
  'tea',
  'rain',
];

export function detectLikelyLanguage(text: string, fallback: Language = 'en'): Language {
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s']/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return fallback;

  let swScore = 0;
  let enScore = 0;

  for (const w of words) {
    if (SWAHILI_MARKERS.includes(w)) swScore += 1;
    if (ENGLISH_MARKERS.includes(w)) enScore += 1;
  }

  if (swScore > enScore) return 'sw';
  if (enScore > swScore) return 'en';
  return fallback;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function validateDisplayName(raw: string): { ok: boolean; value: string; error?: string } {
  const value = raw.trim().slice(0, 28);
  if (value.length < 2) {
    return { ok: false, value, error: 'too_short' };
  }
  return { ok: true, value };
}

export function validateChatMessage(raw: string): { ok: boolean; value: string; error?: string } {
  const value = raw.trim();
  if (!value) {
    return { ok: false, value: '', error: 'empty' };
  }
  if (value.length > 400) {
    return { ok: false, value: value.slice(0, 400), error: 'too_long' };
  }
  return { ok: true, value };
}

export function validatePrivateRoomName(raw: string): { ok: boolean; value: string; error?: string } {
  const value = raw.trim().slice(0, 40);
  if (value.length < 2) {
    return { ok: false, value, error: 'too_short' };
  }
  return { ok: true, value };
}

export function formatPlaybackTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatShortClock(date: Date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function generateRoomCode(seed?: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let value = '';
  for (let i = 0; i < 6; i += 1) {
    const idx =
      seed !== undefined
        ? Math.abs((seed * (i + 7) + i * 13) % chars.length)
        : Math.floor(Math.random() * chars.length);
    value += chars[idx];
  }
  return value;
}

export interface DisplayMessageResult {
  text: string;
  isTranslated: boolean;
  needsTranslation: boolean;
  targetLang: Language;
}

export function getMessageDisplayText(
  message: ChatMessage,
  mode: ChatTranslationMode,
): DisplayMessageResult {
  if (mode === 'original' || message.originalLang === mode) {
    return {
      text: message.originalText,
      isTranslated: false,
      needsTranslation: false,
      targetLang: message.originalLang,
    };
  }

  const cached = message.translations?.[mode];
  if (cached && cached.trim().length > 0) {
    return {
      text: cached,
      isTranslated: true,
      needsTranslation: false,
      targetLang: mode,
    };
  }

  return {
    text: message.originalText,
    isTranslated: false,
    needsTranslation: true,
    targetLang: mode,
  };
}

export function buildRoomRoster(
  companions: RoomMember[],
  connectedUsers: RoomMember[],
  currentUserId: string,
  maxSize = 5,
): RoomMember[] {
  const uniqueReal: RoomMember[] = [];
  const seenIds = new Set<string>();

  for (const member of connectedUsers) {
    if (seenIds.has(member.id)) continue;
    seenIds.add(member.id);
    uniqueReal.push({
      ...member,
      isSelf: member.id === currentUserId,
      isCompanion: false,
    });
  }

  // Keep current user first or visible in the capped roster
  uniqueReal.sort((a, b) => {
    if (a.isSelf) return -1;
    if (b.isSelf) return 1;
    return 0;
  });

  const roster = uniqueReal.slice(0, maxSize);
  for (const comp of companions) {
    if (roster.length >= maxSize) break;
    if (seenIds.has(comp.id)) continue;
    seenIds.add(comp.id);
    roster.push({ ...comp, isSelf: false, isCompanion: true });
  }

  return roster;
}

export function appendUniqueMessage(
  messages: ChatMessage[],
  incoming: ChatMessage,
): ChatMessage[] {
  if (messages.some((m) => m.id === incoming.id)) {
    return messages.map((m) => (m.id === incoming.id ? incoming : m));
  }
  return [...messages, incoming];
}

export function mergeMessageTranslation(
  messages: ChatMessage[],
  messageId: string,
  lang: Language,
  translatedText: string,
): ChatMessage[] {
  return messages.map((m) => {
    if (m.id !== messageId) return m;
    return {
      ...m,
      translations: {
        ...m.translations,
        [lang]: translatedText,
      },
    };
  });
}
