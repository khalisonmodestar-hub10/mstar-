import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLIPS_SOUND_STORAGE_KEY,
  CLIPS_STORAGE_KEY,
  STARTER_CLIPS,
  addClipComment,
  deriveClipTitle,
  pruneBrokenUploadedClips,
  readClips,
  readClipsSoundPref,
  toggleClipLike,
  writeClips,
  writeClipsSoundPref,
  type StorageLike,
} from './clipsStorage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('readClips returns starter clips on empty or corrupted storage', () => {
  const store = createMemoryStorage();
  assert.equal(readClips(store).length, STARTER_CLIPS.length);
  store.setItem(CLIPS_STORAGE_KEY, 'broken');
  assert.equal(readClips(store).length, STARTER_CLIPS.length);
});

test('deriveClipTitle, toggleClipLike, addClipComment, and writeClips work cleanly', () => {
  assert.equal(deriveClipTitle('sunset_clip-01.mp4'), 'sunset clip 01');
  const store = createMemoryStorage();
  const base = readClips(store);
  const liked = toggleClipLike(base, base[0].id);
  assert.equal(liked[0].likedByMe, true);
  assert.equal(liked[0].likes, base[0].likes + 1);

  const commented = addClipComment(liked, base[0].id, {
    id: 'c1',
    author: 'Baraka',
    text: 'Kali sana!',
    timestamp: '21:10',
  });
  assert.equal(commented[0].comments.length, base[0].comments.length + 1);

  writeClips(commented, store);
  const reloaded = readClips(store);
  assert.equal(reloaded[0].likedByMe, true);
  assert.equal(reloaded[0].comments[reloaded[0].comments.length - 1].text, 'Kali sana!');
});

test('readClipsSoundPref and writeClipsSoundPref persist sound on/off choice', () => {
  const store = createMemoryStorage();
  assert.equal(readClipsSoundPref(store), true);
  writeClipsSoundPref(false, store);
  assert.equal(store.getItem(CLIPS_SOUND_STORAGE_KEY), 'off');
  assert.equal(readClipsSoundPref(store), false);
  writeClipsSoundPref(true, store);
  assert.equal(store.getItem(CLIPS_SOUND_STORAGE_KEY), 'on');
  assert.equal(readClipsSoundPref(store), true);
});

test('pruneBrokenUploadedClips removes uploaded clips missing from IndexedDB while keeping starters and valid uploads', () => {
  const mixed = [
    {
      id: 'broken-upload',
      title: 'Old name only',
      author: 'Baraka',
      isUploaded: true,
      likes: 0,
      likedByMe: false,
      comments: [],
      createdAt: 100,
    },
    {
      id: 'valid-upload',
      title: 'Saved blob clip',
      author: 'Baraka',
      isUploaded: true,
      likes: 2,
      likedByMe: false,
      comments: [],
      createdAt: 200,
    },
    ...STARTER_CLIPS,
  ];

  const cleaned = pruneBrokenUploadedClips(mixed, new Set(['valid-upload']));
  assert.equal(cleaned.some((c) => c.id === 'broken-upload'), false);
  assert.equal(cleaned.some((c) => c.id === 'valid-upload'), true);
  assert.equal(cleaned.length, 1 + STARTER_CLIPS.length);
});
