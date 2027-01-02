# Vinyl Crackle in 0.26.0

[Listen to the comparison](comparisons/vinyl.mp3). The empty groove plays
for eight seconds. After half a second of silence, Starlight's Runout
Groove plays for eight seconds.

hardcore scm recorded [Vinyl Crackle Infinite Groove 03](https://freesound.org/people/hardcore%20scm/sounds/838458/)
at the end of a record and released it under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
I used seconds 1–9 of the [high-quality Ogg preview](https://cdn.freesound.org/previews/838/838458_1882330-hq.ogg).
This stretch captures the stylus riding the unmodulated groove before
the loud pop at about 16 seconds. Only the comparison contains the
recording. The app generates the entire sound locally.

## What shaped the sound

The recording puts most of its power near 50 Hz. Faint hiss and scattered
short ticks remain audible well above the rumble. The recording also has
narrow peaks near 100, 200 and 316 Hz. I used broad bands of filtered
noise near 54, 109 and 295 Hz to keep the low end from sounding like a
steady hum. Platter rumble adjusts these bands together. The deepest
vibration stays centred, with more width in the arm vibration and surface
hiss. Averaging the two channels preserves 88.0% of the generated power
compared with 65.8% for the recording.

Crackle changes how often dust strikes the stylus and how strong the
contacts are. Dustier patches last 80–470 ms. The time to the next
contact varies randomly, even within a patch. Each tick starts at zero,
springs back and dies away within two milliseconds. Its direction,
strength, position and frequency vary independently. The generator keeps
the softer ticks and reduces the largest peaks for extended listening.

## Eight-second comparison

| Measure | Recording | Runout Groove |
| --- | ---: | ---: |
| Power below 125 Hz | 84.34% | 84.50% |
| 125–500 Hz | 11.47% | 11.43% |
| 500 Hz–2 kHz | 0.99% | 1.27% |
| 2–4 kHz | 0.61% | 0.70% |
| 4–8 kHz | 1.19% | 0.93% |
| Above 8 kHz | 1.40% | 1.17% |
| Power-weighted centroid | 364 Hz | 314 Hz |
| Distinct ticks per second | 7.63 | 7.88 |
| Peak above RMS | 21.01 dB | 17.08 dB |
| 200 ms level spread | 2.68 dB | 3.36 dB |

I decoded the stereo Vorbis preview at 48 kHz with FFmpeg. The render
used 128-frame blocks at 48 kHz, the seed and generator from
`tests/vinylQuality.test.ts` and the editor defaults of 0.48 crackle,
0.40 surface hiss and 0.52 platter rumble. Measurements precede master
processing, fades and level matching.

I averaged the channels' Welch power spectra using 8,192-sample Hann
windows with 50% overlap and summed bins in each band. Level spread is the
95th minus the 5th percentile of non-overlapping 200 ms stereo RMS levels.
To count distinct ticks, I subtracted a one-pole 1 kHz low pass from each
channel. I counted a hit when either residual exceeded twice the full
clip's stereo RMS in magnitude and required two milliseconds below that
threshold before counting again. This detected 61 hits in the recording
and 63 in the render.

For the MP3, I raised the recording by 29.183 dB to match the generated
−25.24 dBFS RMS, applied 50 ms raised-cosine fades to both ends of each
clip and encoded at 224 kb/s. Decoding the comparison gave −25.45 and
−25.43 dBFS RMS respectively.

## Longer playback and headroom

In a continuous two-minute render, Runout Groove measured −25.16 dBFS
in the first minute and −25.21 dBFS in the second. I counted the same
bright peaks in 10 ms bins, using a fixed threshold of 0.1094. The
largest positive autocorrelation of the counts across lags of 0.25–32
seconds was 0.043 or less. This checks for recurring tick patterns in
that render.

I also ran each of the eight slider extremes for three seconds at 32,
44.1, 48 and 96 kHz. The largest absolute sample was 0.492. A separate
two-minute render with all three controls at maximum peaked at 0.547.
