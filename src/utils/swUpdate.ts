export const SW_RELOAD_GUARD_KEY = 'mstar_sw_reloaded_script';

export interface SwReloadDecisionInput {
  hadControllerAtStart: boolean;
  hasReloadedInMemory: boolean;
  nextScriptUrl: string;
  lastReloadedScriptUrl: string | null;
}

/**
 * Decides whether a `controllerchange` event should trigger a one-time page reload.
 * - Never reloads on the very first install (no previous controller).
 * - Reloads at most once per update so users never hit an infinite reload loop.
 */
export function shouldReloadOnControllerChange({
  hadControllerAtStart,
  hasReloadedInMemory,
  nextScriptUrl,
  lastReloadedScriptUrl,
}: SwReloadDecisionInput): boolean {
  if (!hadControllerAtStart) return false;
  if (hasReloadedInMemory) return false;
  if (nextScriptUrl && lastReloadedScriptUrl === nextScriptUrl) return false;
  return true;
}

export function readLastReloadedScript(): string | null {
  try {
    return sessionStorage.getItem(SW_RELOAD_GUARD_KEY);
  } catch {
    return null;
  }
}

export function writeLastReloadedScript(scriptUrl: string): void {
  try {
    sessionStorage.setItem(SW_RELOAD_GUARD_KEY, scriptUrl);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
