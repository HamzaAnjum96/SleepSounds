# Soft Typing in 0.28.0

[Listen to the three versions](comparisons/typing-028.mp3).

| Start | Sound |
| --- | --- |
| 0 s | First Draft in 0.27 |
| 8.5 s | Real laptop keyboard |
| 17 s | First Draft in 0.28 |

Each excerpt lasts eight seconds. The gaps are half a second. Listen for
the weight of the downstroke, how the keys sound as they return and
where the typist hesitates.

The new reference is [laptopkeyboard2.wav by guitarguy1985](https://freesound.org/people/guitarguy1985/sounds/52052/),
seconds 7–15 of the [mono WAV archived in FSD50K](https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/eval/52052.wav).
The [metadata for clip 52052](https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/metadata/eval_clips_info_FSD50K.json)
lists [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
[Eduardo Fonseca and colleagues](https://doi.org/10.5281/zenodo.4060432)
compiled FSD50K under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The recording appears only in the comparison.

## What changed

The [original version](starlight-027-typing.md) followed a large
mechanical keyboard. Its heavy, regular desk sound could resemble a
drum. In the laptop recording most of the detail lies above 4 kHz.
Shorter desk vibrations, less room rumble and lighter space-bar presses
reduce the low thump. The desk thud control still changes its strength.

Each generated key now rings at its own pitch. The pitch and stereo
position stay related through the press and release. Two quiet, damped
reflections follow at about 10 and 18 ms. Runs of seven to sixteen keys
share a pace, with pauses between phrases and smaller variations in
force and timing within them. Brighter strikes excite less of the hollow
keycap sound. The key taps control adjusts both.

## Matched comparison

| Measure | 0.27 | Recording | 0.28 |
| --- | ---: | ---: | ---: |
| Power below 125 Hz | 19.73% | 0.92% | 1.63% |
| 125–500 Hz | 22.60% | 11.82% | 14.49% |
| 500 Hz–2 kHz | 23.87% | 19.36% | 17.61% |
| 2–4 kHz | 28.92% | 11.65% | 10.88% |
| 4–8 kHz | 4.45% | 23.31% | 25.76% |
| Above 8 kHz | 0.43% | 32.93% | 29.63% |
| Power-weighted centroid | 1,324 Hz | 5,737 Hz | 5,392 Hz |
| Power after 1 kHz low-pass subtraction | 35.84% | 66.93% | 65.09% |
| 10 ms level spread | 17.51 dB | 25.53 dB | 21.63 dB |
| 200 ms level spread | 8.15 dB | 15.82 dB | 14.92 dB |
| Peak above RMS | 17.34 dB | 30.63 dB | 19.98 dB |

The new render still has more closely spaced contacts and gentler
peaks than the recording. The 0.27 detector, which can count both
presses and returns, found 84 contacts in each render and 61 in the
recording. With the threshold raised from 40% to 100% of full-clip
mean power, it found 72, 50 and 66 respectively.

I used the same methods as in 0.27. Both renders used 128-frame blocks
at 48 kHz, the random generator seeded with 32 from
`tests/typingQuality.test.ts`, 0.46 typing speed, 0.42 key taps and
0.50 desk thud. I resampled the recording from 44.1 to 48 kHz and
duplicated the mono channel. I averaged the channels’ Welch spectra
with 8,192-sample Hann windows at 50% overlap. Level spread is the
95th minus the 5th percentile of non-overlapping stereo RMS levels in
dB. Measurements precede master processing, fades and gain changes.

To leave headroom for the laptop’s loudest key, I matched all clips
at −34 dBFS RMS. Gain changes were −7.501, +0.837 and −5.600 dB.
I added 50 ms raised-cosine fades to both ends of each clip. The
decoded 224 kb/s MP3 measured −34.23, −34.18 and −34.19 dBFS RMS.

## Release level and longer playback

I logged the onset of each press and return in a two-minute render at
48 kHz. For every complete press–return–next press sequence, I compared
the stereo RMS of the first 10 ms of the press and return, shortening
both windows if needed to exclude the next contact. All 877 returns
were quieter than their presses. The median difference was 12.44 dB,
with a minimum of 4.19 dB.

Both minutes measured −29.03 dBFS RMS. Three seconds at each slider
extreme at 32, 44.1, 48 and 96 kHz gave a maximum absolute sample of
0.387 and 84.2–93.3% retained power in mono. Two minutes with all
controls at maximum peaked at 0.390.
