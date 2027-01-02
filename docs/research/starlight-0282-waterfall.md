# Waterfall in 0.28.2

Antti Leppänen recorded [Rovijokkfossen.opus](https://commons.wikimedia.org/wiki/File:Rovijokkfossen.opus)
and released it under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
We used seconds 4.5–12.5, the same excerpt as the
[original Waterfall study](starlight-025-waterfall.md). The app generates
the water locally.

## What changed

The old spray had too much hiss above 8 kHz and less of the broad
rush around 6 kHz. The new spray rolls off more steeply. Each bank has
its own splashes. The mist gathers after a splash and disperses over
tens of milliseconds, with slower changes on each side. The pool and
the falling sheet stay in the centre. Their resonances are spread out
to separate the two sounds more clearly around 600 Hz.

Increasing Water flow fills in the gaps between small splashes. Spray
controls both brightness and stereo spread. Pool rumble changes the
low sound underneath. The four presets and stored control values are
unchanged. A 16 ms time constant smooths edits while playing.

## Matched measurements

| Measure | 0.28.1 | Recording | Updated |
| --- | ---: | ---: | ---: |
| Power below 125 Hz | 2.49% | 2.42% | 2.08% |
| 125–250 Hz | 5.78% | 4.76% | 5.41% |
| 250–500 Hz | 9.16% | 9.75% | 9.34% |
| 500 Hz–1 kHz | 16.92% | 15.40% | 15.68% |
| 1–2 kHz | 21.04% | 21.63% | 21.41% |
| 2–4 kHz | 16.87% | 15.96% | 16.25% |
| 4–8 kHz | 26.40% | 30.07% | 29.64% |
| Above 8 kHz | 1.33% | 0.01% | 0.19% |
| Power-weighted centroid | 2,580 Hz | 2,675 Hz | 2,668 Hz |
| 20 ms level spread | 1.94 dB | 1.80 dB | 1.82 dB |
| 200 ms level spread | 1.00 dB | 0.82 dB | 0.90 dB |
| Power retained in mono | 88.4% | 100% | 90.5% |

Both renders use 48 kHz, 128-frame blocks, seed 32 from
`tests/waterfallQuality.test.ts`, flow 0.55, spray 0.38 and depth 0.54.
The table uses both channels before master processing. It averages the left and right Welch spectra with
8,192-sample Hann windows and 50% overlap. Level spread is the 95th
minus the 5th percentile of stereo RMS levels in dB across consecutive
non-overlapping windows. The old and new renders measured −22.69 and
−22.75 dBFS RMS.

For a second check, I used seconds 0–4 of the recording, including the
low surge excluded from tuning. I compared eight fresh eight-second
renders per version using seeds 1–8. For each render I calculated
the share of total power in each of 35 one-sixth-octave bands from
132 to 7,551 Hz. The mean absolute difference in these band levels
from the recording fell from 0.93 to 0.60 dB. This measures spectral
balance. The source is effectively mono and cannot confirm the stereo
placement of the two banks.

## Headroom and listening levels

Eight-second checks at 32, 44.1, 48 and 96 kHz covered the defaults,
all eight slider extremes and switching all three controls between
zero and one every 128 frames. The highest absolute sample was 0.610.
Averaging channels retained at least 80.2% of stereo power. Over one
minute per preset at 48 kHz, no preset changed by more than 0.19 dB
RMS from its old level.
