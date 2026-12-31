import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveTitleFromFilename, parseVideoLink } from './videoSource.ts';

test('parseVideoLink extracts standard YouTube watch, short, embed, and shorts links', () => {
  const watch = parseVideoLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(watch.ok, true);
  if (watch.ok) {
    assert.equal(watch.source.kind, 'youtube');
    assert.equal(watch.source.src, 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0&playsinline=1');
  }

  const shortUrl = parseVideoLink('https://youtu.be/dQw4w9WgXcQ?t=42');
  assert.equal(shortUrl.ok, true);
  if (shortUrl.ok) {
    assert.equal(shortUrl.source.kind, 'youtube');
    assert.equal(shortUrl.source.videoId, 'dQw4w9WgXcQ');
  }

  const shorts = parseVideoLink('https://m.youtube.com/shorts/dQw4w9WgXcQ');
  assert.equal(shorts.ok, true);
  if (shorts.ok) {
    assert.equal(shorts.source.kind, 'youtube');
  }

  const embed = parseVideoLink('https://www.youtube.com/embed/dQw4w9WgXcQ');
  assert.equal(embed.ok, true);
  if (embed.ok) {
    assert.equal(embed.source.kind, 'youtube');
  }
});

test('parseVideoLink accepts direct mp4 and webm URLs including query params', () => {
  const mp4 = parseVideoLink('https://example.com/movies/coastal_night.mp4?token=abc');
  assert.equal(mp4.ok, true);
  if (mp4.ok) {
    assert.equal(mp4.source.kind, 'direct');
    assert.equal(mp4.source.title, 'coastal night');
  }

  const webm = parseVideoLink('https://cdn.example.org/night-rain.webm');
  assert.equal(webm.ok, true);
  if (webm.ok) {
    assert.equal(webm.source.kind, 'direct');
    assert.equal(webm.source.title, 'night rain');
  }
});

test('parseVideoLink rejects empty, unsafe, and unsupported links', () => {
  assert.deepEqual(parseVideoLink('   '), { ok: false, error: 'empty' });
  assert.deepEqual(parseVideoLink('javascript:alert(1)'), { ok: false, error: 'invalid' });
  assert.deepEqual(parseVideoLink('https://example.com/page'), { ok: false, error: 'invalid' });
  assert.deepEqual(parseVideoLink('not a url'), { ok: false, error: 'invalid' });
});

test('deriveTitleFromFilename cleans extensions and separators', () => {
  assert.equal(deriveTitleFromFilename('usiku_wa_amani-2026.mp4'), 'usiku wa amani 2026');
  assert.equal(deriveTitleFromFilename('My Film.webm'), 'My Film');
});
