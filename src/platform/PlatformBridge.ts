// One seam for everything platform-specific (screen wake lock, the OS media
// session, opening external links) shared by the web app and Android host.

export interface MediaMeta {
  title: string;
  artist?: string;
  album?: string;
  artwork?: { src: string; sizes?: string; type?: string }[];
}

export interface PlatformBridge {
  readonly isNative: boolean;
  readonly platform: 'web' | 'android' | 'ios';

  /** Hold the screen awake; idempotent, and re-acquired automatically when the
   *  tab returns to the foreground (the OS drops the lock when hidden). */
  requestWakeLock(): Promise<void>;
  releaseWakeLock(): Promise<void>;

  /** Native sessions need to distinguish a paused mix from an empty one. */
  setPlaybackState(title: string, playing: boolean, active: boolean, artwork: string, subtitle: string, theme: string): void;

  /** For platforms that accept custom browser artwork. */
  setMediaMetadata?(meta: MediaMeta | null): void;

  /** Open the supporter / external link in a new context. */
  openSupport(): void;
}
