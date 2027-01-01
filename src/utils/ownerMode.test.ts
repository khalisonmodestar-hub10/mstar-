import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_LONG_PRESS_MS,
  OWNER_PIN_HASH_KEY,
  OWNER_STORAGE_KEY,
  changeOwnerPin,
  checkOwnerPin,
  hashPin,
  readOwnerMode,
  verifyOwnerPin,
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

test('verifyOwnerPin falls back to default PIN until a SHA-256 custom hash is saved', async () => {
  const storage = createMemoryStorage();
  assert.equal(await verifyOwnerPin('1234', storage), true);
  assert.equal(await verifyOwnerPin('9999', storage), false);

  const wrongCurrent = await changeOwnerPin(
    { currentPin: '0000', newPin: '5678', confirmPin: '5678' },
    storage,
  );
  assert.deepEqual(wrongCurrent, { ok: false, error: 'PIN ya sasa siyo sahihi' });

  const tooShort = await changeOwnerPin(
    { currentPin: '1234', newPin: '12', confirmPin: '12' },
    storage,
  );
  assert.equal(tooShort.ok, false);

  const mismatch = await changeOwnerPin(
    { currentPin: '1234', newPin: '5678', confirmPin: '5679' },
    storage,
  );
  assert.deepEqual(mismatch, { ok: false, error: 'PIN mpya hazifanani' });

  const saved = await changeOwnerPin(
    { currentPin: '1234', newPin: '56789', confirmPin: '56789' },
    storage,
  );
  assert.deepEqual(saved, { ok: true });

  const stored = storage.getItem(OWNER_PIN_HASH_KEY);
  assert.ok(stored && stored.length === 64);
  assert.notEqual(stored, '56789');
  assert.equal(stored, await hashPin('56789'));

  // Default PIN no longer works once custom hash exists
  assert.equal(await verifyOwnerPin('1234', storage), false);
  assert.equal(await verifyOwnerPin('56789', storage), true);
});
