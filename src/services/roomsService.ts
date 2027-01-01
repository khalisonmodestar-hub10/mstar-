/**
 * Single swappable data layer for user-created watch rooms.
 * Currently backed by localStorage; replace the storage calls inside
 * createRoom / joinRoom / listRooms with Supabase queries without changing UI.
 */

export const USER_ROOMS_STORAGE_KEY = 'mstar_user_rooms';
export const USER_ROOM_MESSAGES_PREFIX = 'mstar_user_room_msgs_';

export type RoomPrivacy = 'public' | 'private';

export interface RoomCoverOption {
  id: string;
  label: { sw: string; en: string };
  hex: string;
  gradient: string;
}

export const ROOM_COVER_COLORS: RoomCoverOption[] = [
  {
    id: 'midnight-gold',
    label: { sw: 'Dhahabu', en: 'Gold' },
    hex: '#F2C15A',
    gradient: 'linear-gradient(135deg, #1E2942 0%, #3A3122 100%)',
  },
  {
    id: 'ocean-blue',
    label: { sw: 'Bahari', en: 'Ocean' },
    hex: '#5B9BD5',
    gradient: 'linear-gradient(135deg, #132A46 0%, #1F4568 100%)',
  },
  {
    id: 'twilight-plum',
    label: { sw: 'Zambarau', en: 'Plum' },
    hex: '#A78BFA',
    gradient: 'linear-gradient(135deg, #211A3A 0%, #3B2B5C 100%)',
  },
  {
    id: 'lagoon-teal',
    label: { sw: 'Kijani', en: 'Teal' },
    hex: '#5EEAD4',
    gradient: 'linear-gradient(135deg, #112B30 0%, #1E4D52 100%)',
  },
  {
    id: 'warm-ember',
    label: { sw: 'Moto', en: 'Ember' },
    hex: '#F79D65',
    gradient: 'linear-gradient(135deg, #2E1D1B 0%, #523225 100%)',
  },
];

export interface UserRoom {
  id: string;
  name: string;
  description: string;
  coverColor: string;
  privacy: RoomPrivacy;
  inviteCode?: string;
  hostName: string;
  memberCount: number;
  createdAt: number;
}

export interface CreateRoomInput {
  name: string;
  description?: string;
  coverColor: string;
  privacy: RoomPrivacy;
  hostName: string;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

export interface UserRoomMessage {
  id: string;
  senderName: string;
  text: string;
  timestamp: string;
  isSelf?: boolean;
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

export function generateSixDigitCode(randomFn: () => number = Math.random): string {
  const num = Math.floor(100000 + randomFn() * 900000);
  return String(Math.min(999999, Math.max(100000, num)));
}

export function isValidSixDigitCode(raw: string): boolean {
  return /^\d{6}$/.test(raw.trim());
}

export function getCoverOption(coverId: string): RoomCoverOption {
  return ROOM_COVER_COLORS.find((c) => c.id === coverId) ?? ROOM_COVER_COLORS[0];
}

function sanitizeRoom(value: unknown): UserRoom | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !name) return null;
  const privacy: RoomPrivacy = raw.privacy === 'private' ? 'private' : 'public';
  const inviteCode =
    privacy === 'private' && typeof raw.inviteCode === 'string' && isValidSixDigitCode(raw.inviteCode)
      ? raw.inviteCode.trim()
      : undefined;

  return {
    id,
    name,
    description: typeof raw.description === 'string' ? raw.description.trim() : '',
    coverColor:
      typeof raw.coverColor === 'string' && raw.coverColor ? raw.coverColor : ROOM_COVER_COLORS[0].id,
    privacy,
    inviteCode,
    hostName: typeof raw.hostName === 'string' && raw.hostName.trim() ? raw.hostName.trim() : 'Host',
    memberCount:
      typeof raw.memberCount === 'number' && Number.isFinite(raw.memberCount) && raw.memberCount >= 1
        ? Math.floor(raw.memberCount)
        : 1,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function readAllRoomsSync(storage?: StorageLike | null): UserRoom[] {
  const store = getSafeStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(USER_ROOMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeRoom).filter((r): r is UserRoom => r !== null);
  } catch {
    return [];
  }
}

function writeAllRoomsSync(rooms: UserRoom[], storage?: StorageLike | null): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(USER_ROOMS_STORAGE_KEY, JSON.stringify(rooms));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function createRoomsService(storage?: StorageLike | null) {
  async function listRooms(): Promise<UserRoom[]> {
    return readAllRoomsSync(storage).sort((a, b) => b.createdAt - a.createdAt);
  }

  async function createRoom(input: CreateRoomInput): Promise<UserRoom> {
    const name = input.name.trim();
    if (name.length < 2) {
      throw new Error('ROOM_NAME_TOO_SHORT');
    }

    const existing = readAllRoomsSync(storage);
    let inviteCode: string | undefined;
    if (input.privacy === 'private') {
      const usedCodes = new Set(existing.map((r) => r.inviteCode).filter(Boolean));
      let candidate = generateSixDigitCode();
      for (let i = 0; i < 10 && usedCodes.has(candidate); i += 1) {
        candidate = generateSixDigitCode();
      }
      inviteCode = candidate;
    }

    const room: UserRoom = {
      id: `uroom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      description: (input.description ?? '').trim().slice(0, 120),
      coverColor: getCoverOption(input.coverColor).id,
      privacy: input.privacy,
      inviteCode,
      hostName: input.hostName.trim() || 'Host',
      memberCount: 1,
      createdAt: Date.now(),
    };

    writeAllRoomsSync([room, ...existing], storage);
    return room;
  }

  async function joinRoom(codeOrId: string): Promise<UserRoom | null> {
    const needle = codeOrId.trim();
    if (!needle) return null;
    const rooms = readAllRoomsSync(storage);
    const byCode = rooms.find(
      (r) => r.privacy === 'private' && r.inviteCode && r.inviteCode === needle,
    );
    if (byCode) return byCode;
    return rooms.find((r) => r.id === needle) ?? null;
  }

  async function deleteRoom(roomId: string): Promise<boolean> {
    const rooms = readAllRoomsSync(storage);
    const next = rooms.filter((r) => r.id !== roomId);
    if (next.length === rooms.length) return false;
    writeAllRoomsSync(next, storage);
    const store = getSafeStorage(storage);
    try {
      store?.removeItem?.(`${USER_ROOM_MESSAGES_PREFIX}${roomId}`);
    } catch {
      // Ignore storage cleanup error
    }
    return true;
  }

  function readRoomMessages(roomId: string): UserRoomMessage[] {
    const store = getSafeStorage(storage);
    if (!store) return [];
    try {
      const raw = store.getItem(`${USER_ROOM_MESSAGES_PREFIX}${roomId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as UserRoomMessage[]) : [];
    } catch {
      return [];
    }
  }

  function writeRoomMessages(roomId: string, messages: UserRoomMessage[]): void {
    const store = getSafeStorage(storage);
    if (!store) return;
    try {
      store.setItem(`${USER_ROOM_MESSAGES_PREFIX}${roomId}`, JSON.stringify(messages.slice(-100)));
    } catch {
      // Ignore quota errors
    }
  }

  return {
    listRooms,
    createRoom,
    joinRoom,
    deleteRoom,
    readRoomMessages,
    writeRoomMessages,
  };
}

export const roomsService = createRoomsService();
export const { createRoom, joinRoom, listRooms, deleteRoom } = roomsService;
