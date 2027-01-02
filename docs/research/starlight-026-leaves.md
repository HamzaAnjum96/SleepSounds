# Rustling Leaves in 0.26.0

[Listen to the comparison](comparisons/leaves.mp3). The field recording
plays for eight seconds. After half a second of silence, Under the Trees
plays from 8.5 to 16.5 seconds. Listen for the short, dry flutters that
continue even as the breeze subsides.

## Field recording

SamuelGremaud recorded [WIND AND LEAVES - 3](https://freesound.org/people/SamuelGremaud/sounds/546526/)
in Monieux, Vaucluse, France with a Zoom H4n Pro and a Rycote windscreen.
The recording captures wind moving dead leaves. The author released it
under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
I used seconds 46–54 of the [high-quality stereo preview](https://cdn.freesound.org/previews/546/546526_8031303-hq.mp3).
This stretch has a clear rise and fall with small, distinct leaf contacts.
Only the research comparison contains recorded sound. The app generates
the entire sound on the device.

## What shaped the sound

The low air and the middle frequencies swell together. Above 8 kHz, the
edges of individual leaves remain audible even between gusts. The model
uses two independent branches that share a slow, irregular breeze.
Each branch also moves on its own. It produces groups of two to eight
short contacts with different strengths, eased attacks and variable
decays. A stronger gust shortens the pauses between groups.

Breeze controls the low air. Leaf flutter brings up the broader swishing
sound around 2 kHz. Dry leaves brings out the closer scrapes and crinkles
around 4.7 and 9.2 kHz. These fine details spread further across the
stereo image than the breeze. The generated sound is a little narrower
than the recording to preserve more detail on a single speaker.
Live changes use an 18 ms smoothing time constant.

## Eight-second comparison

| Measure | Field recording | Under the Trees |
| --- | ---: | ---: |
| Power below 500 Hz | 16.4% | 16.9% |
| 500 Hz–2 kHz | 26.9% | 26.7% |
| 2–4 kHz | 27.1% | 27.5% |
| 4–8 kHz | 16.9% | 15.9% |
| Above 8 kHz | 12.6% | 13.1% |
| Power-weighted centroid | 3,422 Hz | 3,415 Hz |
| 2 ms level spread | 5.87 dB | 6.22 dB |
| 200 ms level spread | 3.98 dB | 4.25 dB |
| Power retained in mono | 73.8% | 84.5% |

I decoded the reference with FFmpeg and rendered a fresh `LeavesVoice`
in 128-frame blocks with the seed-32 generator in
`tests/leavesQuality.test.ts`. The editor defaults were breeze 0.45,
leaf flutter 0.50 and dry leaves 0.32. Both sources were 48 kHz stereo.
Measurements precede fades, gain changes, encoding and master processing.

I averaged the channels’ Welch power spectra using 8,192-sample Hann
windows with 50% overlap, then summed the bins in each band. Level spread
is the difference between the 95th and 5th percentiles of stereo RMS
levels in consecutive, non-overlapping windows. Mono retention compares
the power of the averaged channels with their mean power. These numbers
describe one excerpt and one render.

For the MP3 I raised the recording by 8.392 dB to match the render at
−23.96 dBFS RMS, applied 50 ms linear fades at both ends of each excerpt
and encoded the pair at 224 kb/s. The decoded levels differ by less than
0.01 dB. The MP3 includes the source, credit, licence and edits in its tags.

## Playback checks

| Preset at 48 kHz | RMS in dBFS | Absolute peak |
| --- | ---: | ---: |
| Still Grove | −27.17 | 0.37 |
| Under the Trees | −23.96 | 0.56 |
| Aspen Path | −22.58 | 0.67 |
| Windy Ridge | −21.25 | 0.66 |

Each preset used the same eight-second render procedure. In a separate
check I rendered all eight slider extremes for three seconds each at
32, 44.1, 48 and 96 kHz. The highest absolute sample was 0.663.
A 45-second render at maximum settings with seed 3224 peaked at 0.703.
