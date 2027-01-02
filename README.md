# Starlight

**Starlight** is a sleep-sound mixer for the [web](https://starlight.rest/)
and [Android](android/README.md). Start with Northern Lights or build a mix
from 26 sounds. The app synthesises every sound on your device and works
offline without accounts, ads or tracking.

Browse the [listening guide](https://starlight.rest/guide/), try the
[rain presets](https://starlight.rest/guide/rain/), compare
[white, pink and brown noise](https://starlight.rest/guide/noise/) or
[install Starlight](https://starlight.rest/download/).

The repository is `SleepSounds`. Earlier releases were called *drift away*.

> **Making a change?** Read [CONTRIBUTING.md](CONTRIBUTING.md) first — every
> change bumps the version and adds a [CHANGELOG.md](CHANGELOG.md) entry, and
> a few rules (saved-mix storage, sound icons, the discoverability
> surfaces, the accessibility gate) catch people out.

## Listen to the new sounds

Soft Typing plays the previous version, a real laptop and the new version.
The other comparisons start with a field recording followed by the matching
preset. Half a second of silence separates excerpts. The recordings stay
in the research folder. The app generates its sound locally.

- [Soft Typing comparison](docs/research/comparisons/typing-028.mp3) · [Recording credit and measurements](docs/research/starlight-028-typing.md)
- [Rain comparison](docs/research/comparisons/rain-028.mp3) · [Recording credit and measurements](docs/research/starlight-028-rain.md)
- [In a Tent comparison](docs/research/comparisons/tent-028.mp3) · [Recording credit and measurements](docs/research/starlight-028-rain.md)
- [Wooden Boat comparison](docs/research/comparisons/boat.mp3) · [Recording credit and measurements](docs/research/starlight-028-boat.md)
- [Pencil Writing comparison](docs/research/comparisons/pencil.mp3) · [Recording credit and measurements](docs/research/starlight-028-pencil.md)
- [Ocean comparison](docs/research/comparisons/ocean-028.mp3) · [Recording credit and measurements](docs/research/starlight-028-ocean.md)
- [Rustling Leaves comparison](docs/research/comparisons/leaves-028.mp3) · [Recording credit and measurements](docs/research/starlight-028-leaves.md)
- [Tumble Dryer comparison](docs/research/comparisons/dryer-028.mp3) · [Recording credit and measurements](docs/research/starlight-028-dryer.md)
- [Night Drive comparison](docs/research/comparisons/drive-028.mp3) · [Recording credit and measurements](docs/research/starlight-028-drive.md)
- [Vinyl Crackle comparison](docs/research/comparisons/vinyl-028.mp3) · [Recording credit and measurements](docs/research/starlight-028-vinyl.md)
- [Waterfall comparison](docs/research/comparisons/waterfall.mp3) · [Recording credit and measurements](docs/research/starlight-025-waterfall.md)
- [Distant Traffic comparison](docs/research/comparisons/traffic.mp3) · [Recording credit and measurements](docs/research/starlight-025-traffic.md)

See the [bedside clock guide](https://starlight.rest/guide/drift/) or
[playback and installation help](https://starlight.rest/guide/troubleshooting/).

## Features

- **16 scenes.** Try Northern Lights for waves, rustling pines and a light
  breeze. Swipe the banner to preview Starfall, Snowfall, Night Train,
  Desert Moon and Hidden Falls in silence. **View all** lets you filter by
  Rain, Water, Wind and Cozy. During playback, swipe between scenes to
  crossfade at the same master volume. A paused scene stays paused.
  Adjusting a layer protects your mix from accidental swipes. Each scene has an
  original AI-generated painting framed for wide screens and phones. Open
  **Now playing → Change artwork** on Northern Lights, Starfall, Snowfall,
  Rainfall or Ocean Night to switch between two paintings. The choice is
  remembered separately for each scene.
- **26 sounds.** Rain, Fire, Fan, Thunder, Windy Forest, Ocean, Wind,
  Underwater, White Noise, Pink Noise, Brown Noise, Train, Airplane, Wind
  Chimes, Ticking Clock, Stream, Shower, Waterfall, Distant Traffic, Rustling Leaves,
  Tumble Dryer, Vinyl Crackle, Night Drive, Soft Typing, Wooden Boat and Pencil Writing.
  Older saved mixes can still play sounds that are no longer in the library.
- **Twenty-one continuous sounds.** Ocean, Stream, Shower, Waterfall,
  Distant Traffic, Rustling Leaves, Tumble Dryer, Vinyl Crackle, Wooden Boat, Pencil Writing,
  Night Drive, Soft Typing, Underwater, Wind, Windy Forest, Rain, Thunder,
  Fire and three noise colours generate fresh audio as you listen on
  devices with AudioWorklet support. Other browsers
  use 32-second loops with crossfaded seams. See the
  [sound comparisons and measurements](docs/research/starlight-09-audio.md).
- **One player on every screen.** Set the master volume, balance layers
  and adjust each sound with character presets and fine-tune controls.
  Hold and drag a library card or use its keyboard grip to change the order.
- **Scenes, Saved and Sounds.** Saved is the first row under the player.
  Named mixes appear first, followed by scenes you’ve hearted. Remove a
  heart to return the scene to Explore. Use the pencil on a mix to change
  its name or cover, or to delete it. All 56 paintings work offline,
  including 26 individual sound covers. The last session returns paused.
- **Notification player.** Android shows the current title and painting.
  The second line describes a scene or lists a named mix’s sounds.
  Use Previous and Next to move through the scenes and saved mixes.
  Navigate back to return to an unsaved mix during the same session.
  Play, pause and stop work from the system player. In the Android APK,
  expand the player and tap the speaker to open the system media volume
  slider. The controls shown depend on the phone and lock screen settings.
  The browser controls its own notification.
- **Sleep timer.** Choose a preset or set 1–480 minutes before or during
  playback. The countdown pauses with the mix. Audio fades over the final
  90 seconds, or over the full minute for a one-minute timer.
- **Drift mode.** Choose full artwork, a dim view or a warm clock on black.
  Tap the picture icon to hide the clock and fill the screen with art.
  Tap once to see the controls, then use the clock icon to show the time.
  A sleep timer
  shows its remaining time and progress alongside the current mix.
  Background playback and lock-screen controls depend on platform support.

## Get Starlight

[Download Starlight](https://starlight.rest/download/) has the signed APK
for Android 8 and later, plus home screen installation steps for iPhone,
iPad and Android. If the device blocks APKs, use the web app in its browser.

### Build a test APK

Run `npm run build:apk` with [the Android SDK and JDK installed](android/README.md).
This builds the site, bundles it in a debug-signed APK and verifies its contents.
The package in `android/build/` works offline from first launch. It uses the
system WebView, supports Android media controls and needs no Internet permission.
Saved mixes stay local to each install, separate from the browser.

## Quick start

Requires Node `^20.19` or `>=22.12`.

```bash
npm ci
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server (no service worker, so nothing is cached) |
| `npm run build` | Typecheck, production build, then inject the service-worker precache manifest |
| `npm run build:apk` | Build and verify the Android test APK |
| `node scripts/render-icons.mjs` | Regenerate app icons and Android artwork from `BrandMark.tsx` with Playwright Chromium |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | `tsc -b` |
| `npm run lint` | ESLint over `src/` (including jsx-a11y) |
| `npm test` | Vitest unit tests (`tests/*.test.ts`) |
| `npm run test:e2e` | Playwright over the production build: smoke flows plus the axe-core accessibility gate |
| `node scripts/measure-noise.mjs` | After building, check the three production noise voices for dropouts, clipping and repetition |
| `node scripts/measure-noise.mjs --ambient` | Check Ocean, Stream, Wind, Shower and Underwater over 96 seconds |
| `node scripts/measure-noise.mjs --fire` | Check Fire over 96 seconds |
| `node scripts/sweep-sounds.mjs [url]` | With a dev server running: toggles every sound and asserts audio reaches the master bus |
| `node scripts/capture-screens.mjs [url]` | Capture the three install previews from a local production build |
| `node scripts/render-icons.mjs` | Rebuild the app icons and favicon |
| `node scripts/og-card/render-og-card.mjs` | Re-render the social preview image |

## Documentation

| | |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | How it works at runtime: the audio engine, the shared graph, backgrounding and interruptions, storage, the PWA update flow, testing |
| [DESIGN.md](DESIGN.md) | The visual system: tokens, type, colour, motion, accessibility decisions |
| [PRODUCT.md](PRODUCT.md) | Who it's for and the principles behind every choice |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Rules and checklists for making changes |
| [CHANGELOG.md](CHANGELOG.md) | Every release, with what changed and why |
| [Generator comparisons](docs/research/starlight-08-audio.md) | Starlight 0.7 and 0.8, Tone.js, field recordings, other mixers and YouTube references |
| [docs/ADDING-A-SOUND.md](docs/ADDING-A-SOUND.md) | The checklist for adding a generated sound |
| [docs/research/](docs/research/) | Background research on synthesis (reference only) |
| [PRIVACY.md](PRIVACY.md) | [Privacy](https://starlight.rest/privacy.html) and [terms of use](https://starlight.rest/terms.html) |

## Project structure

```txt
├── android/                # offline Android host and SDK build script
├── index.html              # shell, SEO/social meta, JSON-LD, install-prompt capture
├── public/
│   ├── og-starlight-13.jpg  # social preview
│   ├── sw.js               # service worker (precache manifest injected at build)
│   ├── worklets/           # live AudioWorklet generators (rain, thunder, …)
│   ├── fonts/ · fonts-v4.css  # self-hosted Newsreader and Manrope
│   ├── privacy.html · terms.html · legal.css  # standalone offline pages
│   └── manifest.json · llms.txt · robots.txt · sitemap.xml · icons, screenshots
├── scripts/                # precache injection, sound sweep, app icons, OG card
├── tests/                  # Vitest units; tests/e2e/ holds the Playwright specs
├── docs/                   # adding a sound; research notes
└── src/
    ├── App.tsx             # the shell: scenes, mixes, library, player state
    ├── main.tsx            # entry: crash boundary, service-worker registration
    ├── data.ts             # the sound library, built-in scenes, lazy WAV rendering
    ├── types.ts
    ├── index.css           # the design system (see DESIGN.md)
    ├── art/                # WebP landscapes, phone artwork and thumbnails
    ├── audio/
    │   ├── sources.ts      # mixer sources: crossfaded WAV loops, worklets with fallback
    │   ├── graph.ts        # the shared AudioContext, master bus, interruption guard
    │   ├── layerMeta.ts    # masking roles and per-layer shaping
    │   ├── ambient.ts · fire.ts  # shared live and fallback weather, water and fire
    │   ├── noise.ts · noise.worklet.ts  # shared live and fallback noise filters
    │   ├── generators.ts   # procedural WAV synthesis per sound (code-split)
    │   ├── genWorker.ts    # runs the generators off the main thread
    │   └── dsp.ts          # noise, filters, loop conditioning, WAV encoding
    ├── components/
    │   ├── Landscape.tsx · BrandMark.tsx · SoundCard.tsx
    │   ├── NowPlayingSheet.tsx · MixControls.tsx · Player.css
    │   ├── SoundEditor.tsx · soundEditorDefs.ts (editor models: sliders, variants, defaults)
    │   ├── DriftMode.tsx · Library.css · SleepTimer.css
    │   └── Toast.tsx · CookieNotice.tsx · InstallPrompt.tsx · ErrorBoundary.tsx
    ├── hooks/
    │   ├── useAudioMixer.ts    # playback engine wrapper (intent ↔ audio sources)
    │   ├── useSleepTimer.ts    # wall-clock countdown and wind-down fade
    │   ├── useGridReorder.ts   # hold-to-drag library arrangement
    │   ├── useMediaSession.ts  # lock-screen metadata and transport
    │   ├── useAppUpdate.ts     # silent update into a newer build, only when idle
    │   ├── useToast.ts · useFocusTrap.ts · useAmbient.ts
    ├── storage/            # localStorage keys, load/save, migrations, library order
    ├── platform/           # web and Android wake lock and media controls
    ├── lib/                # icons, scenes, formatting, haptics, background audio, …
    ├── config/features.ts  # feature flags
    └── utils/logger.ts
```

`.github/skills/impeccable/` and `.impeccable/` hold the design-review
tooling used for the UI rounds; they are not part of the app.

## Deployment

Every push and pull request runs CI (`.github/workflows/ci.yml`: typecheck,
lint, unit tests, build, and the e2e + accessibility suite). Pushes to `main`
deploy to GitHub Pages (`.github/workflows/deploy.yml`), served at the custom
domain <https://starlight.rest/>. No backend is involved.
