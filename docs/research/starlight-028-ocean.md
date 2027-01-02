# Ocean in 0.28.0

[Listen to the comparison](comparisons/ocean-028.mp3). The first 16 seconds
are a recording from Estoril in Portugal. Starlight’s Rolling Waves starts
at 16.5 seconds. Listen for the low crash and the finer spray following it
up the beach.

## Field recording

corkob recorded [Ambience EXT day beach medium waves splash (estoril portugal).flac](https://freesound.org/people/corkob/sounds/392647/)
in May 2017 with the built-in microphones of a Zoom H4n. The FSD50K
metadata lists Freesound 392647 under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
The comparison uses seconds 9–25 of the [mono WAV in FSD50K](https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/dev/392647.wav),
resampled from 44.1 to 32 kHz with FFmpeg. Only the comparison contains
recorded sound. The app generates the waves on the device.

## How the waves changed

In the recording the falling lip hits in sections. The sound gets much
brighter as the foam reaches the sand. The old Ocean had more continuous
high hiss and less weight under the crash.

Each new breaker starts with a short drop, followed by the main impact
and a smaller surge. A broader band around 1.55 kHz follows the collapsing
lip in the centre. The foam spreads out over the beach about a second
later. Irregular patches in the foam now also change the sound of the
water underneath. The two sides still have independent spray. The lower
cutoff of the undertow lets more of the rumble through.

Wave size still controls the time between fronts. Crash & foam raises
the impact and surface detail. Undertow brings up the low water sound.
All three controls keep their previous defaults.

## Sixteen-second comparison

| Measure | Estoril | Previous Ocean | Updated Ocean |
| --- | ---: | ---: | ---: |
| Power below 125 Hz | 21.28% | 13.03% | 21.63% |
| 125–250 Hz | 21.02% | 21.07% | 21.91% |
| 250–500 Hz | 23.18% | 25.77% | 22.32% |
| 500 Hz–1 kHz | 14.79% | 20.68% | 16.24% |
| 1–2 kHz | 12.38% | 11.27% | 11.31% |
| 2–4 kHz | 5.22% | 5.13% | 4.69% |
| 4–8 kHz | 1.45% | 2.13% | 1.44% |
| Above 8 kHz | 0.68% | 0.91% | 0.45% |
| Power-weighted centroid | 705 Hz | 799 Hz | 662 Hz |
| 200 ms level spread | 16.81 dB | 7.07 dB | 9.07 dB |
| Standard deviation of successive level changes | 1.61 dB | 0.81 dB | 1.36 dB |

Both versions started with a fresh `OceanVoice` at 32 kHz, 128-frame
blocks and seed 83261 from `tests/oceanQuality.test.ts`. The controls
were wave size 0.40, crash & foam 0.28 and undertow 0.58. The table uses
the average of the left and right samples to compare with the mono
recording before fades, gain changes, encoding or master processing.
Frequency measurements use Welch power spectra with 4,096-sample Hann
windows and 50% overlap. Level spread is the 95th minus the 5th percentile
of RMS levels in dB across consecutive 200 ms windows.

The new render keeps gentler peaks and shorter quiet stretches than
Estoril. Brief gusts against the microphone contribute to the measured
field levels. The generator leaves these out. Over 64 seconds of the
same render the share of power below 125 Hz was 21.31%.

The updated stereo excerpt measured −24.20 dBFS RMS and retained 93.4%
of its power in mono. For the MP3, the field recording was copied to
both channels. Both excerpts have 60 ms raised-cosine fades and measure
−26 dBFS RMS before encoding at 224 kb/s. The decoded levels match to
within 0.01 dB. The source credit and edits are in the MP3 tags.

Eight-second renders at 32, 44.1, 48 and 96 kHz covered the defaults,
all slider extremes and cycling between extremes every 128 samples.
The highest absolute sample was 0.652. Averaging channels retained
84.3–97.7% of stereo power.
