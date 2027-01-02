import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  SUPABASE_ERROR_MESSAGE_SW,
  USER_ROOMS_STORAGE_KEY,
  createRoomsService,
  generateSixDigitCode,
  isValidSixDigitCode,
  mapSupabaseMessageRow,
  mapSupabaseRoomRow,
  mergeUniqueMessages,
  type StorageLike,
  type SupabaseMessageRow,
  type SupabaseRoomRow,
} from './roomsService.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function createFakeSupabase(options?: { fail?: boolean }) {
  const rooms: SupabaseRoomRow[] = [];
  const messages: SupabaseMessageRow[] = [];
  let seq = 1;
  let realtimeHandler: ((payload: { new: SupabaseMessageRow }) => void) | null = null;
  let removedChannels = 0;

  const client = {
    from(table: string) {
      if (table === 'rooms') {
        return {
          select() {
            const filters: Array<[string, unknown]> = [];
            const query = {
              order(_col: string, opts?: { ascending?: boolean }) {
                if (options?.fail) {
                  return Promise.resolve({ data: null, error: new Error('network down') });
                }
                const asc = Boolean(opts?.ascending);
                const sorted = [...rooms].sort((a, b) => {
                  const ta = Date.parse(String(a.created_at ?? 0)) || 0;
                  const tb = Date.parse(String(b.created_at ?? 0)) || 0;
                  return asc ? ta - tb : tb - ta;
                });
                return Promise.resolve({ data: sorted, error: null });
              },
              eq(col: string, val: unknown) {
                filters.push([col, val]);
                return query;
              },
              limit() {
                return query;
              },
              maybeSingle() {
                if (options?.fail) {
                  return Promise.resolve({ data: null, error: new Error('network down') });
                }
                const found = rooms.find((r) =>
                  filters.every(([k, v]) => String((r as unknown as Record<string, unknown>)[k]) === String(v)),
                );
                return Promise.resolve({ data: found ?? null, error: null });
              },
            };
            return query;
          },
          insert(payload: Partial<SupabaseRoomRow>) {
            return {
              select() {
                return {
                  single() {
                    if (options?.fail) {
                      return Promise.resolve({ data: null, error: new Error('network down') });
                    }
                    const row: SupabaseRoomRow = {
                      id: `sb-room-${seq++}`,
                      name: String(payload.name ?? ''),
                      description: payload.description ?? '',
                      color: payload.color ?? 'midnight-gold',
                      is_private: Boolean(payload.is_private),
                      invite_code: payload.invite_code ?? null,
                      host_name: payload.host_name ?? 'Host',
                      created_at: new Date(1700000000000 + seq * 1000).toISOString(),
                    };
                    rooms.push(row);
                    return Promise.resolve({ data: row, error: null });
                  },
                };
              },
            };
          },
          delete() {
            return {
              eq(col: string, val: unknown) {
                if (options?.fail) {
                  return Promise.resolve({ error: new Error('network down') });
                }
                const idx = rooms.findIndex(
                  (r) => String((r as unknown as Record<string, unknown>)[col]) === String(val),
                );
                if (idx >= 0) rooms.splice(idx, 1);
                return Promise.resolve({ error: null });
              },
            };
          },
        };
      }

      // messages table
      return {
        select() {
          const filters: Array<[string, unknown]> = [];
          const query = {
            eq(col: string, val: unknown) {
              filters.push([col, val]);
              return query;
            },
            order() {
              if (options?.fail) {
                return Promise.resolve({ data: null, error: new Error('network down') });
              }
              const matched = messages.filter((m) =>
                filters.every(([k, v]) => String((m as unknown as Record<string, unknown>)[k]) === String(v)),
              );
              return Promise.resolve({ data: matched, error: null });
            },
          };
          return query;
        },
        insert(payload: Partial<SupabaseMessageRow>) {
          return {
            select() {
              return {
                single() {
                  if (options?.fail) {
                    return Promise.resolve({ data: null, error: new Error('network down') });
                  }
                  const row: SupabaseMessageRow = {
                    id: `sb-msg-${seq++}`,
                    room_id: String(payload.room_id ?? ''),
                    sender: payload.sender ?? 'Mgeni',
                    text: payload.text ?? '',
                    created_at: new Date(1700000000000 + seq * 1000).toISOString(),
                  };
                  messages.push(row);
                  return Promise.resolve({ data: row, error: null });
                },
              };
            },
          };
        },
      };
    },
    channel() {
      const ch = {
        on(_type: string, _filter: unknown, cb: (payload: { new: SupabaseMessageRow }) => void) {
          realtimeHandler = cb;
          return ch;
        },
        subscribe() {
          return ch;
        },
      };
      return ch;
    },
    removeChannel() {
      removedChannels += 1;
      return Promise.resolve('ok');
    },
  } as unknown as SupabaseClient;

  return {
    client,
    rooms,
    messages,
    emitRealtimeInsert(row: SupabaseMessageRow) {
      messages.push(row);
      realtimeHandler?.({ new: row });
    },
    getRemovedChannels() {
      return removedChannels;
    },
  };
}

test('generateSixDigitCode produces valid 6-digit invite codes', () => {
  const low = generateSixDigitCode(() => 0);
  const mid = generateSixDigitCode(() => 0.42);
  const high = generateSixDigitCode(() => 0.99999);
  assert.equal(isValidSixDigitCode(low), true);
  assert.equal(isValidSixDigitCode(mid), true);
  assert.equal(isValidSixDigitCode(high), true);
  assert.equal(isValidSixDigitCode('12345'), false);
  assert.equal(isValidSixDigitCode('12a456'), false);
});

test('localStorage fallback works when Supabase client is unavailable', async () => {
  const store = createMemoryStorage();
  const service = createRoomsService(store, { supabase: null });

  const pub = await service.createRoom({
    name: 'Usiku wa Jazz',
    description: 'Filamu tulivu pamoja',
    coverColor: 'ocean-blue',
    privacy: 'public',
    hostName: 'Amina',
  });
  assert.equal(pub.privacy, 'public');
  assert.equal(pub.inviteCode, undefined);

  const priv = await service.createRoom({
    name: 'Chumba cha Siri',
    description: 'Marafiki tu',
    coverColor: 'twilight-plum',
    privacy: 'private',
    hostName: 'Baraka',
  });
  assert.equal(priv.privacy, 'private');
  assert.ok(priv.inviteCode && isValidSixDigitCode(priv.inviteCode));

  const listed = await service.listRooms();
  assert.equal(listed.length, 2);

  assert.equal((await service.joinRoom(priv.inviteCode!))?.id, priv.id);
  assert.equal((await service.joinRoom(pub.id))?.id, pub.id);
  assert.equal(await service.joinRoom('000000'), null);

  assert.equal(await service.deleteRoom(pub.id), true);
  assert.equal(await service.deleteRoom('non-existent'), false);
  assert.equal((await service.listRooms()).length, 1);

  store.setItem(USER_ROOMS_STORAGE_KEY, '{bad-json');
  assert.deepEqual(await service.listRooms(), []);
});

test('Supabase rooms & messages sync, enforce invite_code privacy, and support realtime inserts', async () => {
  const fake = createFakeSupabase();
  // Seed a foreign private room created on another phone
  fake.rooms.push({
    id: 'foreign-priv',
    name: 'Siri ya Rafiki',
    description: 'Code required',
    color: 'warm-ember',
    is_private: true,
    invite_code: '654321',
    host_name: 'Neema',
    created_at: new Date(1700000000000).toISOString(),
  });

  const store = createMemoryStorage();
  const errors: string[] = [];
  const service = createRoomsService(store, {
    supabase: fake.client,
    onError: (msg) => errors.push(msg),
  });

  const createdPub = await service.createRoom({
    name: 'Sinema ya Wote',
    description: 'Karibuni nyote',
    coverColor: 'ocean-blue',
    privacy: 'public',
    hostName: 'Baraka',
  });
  assert.equal(createdPub.id, 'sb-room-1');

  // Foreign private room must NOT appear in listRooms before invite_code unlock
  const beforeUnlock = await service.listRooms();
  assert.deepEqual(beforeUnlock.map((r) => r.id), ['sb-room-1']);

  // Cannot open foreign private room by raw ID alone
  assert.equal(await service.joinRoom('foreign-priv'), null);
  // Wrong code rejected
  assert.equal(await service.joinRoom('111111'), null);
  // Correct 6-digit invite code unlocks it
  const unlocked = await service.joinRoom('654321');
  assert.equal(unlocked?.id, 'foreign-priv');

  // Now newest-first list includes both public and unlocked private room
  const afterUnlock = await service.listRooms();
  assert.deepEqual(afterUnlock.map((r) => r.id), ['sb-room-1', 'foreign-priv']);

  // Chat: send, load, and realtime insert
  const receivedRealtime: string[] = [];
  const unsub = service.subscribeRoomMessages(
    createdPub.id,
    (msg) => receivedRealtime.push(msg.text),
    'Baraka',
  );

  const sent = await service.sendRoomMessage(createdPub.id, 'Baraka', 'Karibuni!');
  assert.equal(sent.senderName, 'Baraka');
  assert.equal(sent.text, 'Karibuni!');

  fake.emitRealtimeInsert({
    id: 'sb-rt-99',
    room_id: createdPub.id,
    sender: 'Amina',
    text: 'Asante sana!',
    created_at: new Date(1700000090000).toISOString(),
  });
  assert.deepEqual(receivedRealtime, ['Asante sana!']);

  const loadedMsgs = await service.loadRoomMessages(createdPub.id, 'Baraka');
  assert.equal(loadedMsgs.length, 2);
  unsub();
  assert.equal(fake.getRemovedChannels(), 1);

  // Delete room removes from Supabase
  assert.equal(await service.deleteRoom(createdPub.id), true);
  assert.equal(fake.rooms.some((r) => r.id === createdPub.id), false);
  assert.equal(errors.length, 0);
});

test('Supabase failures emit exact Swahili message and fall back to localStorage safely', async () => {
  const fake = createFakeSupabase({ fail: true });
  const store = createMemoryStorage();
  const errors: string[] = [];
  const service = createRoomsService(store, {
    supabase: fake.client,
    onError: (msg) => errors.push(msg),
  });

  const created = await service.createRoom({
    name: 'Chumba cha Offline',
    coverColor: 'midnight-gold',
    privacy: 'public',
    hostName: 'Baraka',
  });
  assert.ok(created.id.startsWith('uroom-'));
  assert.equal(errors[0], SUPABASE_ERROR_MESSAGE_SW);
  assert.equal(SUPABASE_ERROR_MESSAGE_SW, 'Mtandao umeshindwa, jaribu tena');

  const listed = await service.listRooms();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, created.id);

  const msg = await service.sendRoomMessage(created.id, 'Baraka', 'Salama');
  assert.equal(msg.text, 'Salama');
  const loaded = await service.loadRoomMessages(created.id, 'Baraka');
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].text, 'Salama');
  assert.ok(errors.length >= 4);
  assert.ok(errors.every((e) => e === 'Mtandao umeshindwa, jaribu tena'));
});

test('row mappers and mergeUniqueMessages deduplicate cleanly', () => {
  const room = mapSupabaseRoomRow({
    id: 42,
    name: 'Mkutano',
    description: 'Usiku',
    color: 'lagoon-teal',
    is_private: true,
    invite_code: '987654',
    host_name: 'Salma',
    created_at: '2027-01-01T12:00:00.000Z',
  });
  assert.equal(room?.id, '42');
  assert.equal(room?.privacy, 'private');
  assert.equal(room?.inviteCode, '987654');

  const m1 = mapSupabaseMessageRow(
    { id: 'm1', room_id: '42', sender: 'Salma', text: 'Habari', created_at: '2027-01-01T12:05:00.000Z' },
    'Salma',
  )!;
  assert.equal(m1.isSelf, true);
  assert.equal(mergeUniqueMessages([m1], m1).length, 1);
});

test('createRoom rejects names shorter than 2 characters', async () => {
  const service = createRoomsService(createMemoryStorage(), { supabase: null });
  await assert.rejects(
    () =>
      service.createRoom({
        name: 'A',
        coverColor: 'midnight-gold',
        privacy: 'public',
        hostName: 'Lina',
      }),
    /ROOM_NAME_TOO_SHORT/,
  );
});
