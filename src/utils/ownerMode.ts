export const OWNER_STORAGE_KEY = 'mstar_owner';
export const OWNER_PIN_HASH_KEY = 'mstar_owner_pin_hash';
export const OWNER_LONG_PRESS_MS = 2000;
const OWNER_PIN = '1234';

export interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function checkOwnerPin(pin: string): boolean {
  return pin === OWNER_PIN;
}

export function readOwnerMode(storage?: SimpleStorage | null): boolean {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    return store?.getItem(OWNER_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeOwnerMode(enabled: boolean, storage?: SimpleStorage | null): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return;
    if (enabled) {
      store.setItem(OWNER_STORAGE_KEY, '1');
    } else {
      store.removeItem(OWNER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function readOwnerPinHash(storage?: SimpleStorage | null): string | null {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    const hash = store?.getItem(OWNER_PIN_HASH_KEY)?.trim() ?? '';
    return hash.length === 64 && /^[a-f0-9]+$/i.test(hash) ? hash.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function writeOwnerPinHash(hash: string, storage?: SimpleStorage | null): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem(OWNER_PIN_HASH_KEY, hash.toLowerCase());
  } catch {
    // Ignore storage errors
  }
}

export async function hashPin(pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(pin);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Verifies the owner PIN against the saved SHA-256 hash when present,
 * falling back to the default PIN only if no custom PIN hash exists.
 */
export async function verifyOwnerPin(
  pin: string,
  storage?: SimpleStorage | null,
): Promise<boolean> {
  const savedHash = readOwnerPinHash(storage);
  if (savedHash) {
    try {
      const candidateHash = await hashPin(pin);
      return candidateHash === savedHash;
    } catch {
      return false;
    }
  }
  return checkOwnerPin(pin);
}

export type ChangePinResult = { ok: true } | { ok: false; error: string };

export async function changeOwnerPin(
  input: { currentPin: string; newPin: string; confirmPin: string },
  storage?: SimpleStorage | null,
): Promise<ChangePinResult> {
  const currentValid = await verifyOwnerPin(input.currentPin, storage);
  if (!currentValid) {
    return { ok: false, error: 'PIN ya sasa siyo sahihi' };
  }

  if (!/^\d{4,}$/.test(input.newPin)) {
    return { ok: false, error: 'PIN mpya iwe angalau tarakimu 4' };
  }

  if (input.newPin !== input.confirmPin) {
    return { ok: false, error: 'PIN mpya hazifanani' };
  }

  const nextHash = await hashPin(input.newPin);
  writeOwnerPinHash(nextHash, storage);
  return { ok: true };
}
