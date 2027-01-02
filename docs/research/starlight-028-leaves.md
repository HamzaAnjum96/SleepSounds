# Rustling Leaves in 0.28.0

[Listen to the comparison](comparisons/leaves-028.mp3). The field
recording plays for eight seconds. After half a second of silence,
Under the Trees plays for eight seconds. Listen for the dry, quick
rattle that follows the first brush between leaves.

SamuelGremaud recorded [WIND AND LEAVES - 3](https://freesound.org/people/SamuelGremaud/sounds/546526/)
in Monieux, France, and released it under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
I used seconds 46–54 of the [stereo preview](https://cdn.freesound.org/previews/546/546526_8031303-hq.mp3),
the same excerpt used for [the original comparison](starlight-026-leaves.md).
The app generates the sound on the device. Only the comparison uses
the field recording.

## What changed

The older version had a nearly continuous wash of high sound. Real
leaves bend as they brush together, then spring back. Each branch now
tracks that movement after a contact. A damped spring varies how hard
a leaf rubs its neighbours. The movement brings out a fuller rustle
near 2 kHz and a quicker scrape near 4.5 kHz. The strongest contacts
produce a brief flutter as the spring settles. Less continuous hiss
leaves room for the individual contacts to stand out.

## Eight-second comparison

| Measure | Recording | Previous | 0.28 |
| --- | ---: | ---: | ---: |
| Power below 500 Hz | 16.41% | 16.92% | 16.63% |
| 500 Hz–2 kHz | 26.91% | 26.65% | 26.14% |
| 2–4 kHz | 27.11% | 27.45% | 28.02% |
| 4–8 kHz | 16.93% | 15.91% | 16.26% |
| Above 8 kHz | 12.64% | 13.06% | 12.95% |
| Power-weighted centroid | 3,422 Hz | 3,415 Hz | 3,429 Hz |
| 2–4 kHz short peak above average | 11.9 dB | 9.3 dB | 13.2 dB |
| 4–8 kHz short peak above average | 10.9 dB | 10.7 dB | 11.1 dB |
| 2 ms level spread | 5.87 dB | 6.22 dB | 6.93 dB |
| 200 ms level spread | 3.98 dB | 4.25 dB | 3.96 dB |
| Power retained in mono | 73.8% | 84.5% | 84.3% |

The new render follows the slower swells closely. Its fastest changes
are more pronounced than in the recording, particularly around 2–4 kHz.
The stereo image remains narrower to keep the leaf detail in mono.

Both renders used 48 kHz stereo, 128-frame blocks and the random
generator seeded with 32 from `tests/leavesQuality.test.ts`. The defaults
remain 0.45 breeze, 0.50 leaf flutter and 0.32 dry leaves. Measurements
precede master processing, gain changes and fades. I averaged the two
channels’ Welch spectra with 8,192-sample Hann windows at 50% overlap.
Level spread is the 95th minus the 5th percentile of non-overlapping
stereo RMS levels in dB. For each short peak, I applied a third-order
Butterworth band-pass design in SciPy, measured 2 ms stereo RMS levels
in dB and subtracted the average of those levels from the highest one.

I raised the recording by 8.403 dB to match the generated −23.95 dBFS
RMS, applied 50 ms linear fades to both ends of each clip and encoded
at 224 kb/s. The decoded MP3 measured −24.12 and −24.14 dBFS RMS.

## Headroom

Across three seconds at each of the eight slider extremes at 32, 44.1,
48 and 96 kHz, the largest absolute sample was 0.694. In 45-second
renders at 48 kHz with seed 3224, the default measured −24.24 dBFS RMS
and the maximum setting peaked at 0.720.
