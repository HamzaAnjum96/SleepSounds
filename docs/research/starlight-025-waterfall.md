# Waterfall in 0.25.0

[Listen to the comparison](comparisons/waterfall.mp3). The first eight
seconds are the field recording. High Falls begins at 8.5 seconds.
The excerpt was trimmed, reduced in level by 6.916 dB to match the
generated audio, faded over 50 ms at the edges and encoded as MP3.

Antti Leppänen recorded [Rovijokkfossen in Storfjord, Norway](https://commons.wikimedia.org/wiki/File:Rovijokkfossen.opus)
and released it under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The excerpt uses seconds 4.5–12.5 to avoid a brief low-frequency surge
earlier in the recording. The app synthesizes the sound locally.
It ships no part of the recording.

## What shaped the sound

The recording has broad peaks around 300 Hz, 950 Hz and 2 kHz, then a
dip near 3.4 kHz and a distinct band of spray above 4 kHz. The model
keeps the low plunge pool centred. Flow brings up the falling sheet and
its splashes. Spray lifts the high band, with less mist available at low
flow. Depth raises the pool. Independent, irregular changes in the sheet,
pool and spray keep the water moving without a periodic swell.

The field recording is effectively mono. The synthesized version adds
stereo width to the splashes and mist, retaining 88.4% of the default
stereo power when the channels are averaged. I kept the spray slightly
softer than in the field recording for extended playback.

## Eight-second comparison

| Measure | Field | Waterfall | Stream | Shower |
| --- | ---: | ---: | ---: | ---: |
| Power below 500 Hz | 16.9% | 17.4% | 25.5% | 11.9% |
| 500 Hz–2 kHz | 37.0% | 38.0% | 49.5% | 43.8% |
| 2–4 kHz | 16.0% | 16.9% | 11.9% | 22.6% |
| 4–8 kHz | 30.1% | 26.4% | 7.9% | 13.5% |
| Above 8 kHz | <0.1% | 1.3% | 5.2% | 8.2% |
| Power-weighted centroid | 2,675 Hz | 2,580 Hz | 2,091 Hz | 3,038 Hz |
| 200 ms level spread | 0.82 dB | 1.00 dB | 2.30 dB | 1.48 dB |

I decoded the Opus file with FFmpeg and compared it with eight seconds
from each voice at its editor defaults before master processing. All
signals were 48 kHz stereo. Renders used 128-frame blocks and the seeded
generator in `tests/waterfallQuality.test.ts`. Waterfall used flow 0.55,
spray 0.38 and depth 0.54. Its RMS level was −22.69 dBFS.

I averaged the two channels' Welch power spectra using 8,192-sample Hann
windows with 50% overlap, then summed bins in each band. Level spread is
the 95th percentile minus the 5th percentile of stereo RMS levels in
non-overlapping 200 ms windows. These figures describe one excerpt and
one render per voice.

For a separate headroom check I rendered each of the eight slider extremes
for three seconds at 32, 44.1, 48 and 96 kHz. The highest absolute sample
was 0.62, rounded to two decimals. The listening comparison uses the same
excerpt reduced by 6.92 dB to match Waterfall's RMS, with 50 ms fades
at both ends of each clip. Measurements precede those edits.
