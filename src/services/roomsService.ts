import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Single data layer for user-created watch rooms and live room chat.
 * Backed by Supabase (`rooms` and `messages` tables + Realtime inserts).
 * Rooms are strictly Supabase-only with no localStorage fallback.
 */

export const USER_ROOMS_STORAGE_KEY = 'mstar_user_rooms';
export const USER_ROOM_MESSAGES_PREFIX = 'mstar_user_room_msgs_';
export const UNLOCKED_PRIVATE_ROOMS_KEY = 'mstar_unlocked_private_rooms';
export const SUPABASE_ERROR_MESSAGE_SW = 'Mtandao umeshindwa';

const DEFAULT_SUPABASE_URL = 'https://vtjkuqmgaklidwnfoybg.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_Bjxz1i-zwWHz9MyUM-mV8g_WoOhMFie';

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
  videoUrl?: string;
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
  videoUrl?: string;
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

export interface SupabaseRoomRow {
  id: string | number;
  name: string;
  description?: string | null;
  video_url?: string | null;
  color?: string | null;
  is_private?: boolean | null;
  invite_code?: string | null;
  host_name?: string | null;
  created_at?: string | number | null;
}

export interface RoomPresenceMember {
  id: string;
  name: string;
  joinedAt: number;
  isSelf?: boolean;
}

export interface SupabaseMessageRow {
  id: string | number;
  room_id: string | number;
  sender?: string | null;
  text?: string | null;
  created_at?: string | number | null;
}

export type RoomsErrorListener = (message: string) => void;

export interface RoomsServiceOptions {
  supabase?: SupabaseClient | null;
  onError?: RoomsErrorListener;
}

function readEnvVar(key: string): string {
  try {
    const metaEnv = (
      import.meta as unknown as { env?: Record<string, string | undefined> }
    )?.env;
    const fromVite = metaEnv?.[key];
    if (typeof fromVite === 'string' && fromVite.trim()) {
      return fromVite.trim();
    }
  } catch {
    // Ignore outside Vite runtime (e.g. node:test)
  }
  return '';
}

function createDefaultSupabaseClient(): SupabaseClient | null {
  if (typeof window === 'undefined') return null;
  const url = readEnvVar('VITE_SUPABASE_URL') || DEFAULT_SUPABASE_URL;
  const key =
    readEnvVar('VITE_SUPABASE_PUBLISHABLE_KEY') ||
    DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    return createClient(url, key, {
      db: { retry: false },
    });
  } catch {
    return null;
  }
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

export function generateSixDigitCode(
  randomFn: () => number = Math.random,
): string {
  const num = Math.floor(100000 + randomFn() * 900000);
  return String(Math.min(999999, Math.max(100000, num)));
}

export function isValidSixDigitCode(raw: string): boolean {
  return /^\d{6}$/.test(raw.trim());
}

export function getCoverOption(coverId: string): RoomCoverOption {
  return (
    ROOM_COVER_COLORS.find((c) => c.id === coverId || c.hex === coverId) ??
    ROOM_COVER_COLORS[0]
  );
}

function parseTimestampMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const asNum = Number(raw);
    if (Number.isFinite(asNum)) return asNum;
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

function formatClockFromTimestamp(raw: unknown): string {
  const ms = parseTimestampMs(raw);
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function mapSupabaseRoomRow(row: SupabaseRoomRow): UserRoom | null {
  const id = row.id !== undefined && row.id !== null ? String(row.id).trim() : '';
  const name = typeof row.name === 'string' ? row.name.trim() : '';
  if (!id || !name) return null;
  const privacy: RoomPrivacy = row.is_private ? 'private' : 'public';
  const rawCode = typeof row.invite_code === 'string' ? row.invite_code.trim() : '';
  const inviteCode =
    privacy === 'private' && isValidSixDigitCode(rawCode) ? rawCode : undefined;

  return {
    id,
    name,
    description: typeof row.description === 'string' ? row.description.trim() : '',
    videoUrl:
      typeof row.video_url === 'string' && row.video_url.trim()
        ? row.video_url.trim()
        : undefined,
    coverColor: getCoverOption(
      typeof row.color === 'string' && row.color.trim()
        ? row.color.trim()
        : ROOM_COVER_COLORS[0].id,
    ).id,
    privacy,
    inviteCode,
    hostName:
      typeof row.host_name === 'string' && row.host_name.trim()
        ? row.host_name.trim()
        : 'Host',
    memberCount: 1,
    createdAt: parseTimestampMs(row.created_at),
  };
}

export function mapSupabaseMessageRow(
  row: SupabaseMessageRow,
  currentUserName?: string,
): UserRoomMessage | null {
  const id = row.id !== undefined && row.id !== null ? String(row.id).trim() : '';
  const text = typeof row.text === 'string' ? row.text.trim() : '';
  if (!id || !text) return null;
  const senderName =
    typeof row.sender === 'string' && row.sender.trim()
      ? row.sender.trim()
      : 'Mgeni';

  return {
    id,
    senderName,
    text,
    timestamp: formatClockFromTimestamp(row.created_at),
    isSelf: Boolean(currentUserName && senderName === currentUserName),
  };
}

export function mergeUniqueMessages(
  existing: UserRoomMessage[],
  incoming: UserRoomMessage,
): UserRoomMessage[] {
  if (existing.some((m) => m.id === incoming.id)) return existing;
  return [...existing, incoming];
}

export function mapPresenceStateToMembers(
  presenceState: Record<string, unknown[]>,
  selfUser: { id: string; name: string },
): RoomPresenceMember[] {
  const byId = new Map<string, RoomPresenceMember>();

  for (const [key, entries] of Object.entries(presenceState ?? {})) {
    if (!Array.isArray(entries) || entries.length === 0) continue;
    const raw = entries[0] as Record<string, unknown> | null;
    const id =
      raw && typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : key.trim();
    if (!id) continue;
    const name =
      raw && typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : 'Mgeni';
    const joinedAt =
      raw && typeof raw.joinedAt === 'number' && Number.isFinite(raw.joinedAt)
        ? raw.joinedAt
        : Date.now();
    byId.set(id, {
      id,
      name,
      joinedAt,
      isSelf: id === selfUser.id,
    });
  }

  // Always include self so when alone in a room members count = 1
  if (!byId.has(selfUser.id)) {
    byId.set(selfUser.id, {
      id: selfUser.id,
      name: selfUser.name.trim() || 'Mgeni',
      joinedAt: Date.now(),
      isSelf: true,
    });
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.isSelf) return -1;
    if (b.isSelf) return 1;
    return a.joinedAt - b.joinedAt;
  });
}

function sanitizeRoom(value: unknown): UserRoom | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !name) return null;
  const privacy: RoomPrivacy = raw.privacy === 'private' ? 'private' : 'public';
  const inviteCode =
    privacy === 'private' &&
    typeof raw.inviteCode === 'string' &&
    isValidSixDigitCode(raw.inviteCode)
      ? raw.inviteCode.trim()
      : undefined;

  return {
    id,
    name,
    description:
      typeof raw.description === 'string' ? raw.description.trim() : '',
    coverColor:
      typeof raw.coverColor === 'string' && raw.coverColor
        ? getCoverOption(raw.coverColor).id
        : ROOM_COVER_COLORS[0].id,
    privacy,
    inviteCode,
    hostName:
      typeof raw.hostName === 'string' && raw.hostName.trim()
        ? raw.hostName.trim()
        : 'Host',
    memberCount:
      typeof raw.memberCount === 'number' &&
      Number.isFinite(raw.memberCount) &&
      raw.memberCount >= 1
        ? Math.floor(raw.memberCount)
        : 1,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : Date.now(),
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

function writeAllRoomsSync(
  rooms: UserRoom[],
  storage?: StorageLike | null,
): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(USER_ROOMS_STORAGE_KEY, JSON.stringify(rooms));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function readUnlockedPrivateIds(storage?: StorageLike | null): Set<string> {
  const store = getSafeStorage(storage);
  if (!store) return new Set();
  try {
    const raw = store.getItem(UNLOCKED_PRIVATE_ROOMS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((item): item is string => typeof item === 'string' && item.length > 0),
    );
  } catch {
    return new Set();
  }
}

function saveUnlockedPrivateIds(
  ids: Set<string>,
  storage?: StorageLike | null,
): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(UNLOCKED_PRIVATE_ROOMS_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage errors
  }
}

function filterVisibleRooms(
  rooms: UserRoom[],
  unlockedPrivateIds: Set<string>,
): UserRoom[] {
  return rooms
    .filter(
      (room) => room.privacy === 'public' || unlockedPrivateIds.has(room.id),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
}

function upsertCachedRoom(room: UserRoom, storage?: StorageLike | null): void {
  const existing = readAllRoomsSync(storage).filter((r) => r.id !== room.id);
  writeAllRoomsSync([room, ...existing], storage);
}

export function createRoomsService(
  storage?: StorageLike | null,
  options?: RoomsServiceOptions,
) {
  const client: SupabaseClient | null =
    options && 'supabase' in options
      ? (options.supabase ?? null)
      : createDefaultSupabaseClient();

  const errorListeners = new Set<RoomsErrorListener>();
  if (options?.onError) {
    errorListeners.add(options.onError);
  }

  function extractErrorMessage(err: unknown): string {
    if (err && typeof err === 'object' && 'message' in err) {
      const msg = (err as { message?: unknown }).message;
      if (typeof msg === 'string' && msg.trim()) {
        return msg.trim();
      }
    }
    if (typeof err === 'string' && err.trim()) {
      return err.trim();
    }
    return SUPABASE_ERROR_MESSAGE_SW;
  }

  function emitError(err: unknown): string {
    const message = extractErrorMessage(err);
    console.error(err);
    for (const listener of errorListeners) {
      try {
        listener(message);
      } catch {
        // Ignore listener errors
      }
    }
    return message;
  }

  function onError(listener: RoomsErrorListener): () => void {
    errorListeners.add(listener);
    return () => {
      errorListeners.delete(listener);
    };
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
      store.setItem(
        `${USER_ROOM_MESSAGES_PREFIX}${roomId}`,
        JSON.stringify(messages.slice(-100)),
      );
    } catch {
      // Ignore quota errors
    }
  }

  function markPrivateRoomUnlocked(roomId: string): void {
    const unlocked = readUnlockedPrivateIds(storage);
    unlocked.add(roomId);
    saveUnlockedPrivateIds(unlocked, storage);
  }

  async function listRooms(): Promise<UserRoom[]> {
    if (!client) {
      emitError(new Error(SUPABASE_ERROR_MESSAGE_SW));
      return [];
    }

    const unlocked = readUnlockedPrivateIds(storage);
    const { data, error } = await client
      .from('rooms')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      emitError(error);
      return [];
    }

    const mapped = (Array.isArray(data) ? data : [])
      .map((row) => mapSupabaseRoomRow(row as SupabaseRoomRow))
      .filter((r): r is UserRoom => r !== null);

    // Public rooms show to everyone; private rooms only appear if unlocked with invite_code or created on this device
    return filterVisibleRooms(mapped, unlocked);
  }

  async function createRoom(input: CreateRoomInput): Promise<UserRoom> {
    const name = input.name.trim();
    if (name.length < 2) {
      throw new Error('ROOM_NAME_TOO_SHORT');
    }

    if (!client) {
      const err = new Error(SUPABASE_ERROR_MESSAGE_SW);
      emitError(err);
      throw err;
    }

    const description = (input.description ?? '').trim().slice(0, 120);
    const video_url =
      typeof input.videoUrl === 'string' && input.videoUrl.trim()
        ? input.videoUrl.trim()
        : null;

    const { data, error } = await client
      .from('rooms')
      .insert({ name, description, video_url })
      .select()
      .single();

    if (error) {
      const message = emitError(error);
      throw new Error(message, { cause: error });
    }

    const saved = mapSupabaseRoomRow(data as SupabaseRoomRow);
    if (!saved) {
      const err = new Error('INVALID_SUPABASE_ROOM_ROW');
      emitError(err);
      throw err;
    }

    if (saved.privacy === 'private') {
      markPrivateRoomUnlocked(saved.id);
    }
    return saved;
  }

  async function joinRoom(codeOrId: string): Promise<UserRoom | null> {
    const needle = codeOrId.trim();
    if (!needle) return null;

    if (!client) {
      emitError(new Error(SUPABASE_ERROR_MESSAGE_SW));
      return null;
    }

    const isSixDigit = isValidSixDigitCode(needle);
    const unlocked = readUnlockedPrivateIds(storage);

    try {
      if (isSixDigit) {
        const { data, error } = await client
          .from('rooms')
          .select('*')
          .eq('invite_code', needle)
          .limit(1)
          .maybeSingle();

        if (error) {
          emitError(error);
          return null;
        }

        if (data) {
          const room = mapSupabaseRoomRow(data as SupabaseRoomRow);
          if (room) {
            if (room.privacy === 'private') {
              markPrivateRoomUnlocked(room.id);
            }
            return room;
          }
        }
        return null;
      }

      const { data, error } = await client
        .from('rooms')
        .select('*')
        .eq('id', needle)
        .limit(1)
        .maybeSingle();

      if (error) {
        emitError(error);
        return null;
      }

      if (data) {
        const room = mapSupabaseRoomRow(data as SupabaseRoomRow);
        // Private rooms only open with correct invite_code (or if already unlocked on this device)
        if (room && (room.privacy === 'public' || unlocked.has(room.id))) {
          return room;
        }
      }
      return null;
    } catch (err) {
      emitError(err);
      return null;
    }
  }

  async function deleteRoom(roomId: string): Promise<boolean> {
    if (!client) {
      emitError(new Error(SUPABASE_ERROR_MESSAGE_SW));
      return false;
    }

    const { error } = await client
      .from('rooms')
      .delete()
      .eq('id', roomId);

    if (error) {
      emitError(error);
      return false;
    }

    const unlocked = readUnlockedPrivateIds(storage);
    if (unlocked.delete(roomId)) {
      saveUnlockedPrivateIds(unlocked, storage);
    }

    const store = getSafeStorage(storage);
    try {
      store?.removeItem?.(`${USER_ROOM_MESSAGES_PREFIX}${roomId}`);
    } catch {
      // Ignore storage cleanup error
    }

    return true;
  }

  async function loadRoomMessages(
    roomId: string,
    currentUserName?: string,
  ): Promise<UserRoomMessage[]> {
    if (!client) {
      emitError(new Error(SUPABASE_ERROR_MESSAGE_SW));
      return [];
    }

    const { data, error } = await client
      .from('messages')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: true });

    if (error) {
      emitError(error);
      return [];
    }

    return (Array.isArray(data) ? data : [])
      .map((row) =>
        mapSupabaseMessageRow(row as SupabaseMessageRow, currentUserName),
      )
      .filter((m): m is UserRoomMessage => m !== null);
  }

  async function sendRoomMessage(
    roomId: string,
    senderName: string,
    text: string,
  ): Promise<UserRoomMessage> {
    if (!client) {
      const err = new Error(SUPABASE_ERROR_MESSAGE_SW);
      emitError(err);
      throw err;
    }

    const cleanText = text.trim();
    const cleanSender = senderName.trim() || 'Mgeni';

    const { data, error } = await client
      .from('messages')
      .insert({
        room_id: roomId,
        sender: cleanSender,
        text: cleanText,
      })
      .select('*')
      .single();

    if (error) {
      const message = emitError(error);
      throw new Error(message, { cause: error });
    }

    const mapped = mapSupabaseMessageRow(
      data as SupabaseMessageRow,
      cleanSender,
    );
    if (!mapped) {
      const err = new Error('INVALID_SUPABASE_MESSAGE_ROW');
      emitError(err);
      throw err;
    }

    return mapped;
  }

  function subscribeRoomMessages(
    roomId: string,
    onMessage: (message: UserRoomMessage) => void,
    currentUserName?: string,
  ): () => void {
    if (!client) {
      return () => {};
    }

    try {
      const channel = client
        .channel(`mstar-room-messages-${roomId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
            filter: `room_id=eq.${roomId}`,
          },
          (payload) => {
            const row = payload.new as SupabaseMessageRow | undefined;
            if (!row) return;
            const mapped = mapSupabaseMessageRow(row, currentUserName);
            if (!mapped) return;
            onMessage(mapped);
          },
        )
        .subscribe();

      return () => {
        try {
          void client.removeChannel(channel);
        } catch {
          // Ignore unsubscribe errors
        }
      };
    } catch (err) {
      emitError(err);
      return () => {};
    }
  }

  function subscribeRoomPresence(
    roomId: string,
    selfUser: { id: string; name: string },
    onMembers: (members: RoomPresenceMember[]) => void,
  ): () => void {
    const fallbackSelf: RoomPresenceMember[] = [
      {
        id: selfUser.id,
        name: selfUser.name.trim() || 'Mgeni',
        joinedAt: Date.now(),
        isSelf: true,
      },
    ];
    onMembers(fallbackSelf);

    if (!client) {
      return () => {};
    }

    try {
      const channel = client.channel(`mstar-presence-${roomId}`, {
        config: {
          presence: {
            key: selfUser.id,
          },
        },
      });

      channel
        .on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState() as Record<string, unknown[]>;
          onMembers(mapPresenceStateToMembers(state, selfUser));
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            try {
              await channel.track({
                id: selfUser.id,
                name: selfUser.name.trim() || 'Mgeni',
                joinedAt: Date.now(),
              });
            } catch {
              // Ignore presence track error
            }
          }
        });

      return () => {
        try {
          void channel.untrack();
        } catch {
          // Ignore untrack errors
        }
        try {
          void client.removeChannel(channel);
        } catch {
          // Ignore unsubscribe errors
        }
      };
    } catch (err) {
      emitError(err);
      return () => {};
    }
  }

  return {
    listRooms,
    createRoom,
    joinRoom,
    deleteRoom,
    readRoomMessages,
    writeRoomMessages,
    loadRoomMessages,
    sendRoomMessage,
    subscribeRoomMessages,
    subscribeRoomPresence,
    onError,
  };
}

export const roomsService = createRoomsService();
export const {
  createRoom,
  joinRoom,
  listRooms,
  deleteRoom,
  loadRoomMessages,
  sendRoomMessage,
  subscribeRoomMessages,
  subscribeRoomPresence,
} = roomsService;
