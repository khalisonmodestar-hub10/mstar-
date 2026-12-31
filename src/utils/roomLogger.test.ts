import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LOG_ENTRIES,
  appendLogEntry,
  describeMediaError,
  detectKeyboardTransition,
  formatBytes,
  formatLogAsText,
  formatTimeAndDuration,
  type RoomLogEntry,
} from './roomLogger.ts';

test('appendLogEntry keeps only the last 200 entries', () => {
  let entries: RoomLogEntry[] = [];
  for (let i = 1; i <= MAX_LOG_ENTRIES + 25; i++) {
    entries = appendLogEntry(entries, {
      id: i,
      timestamp: `00:00:${String(i % 60).padStart(2, '0')}.000`,
      category: 'chat',
      message: `msg-${i}`,
    });
  }
  assert.equal(entries.length, MAX_LOG_ENTRIES);
  assert.equal(entries[0]?.id, 26);
  assert.equal(entries[entries.length - 1]?.id, MAX_LOG_ENTRIES + 25);
});

test('formatBytes formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.00 MB');
});

test('formatTimeAndDuration formats current time and total duration', () => {
  assert.equal(formatTimeAndDuration(12.4, 95.8), '0:12 / 1:35 (12.4s / 95.8s)');
  assert.equal(formatTimeAndDuration(Number.NaN, -5), '0:00 / 0:00 (0.0s / 0.0s)');
});

test('describeMediaError includes numeric code, name, and exact message', () => {
  assert.equal(
    describeMediaError({ code: 4, message: 'DEMUXER_ERROR_COULD_NOT_OPEN' }),
    'code=4 (MEDIA_ERR_SRC_NOT_SUPPORTED) message=DEMUXER_ERROR_COULD_NOT_OPEN',
  );
  assert.equal(
    describeMediaError({ code: 2, message: '' }),
    'code=2 (MEDIA_ERR_NETWORK) message=No error message provided by browser',
  );
  assert.match(describeMediaError(null), /code=UNKNOWN/);
});

test('formatLogAsText outputs copyable timestamped plain text', () => {
  const text = formatLogAsText(
    [
      { id: 1, timestamp: '12:00:01.005', category: 'room', message: 'Room code: NIGHT1' },
      { id: 2, timestamp: '12:00:02.100', category: 'file', message: 'Selected clip.mp4' },
    ],
    'NIGHT1',
  );
  assert.match(text, /Mstar Room Debug Log — NIGHT1 \(2 entries\)/);
  assert.match(text, /\[12:00:01\.005\] \[ROOM\] Room code: NIGHT1/);
  assert.match(text, /\[12:00:02\.100\] \[FILE\] Selected clip\.mp4/);
});

test('detectKeyboardTransition detects keyboard open and close with before/after heights', () => {
  const opened = detectKeyboardTransition({
    baselineHeight: 740,
    prevHeight: 740,
    nextHeight: 420,
    wasOpen: false,
    isInputFocused: true,
  });
  assert.equal(opened.isOpen, true);
  assert.equal(opened.event, 'opened');
  assert.equal(opened.logMessage, 'Keyboard opened: height 740px -> 420px (delta -320px)');

  const closed = detectKeyboardTransition({
    baselineHeight: 740,
    prevHeight: 420,
    nextHeight: 740,
    wasOpen: true,
    isInputFocused: false,
  });
  assert.equal(closed.isOpen, false);
  assert.equal(closed.event, 'closed');
  assert.equal(closed.logMessage, 'Keyboard closed: height 420px -> 740px (delta +320px)');

  const steady = detectKeyboardTransition({
    baselineHeight: 740,
    prevHeight: 420,
    nextHeight: 416,
    wasOpen: true,
    isInputFocused: true,
  });
  assert.equal(steady.isOpen, true);
  assert.equal(steady.event, null);
  assert.equal(steady.logMessage, null);
});
