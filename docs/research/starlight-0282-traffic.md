# Distant Traffic · 0.28.2

The reference covers 02:03–02:19 of
[Highway from Bridge, Center](https://commons.wikimedia.org/wiki/File:Highway_from_bridge_center.ogg)
by stephan, PDSounds 203, 26 April 2007, public domain. It is the
[same recording used in 0.25](starlight-025-traffic.md). The app generates
the road locally.

## What changed

The old passing cars could pull the sound strongly towards one ear.
The new model uses a shorter pan across the road. A dispersed reflection
creates a sense of space and cancels when the channels are averaged.

The engine is audible earlier in the approach. The rear wheels follow
the front wheels over each patch of road after roughly 80–120 ms,
depending on speed. High frequencies fall away more quickly with
distance. Raising **Tyre noise** also moves the brightest part of
the spray later in the pass. The three slider ranges and all four
preset settings stay the same.

## Sixteen-second comparison

| Measure | Previous | Recording | Updated |
| --- | ---: | ---: | ---: |
| Median power frequency | 964 Hz | 921 Hz | 929 Hz |
| 90th percentile power frequency | 1,626 Hz | 1,693 Hz | 1,645 Hz |
| Overall level spread | 6.75 dB | 9.60 dB | 7.71 dB |
| Level spread at 40–500 Hz | 4.70 dB | 7.89 dB | 5.30 dB |
| Level spread at 500 Hz–2 kHz | 7.62 dB | 11.54 dB | 8.74 dB |
| Level spread at 2–12 kHz | 8.62 dB | 14.13 dB | 11.83 dB |
| Largest change between adjacent 250 ms windows | 1.63 dB | 3.40 dB | 1.90 dB |
| Largest difference between ears in any 250 ms window | 6.43 dB | 4.91 dB | 2.77 dB |
| Power retained in mono | 86.5% | 85.5% | 86.0% |

The recording has stronger changes in level as vehicles pass. The updated
sound keeps those changes gentler, with more contrast in the spray than
in the rumble. These measurements describe one stretch of traffic. The
timing and weight of cars vary with the seed.

The two fresh `TrafficVoice` instances used 128-frame blocks at 44.1 kHz
with seed 32 from `tests/trafficQuality.test.ts`. Density was 0.50,
distance 0.65 and tyre noise 0.40. The previous render measured
−24.95 dBFS RMS and the updated one measured −24.98 dBFS RMS.

Frequency percentiles use the
average of the two channels’ Welch power spectra with 16,384-sample
Hann windows and 50% overlap. Level spread is the difference between
the 90th and 10th percentiles of stereo RMS in consecutive 250 ms windows.
Band measurements use SciPy’s order-4 Butterworth bandpass on each channel.
The channel difference uses the absolute difference in left and right
RMS levels in dB.

## Longer checks

One minute per preset at 48 kHz with seed 32 kept each preset within
0.33 dB of its previous RMS. The largest left/right difference on Wet
Asphalt fell from 7.71 to 3.11 dB. Separate tests at 32, 44.1, 48 and
96 kHz covered all eight combinations of slider extremes and a run
cycling through those combinations every 128 frames. The highest
absolute sample in those eight-second runs was 0.660.
