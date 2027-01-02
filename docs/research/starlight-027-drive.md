# Night Drive in 0.27.0

[Listen to the comparison](comparisons/drive.mp3). The first 16 seconds
are a ride in a car with the windows up. Starlight’s Passenger Seat starts
at 16.5 seconds. Listen for the low engine hum underneath the changing
rumble of the tyres.

## Field recording

[Driving in a Car Bumpy Road Windows Up Ambience](https://freesound.org/people/deleted_user_7146007/sounds/383460/)
appears in [Freesound’s catalogue](https://freesound.org/search/?q=driving+car)
as sound 383460, uploaded by `deleted_user_7146007` on 10 March 2017 under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The comparison
uses 01:50.5 to 02:06.5 of the [high-quality Ogg preview](https://cdn.freesound.org/previews/383/383460_7146007-hq.ogg).
This stretch catches the car moving steadily between the harder bumps.
The preview has two identical channels here. Only the comparison contains
recorded audio. The app generates Night Drive on the device.

## Inside the car

The recording has a strong peak around 52.5 Hz and a broader cluster
around 110–130 Hz. Engine hum sets the pitch and level of a low motor
sound with three quieter overtones. Small changes in load gently shift
all four frequencies together. The lowest vibrations stay centred.

Road rumble brings up the floor vibrations and the sound of the tyres.
Rough patches arrive at irregular intervals. Each one reaches the front
and rear wheels about 135 ms apart at cruising speed. The cabin resonates
more steadily through these changes. Window wind brings up the softer
airflow around 450 and 840 Hz. Reflections from the doors and windows
give the generated sound some width.

## Sixteen-second comparison

| Measure | Field recording | Passenger Seat |
| --- | ---: | ---: |
| Strongest spectral peak | 52.5 Hz | 52.5 Hz |
| Median power frequency | 108 Hz | 105 Hz |
| 90th percentile power frequency | 161 Hz | 156 Hz |
| Power from 40 to 80 Hz relative to total | −4.8 dB | −4.6 dB |
| Power from 80 to 125 Hz relative to total | −4.5 dB | −4.7 dB |
| Power from 250 to 500 Hz relative to total | −15.6 dB | −16.2 dB |
| Power from 500 Hz to 1 kHz relative to total | −22.9 dB | −22.6 dB |
| Power above 4 kHz relative to total | −50.7 dB | −51.5 dB |
| Level spread from 10th to 90th percentile | 2.89 dB | 2.68 dB |
| Largest change between adjacent 250 ms windows | 4.61 dB | 3.20 dB |
| Power retained after averaging channels | 100% | 91.6% |

The comparison uses the first 16 seconds of a fresh `DriveVoice` in
128-frame blocks with the seed-32 generator in `tests/driveQuality.test.ts`.
The controls were engine hum 0.45, road rumble 0.50 and window wind 0.40.
The generated level was −25.37 dBFS RMS. FFmpeg resampled the 48 kHz
field recording to the render rate of 44.1 kHz.

Measurements precede fades, gain adjustment and encoding. The band
levels and percentiles use the average of the channels’ Welch power
spectra with 16,384-sample Hann windows and 50% overlap. The peak uses
two-second windows for 0.5 Hz resolution. Level measurements use mean
square across both channels in consecutive 250 ms windows, expressed in
dB. The generated ride has gentler bumps and leaves out the brief ticks
audible in the recording.

Both excerpts have 60 ms raised-cosine fades at each end and measure
−26 dBFS RMS before encoding at 224 kb/s. The decoded levels match
within 0.01 dB. The MP3 tags include the recording credit and edits.

## Playback checks

Six-second renders at 32, 44.1, 48 and 96 kHz covered the defaults,
all eight slider extremes and cycling through the extremes every 128
frames. Across these runs, absolute peak reached 0.464 and averaging
the channels retained 88.2–94.6% of the power. A separate 90-second
render at 48 kHz with all controls at maximum and seed 528 peaked at
0.501.
