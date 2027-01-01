import assert from 'node:assert/strict';
import test from 'node:test';
import { getStats, readSavedUsernames, readUploadedClipNames } from './statsService.ts';
import type { UserRoom } from './roomsService.ts';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test('getStats returns zeros and empty lists when no data exists yet', async () => {
  const storage = createMemoryStorage();
  const stats = await getStats({
    storage,
    listRoomsFn: async () => [],
    detectStandaloneFn: () => false,
  });

  assert.equal(stats.totalUsers, 0);
  assert.deepEqual(stats.usernames, []);
  assert.equal(stats.totalRooms, 0);
  assert.deepEqual(stats.rooms, []);
  assert.equal(stats.totalClips, 0);
  assert.deepEqual(stats.clipNames, []);
  assert.equal(stats.continueWatching, null);
  assert.equal(stats.installMode, 'browser');
  assert.equal(stats.onlineNow, null);
});

test('getStats reports real usernames, rooms, uploaded clips only, movie, and standalone mode', async () => {
  const sampleRoom: UserRoom = {
    id: 'uroom-1',
    name: 'Usiku wa Sinema',
    description: 'Pamoja',
    coverColor: 'ocean-blue',
    privacy: 'private',
    inviteCode: '482910',
    hostName: 'Baraka',
    createdAt: 1735689600000,
    memberCount: 1,
  };

  const storage = createMemoryStorage({
    mstar_display_name: '  Baraka  ',
    mstar_clips: JSON.stringify([
      { id: 'c1', title: 'Clip Yangu', isUploaded: true },
      { id: 'c2', title: 'Starter Clip', isUploaded: false },
    ]),
    mstar_continue_watching: JSON.stringify({
      title: 'Mvua Dirishani',
      movieId: 'rain-window',
      roomMoodId: 'lonely',
      positionSec: 125,
      durationSec: 600,
      isLocalFile: false,
      updatedAt: 1735689600000,
    }),
  });

  const stats = await getStats({
    storage,
    listRoomsFn: async () => [sampleRoom],
    detectStandaloneFn: () => true,
  });

  assert.equal(stats.totalUsers, 1);
  assert.deepEqual(stats.usernames, ['Baraka']);
  assert.equal(stats.totalRooms, 1);
  assert.equal(stats.rooms[0]?.name, 'Usiku wa Sinema');
  assert.equal(stats.totalClips, 1);
  assert.deepEqual(stats.clipNames, ['Clip Yangu']);
  assert.equal(stats.continueWatching?.title, 'Mvua Dirishani');
  assert.equal(stats.continueWatching?.positionSec, 125);
  assert.equal(stats.installMode, 'standalone');
});

test('readSavedUsernames and readUploadedClipNames handle corrupted JSON safely', () => {
  const storage = createMemoryStorage({
    mstar_display_name: '   ',
    mstar_clips: '{not-valid-json',
  });

  assert.deepEqual(readSavedUsernames(storage), []);
  assert.deepEqual(readUploadedClipNames(storage), []);
});
