import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldReloadOnControllerChange } from './swUpdate';

test('does not reload on first service worker install without prior controller', () => {
  assert.equal(
    shouldReloadOnControllerChange({
      hadControllerAtStart: false,
      hasReloadedInMemory: false,
      nextScriptUrl: 'https://mstar.app/sw.js',
      lastReloadedScriptUrl: null,
    }),
    false,
  );
});

test('reloads once when an existing controller is replaced by a new version', () => {
  assert.equal(
    shouldReloadOnControllerChange({
      hadControllerAtStart: true,
      hasReloadedInMemory: false,
      nextScriptUrl: 'https://mstar.app/sw.js?v=2',
      lastReloadedScriptUrl: null,
    }),
    true,
  );
});

test('does not reload a second time in the same page session', () => {
  assert.equal(
    shouldReloadOnControllerChange({
      hadControllerAtStart: true,
      hasReloadedInMemory: true,
      nextScriptUrl: 'https://mstar.app/sw.js?v=2',
      lastReloadedScriptUrl: null,
    }),
    false,
  );
});

test('does not loop if the same script URL already triggered a reload', () => {
  assert.equal(
    shouldReloadOnControllerChange({
      hadControllerAtStart: true,
      hasReloadedInMemory: false,
      nextScriptUrl: 'https://mstar.app/sw.js',
      lastReloadedScriptUrl: 'https://mstar.app/sw.js',
    }),
    false,
  );
});
