import test from 'node:test';
import assert from 'node:assert/strict';
import {
  USER_ROOMS_STORAGE_KEY,
  createRoomsService,
  generateSixDigitCode,
  isValidSixDigitCode,
  type StorageLike,
} from './roomsService';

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

test('createRoom, listRooms, joinRoom, and deleteRoom work cleanly', async () => {
  const store = createMemoryStorage();
  const service = createRoomsService(store);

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
  assert.ok(listed.some((r) => r.id === priv.id));

  const joinedByCode = await service.joinRoom(priv.inviteCode!);
  assert.equal(joinedByCode?.id, priv.id);

  const joinedById = await service.joinRoom(pub.id);
  assert.equal(joinedById?.id, pub.id);

  assert.equal(await service.joinRoom('000000'), null);

  assert.equal(await service.deleteRoom(pub.id), true);
  assert.equal(await service.deleteRoom('non-existent'), false);
  const afterDelete = await service.listRooms();
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0].id, priv.id);

  // Handles corrupted storage gracefully
  store.setItem(USER_ROOMS_STORAGE_KEY, '{bad-json');
  assert.deepEqual(await service.listRooms(), []);
});

test('createRoom rejects names shorter than 2 characters', async () => {
  const service = createRoomsService(createMemoryStorage());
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
