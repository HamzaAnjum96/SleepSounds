# Rain in 0.28.2

The reference is seconds 55–63 of kvgarlic’s
[Light Rain Distant Thunder July 5th 2016](https://commons.wikimedia.org/wiki/File:Light_Rain_Distant_Thunder_July_5th_2016.wav),
released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
It’s the same passage as in the [previous comparison](starlight-028-rain.md).
The app generates the rain locally.

## Stereo width

In 0.28.1 widening the rain added energy to the background. Moving
Stereo width to zero also silenced runoff, changed the early reflections
and made all three parts of the wooden roof sound like the middle board.
The control could change which drops landed next.

There are now two patches of spray. Each has some independent variation
and shares the passing shower with the other. Each ear hears a mixture of
the two sides. The mixing gains follow a constant-power curve, with more
overlap in the bass. The spray varies over tens of milliseconds. Subtracting
part of its 180 ms average reduces slower swells. The background never
measures the volume of the drops.

The surface determines the runoff rate, reflections and timing of the
smaller splashes. The drop’s original position picks the board, even on
one speaker. Stereo width controls the placement a listener hears.
The tent still uses its own separate fabric model.

I used the same seed for every take, moved Stereo width through 0%, 5%,
18%, 40%, 65% and 100%, and compared the loudest and quietest three-second
stereo RMS readings after one second of settling. Here are the ranges
calculated from levels rounded to 0.01 dB.

| Preset | 0.28.1 | 0.28.2 |
| --- | ---: | ---: |
| Drizzle | 2.49 dB | 0.02 dB |
| Light Rain | 2.34 dB | 0.02 dB |
| Steady | 2.05 dB | 0.02 dB |
| Downpour | 1.56 dB | 0.03 dB |
| On a Roof | 1.23 dB | 0.02 dB |
| At a Window | 1.46 dB | 0.03 dB |
| Tin Roof | 1.63 dB | 0.02 dB |
| Puddles | 1.66 dB | 0.03 dB |

The control now consumes the same number of drop timing and impact
random values at every width within a preset. The tests in
`tests/rainQuality.test.ts` check this alongside relative level and
channel correlation. A mono fold-down still loses some power at
wider settings.

## Steady compared with the recording

| Measure | 0.28.1 | Recording | 0.28.2 |
| --- | ---: | ---: | ---: |
| Centre of spectral power | 2,187 Hz | 2,179 Hz | 2,177 Hz |
| 4 ms level spread | 4.05 dB | 4.71 dB | 4.72 dB |
| 50 ms level spread | 1.68 dB | 2.51 dB | 2.22 dB |
| 200 ms level spread | 1.00 dB | 1.56 dB | 1.13 dB |
| Deviation of left minus right level over 50 ms windows | 0.50 dB | 0.79 dB | 0.77 dB |
| Left-right correlation | 0.33 | 0.07 | 0.25 |

These measurements describe one excerpt. Steady still has more centre
and less variation over longer windows than the recording. In a minute
of each of the eight outdoor presets, the 95th to 5th percentile spread
of K-weighted one-second levels was at most 0.61 dB. The 99.9th
percentile of 4 ms tap levels stayed within 5.44 dB of the median.
The strongest absolute correlation of 50 ms K-weighted levels with
delayed copies at 0.5–20 seconds in 50 ms steps was below 0.15.

The renders used 48 kHz, 128-frame blocks and a linear congruential
generator seeded at 85412, with multiplier 1664525 and increment
1013904223 modulo 2³². The analysis uses seconds 1–9 at the default
Steady settings before mastering. Spectral figures use the two-channel average
of Welch spectra with 8,192-sample Hann windows and half overlap.
Centroids truncate to whole Hz. Level spread is the 95th minus the 5th
percentile of consecutive stereo RMS levels in dB. Tap measurements use
a 2 ms step. The left-right figure is the population standard deviation
of the difference in channel levels in dB.

## Live changes

I cycled all 512 extreme combinations of the nine outdoor controls at
32, 44.1, 48 and 96 kHz, holding each setting for at least 200 ms without
restarting the voice. The largest absolute sample was 0.278 or less.
The browser check also captures the settings used to construct the first
audio block. Loading Rainfall offline now starts directly on the roof.
Further slider edits still ease into the running sound.
