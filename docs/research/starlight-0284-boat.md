# Wooden Boat in 0.28.4

The earlier model used a [recording of a boat creaking](starlight-028-boat.md).
It treated wood and ropes as two independent sources. Both could pull
at once, both started within a second, and both were audible even with
their sliders at zero. The earlier test actually required the creaks to
dominate the water. That made this a poor default for bedtime.

## A quieter reference

For the water I used seconds 14–22 of *Excursion boat with water surges
on bow*, S29-34, reel SSE-29, in the
[Sunset Editorial collection](https://archive.org/details/SSE_Library_BOATS).
Craig Smith preserved the monaural 35 mm magnetic film for USC. The
collection lists [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
The recording has no motor sound. It captures a moving boat, so I kept
less of the high spray for a quieter boat at anchor. The mono source
gives no information about the placement of the two sides in stereo.

## Changes

Each side of the hull has its own laps. A splash breaks into small
pockets of air and a little spray that subsides before the lower wash.
Raising **Hull wash** brings up the surges as well as the water level.

The timber and rope now share a single clock. Only one can sound at
a time. The pressure builds and releases over a fraction of a second,
with friction exciting the material in between. The two sliders change
both the strength of the movement and how often it occurs. At zero,
that material is silent once the previous sound fades. Its random
numbers are separate from the water so a slider edit cannot rearrange
the laps.

Sheltered Cove turns both details off. At Anchor starts at 58% wash,
20% timber and 12% rope. Older mixes keep their slider values. The
timing and softer attacks also apply to those settings.

## Results

| Measure | Earlier At Anchor | Water reference | New At Anchor |
| --- | ---: | ---: | ---: |
| 10 ms level spread | 14.90 dB | 4.68 dB | 3.62 dB |
| 250 ms level spread | 13.16 dB | 2.59 dB | 2.60 dB |
| 1 second level spread | 11.03 dB | 2.45 dB | 1.41 dB |
| Median power frequency | 1,107 Hz | 850 Hz | 750 Hz |
| Power from 250 to 500 Hz | 13.43% | 21.62% | 23.04% |
| Power from 2 to 4 kHz | 18.44% | 22.20% | 22.32% |

These are unweighted, pre-mix measurements. Level spread is the
90th percentile minus the 10th percentile of RMS levels in dB over
consecutive windows. The spectra use the mean of both channels’ Welch
power estimates with 8,192-sample Hann windows and 50% overlap. Both
generators ran at 48 kHz in 128-frame blocks with seed 32 from
`tests/boatQuality.test.ts`. The table uses the last 59.5 seconds of
each minute to exclude the opening fade and all eight seconds of the
field excerpt.

Six more one-minute runs at the defaults, seeds 1–6, gave two or three
movements per minute, totalling 1.27–2.24 seconds. The 250 ms level
spread ranged from 2.44 to 3.00 dB. At the old saved settings of 48%,
40% and 34%, the seed-32 render measured 2.49 dB. These measurements describe
the sound. We did not measure sleep.

I also tested each of the eight slider extremes for ten seconds and
cycled them every 128 frames at 32, 44.1, 48 and 96 kHz. The largest
sample was below 0.354 and averaging the channels retained at least
86.7% of the stereo power. The one-hour default render peaked below
0.317. The loudest and quietest minutes were 0.52 dB apart.
