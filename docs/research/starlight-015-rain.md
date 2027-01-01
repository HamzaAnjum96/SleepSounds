# Starlight 0.15.0 rain listening notes

Start quietly with [Rainfall](https://starlight.rest/?scene=builtin-rainfall).
Open the Rain editor and switch between On a Roof, At a Window and Steady.
Try the same three on a phone speaker to hear how well the surfaces come
through in mono.

## What to listen for

| Reel | Preset | Change |
| --- | --- | --- |
| 0:00 | On a Roof | Lower, rounded taps on wood. A few drops gather and fall from one side. |
| 0:16 | At a Window | Brighter contact on glass, with occasional groups of drops at the sill. |
| 0:32 | Steady | Fine spray and close splashes that rise and fall independently. |
| 0:48 | Downpour | A thicker wash shifts behind the patter as the shower builds. |

The comparison reel plays seven seconds of 0.14.0, a 400 ms pause and
seven seconds of 0.15.0 in each pair. The offline player has 20 seconds of
each version for all eight presets. Each clip uses a fixed gain to reach
−26 LUFS. The app keeps its original fader and preset values.

## Separating the tap from the splash

In 0.14.0 the same drop drove both the high splash and the lower tap.
Their levels rose together and the tap always came second. In 0.15.0
a glancing drop sends more energy into spray. A direct hit excites the
surface more strongly. A short delay can put the splash on either side
of the tap. Damping rolls off the high frequencies in the tail.

The wooden roof carries more sound through the boards. Water at an edge
collects between groups of two to four drops. The group stays in roughly
one spot in stereo. Successive drops tend to be quieter and farther apart.
The worklet schedules one at a time. The fallback uses the same model.

## Measurements

| Preset | Wood band relative to splash, 0.14 → 0.15 | Tap and splash correlation, 0.14 → 0.15 |
| --- | ---: | ---: |
| On a Roof | −0.1 → +4.9 dB | 0.71 → 0.44 |
| At a Window | −3.7 → −0.2 dB | 0.64 → 0.40 |
| Steady | −4.4 → −2.5 dB | 0.66 → 0.49 |

For each release, render 24 seconds of the production worklet before
scene gain or EQ at 48 kHz stereo, in 128-frame blocks. For repeatability
the comparison uses a 32-bit linear congruential generator seeded at
85412, multiplier 1664525, increment 1013904223. Omit the first second.

- **Wood band relative to splash** measures the power at 620 Hz divided
  by the power at 5.4 kHz, in dB. Use two cascaded bandpasses with Q 2.5
  on each channel and average power across channels. The regression in
  `tests/rainQuality.test.ts` uses the same filters with the app's test seed.
- **Tap and splash correlation** measures how often the two bands brighten
  together. Resample the next 21 seconds to 32 kHz. Apply fourth-order
  Butterworth bandpasses at 950–2000 Hz and 4500–7500 Hz. Average stereo
  power in 1 ms windows, smooth each with a 5 ms standard deviation Gaussian
  and take Pearson correlation between their log powers. The [two outdoor
  field recordings](starlight-011-rain.md) measured 0.35 and 0.44. They
  provide context for open rain. There is no single target for every surface.

In a separate 96-second Chromium render at 44.1 kHz, Steady measured
−38.76 dBFS RMS with a peak of −17.77 dBFS. The absolute correlations
at 5, 30.6 and 32 seconds were all below 0.004. Run `npm run build` and
`node scripts/measure-noise.mjs --rain` to check a fresh shower. The
figures vary between runs. All playback audio is generated on the device.
