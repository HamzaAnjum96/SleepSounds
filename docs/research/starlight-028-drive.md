# Night Drive in 0.28.0

[Listen to the comparison](comparisons/drive-028.mp3). The recording
plays for 16 seconds. Passenger Seat starts at 16.5 seconds. Listen for
a light double tap as the wheels cross a seam and for the air moving past
the closed windows between seams.

## Field recording

This uses the [same excerpt as the original comparison](starlight-027-drive.md).
[Driving in a Car Bumpy Road Windows Up Ambience](https://freesound.org/people/deleted_user_7146007/sounds/383460/)
by `deleted_user_7146007` appears in [Freesound’s catalogue](https://freesound.org/search/?q=driving+car)
as sound 383460, 10 March 2017, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
FFmpeg resampled the [48 kHz Ogg preview](https://cdn.freesound.org/previews/383/383460_7146007-hq.ogg)
to 44.1 kHz. The comparison uses seconds 110.5–126.5. The recording
appears only in the comparison. The app synthesizes the ride locally.

## What changed

The previous render matched the bass closely. Above the rumble, the
recording has short runs of taps that stand out against the airflow.
The new model treats these as movement inside the car when the tyres
cross a seam. Each axle excites a short sound at the window trim and a
longer, lower panel vibration. The delay between axles follows cruising
speed. The road rumble control affects how strongly the cabin responds.

Airflow now changes with the road surface as well as the breeze. The
window wind control still sets its overall level. The higher frequencies
are a little stronger than in the recording so that the detail remains
audible at low volume. All three controls keep their original defaults.

## Sixteen-second comparison

| Measure | Field recording | Previous | Updated |
| --- | ---: | ---: | ---: |
| Median power frequency | 108 Hz | 105 Hz | 105 Hz |
| 90th percentile power frequency | 161 Hz | 156 Hz | 159 Hz |
| Power from 500 Hz to 1 kHz relative to total | −22.85 dB | −22.60 dB | −21.47 dB |
| Power from 1 to 2 kHz relative to total | −28.93 dB | −28.48 dB | −27.26 dB |
| Level spread from 500 Hz to 1 kHz | 7.32 dB | 5.19 dB | 6.28 dB |
| Level spread from 1 to 2 kHz | 6.20 dB | 5.15 dB | 6.18 dB |
| Level spread from 2 to 4 kHz | 6.69 dB | 4.08 dB | 5.68 dB |
| 99th percentile above median from 4 to 12 kHz | 6.15 dB | 1.99 dB | 5.27 dB |

Both renders used fresh `DriveVoice` instances, 128-frame blocks at
44.1 kHz and the seed-32 generator in `tests/driveQuality.test.ts`.
Engine hum was 0.45, road rumble 0.50 and window wind 0.40. The previous
and updated renders both measured −25.37 dBFS RMS. The new render
retained 91.5% of its power when averaged to mono.

Frequency and power measurements average the two channels’ Welch spectra
using 16,384-sample Hann windows with 50% overlap. For the level changes,
I applied SciPy’s order-4 Butterworth bandpass to each channel for each
band and measured stereo RMS in consecutive 10 ms windows. Spread is
the difference between the 95th and 5th percentiles in dB. The final row
focuses on the short contacts. Measurements precede fades and encoding.

Both clips have 60 ms raised-cosine fades and measure −26 dBFS RMS
before MP3 encoding at 224 kb/s. The decoded levels match within 0.01 dB.
The source, licence and edits are in the MP3 tags.

Six-second renders at 32, 44.1, 48 and 96 kHz covered the defaults,
all eight control extremes and cycling through them every 128 frames.
The highest absolute sample was 0.402. Averaging channels retained
87.6–94.5% of the power.
