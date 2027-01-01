import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getInstallActionMode,
  isIOSSafariDevice,
  isStandaloneDisplayMode,
} from './pwaDetect.ts';

test('isStandaloneDisplayMode detects installed standalone mode across Chromium and iOS', () => {
  assert.equal(isStandaloneDisplayMode(false, false), false);
  assert.equal(isStandaloneDisplayMode(false, undefined), false);
  assert.equal(isStandaloneDisplayMode(true, false), true);
  assert.equal(isStandaloneDisplayMode(false, true), true);
});

test('isIOSSafariDevice identifies iPhone, iPad, iPod, and touch iPadOS', () => {
  assert.equal(
    isIOSSafariDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15'),
    true,
  );
  assert.equal(
    isIOSSafariDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, 'MacIntel'),
    true,
  );
  assert.equal(
    isIOSSafariDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/124.0.0.0 Mobile'),
    false,
  );
  assert.equal(
    isIOSSafariDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0, 'MacIntel'),
    false,
  );
});

test('getInstallActionMode hides button when installed and routes prompt vs iOS guide cleanly', () => {
  assert.equal(
    getInstallActionMode({ isInstalled: true, hasDeferredPrompt: true, isIOS: true }),
    'hidden',
  );
  assert.equal(
    getInstallActionMode({ isInstalled: false, hasDeferredPrompt: true, isIOS: false }),
    'prompt',
  );
  assert.equal(
    getInstallActionMode({ isInstalled: false, hasDeferredPrompt: false, isIOS: true }),
    'ios-guide',
  );
  assert.equal(
    getInstallActionMode({ isInstalled: false, hasDeferredPrompt: false, isIOS: false }),
    'fallback-guide',
  );
});
