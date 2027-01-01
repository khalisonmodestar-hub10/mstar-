import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_AUDIO_NOTICE_SW,
  UNPLAYABLE_MOVIE_MESSAGE_SW,
  VIDEO_FILE_ACCEPT,
  detectNoPlayableAudioTrack,
} from './videoMedia.ts';

test('VIDEO_FILE_ACCEPT matches required extensions and messages match exact Swahili copy', () => {
  assert.equal(VIDEO_FILE_ACCEPT, 'video/*,.mp4,.mkv,.avi,.mov,.webm,.m4v,.3gp,.ts');
  assert.equal(NO_AUDIO_NOTICE_SW, 'Sauti ya file hii haisomwi na simu, jaribu MP4');
  assert.equal(UNPLAYABLE_MOVIE_MESSAGE_SW, 'File hii haisomwi na simu');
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
