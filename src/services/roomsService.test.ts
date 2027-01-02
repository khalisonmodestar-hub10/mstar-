import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  clearLegacyDemoStorage,
  createRoomsService,
  generateSixDigitCode,
  isValidSixDigitCode,
  mapPresenceStateToMembers,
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
    get length() {
      return map.size;
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
  };
}

function createFakeSupabase(options?: { failMessage?: string }) {
  const rooms: SupabaseRoomRow[] = [];
  const messages: SupabaseMessageRow[] = [];
  const insertedRoomPayloads: Record<string, unknown>[] = [];
  let seq = 1;
  let realtimeHandler: ((payload: { new: SupabaseMessageRow }) => void) | null = null;
  let removedChannels = 0;

  const failError = options?.failMessage ? { message: options.failMessage } : null;

  const client = {
    from(table: string) {
      if (table === 'rooms') {
        return {
          select() {
            const filters: Array<[string, unknown]> = [];
            const query = {
              order(_col: string, opts?: { ascending?: boolean }) {
                if (failError) {
                  return Promise.resolve({ data: null, error: failError });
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
                if (failError) {
                  return Promise.resolve({ data: null, error: failError });
                }
                const found = rooms.find((r) =>
                  filters.every(([k, v]) => String((r as unknown as Record<string, unknown>)[k]) === String(v)),
                );
                return Promise.resolve({ data: found ?? null, error: null });
              },
            };
            return query;
          },
          insert(payload: Record<string, unknown>) {
            insertedRoomPayloads.push(payload);
            return {
              select() {
                return {
                  single() {
                    if (failError) {
                      return Promise.resolve({ data: null, error: failError });
                    }
                    const row: SupabaseRoomRow = {
                      id: `sb-room-${seq++}`,
                      name: String(payload.name ?? ''),
                      description: (payload.description as string | null) ?? '',
                      video_url: (payload.video_url as string | null) ?? null,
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
                if (failError) {
                  return Promise.resolve({ error: failError });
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

      return {
        select() {
          const filters: Array<[string, unknown]> = [];
          const query = {
            eq(col: string, val: unknown) {
              filters.push([col, val]);
              return query;
            },
            order() {
              if (failError) {
                return Promise.resolve({ data: null, error: failError });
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
                  if (failError) {
                    return Promise.resolve({ data: null, error: failError });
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
    insertedRoomPayloads,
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

test('createRoom inserts only name, description, and video_url into Supabase rooms table', async () => {
  const fake = createFakeSupabase();
  const store = createMemoryStorage();
  const errors: string[] = [];
  const service = createRoomsService(store, {
    supabase: fake.client,
    onError: (msg) => errors.push(msg),
  });

  const created = await service.createRoom({
    name: 'Sinema ya Wote',
    description: 'Karibuni nyote',
    videoUrl: 'https://example.com/movie.mp4',
    coverColor: 'ocean-blue',
    privacy: 'public',
    hostName: 'Host One',
  });

  assert.deepEqual(Object.keys(fake.insertedRoomPayloads[0]).sort(), [
    'description',
    'name',
    'video_url',
  ]);
  assert.equal(created.id, 'sb-room-1');
  assert.equal(created.videoUrl, 'https://example.com/movie.mp4');

  const listed = await service.listRooms();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, 'sb-room-1');

  // Chat: send, load, and realtime insert
  const receivedRealtime: string[] = [];
  const unsub = service.subscribeRoomMessages(
    created.id,
    (msg) => receivedRealtime.push(msg.text),
    'Host One',
  );
  await service.sendRoomMessage(created.id, 'Host One', 'Karibuni!');
  fake.emitRealtimeInsert({
    id: 'sb-rt-99',
    room_id: created.id,
    sender: 'Guest Two',
    text: 'Asante sana!',
    created_at: new Date(1700000090000).toISOString(),
  });
  assert.deepEqual(receivedRealtime, ['Asante sana!']);
  assert.equal((await service.loadRoomMessages(created.id, 'Host One')).length, 2);
  unsub();
  assert.equal(fake.getRemovedChannels(), 1);

  assert.equal(await service.deleteRoom(created.id), true);
  assert.equal((await service.listRooms()).length, 0);
  assert.equal(errors.length, 0);
});

test('createRoom and listRooms never silently fall back to localStorage and emit exact error.message', async () => {
  const fake = createFakeSupabase({
    failMessage: "Could not find the 'video_url' column of 'rooms' in the schema cache",
  });
  const store = createMemoryStorage();
  const errors: string[] = [];
  const service = createRoomsService(store, {
    supabase: fake.client,
    onError: (msg) => errors.push(msg),
  });

  await assert.rejects(
    () =>
      service.createRoom({
        name: 'Chumba Kifailure',
        coverColor: 'midnight-gold',
        privacy: 'public',
        hostName: 'Host One',
      }),
    /video_url/,
  );

  // Must NOT create any localStorage room
  assert.equal(store.getItem('mstar_user_rooms'), null);
  assert.equal(
    errors[0],
    "Could not find the 'video_url' column of 'rooms' in the schema cache",
  );

  // listRooms returns empty array instead of silent local fallback and emits exact error.message
  const listed = await service.listRooms();
  assert.deepEqual(listed, []);
  assert.equal(
    errors[1],
    "Could not find the 'video_url' column of 'rooms' in the schema cache",
  );
});

test('row mappers and mergeUniqueMessages deduplicate cleanly', () => {
  const room = mapSupabaseRoomRow({
    id: 42,
    name: 'Mkutano',
    description: 'Usiku',
    video_url: 'https://example.com/a.mp4',
    created_at: '2027-01-01T12:00:00.000Z',
  });
  assert.equal(room?.id, '42');
  assert.equal(room?.privacy, 'public');
  assert.equal(room?.videoUrl, 'https://example.com/a.mp4');

  const m1 = mapSupabaseMessageRow(
    { id: 'm1', room_id: '42', sender: 'Host Two', text: 'Habari', created_at: '2027-01-01T12:05:00.000Z' },
    'Host Two',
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

test('mapPresenceStateToMembers keeps count = 1 when alone and orders self first', () => {
  const alone = mapPresenceStateToMembers({}, { id: 'u1', name: 'Mimi' });
  assert.equal(alone.length, 1);
  assert.equal(alone[0].id, 'u1');
  assert.equal(alone[0].isSelf, true);

  const two = mapPresenceStateToMembers(
    {
      u2: [{ id: 'u2', name: 'Rafiki', joinedAt: 100 }],
      u1: [{ id: 'u1', name: 'Mimi', joinedAt: 200 }],
    },
    { id: 'u1', name: 'Mimi' },
  );
  assert.equal(two.length, 2);
  assert.equal(two[0].id, 'u1');
  assert.equal(two[1].id, 'u2');
});

test('loadRoomMessages and sendRoomMessage never fall back to localStorage on Supabase errors', async () => {
  const fake = createFakeSupabase({ failMessage: 'messages table unavailable' });
  const store = createMemoryStorage();
  const errors: string[] = [];
  const service = createRoomsService(store, {
    supabase: fake.client,
    onError: (msg) => errors.push(msg),
  });

  const msgs = await service.loadRoomMessages('sb-room-1', 'Mimi');
  assert.deepEqual(msgs, []);
  assert.equal(errors[0], 'messages table unavailable');

  await assert.rejects(
    () => service.sendRoomMessage('sb-room-1', 'Mimi', 'Hello'),
    /messages table unavailable/,
  );
  assert.equal(store.getItem('mstar_user_room_msgs_sb-room-1'), null);
});

test('clearLegacyDemoStorage deletes stale local rooms and messages while preserving user profile', () => {
  const store = createMemoryStorage();
  store.setItem('mstar_user_rooms', '[{"id":"old-demo"}]');
  store.setItem('mstar_user_room_msgs_old-demo', '[{"text":"hi"}]');
  store.setItem('mstar_user_room_msgs_abc', '[{"text":"yo"}]');
  store.setItem('mstar_display_name', 'Mimi');
  store.setItem('mstar_lang', 'sw');
  store.setItem('mstar_unlocked_private_rooms', '["r1"]');

  clearLegacyDemoStorage(store);

  assert.equal(store.getItem('mstar_user_rooms'), null);
  assert.equal(store.getItem('mstar_user_room_msgs_old-demo'), null);
  assert.equal(store.getItem('mstar_user_room_msgs_abc'), null);
  assert.equal(store.getItem('mstar_display_name'), 'Mimi');
  assert.equal(store.getItem('mstar_lang'), 'sw');
  assert.equal(store.getItem('mstar_unlocked_private_rooms'), '["r1"]');
});
