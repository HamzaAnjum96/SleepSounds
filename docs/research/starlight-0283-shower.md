# Shower in 0.28.3

The reference is seconds 8–16 of metrostock99’s recording of a shower
running in a bathroom. It is Freesound sound 345103, titled
*SHOWER 25 SECONDS.wav*, released under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
I used the mono FSD50K evaluation copy, resampled to 48 kHz.
Starlight generates the shower on the device.

## What changed

The old sound had a low pitched ring on individual drops. The largest
reflections repeated enough of the original sound to colour it strongly
when played on one speaker. The reference had much less energy in the
low frequencies and fewer large changes in level.

Each side of the new shower has its own set of jets. A burst excites the
fine spray first, followed by the slower splash against the shower tray.
The deeper sound of the tray stays near the centre. The reflections follow
the strength of these same impacts with fresh noise and only a small
amount of the direct sound. This reduces the strength of delayed copies.

- **Pressure** changes the arrival rate of the spray and the force behind
  it. Overlapping drops soften the individual impacts.
- **Steam** reduces the high spray and darkens the reflected sound.
- **Room** adjusts the level and decay of the reflections, so the spray
  feels closer or more spread out.

All three controls keep their existing ranges. Their values settle
gradually during playback with an 18 ms time constant.

## Steady compared with the recording

| Measure | 0.28.2 | Recording | 0.28.3 |
| --- | ---: | ---: | ---: |
| Power below 1 kHz | 29.78% | 2.84% | 2.92% |
| 1–2 kHz | 26.12% | 5.65% | 6.55% |
| 2–4 kHz | 22.55% | 21.63% | 25.26% |
| 4–8 kHz | 13.40% | 40.99% | 47.22% |
| 8–12 kHz | 3.90% | 18.98% | 15.54% |
| Above 12 kHz | 4.25% | 9.91% | 2.51% |
| Power-weighted centroid | 3,029 Hz | 6,374 Hz | 5,431 Hz |
| 2 ms level spread | 4.62 dB | 3.21 dB | 3.20 dB |
| 20 ms level spread | 2.39 dB | 1.35 dB | 1.46 dB |
| 100 ms level spread | 1.57 dB | 0.83 dB | 0.82 dB |
| 500 ms level spread | 1.27 dB | 0.56 dB | 0.34 dB |
| Peak absolute mono correlation at 2–40 ms delay | 0.084 | 0.027 | 0.014 |

The updated sound retains less of the very high hiss than the reference.
Its main spray between 4 and 8 kHz is stronger. Other rooms, shower heads
and microphone positions will produce different results. The mono
reference cannot establish where to place the reflections in stereo.

Both renders used seconds 1–9 at 48 kHz before mix processing, 128-frame
blocks and Pressure 60%, Steam 30% and Room 50%. I used a linear
congruential generator with seed 32, multiplier 1664525 and increment
1013904223 modulo 2³². The power figures use the average of the two
channels’ Welch spectra, with 8,192-frame Hann windows and 50% overlap.
Level spread is the difference between the 95th and 5th percentiles of
stereo RMS in dB over non-overlapping windows. Mono correlation uses
the channel average and divides by the full signal’s zero-lag energy.

Across Gentle, Steady and Powerful the K-weighted RMS of each eight-second
render stayed within 0.3 dB of its previous value. Separate eight-second
tests covered all eight extreme combinations, cycling the extremes every
128 frames and the Steady preset at 32, 44.1, 48 and 96 kHz. The maximum
absolute sample was 0.429 or less. Averaging the two channels retained at
least 77.9% of the stereo power.
