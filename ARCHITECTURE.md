# Architecture

How **starlight** is put together. This complements the file map in
[`README.md`](README.md) and the visual system in [`DESIGN.md`](DESIGN.md);
here we cover the runtime: how a tap becomes sound, how the audio graph is
staged, how playback survives backgrounding and interruptions, how state is
persisted, and how the app updates itself. No backend is involved — everything
runs in the browser or a local Android WebView.

## The shape of it

```
        UI (React)                     Audio engine (no React)
  ┌────────────────────┐         ┌──────────────────────────────┐
  │ App.tsx            │         │ sources.ts  makeSource()     │
  │  useAudioMixer ────┼────────▶│   CrossfadeAudio (WAV loops) │
  │  useSleepTimer     │  state  │   WorkletWithFallback        │
  │  components/…      │◀────────┤     └ WorkletSource + WAV    │
  └────────────────────┘  meters └──────────────┬───────────────┘
            │                                    │ all layers
            │ persistence                        ▼
        storage/ (localStorage + migrations)  graph.ts  master bus
                                              (compressor→shelf→limiter→out)
```

The React layer owns *intent* (what should be playing, at what level, with what
tuning). The audio engine owns *sound* (nodes, elements, scheduling) and is
deliberately framework-free so it can be reasoned about and tested on its own.
`useAudioMixer` is the seam between them.

## Scenes and player

`src/data.ts` defines 16 built-in presets. The default, Northern Lights,
keeps the `builtin-moonlit-lake` ID and the original mix of waves, forest and
wind so existing favourites still work.

`src/lib/scenes.ts` pairs each preset with its description and artwork.
`import.meta.glob` gives Vite the WebP files in `src/art/` at build time.
Use the URLs Vite returns for each file, since the production filenames
include independent content hashes. `Landscape.tsx` uses thumbnails for the
shelf and switches between portrait and wide artwork for every scene.
Saved shows one horizontal row of named mixes followed by hearted scenes,
newest first within each group. The saved ID list preserves the order of
heart taps. Explore excludes hearted scenes and its compact view also
omits the featured scene. The mix editor owns the delete action.
The expanded gallery uses the wide compositions. Its filters read enabled
sound IDs from presets. When stepping between scenes, App checks the
selected preset against each live layer's tuning and volume. The transport
keeps its master volume, sleep timer and play state.
The mixer and Drift mode take the optional square bedside image when
available. The service worker precaches all variants and the APK bundles them.

Each of the 26 released sounds has a separate painting. The library and
mix picker resolve it through `SOUND_ART`. The persisted `cover-sound-*`
identifier also works in the media player. Explicit scene and mix artwork
choices take precedence over the first sound in an older mix.

Vite emits a separate static page at `/download/`. The build reads the
signed APK version, length and SHA-256 from `android/release.json`. Pages
verifies the published release against that record before deployment.
The service worker stores the installation guide and bypasses requests
for the APK. Android omits the download directory from its own bundle.

`/support-us/` is a static page that uses the guide stylesheet and works
offline on the website. The guides and the APK link to its full address, which
the APK opens in the browser. Its list of affiliates can then change without a
new APK.

The fifteen HTML pages under `/guide/` share a stylesheet. Vite resolves
their local art. The service worker caches the directory URLs and registers
even if someone first visits a guide. The initial player HTML links all
other public pages before React mounts. Links from the guide include
`?scene=…&start=paused`. The APK's script-free reader passes the scene ID
to the mounted mixer, which looks it up in the built-in scene list.

During playback, `Atmosphere.tsx` manages visibility and particles.
`PaintedLight.tsx` aligns small regions from `lightMaps.ts` with the
decoded painting and animates their opacity. A resize observer recalculates
their bounds after a rotation, a change to the clock layout or a new crop.
Star centres, meteor paths and the paths of drifting points of light use
the master painting’s pixel coordinates. The portrait crops of these
paintings retain the full height of the 1536 × 1024 originals.
When replacing a painting, update its crop origin or supply separate
portrait coordinates as for Ocean Night. Respect reduced motion and leave
the window interiors still.

`NowPlayingSheet.tsx` and `MixControls.tsx` serve both phone and desktop.
The timer can be set while idle. `useSleepTimer` runs the deadline only
during playback, so a pause also pauses the countdown.

## Sound sources

The library exposes 26 sounds. `HIDDEN_SOUND_IDS` filters four older sounds
out of browsing while keeping their generators and identifiers available
to existing mixes. Each layer resolves to a `MixerSource` in `audio/sources.ts`.

- **`CrossfadeAudio`** — a pair of `<audio>` elements playing a procedurally
  rendered WAV loop, equal-power crossfaded near the loop seam so the 32-second
  loop can repeat smoothly. Both elements are reused. Web Audio schedules
  equal-power gain ramps on its audio clock, with a volume fallback for direct
  media playback. A retune starts its replacement before fading out the old
  loop. The library uses this path directly for Fan, Airplane, Train,
  Wind Chimes and Ticking Clock.
- **`WorkletSource`** uses a live `AudioWorkletProcessor` for Rain, Fire,
  Thunder, Windy Forest, Ocean, Stream, Wind, Shower, Underwater, Waterfall,
  Distant Traffic, Rustling Leaves, Tumble Dryer, Vinyl Crackle, Wooden Boat,
  Pencil Writing,
  Night Drive, Soft Typing and white, pink and brown noise. The editor uses k-rate automation for live changes.
- **`WorkletWithFallback`** — a worklet primary with a `CrossfadeAudio` of the
  pre-rendered WAV as a safety net. If the worklet module can't load (old
  browser, blocked module script) the source fails over seamlessly. This is why
  every worklet sound also has a generator in `generators.ts`. The wrapper
  retains custom tuning and renders a replacement when a slider changes.
  Discarding a stale render releases its URL without touching the playing deck.

Vite bundles three precached audio modules from `src/audio`. The fourteen
voices in `ambient.ts` and three noise colours use
`registerVoice.ts` to expose three controls per voice. Fire uses a separate
processor for its wider set of parameters. All eighteen keep their filter state
across render blocks, fade over 25 ms on transport changes and skip synthesis
once silent. Their WAV paths use the same synthesis code at 32 kHz with a
seeded random source. These voices and Rain keep their calibrated levels
during encoding. Other loop generators use peak normalisation.

Rain shares a worklet and fallback between the open air and tent surfaces.
The stable `rain` ID covers all nine presets. Migration folds enabled legacy
`tent` entries into Rain, maps their controls to `outside`, `fabric` and
`patter`, and keeps the original cover as Campsite. When both were playing,
`canopy` is the tent’s fraction of their combined squared levels. The
equal-power crossfade uses that fraction and caps the total slider at one.

See the [noise and rain measurements](docs/research/starlight-08-audio.md)
and [water, wind and fire checks](docs/research/starlight-09-audio.md).

A source's first `play()` can wait seconds — on the generator module, the
render, or the worklet module. Every source therefore keeps a *play intent*
that `pause()`, `stop()` and `destroy()` bump: a `play()` that finds its intent
superseded when its awaits return bows out without starting. Without it, a
layer switched off while still loading would start on its own once the render
landed, with its card showing off.

The WAV loops are synthesized on demand from `audio/generators.ts` over the
`audio/dsp.ts` helpers, code-split so the DSP module loads on a sound's first
play rather than at startup. Renders are seeded (a stable PRNG keyed on sound id
+ params), so the same inputs always produce byte-identical audio — which is
what makes the generators snapshot-testable.

Adding a sound involves the generator, library, editor model, layer metadata,
shared SVG icon and tests. See [`docs/ADDING-A-SOUND.md`](docs/ADDING-A-SOUND.md)
for the synthesis rules and verification steps.

## The master bus

All layers feed one `AudioContext` through a single master chain
(`audio/graph.ts`): per-layer bus (lowpass → high-shelf → trim) → master input →
gentle glue compressor → calming high-shelf → brick limiter → analyser →
destination. The chain is ~loudness-neutral on a single sound and only does real
work when several broadband layers pile up. The analyser is tapped for the
headroom meter and for tests (`__driftMasterPeak`).

Per-layer **masking** (`audio/layerMeta.ts`) ducks and darkens stacked beds so
several broadband sounds at once stay clear instead of fogging or sharpening
together; it's recomputed whenever the active set changes.

## Playback intent, fades, and tuning

`hooks/useAudioMixer.ts` holds `soundState` (per-sound enabled/volume/tuning),
`masterVolume`, the wind-down `masterFade`, and mute/solo. It:

- delegates fades to `audio/layerFader.ts`. Each layer multiplies the independent
  start and stop envelope by its current slider, master, timer and mute level.
  A delayed start respects edits made while loading. Muted and zero-volume
  neighbours are excluded from masking. On scene changes, shared sources
  keep playing. Departing layers hold for up to 1.8 seconds until the first
  audible replacement starts, then crossfade over 950 ms. Pause and stop
  cancel outstanding holds and fades.
- re-asserts worklet params on every (re)start (worklet params persist on the
  node across plays), and debounces WAV regeneration when a slider is dragged;
- tracks what each WAV-only layer's loop was rendered with (`ensureRendered`).
  A rendered loop keeps its tuning until something renders another, so when a
  scene, saved mix or resumed session wants a different character — including
  plain defaults — the layer re-renders first, and its start waits for that
  render; when the loop already matches, nothing re-renders;
- numbers every start per layer, and every stop/pause bumps the number, so a
  start that resolves after the user has moved on stands down instead of
  fading in — and isn't reported as a failure to start;
- gates each layer's level by mute/solo and applies masking shaping.

## System media controls

`useMediaSession` keeps the system title, artwork and playback state
in sync with the mixer. Scene descriptions and named mix layers occupy
the artist line. An unnamed mix already lists its sounds in the title.
The APK uses its own Android media session and
reads only packaged images. Both platforms use an opaque 512×512 crop of
the selected painting. The OS can mask it to a circle or crop it for a wide
media card. After changing a painting, run `node scripts/render-albums.mjs`
and check the subject in a 48px circle and a centred 360 × 128 crop.
During a skip the APK keeps the previous labels, tint and art together
until the new bitmap decodes. A newer request invalidates the entire
pending update. The play state and controls still update immediately.
Stop clears the metadata and handlers.
The system player has no seek bar because soundscapes run continuously.
The APK requests the system media volume panel with `ADJUST_SAME` and
`FLAG_SHOW_UI`. Both notification and session actions stay native, leaving
master volume, layer balance and playback state alone.

Previous and Next move through scenes and then saved mixes. During remote
navigation, a temporary map in App keeps each mix’s live levels, tuning
and painting. An unsaved mix has a single slot keyed by null. Choosing a
new scene in the app or emptying the mixer clears this history. Skipping
keeps the current master level, timer and pause state.

## Backgrounding and interruptions

A sleep mixer has to keep playing with the screen off and must *not* fight other
apps. Two mechanisms (`lib/backgroundAudio.ts` + `audio/graph.ts`):

- **Keep-alive.** A looping near-silent `<audio>` element + `audioSession.type =
  'playback'` keep the OS media session alive so audio survives backgrounding
  and the lock-screen/notification player appears (even for worklet-only mixes).
  It is **primed only on playback actions** — never on pause or toggle-off — so
  emptying the mix can't leave its murmur running.
- **Interruptions.** When another app takes audio focus (a call, a video,
  music), the mix pauses and *stays* paused; only a deliberate tap resumes it.
  iOS signals this by flipping the `AudioContext` to a non-standard
  `'interrupted'` state (and auto-resuming when the interruption clears — which
  we suppress by re-suspending while paused). Android drives the media
  notification and audio-focus through the keep-alive element, so its
  unsolicited pause is the interruption signal there. Both route to one handler
  that pauses the mix.

## State & persistence

`storage/migrations.ts` validates local data, drops unknown sound IDs,
clamps volumes and fills in missing names, IDs and timestamps. Saved
scenes, custom mixes, the last session and library order stay on the device.
The heart stores built-in scene IDs in `starlight-saved-scenes`. App startup
checks these IDs against the scene list. `starlight-alternate-art` holds
the built-in scene IDs whose alternate paintings are selected. The scene
picker and favourites use the preference, while a saved mix keeps its
explicit cover. Nine more covers are available for custom mixes. Saved
mixes and the last session store an optional `artworkId` separately from the playback preset. Missing or
retired IDs fall back to the leading sound. Last-session writes are debounced
and flush when the document hides or leaves. The APK and browser have
separate storage.

## Android

`android/build.sh` packages the verified web output with a small SDK-only Java
host. It serves assets through a local HTTPS origin. Only this origin with a
complete host can select `platform/androidBridge.ts`. The bridge reports the
layer names and transport state to an Android media playback service and
keeps the display awake in drift mode. Play, pause and stop commands return to
the same React handlers used on the web. The APK skips web installation and
service worker updates. See [Android setup and limitations](android/README.md).

## PWA & self-update

The app is a fully offline-capable PWA. A precache manifest is injected at build
(`scripts/inject-precache.mjs`). The running app asks the active service worker
for its build version (`hooks/useAppUpdate.ts`); if a newer one is cached, it
silently reloads — but only while **nothing is playing**, online, and
foregrounded, and at most once per session — so an update can never cut off a
mix.

Navigations are network-first with the cache as the offline fallback. Only a
navigation to the app itself refreshes the cached shell (`./`); any other page
(including the privacy policy and terms) is cached under its own path, and error responses are never
cached — otherwise whichever page was opened last online would become the app
on the next offline launch.

**Cache freshness.** Vite hashes the filenames for JS, CSS and scene artwork.
Fonts, app icons and audio worklets under `public/` keep stable names. The
service worker build ID includes the name and contents of every precached
file, so editing any file triggers a fresh cache. Installation uses
`cache: 'reload'` to bypass stale HTTP cache entries.

## Fonts & icons

`public/fonts-v4.css` loads the Newsreader and Manrope variable fonts from
`public/fonts/`. Lucide and custom SVGs ship in the app bundle. The library,
mixer, saved mixes and editor share the [sound icon map](CONTRIBUTING.md#icons)
in `SoundCard.tsx`.

`scripts/render-icons.mjs` reads the crescent and glints from `BrandMark.tsx`
to produce the app's SVG and PNG icons and Android vector.

## Testing

- **`tests/*.test.ts`** (vitest, node env): generator validity (no NaN, audible,
  non-clipping, deterministic), per-variant distinctness, stereo width, storage
  migrations, config invariants, the audio interruption / keep-alive guards
  (driven through mocked `AudioContext` / `Audio`, since headless can't reach the
  `'interrupted'` state), and the drift-mode wake lock surviving a trip to the
  background (a mocked Wake Lock API).
- **`tests/e2e/*.spec.ts`** (Playwright, over the production build): the real
  flows — scenes, the player and sheet, the sleep timer on wall-clock time,
  save/restore across reloads, undo, drag and keyboard reordering (including
  RTL), audio reaching the master bus, failures that must speak (a sound that
  can't start, a save that can't be stored) and ones that must stay silent (a
  sound switched off mid-load), tuning surviving scenes and resumes, and the
  offline shell. Hard-to-reach failures are forced rather than reasoned about:
  a slowed render, a rejected `play()`, a throwing `setItem`.
  `a11y.spec.ts` is an axe-core gate: no serious or critical violations on the
  main page, the now-playing sheet, an open sound editor, the mirrored (RTL)
  layout, drift mode, the legal pages, or the desktop layout — plus a
  keyboard walk proving focus stays trapped inside the open modals.
- **Worklet tests.** TypeScript generators run in Vitest. Classic scripts
  under `public/worklets/*` are verified with Node
  DSP probes that load the processor via `new Function(...)` and assert
  NaN-free / non-clipping output.

## Versioning

`package.json` is the single source of version truth (rendered in the footer,
and compared with the service worker's to detect an update). Every change bumps
it and adds an entry to [CHANGELOG.md](CHANGELOG.md); the conventions are in
[CONTRIBUTING.md](CONTRIBUTING.md#versioning-and-the-changelog).
