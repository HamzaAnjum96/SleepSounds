# Pencil Writing in 0.28.0

[Listen to the comparison](comparisons/pencil.mp3). The first eight
seconds are a pencil moving across paper. After half a second of
silence you’ll hear eight seconds of Starlight’s Journal preset.

rylandbrooks recorded [Pencil Drawing on Paper - Closer Aspect](https://freesound.org/people/rylandbrooks/sounds/387927/)
from two inches away. The recording combines short shading strokes
with longer lines. I used seconds 1–9 of the [mono WAV in FSD50K](https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/dev/387927.wav).
The [metadata for clip 387927](https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/metadata/dev_clips_info_FSD50K.json)
lists [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
[Eduardo Fonseca and colleagues](https://doi.org/10.5281/zenodo.4060432)
compiled FSD50K under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The recording appears only in the comparison. The app generates each
stroke locally.

## What shaped the sound

The point catches briefly, slides across the page, then slows before
reversing direction. Most of the high sound disappears when the point
lifts. A softer sound around 100–320 Hz carries through the gaps.

Journal plays groups of two to nine strokes. Writing pace sets the
average speed. Each group has its own tempo, pencil angle and position.
The strokes alternate direction, shifting the strongest part of the
scrape toward one end or the other. A lift adds 126–441 ms of rest.

Pencil pressure changes the force on the page. Paper grain changes the
strength of the fine scratch and how unevenly the point travels across
small patches of paper. The generator uses filtered noise near 1.45 and
2.18 kHz for the point, with finer detail near 4.41, 8.12 and 11.9 kHz.
The paper and desk carry more of the low sound. Averaging the generated
channels retains 93.1% of their power.

## Eight-second comparison

| Measure | Recording | Journal |
| --- | ---: | ---: |
| Power below 125 Hz | 4.72% | 4.86% |
| 125–500 Hz | 15.79% | 15.93% |
| 500 Hz–2 kHz | 10.46% | 10.46% |
| 2–4 kHz | 11.97% | 11.70% |
| 4–8 kHz | 27.27% | 26.92% |
| Above 8 kHz | 29.79% | 30.14% |
| Power-weighted centroid | 5,408 Hz | 5,190 Hz |
| Audible strokes | 39 | 37 |
| Active windows | 43.6% | 43.6% |
| Median stroke duration | 80 ms | 90 ms |
| Median time between starts | 180 ms | 160 ms |
| Longest time between starts | 570 ms | 650 ms |
| Peak above RMS | 20.04 dB | 18.00 dB |
| 10 ms level spread | 17.63 dB | 20.54 dB |
| 200 ms level spread | 13.19 dB | 13.44 dB |

The generated strokes have slightly longer pauses at the ends of
groups. The recording has a few more brief, interrupted scrapes.
The generated sound has more contrast at 10 ms, though over 200 ms
the level variation is close.

I resampled the 44.1 kHz recording to 48 kHz with FFmpeg and duplicated
the mono channel for the stereo comparison. Journal used 128-frame
blocks at 48 kHz, the generator seeded with 32 in
`tests/pencilQuality.test.ts`, 0.45 writing pace, 0.50 paper grain
and 0.40 pencil pressure. Measurements precede fades, level matching
and master processing.

I averaged the channels’ Welch power spectra using 8,192-sample Hann
windows with 50% overlap. Level spread is the 95th minus the 5th
percentile of non-overlapping stereo RMS levels in dB. To follow the
strokes, I subtracted a one-pole 3 kHz low pass from each channel.
A 10 ms window counted as active when its residual power exceeded half
the clip’s mean residual power. Two inactive windows separate strokes.

I raised the recording by 38.614 dB to match Journal at −26.39 dBFS RMS
and added 50 ms raised-cosine fades at both ends of each excerpt.
Decoding the 224 kb/s MP3 gave −26.64 and −26.57 dBFS RMS respectively.

## Longer playback and headroom

Successive minutes of Journal measured −26.33 and −26.55 dBFS RMS.
The largest positive autocorrelation of mean-centred 10 ms stereo
power at lags from 0.25 to 32 seconds was 0.073, relative to zero lag.
This checks for recurring patterns in that render.

I ran all eight slider extremes for three seconds each at 32, 44.1,
48 and 96 kHz. The largest absolute sample was 0.448, and averaging
the channels retained 90.6–96.9% of the power. Two minutes with every
control at maximum also peaked at 0.448.
