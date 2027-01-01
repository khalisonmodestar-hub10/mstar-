import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoomInviteUrl,
  getRoomSlug,
  normalizeRoomSlug,
  resolveRoomInvite,
} from './roomInvite';

test('normalizeRoomSlug cleans casing, spaces, and punctuation', () => {
  assert.equal(normalizeRoomSlug('  Mvua Dirishani  '), 'mvua-dirishani');
  assert.equal(normalizeRoomSlug('Treni_ya__Usiku!'), 'treni-ya-usiku');
});

test('resolveRoomInvite maps /?room=mvua-dirishani and mood aliases directly', () => {
  assert.deepEqual(resolveRoomInvite('mvua-dirishani'), {
    moodId: 'thoughts',
    movieId: 'rooftop-rain',
  });
  assert.deepEqual(resolveRoomInvite('Mvua Dirishani'), {
    moodId: 'thoughts',
    movieId: 'rooftop-rain',
  });
  assert.deepEqual(resolveRoomInvite('bahari-ya-nyota'), {
    moodId: 'lonely',
    movieId: 'coastal-night',
  });
  assert.deepEqual(resolveRoomInvite('friends'), {
    moodId: 'friends',
    movieId: 'coastal-night',
  });
  assert.equal(resolveRoomInvite('unknown-room'), null);
  assert.equal(resolveRoomInvite(''), null);
  assert.equal(resolveRoomInvite(null), null);
});

test('getRoomSlug and buildRoomInviteUrl generate clean shareable links', () => {
  assert.equal(getRoomSlug('thoughts', 'rooftop-rain'), 'mvua-dirishani');
  assert.equal(getRoomSlug('sleep'), 'treni-ya-usiku');
  assert.equal(
    buildRoomInviteUrl('https://mstar-kappa.vercel.app/', 'mvua-dirishani'),
    'https://mstar-kappa.vercel.app/?room=mvua-dirishani',
  );
});
