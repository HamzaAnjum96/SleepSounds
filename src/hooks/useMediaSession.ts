import { useEffect, useRef } from 'react';
import { platform } from '../platform';
interface MediaTransport {
  play: () => void;
  pause: () => void;
  stop: () => void;
}

/**
 * The Media Session API: the lock-screen / notification player on Android and
 * iOS. [v0.0.30 perf] Three narrow effects, so a volume drag — which re-renders
 * the app every tick — never rebuilds the metadata or re-registers the action
 * handlers: the title/artwork update only when they change, playbackState on
 * transport or layer changes, and the transport handlers register once and call the latest
 * functions through a ref.
 */
export function useMediaSession(title: string, isPlaying: boolean, transport: MediaTransport, active: boolean): void {
  useEffect(() => {
    if (!platform.setMediaMetadata || !('mediaSession' in navigator)) return;
    const base = import.meta.env.BASE_URL;
    platform.setMediaMetadata({
      title,
      artist: 'starlight',
      album: 'sleep sounds',
      artwork: [
        { src: `${base}icon-192.png`, sizes: '192x192', type: 'image/png' },
        { src: `${base}icon-512.png`, sizes: '512x512', type: 'image/png' },
      ],
    });
  }, [title]);

  useEffect(() => {
    platform.setPlaybackState(title, isPlaying, active);
  }, [title, isPlaying, active]);

  const transportRef = useRef(transport);
  transportRef.current = transport;
  useEffect(() => {
    const t = transportRef;
    if (platform.isNative) {
      const onAction = (event: Event) => {
        const action: unknown = (event as CustomEvent).detail;
        if (action === 'play' || action === 'pause' || action === 'stop') t.current[action]();
      };
      window.addEventListener('starlight-media', onAction);
      return () => window.removeEventListener('starlight-media', onAction);
    }
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.setActionHandler('play', () => t.current.play());
    navigator.mediaSession.setActionHandler('pause', () => t.current.pause());
    navigator.mediaSession.setActionHandler('stop', () => t.current.stop());
    // A sleep mix has no timeline: keep seek controls off the lock screen.
    try { navigator.mediaSession.setActionHandler('seekbackward', null); } catch { /* ok */ }
    try { navigator.mediaSession.setActionHandler('seekforward',  null); } catch { /* ok */ }
    try { navigator.mediaSession.setActionHandler('seekto',       null); } catch { /* ok */ }
    try {
      (navigator.mediaSession as MediaSession & { setPositionState?: (s: object) => void })
        .setPositionState?.({ duration: Infinity, playbackRate: 1, position: 0 });
    } catch { /* ok */ }
  }, []);
}
