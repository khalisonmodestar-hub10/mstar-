export type PWAInstallMode = 'hidden' | 'prompt' | 'ios-guide' | 'fallback-guide';

export function isStandaloneDisplayMode(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean,
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone === true);
}

export function isIOSSafariDevice(
  userAgent: string,
  maxTouchPoints: number = 0,
  platform: string = '',
): boolean {
  const ua = userAgent.toLowerCase();
  const isClassicIOS = /iphone|ipad|ipod/.test(ua);
  const isIPadOS = platform === 'MacIntel' && maxTouchPoints > 1;
  return isClassicIOS || isIPadOS;
}

export interface InstallActionStateInput {
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  isIOS: boolean;
}

export function getInstallActionMode({
  isInstalled,
  hasDeferredPrompt,
  isIOS,
}: InstallActionStateInput): PWAInstallMode {
  if (isInstalled) return 'hidden';
  if (hasDeferredPrompt) return 'prompt';
  if (isIOS) return 'ios-guide';
  return 'fallback-guide';
}
