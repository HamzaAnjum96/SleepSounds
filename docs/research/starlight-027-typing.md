# Soft Typing in 0.27.0

[Listen to the comparison](comparisons/typing.mp3). The first eight
seconds are a modified Omnikey 101 keyboard. After half a second of
silence, Starlight’s First Draft plays for eight seconds. Listen for the
lighter sound as a key rises and the longer gaps between groups of taps.

zrrion recorded [Keyboard typing sounds: modded Omnikey 101](https://freesound.org/people/zrrion/sounds/685984/)
with replacement keycaps and switches. [Freesound lists the recording](https://freesound.org/search/?q=keyboard+typing)
under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Only the listening comparison contains the recording. The app synthesizes
every keystroke on the device.

## What shaped the sound

The [high-quality Ogg preview](https://cdn.freesound.org/previews/685/685984_2686637-hq.ogg)
has a strong rumble near 41 Hz. In seconds 1–9, 76.26% of the raw signal
power falls below 125 Hz. To hear and measure the keys more clearly,
I applied FFmpeg’s two-pole 70 Hz high-pass filter to the full stereo
preview, resampled to 48 kHz and took that same eight-second excerpt.
The recording in the comparison and the measurements below both use
this filtered excerpt.

The clearest low resonances sit around 141 and 217 Hz. The keycaps
sound higher, near 568 and 768 Hz. A much shorter burst spans 2–3 kHz.
The generator uses separate bands of filtered noise for those parts.
Each strike builds from zero, with the low desk sound lingering longest.
The rising key makes a lighter impact with a narrow ring near 2.39 kHz.
A quiet, low room sound continues through pauses. The generated taps
spread across the keyboard while the desk stays near the centre.
Averaging the channels preserves 93.36% of the generated power.

Typing speed changes the interval between presses. Each run of three to
ten presses gets its own pace and ends with a heavier space bar. The
extra pause after it ranges from 32 to 412 ms, with short hesitations
more common than long ones. Key taps adjusts the keycaps and switches.
Desk thud adjusts how strongly the impact travels through the desk.
Edits take effect on future contacts so a ringing key can fade naturally.

## Eight-second comparison

| Measure | Recording | First Draft |
| --- | ---: | ---: |
| Power below 125 Hz | 19.03% | 19.73% |
| 125–500 Hz | 25.72% | 22.60% |
| 500 Hz–2 kHz | 23.84% | 23.87% |
| 2–4 kHz | 26.43% | 28.92% |
| 4–8 kHz | 4.98% | 4.45% |
| Above 8 kHz | 0.00% | 0.43% |
| Power-weighted centroid | 1,281 Hz | 1,324 Hz |
| Distinct contacts | 82 | 84 |
| Median gap | 85 ms | 80 ms |
| Longest gap | 480 ms | 500 ms |
| Peak above RMS | 24.53 dB | 17.34 dB |
| 10 ms level spread | 19.10 dB | 17.51 dB |
| 200 ms level spread | 6.85 dB | 8.15 dB |

First Draft used 0.46 typing speed, 0.42 key taps and 0.50 desk thud,
the random generator seeded with 32 from `tests/typingQuality.test.ts`
and 128-frame blocks at 48 kHz. Measurements precede master processing,
level matching and fades. The generator rounds off the loudest peaks
for longer listening.

I averaged the channels’ Welch power spectra with 8,192-sample Hann
windows and 50% overlap. Level spread is the 95th minus the 5th
percentile of stereo RMS levels in dB across non-overlapping windows.
To count contacts, I subtracted a one-pole 1 kHz low pass from each
channel and measured residual stereo power in 5 ms windows. A contact
begins when that power exceeds 40% of the full clip’s mean power.
Four quiet windows separate contacts. This can count both the press
and the return of one key.

I raised the recording by 6.279 dB to match the generated −26.50 dBFS
RMS, applied 50 ms raised-cosine fades at both ends of each clip and
encoded at 224 kb/s. The decoded MP3 measured −26.71 and −26.73 dBFS
RMS respectively, with integrated loudness of −23.1 and −22.9 LUFS.

## Longer playback and headroom

First Draft measured −26.07 and −26.06 dBFS RMS in successive minutes.
I subtracted the mean from a series of 10 ms stereo power measurements
and divided its autocorrelation by its zero-lag value. The largest
positive correlation across lags from 0.25 to 32 seconds was 0.0324.
This checks for repeating rhythms in that two-minute render.

At 32, 44.1, 48 and 96 kHz I ran each of the eight slider extremes
for three seconds. Folding down to mono retained 88.4–96.5% of the
power. The largest absolute sample was 0.385. A separate two-minute
render at 48 kHz with all three controls at maximum also peaked at 0.385.
