import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTINUE_WATCHING_KEY,
  formatResumeTime,
  getResumeProgressPct,
  readContinueWatching,
  writeContinueWatching,
  type StorageLike,
} from './continueWatching';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('writeContinueWatching and readContinueWatching round-trip cleanly', () => {
  const store = createMemoryStorage();
  const saved = writeContinueWatching(
    {
      title: 'Mvua Dirishani',
      movieId: 'rooftop-rain',
      roomMoodId: 'thoughts',
      positionSec: 125.9,
      durationSec: 542.4,
      isLocalFile: false,
      updatedAt: 1000,
    },
    store,
  );
  assert.ok(saved);
  assert.equal(saved.positionSec, 125);
  assert.equal(saved.durationSec, 542);
  assert.deepEqual(readContinueWatching(store), saved);

  // Corrupted payload returns null gracefully
  store.setItem(CONTINUE_WATCHING_KEY, '{not-json');
  assert.equal(readContinueWatching(store), null);
});

test('formatResumeTime and getResumeProgressPct handle edge cases', () => {
  assert.equal(formatResumeTime(0), '0:00');
  assert.equal(formatResumeTime(125), '2:05');
  assert.equal(formatResumeTime(3665), '1:01:05');
  assert.equal(getResumeProgressPct(0, 100), 0);
  assert.equal(getResumeProgressPct(50, 200), 25);
  assert.equal(getResumeProgressPct(999, 200), 100);
  assert.equal(getResumeProgressPct(30, 0), 0);
});
