import type { PlatformBridge } from './PlatformBridge';
import { webBridge } from './webBridge';

interface AndroidHost {
  playback(title: string, playing: boolean, active: boolean, artwork: string): void;
  keepScreenOn(on: boolean): void;
}

// Only opt in for the APK's isolated asset origin and a complete host. Android
// browsers and installed PWAs keep using the normal web platform.
export function androidBridge(): PlatformBridge | null {
  if (typeof window === 'undefined' || window.location.origin !== 'https://appassets.androidplatform.net') return null;
  const host = (window as Window & { StarlightAndroid?: AndroidHost }).StarlightAndroid;
  if (typeof host?.playback !== 'function' || typeof host.keepScreenOn !== 'function') return null;
  return {
    isNative: true,
    platform: 'android',
    async requestWakeLock() { host.keepScreenOn(true); },
    async releaseWakeLock() { host.keepScreenOn(false); },
    setPlaybackState: (title, playing, active, artwork) => host.playback(title, playing, active, artwork),
    openSupport: () => webBridge.openSupport(),
  };
}
