import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendUniqueMessage,
  buildRoomRoster,
  detectLikelyLanguage,
  formatPlaybackTime,
  getInitials,
  getMessageDisplayText,
  mergeMessageTranslation,
  validateChatMessage,
  validateDisplayName,
  validatePrivateRoomName,
} from './mstarLogic.ts';
import type { ChatMessage, RoomMember } from './types.ts';

test('detectLikelyLanguage recognizes Kiswahili and English phrases', () => {
  assert.equal(detectLikelyLanguage('Habari za usiku rafiki, nina upweke sana'), 'sw');
  assert.equal(detectLikelyLanguage('Hello friend, I feel lonely tonight'), 'en');
  assert.equal(detectLikelyLanguage('12345', 'sw'), 'sw');
});

test('validateChatMessage trims and rejects empty messages', () => {
  assert.equal(validateChatMessage('   ').ok, false);
  const valid = validateChatMessage('  Habari rafiki  ');
  assert.equal(valid.ok, true);
  assert.equal(valid.value, 'Habari rafiki');
  assert.equal(validateChatMessage('a'.repeat(450)).ok, false);
});

test('validateDisplayName and validatePrivateRoomName enforce minimum length', () => {
  assert.equal(validateDisplayName('A').ok, false);
  assert.equal(validateDisplayName('Amani').ok, true);
  assert.equal(validatePrivateRoomName(' ').ok, false);
  assert.equal(validatePrivateRoomName('Chai ya Usiku').ok, true);
});

test('formatPlaybackTime formats MM:SS cleanly', () => {
  assert.equal(formatPlaybackTime(0), '00:00');
  assert.equal(formatPlaybackTime(75), '01:15');
  assert.equal(formatPlaybackTime(468), '07:48');
  assert.equal(formatPlaybackTime(-5), '00:00');
});

test('getInitials returns up to two uppercase letters', () => {
  assert.equal(getInitials('Amani Juma'), 'AJ');
  assert.equal(getInitials('Neema'), 'NE');
  assert.equal(getInitials('  '), 'MS');
});

test('buildRoomRoster keeps exactly 5 people with current user included', () => {
  const companions: RoomMember[] = [
    { id: 'c1', name: 'Amani', city: 'Dar', avatarInitials: 'AM', avatarTone: '#111', isPremium: true },
    { id: 'c2', name: 'Claire', city: 'Nairobi', avatarInitials: 'CL', avatarTone: '#222', isPremium: false },
    { id: 'c3', name: 'Baraka', city: 'Mwanza', avatarInitials: 'BK', avatarTone: '#333', isPremium: false },
    { id: 'c4', name: 'Daniel', city: 'London', avatarInitials: 'DN', avatarTone: '#444', isPremium: false },
  ];
  const connected: RoomMember[] = [
    { id: 'u-self', name: 'Khalid', city: 'Arusha', avatarInitials: 'KH', avatarTone: '#555', isPremium: true },
  ];
  const roster = buildRoomRoster(companions, connected, 'u-self', 5);
  assert.equal(roster.length, 5);
  assert.equal(roster[0].id, 'u-self');
  assert.equal(roster[0].isSelf, true);
  assert.equal(roster[0].isPremium, true);
});

test('getMessageDisplayText switches cleanly between original, sw, and en', () => {
  const msg: ChatMessage = {
    id: 'm1',
    roomId: 'mood-lonely',
    senderId: 'c1',
    senderName: 'Amani',
    senderInitials: 'AM',
    senderTone: '#111',
    senderIsPremium: false,
    originalText: 'Karibu sana usiku huu.',
    originalLang: 'sw',
    translations: {
      sw: 'Karibu sana usiku huu.',
      en: 'Welcome tonight.',
    },
    timestamp: '23:00',
  };

  assert.deepEqual(getMessageDisplayText(msg, 'original'), {
    text: 'Karibu sana usiku huu.',
    isTranslated: false,
    needsTranslation: false,
    targetLang: 'sw',
  });
  assert.deepEqual(getMessageDisplayText(msg, 'en'), {
    text: 'Welcome tonight.',
    isTranslated: true,
    needsTranslation: false,
    targetLang: 'en',
  });

  const missing: ChatMessage = { ...msg, translations: { sw: 'Karibu sana usiku huu.' } };
  assert.equal(getMessageDisplayText(missing, 'en').needsTranslation, true);
});

test('appendUniqueMessage is idempotent and mergeMessageTranslation attaches translation', () => {
  const base: ChatMessage = {
    id: 'm1',
    roomId: 'mood-lonely',
    senderId: 'u1',
    senderName: 'Test',
    senderInitials: 'TE',
    senderTone: '#111',
    senderIsPremium: false,
    originalText: 'Hello',
    originalLang: 'en',
    translations: { en: 'Hello' },
    timestamp: '23:10',
  };

  const once = appendUniqueMessage([], base);
  const twice = appendUniqueMessage(once, base);
  assert.equal(twice.length, 1);

  const merged = mergeMessageTranslation(twice, 'm1', 'sw', 'Hujambo');
  assert.equal(merged[0].translations.sw, 'Hujambo');
});
