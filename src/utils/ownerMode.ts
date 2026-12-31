export const OWNER_STORAGE_KEY = 'mstar_owner';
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
