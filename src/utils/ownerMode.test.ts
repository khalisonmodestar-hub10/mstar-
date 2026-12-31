import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_LONG_PRESS_MS,
  OWNER_STORAGE_KEY,
  checkOwnerPin,
  readOwnerMode,
  writeOwnerMode,
  type SimpleStorage,
} from './ownerMode.ts';

function createMemoryStorage(): SimpleStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

test('checkOwnerPin accepts only exact PIN 1234', () => {
  assert.equal(OWNER_LONG_PRESS_MS, 2000);
  assert.equal(checkOwnerPin('1234'), true);
  assert.equal(checkOwnerPin('1234 '), false);
  assert.equal(checkOwnerPin(' 1234'), false);
  assert.equal(checkOwnerPin('0000'), false);
  assert.equal(checkOwnerPin(''), false);
});

test('readOwnerMode and writeOwnerMode persist and remove mstar_owner cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(OWNER_STORAGE_KEY, 'mstar_owner');
  assert.equal(readOwnerMode(storage), false);

  writeOwnerMode(true, storage);
  assert.equal(storage.getItem('mstar_owner'), '1');
  assert.equal(readOwnerMode(storage), true);

  writeOwnerMode(false, storage);
  assert.equal(storage.getItem('mstar_owner'), null);
  assert.equal(readOwnerMode(storage), false);
});
