import { useEffect, useRef } from 'react';
import type { Artwork } from '../lib/scenes';
import { platform } from '../platform';

interface MediaTransport {
  play: () => void;
  pause: () => void;
  stop: () => void;
  previous: () => void;
  next: () => void;
}

// WebView forwards the Android MediaSession through the host. A browser
// owns its own session. Only one of them should handle each headset tap.
export function useMediaSession(
  title: string, subtitle: string, cover: Artwork, playing: boolean, active: boolean, transport: MediaTransport,
): void {
  const { album: artwork, theme } = cover;
  useEffect(() => {
    platform.setMediaMetadata?.(active ? {
      title, artist: subtitle, album: subtitle === 'Starlight' ? 'Sleep sounds' : 'Starlight',
      artwork: [{ src: artwork, type: 'image/webp', sizes: '512x512' }],
    } : null);
  }, [title, subtitle, artwork, active]);

  useEffect(() => {
    platform.setPlaybackState(title, playing, active, active ? artwork : '', subtitle, theme);
  }, [title, artwork, subtitle, theme, playing, active]);

  // Keep handlers stable through timer ticks and fader changes. Removing
  // them on Stop prevents a stale play command from reviving an empty mix.
  const current = useRef(transport);
  current.current = transport;
  useEffect(() => {
    if (!active) return;
    if (platform.isNative) {
      const onAction = (event: Event) => {
        const action: unknown = (event as CustomEvent).detail;
        if (action === 'play' || action === 'pause' || action === 'stop'
          || action === 'previous' || action === 'next') current.current[action]();
      };
      window.addEventListener('starlight-media', onAction);
      return () => window.removeEventListener('starlight-media', onAction);
    }
    const session = navigator.mediaSession;
    if (!session) return;
    const bind = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      // Some engines implement only a subset of the media actions.
      try { session.setActionHandler(action, handler); } catch { /* unsupported */ }
    };
    bind('play', () => current.current.play());
    bind('pause', () => current.current.pause());
    bind('stop', () => current.current.stop());
    bind('previoustrack', () => current.current.previous());
    bind('nexttrack', () => current.current.next());
    // A continuous soundscape has no seek bar. Hide the keep-alive loop's
    // finite timeline in browsers that support an infinite duration.
    bind('seekbackward', null);
    bind('seekforward', null);
    bind('seekto', null);
    try {
      session.setPositionState?.({ duration: Infinity, playbackRate: 1, position: 0 });
    } catch { /* unsupported */ }
    return () => {
      bind('play', null);
      bind('pause', null);
      bind('stop', null);
      bind('previoustrack', null);
      bind('nexttrack', null);
      try { session.setPositionState?.(); } catch { /* unsupported */ }
    };
  }, [active]);
}
