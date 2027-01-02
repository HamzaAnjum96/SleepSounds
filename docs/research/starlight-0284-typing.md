# Soft Typing in 0.28.4

The old laptop had the right pace, but the hardest taps stood out too
much during quiet listening. The new key presses build over several
milliseconds. The switch has a softer high end and a slightly longer
tail. The space bar still feels heavier than a letter. Presses vary
less in force and move a shorter distance across the stereo image.
The room noise stays at its previous level.

Lowering **Key taps** now takes more of the brightness out of a press.
**Typing speed** and **Desk thud** still set the pace and the weight
of the desk. All four presets retain their slider positions.

## First Draft and a real laptop

I used seconds 7–15 of *laptopkeyboard2* by guitarguy1985, Freesound
52052, CC0, from FSD50K. The [previous report](starlight-028-typing.md)
gives the source and licence details. The recording sets a reference for
timing. For bedtime I deliberately softened the strongest clicks.

| Eight seconds | 0.28.3 | Laptop | 0.28.4 |
| --- | ---: | ---: | ---: |
| Bright contacts detected | 84 | 61 | 60 |
| Share of power above 4 kHz | 55.4% | 56.2% | 38.4% |
| Share of power above 8 kHz | 29.6% | 32.9% | 15.0% |
| Loudest 5 ms above the median | 24.69 dB | 32.92 dB | 18.06 dB |
| Quietest 5% threshold, 5 ms | −42.71 dBFS | −55.71 dBFS | −42.31 dBFS |

The contact detector counts a return if it clears the same high-pass
threshold as a press. Fewer bright returns cross that threshold now.
The timing of the underlying keys and pauses is unchanged.

## One minute per preset

The following levels use K-weighting. Each number compares the loudest
5 ms with the median 5 ms of that same take. Turning the entire layer
down would leave the difference unchanged.

| Preset | 0.28.3 | 0.28.4 |
| --- | ---: | ---: |
| Night Journal | 28.16 dB | 19.53 dB |
| First Draft | 28.57 dB | 19.70 dB |
| Home Office | 27.15 dB | 18.91 dB |
| Newsroom | 27.28 dB | 16.82 dB |

To check other typing patterns, I repeated the First Draft comparison
with seeds 1–6, taking seconds 1–9 of each render. The mean difference
fell from 27.88 to 19.78 dB. The revised values ranged from 18.95 to
20.81 dB.

## Method

I rendered stereo at 48 kHz in 128-frame blocks before the mixer, using
the random source in `tests/typingQuality.test.ts` with seed 32 unless
specified. I compared seconds 0–8 for the first table and seconds 1–61
for the second. I resampled the mono reference from 44.1 kHz to 48 kHz
and duplicated the channel. The contact detector is the one used in
the tests. Spectral shares use mean channel power from Welch estimates
with 8,192-sample Hann windows and 50% overlap.

The levels use non-overlapping windows of stereo RMS. The second table
and six additional seeds use the two BS.1770 K-weighting filters before
measuring RMS. The first table uses unweighted samples. The regression
test checks both the peak contrast and the level in the pauses. Tests
also exercise all eight combinations of slider extremes at 32, 44.1,
48 and 96 kHz.
