# Adding a sound

Starlight synthesizes every sound on the device. New sounds are live voices
that never repeat. Browsers that can't run them play a 32-second loop made
by the same code.

## 1. Write the generator

Write a voice with up to four controls. For a continuous bed follow
`src/audio/waterfall.ts` or `src/audio/fan.ts`. For separate events follow
`src/audio/chimes.ts` or `src/audio/clock.ts`. `src/audio/voiceFilters.ts`
has the shared filters and `Mode`, a ringing resonance you strike. Add the
voice, ordered keys and defaults to `src/audio/ambient.ts`. Register
`genAmbient` in the fallback generator map and `workletSound` in the library.
Use the same DSP for both paths. Check at 32, 44.1, 48 and 96 kHz with all
slider extremes. The output must be identical whatever block size it is
rendered in, so count samples to your own control rate rather than updating
once per call.

Start by measuring a real recording. Compare it with the generator at the same
listening level, and check both motion and spectral balance. Write down where
the recording came from and what you measured in `docs/research/`, like the
[Waterfall example](research/starlight-025-waterfall.md).

Never commit a recording, or a before-and-after clip made from one. They stay
out of the repository and its history. `.gitignore` skips common audio files,
so a clip you leave in the folder won't slip in by accident.

### Generated loops

Only hidden sounds such as Heartbeat still work this way. Add
`genYourSound(params)` to `src/audio/generators.ts`, composed from the
`src/audio/dsp.ts` helpers, and register it in `generatorMap`.

Rules the existing generators live by:

- **Deterministic.** All randomness goes through `random()` — the PRNG is
  seeded per render from the sound id + params (`regenerateSound`), so the
  same inputs are byte-identical. Never use `Math.random`.
- **Loop-clean.** Fit whole cycles into the loop. `genClock` shows how to keep
  a steady beat across the handover. Use `lockFreq()` for raw sinusoids.
  Avoid starting events in the final 0.7 s so they can ring out before
  `gen()` or `genStereo()` blends the seam.
- **Not on rails.** Fixed-frequency LFOs read as a cycle within minutes; use
  `smoothRandomLfo()` (loop-closed random walks) for anything that breathes,
  gusts, or drifts. Event scheduling should cluster and rest, not tick.
- **No clicks.** Every discrete event gets an eased onset (raised-cosine
  attack) — or better, a resonator recurrence whose impulse response starts
  at zero (see `Mode` in `voiceFilters.ts`).
- **Fast.** Budget a few hundred ms per render (bench against rain/ocean).
  Per-sample `Math.sin`·`Math.exp` on long tails is the usual sin — replace
  with two-tap damped-resonator recurrences (`y[n] = 2r·cos(w)·y[n-1] −
  r²·y[n-2]`, ~10× faster).
- **Stereo with intent.** Broad noisy beds: `decorrelateMono()` (bass-mono /
  treble-wide). Discrete events: equal-power panning to a held position.
  Keep compact or tonal sources like Fan and Ticking Clock centred in mono
  to avoid comb filtering.

## 2. Wire it through the app

Each step is one small edit; miss one and something specific breaks:

| Where | What | If you skip it |
|---|---|---|
| `src/audio/generators.ts` `generatorMap` | id → generator | sound renders nothing (and the library test fails) |
| `src/data.ts` `SOUND_LIBRARY` | `workletSound(id, name, Category, ambientModule, id)` | not in the library |
| `src/components/soundEditorDefs.ts` | editor model: sliders + variants | no editor; defaults come from here (they are the single source of truth for what plays) |
| `src/audio/layerMeta.ts` `LAYER_META` | role (`bed`/`motion`/`accent`) + mask group | masking ignores it (and config test fails) |
| `src/components/SoundCard.tsx` | Map the sound ID to an SVG component in `SOUND_GLYPHS` | The card and player lack a matching symbol |
| `src/data.ts` `DEFAULT_VOLUME` | Match the starting level to Rain (about −38 LUFS at 80% master with sleep-safe on). Check both live playback and the fallback loop. | An uncalibrated layer starts at 50% and can drown out the mix. |

Provide the four matching WebP assets under `src/art/sound-<id>` with
the base, `-phone`, `-sm` and `-album` suffixes. Set the theme in
`src/lib/scenes.ts`, add a crop to `scripts/render-albums.mjs` and verify
the cover picker grid and keyboard movement.

Editor model conventions: variants are **characters, not intensity tiers**
(places, appliances, moments — "Around the Eaves", not "Medium"), ordered
calm → lively (the chip position-bars encode that order), with exactly one
variant carrying `{}` (the default — its values must equal the slider
`def`s). Slider labels say what the control literally does ("undertow",
"rail clatter", "wood knock" — not "depth", "texture", "tone").

## 3. Verify like you mean it

Unit tests cover every library sound automatically (validity, determinism
sample, variant distinctness — `tests/generators.test.ts`); add the new id to
the stereo-width or centred-mono lists there. Beyond the suite:

- **Probe the numbers.** Render in Node (stub `Blob`/`URL`, call
  `regenerateSound`) and check peak / RMS / crest per variant. Calibrate RMS
  against a similar sound in the library.
- **Look at it.** Check the waveform and spectrogram for clicks, unexpected
  gaps and sharp peaks in the high frequencies.
- **Play it.** Run `node scripts/sweep-sounds.mjs` with the dev server
  running. It toggles each visible sound in the app and checks that the
  signal reaches the master bus through the live playback path.
- The usual gate: `npm run typecheck && npm run lint && npm run test &&
  npm run test:e2e`.

## 4. Ship

Bump `package.json`, add the CHANGELOG.md entry (what changed and *why*,
with the measured evidence), and — only if a kept param key changed meaning
incompatibly — see "Saved mixes and storage" in CONTRIBUTING.md before
touching `STORAGE_KEYS`.
