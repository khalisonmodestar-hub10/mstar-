import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_AUDIO_NOTICE_SW,
  UNPLAYABLE_MOVIE_MESSAGE_SW,
  VIDEO_FILE_ACCEPT,
  detectNoPlayableAudioTrack,
  getMimeGuessForFilename,
  isContainerUnsupported,
  isSupportedVideoFile,
} from './videoMedia.ts';

test('VIDEO_FILE_ACCEPT includes all required video extensions including mkv and avi', () => {
  for (const ext of ['.mp4', '.mkv', '.avi', '.mov', '.webm', '.m4v', '.3gp', '.ts', '.flv', '.wmv']) {
    assert.ok(VIDEO_FILE_ACCEPT.includes(ext), `missing ${ext}`);
  }
  assert.equal(NO_AUDIO_NOTICE_SW, 'Sauti ya file hii haisomwi na simu, jaribu MP4');
});

test('isSupportedVideoFile accepts video mime types and matching extensions even with empty mime type', () => {
  assert.equal(isSupportedVideoFile({ name: 'movie.mkv', type: '' }), true);
  assert.equal(isSupportedVideoFile({ name: 'clip.AVI', type: '' }), true);
  assert.equal(isSupportedVideoFile({ name: 'film.3gp', type: '' }), true);
  assert.equal(isSupportedVideoFile({ name: 'stream.ts', type: '' }), true);
  assert.equal(isSupportedVideoFile({ name: 'old.wmv', type: '' }), true);
  assert.equal(isSupportedVideoFile({ name: 'video.flv', type: '' }), true);
  assert.equal(isSupportedVideoFile({ name: 'phone.m4v', type: '' }), true);
  assert.equal(isSupportedVideoFile({ name: 'unknown.bin', type: 'video/mp4' }), true);
  assert.equal(isSupportedVideoFile({ name: 'notes.txt', type: 'text/plain' }), false);
  assert.equal(isSupportedVideoFile({ name: 'photo.jpg', type: '' }), false);
});

test('detectNoPlayableAudioTrack detects silent/unsupported audio tracks reliably without early false positives', () => {
  // Not loaded yet
  assert.equal(detectNoPlayableAudioTrack({ readyState: 0, currentTime: 0, audioTracks: { length: 0 } }), false);

  // audioTracks API
  assert.equal(detectNoPlayableAudioTrack({ readyState: 1, currentTime: 0, audioTracks: { length: 0 } }), true);
  assert.equal(detectNoPlayableAudioTrack({ readyState: 1, currentTime: 0, audioTracks: { length: 1 } }), false);

  // Firefox mozHasAudio
  assert.equal(detectNoPlayableAudioTrack({ readyState: 2, currentTime: 0.2, mozHasAudio: false }), true);
  assert.equal(detectNoPlayableAudioTrack({ readyState: 2, currentTime: 0.2, mozHasAudio: true }), false);

  // Chromium webkitAudioDecodedByteCount (waits until >= 0.6s)
  assert.equal(detectNoPlayableAudioTrack({ readyState: 4, currentTime: 0.2, webkitAudioDecodedByteCount: 0 }), false);
  assert.equal(detectNoPlayableAudioTrack({ readyState: 4, currentTime: 1.0, webkitAudioDecodedByteCount: 0 }), true);
  assert.equal(detectNoPlayableAudioTrack({ readyState: 4, currentTime: 1.0, webkitAudioDecodedByteCount: 4096 }), false);
});

test('isContainerUnsupported flags MKV/AVI when browser reports empty canPlayType', () => {
  assert.equal(
    UNPLAYABLE_MOVIE_MESSAGE_SW,
    'File hii haisomwi na simu. Tumia MP4 yenye H.264 na AAC',
  );
  assert.equal(getMimeGuessForFilename('movie.mkv'), 'video/x-matroska');
  assert.equal(getMimeGuessForFilename('clip.avi'), 'video/x-msvideo');
  assert.equal(
    isContainerUnsupported({ name: 'movie.mkv', type: '' }, (m) => (m === 'video/x-matroska' ? '' : 'maybe')),
    true,
  );
  assert.equal(
    isContainerUnsupported({ name: 'clip.mp4', type: 'video/mp4' }, () => ''),
    false,
  );
});
