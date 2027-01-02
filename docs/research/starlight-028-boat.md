# Wooden Boat in 0.28.0

[Listen to the comparison](comparisons/boat.mp3). The archive recording
plays for eight seconds. At Anchor starts at 8.5 seconds. Listen for
the way a few separate knocks speed up into one creak, then spread out
again as the pressure eases.

## Source

Craig Smith preserved [Boat creaking](https://archive.org/download/SSE_Library_BOATS/MISC/BOATMisc-CREAKS_Boat%20creaking_CS_USC.wav)
for the USC Optical Sound Effects Library Preservation project. The
[Sunset Editorial catalogue](https://archive.org/download/SSE_Library_BOATS/Master%20SSE%20UCS%2020230213.csv)
identifies it as S29-21 on reel SSE-29, transferred from 35 mm magnetic
film. The [Internet Archive collection](https://archive.org/details/SSE_Library_BOATS)
lists [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
The catalogue gives no original recording date or location.

The comparison uses seconds 3.25–11.25 of the original 24-bit, 48 kHz
mono WAV. The clip includes a long creak, several knocks and a quieter
stretch where water is easier to hear. Only the comparison contains the
recording. Starlight generates every sound locally.

## What shaped the sound

The recording has closely spaced bursts of friction. The loudest runs
have a lower knocking sound under a much brighter scrape. The generator
models two surfaces that catch and slip under load. Each slip sets off
two brief vibrations and a softer burst of filtered noise. The slips
come faster near the middle of a pull. Its duration, strength, resonant
frequencies and position vary from one pull to the next.

The **timber creaks** slider brings up the lower, longer runs.
**Mooring ropes** adjusts the shorter, higher pulls, like a line rubbing
against a cleat. This split is a design choice. The archive identifies
the whole sound as a boat creaking. **Hull wash** controls the water on
both sides of the boat.
Each lap traps small pockets of air that ring briefly against the hull.
Changes to the three levels have a 47 ms smoothing time constant.

## Eight-second comparison

| Measure | Recording | At Anchor |
| --- | ---: | ---: |
| Median power frequency | 1,096 Hz | 1,084 Hz |
| 90th percentile power frequency | 2,385 Hz | 2,326 Hz |
| Power from 250 to 500 Hz | 15.37% | 15.17% |
| 500 Hz to 1 kHz | 29.26% | 28.93% |
| 1 to 2 kHz | 34.66% | 35.01% |
| 2 to 4 kHz | 17.97% | 17.66% |
| Median gap within runs of peaks | 35 ms | 31 ms |
| 10 ms level spread | 16.38 dB | 13.62 dB |
| 250 ms level spread | 13.87 dB | 11.39 dB |
| Peak above RMS | 20.73 dB | 18.80 dB |
| Power retained after averaging channels | 100% | 91.3% |

At Anchor uses hull wash 0.48, timber creaks 0.40 and mooring ropes
0.34. The render starts with a fresh `BoatVoice` at 48 kHz in 128-frame
blocks and the seed-32 generator from `tests/boatQuality.test.ts`.
Its level was −25.43 dBFS RMS. Measurements precede fades, gain changes,
master processing and MP3 encoding.

Frequency measurements average the channels’ Welch power spectra with
8,192-sample Hann windows and 50% overlap. Level spread is the difference
between the 90th and 10th percentiles of RMS levels in dB in consecutive
windows. For peak timing, I smoothed 1 ms stereo power with a five-point
moving average and converted it to dB relative to the excerpt’s mean
power. SciPy’s `find_peaks` used 4 dB minimum prominence, −4 dB minimum
height and 10 ms minimum spacing. I measured gaps shorter than 130 ms.
These peaks can include water sounds. The generated excerpt has more
peaks overall (201 versus 161) and gentler changes in level.

I copied the recording to both channels, applied 60 ms raised-cosine
fades at both ends of each clip and matched them at −26 dBFS RMS before
224 kb/s MP3 encoding. The decoded levels differ by less than 0.01 dB.
FFmpeg’s EBU R128 meter measured −22.1 LUFS for both excerpts. The MP3
tags include the archive credit, licence and edits.

## Playback checks

Over two minutes at 48 kHz with seed 32, At Anchor measured −24.92 and
−24.57 dBFS RMS in successive minutes. The left and right channels
had a correlation of 0.846 over the full render.

At 32, 44.1, 48 and 96 kHz I ran the defaults, all eight slider extremes
and a sequence that cycled through those extremes every 128 frames.
Each run lasted six seconds. The highest absolute sample was 0.520.
Averaging the channels retained 88.2–95.7% of the power. A separate
two-minute render at 48 kHz with all controls at maximum and seed 128
peaked at 0.522.
