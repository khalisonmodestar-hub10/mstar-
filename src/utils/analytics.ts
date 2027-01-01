import { track } from '@vercel/analytics';

export type MstarAnalyticsEvent = 'app_installed' | 'room_opened';

export function trackEvent(
  eventName: MstarAnalyticsEvent,
  properties?: Record<string, string | number | boolean>,
): void {
  try {
    if (properties) {
      track(eventName, properties);
    } else {
      track(eventName);
    }
  } catch {
    // Analytics must never break app flows when blocked or offline.
  }
}
