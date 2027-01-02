# Tent Rain in 0.27.0

[Listen to the comparison](comparisons/tent.mp3). The first eight seconds
are rain recorded from inside a tent. After half a second of silence,
Under the Fly plays from 8.5 to 16.5 seconds. Listen for the soft, hollow
sound of drops on the roof over a steadier wash of rain outside.

## Field recording

kyles published [rain drops on tent recorded from inside +big great thunder clap and roll.flac](https://freesound.org/people/kyles/sounds/452515/)
on Freesound. The [Freesound listing](https://freesound.org/search/?q=tent+rain)
identifies sound 452515 as [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
I used seconds 128–136 of the [high-quality stereo preview](https://cdn.freesound.org/previews/452/452515_612689-hq.mp3).
This passage captures steady rain clear of the thunder. Only the comparison
includes the recording. The app synthesizes every drop on the device.

## What shaped the sound

Just over half of the recorded power falls between 500 Hz and 2 kHz.
The strongest part of the patter sits near 800 Hz. Each impact also has
a much quieter, brighter spray. The level changes rapidly within a few
milliseconds but stays quite steady over longer stretches.

Each side of the tent receives a separate stream of randomly spaced drops.
A glancing drop sends more energy into the spray and less into the fabric.
Both build up over a short attack and fade with a decay time of 0.84–2.66 ms.
The envelopes drive filtered noise, so even overlapping impacts have soft
edges. Overlap varies naturally without a repeating volume cycle.

Outside rain raises the continuous wash around 2.15 kHz. Fabric rumble
brings out the lowest vibrations and the broad sound around 405 Hz.
Roof patter lifts both the hollow 830 Hz sound and its finer spray.
The spray spreads farther across the stereo image than the low vibrations.
The generated rain is narrower than the recording to keep more of the
patter audible through a single speaker. Live edits use a 25 ms smoothing
time constant.

## Eight-second comparison

| Measure | Field recording | Under the Fly |
| --- | ---: | ---: |
| Power below 500 Hz | 14.24% | 14.09% |
| 500 Hz–2 kHz | 52.91% | 52.91% |
| 2–4 kHz | 17.28% | 17.47% |
| 4–8 kHz | 12.47% | 12.42% |
| Above 8 kHz | 3.10% | 3.12% |
| Power-weighted centroid | 2,114 Hz | 2,115 Hz |
| 2 ms level spread | 11.76 dB | 11.08 dB |
| 200 ms level spread | 2.16 dB | 1.66 dB |
| Peak above RMS | 23.87 dB | 19.09 dB |
| Power retained in mono | 59.4% | 87.9% |

I decoded the preview with FFmpeg and rendered a fresh `TentVoice` in
128-frame blocks using the seed-32 generator in `tests/tentQuality.test.ts`.
The controls were outside rain 0.46, fabric rumble 0.48 and roof patter 0.38.
Both sources were 48 kHz stereo. The measurements precede gain adjustments,
fades, MP3 encoding and master processing.

I averaged the channels’ Welch power spectra using 8,192-sample Hann
windows with 50% overlap, then summed bins in each band. Level spread
is the 95th minus the 5th percentile of stereo RMS levels in consecutive,
non-overlapping windows. Peak is the highest absolute sample in either
channel. Mono retention compares the power of the averaged channels with
their mean power. The table describes one excerpt and one render.

For the comparison I raised the recording by 10.615 dB to match the
render at −24.98 dBFS RMS. I applied 50 ms linear fades at both ends
of each excerpt and encoded the pair at 224 kb/s. The decoded levels
differ by 0.006 dB. The MP3 tags credit the source and describe the edits.

## Playback checks

| Preset at 48 kHz | RMS in dBFS | Absolute peak |
| --- | ---: | ---: |
| Canvas Hideaway | −27.81 | 0.346 |
| Under the Fly | −24.98 | 0.507 |
| Open Flap | −23.73 | 0.535 |
| Ridge Camp | −20.73 | 0.599 |

Each preset used the same eight-second render procedure. In three-second
renders at all eight slider extremes at 32, 44.1, 48 and 96 kHz, mono
retained 83.6–89.2% of the power and the highest absolute sample was
0.623. A 45-second render with all three sliders at maximum and seed 3224
peaked at 0.625.
