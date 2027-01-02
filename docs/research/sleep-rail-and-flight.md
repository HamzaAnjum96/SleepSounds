# Train and Airplane

## Train

[Two train interiors](starlight-029-train.md) show how much the ride
can vary. These are fresh measurements of the five-second ESC-50 clips
[Inside Train Wagon by caquet](https://freesound.org/people/caquet/sounds/157492/)
and [Inside a train in Buenos Aires by felix.blume](https://freesound.org/people/felix.blume/sounds/165606/).
The carriage in the first clip has a few hard knocks. The Buenos Aires
clip has a steadier roll.

Sleeper Car keeps four wheel contacts at each unwelded joint. The far
pair leads into the next pair under the seat. The floor carries more
of the knock and the upper fittings less. The joints vary less in
strength and the floor settles back to its resting position between
knocks. Rumble and Rail clatter now ease changes in the floor and
fittings while the carriage keeps moving.

| Measure | Wagon | Buenos Aires | Previous | Updated |
| --- | ---: | ---: | ---: | ---: |
| Median power frequency | 226 Hz | 199 Hz | 205 Hz | 193 Hz |
| Below 125 Hz | 19.5% | 29.4% | 34.3% | 36.4% |
| 250–500 Hz share | 26.2% | 30.7% | 25.0% | 23.9% |
| 250 ms spread | 5.76 dB | 1.57 dB | 3.53 dB | 2.88 dB |
| 30 ms levels, 99th percentile above median | 13.48 dB | 3.22 dB | 6.01 dB | 4.68 dB |

The gentler knocks come with more bass than either recording. At 25%
speed, 50% rumble and full clatter, the 99th percentile of 30 ms mono
levels fell from 9.62 to 7.48 dB above the median over 30 seconds at
32 kHz. At 35% clatter the ratio of the 95th percentile of power to
the median was 2.25, against 1.70 with clatter off.

With speed at minimum and both rumble and clatter at maximum, the
lowest knocks grew stronger. The 99th percentile of the same 30 ms
levels in a 45–125 Hz fourth-order Butterworth band-pass rose from
−14.06 to −12.97 dBFS. The full-band absolute peak fell from 0.660 to
0.630.

## Airplane

[The original cabin study](starlight-029-airplane.md) measured 89 seconds
of digifishmusic’s Boeing 737 recording. Most of its sound lies between
125 and 500 Hz. In Cruise a broad vibration around 205 Hz now carries
more of the roar. The two engines still drift in and out of step. Their
beats are quieter and brief shakes of the floor and panels build more
slowly in rough air.

| Measure | Recorded 737 | Previous | Updated |
| --- | ---: | ---: | ---: |
| Median power frequency | 172 Hz | 135 Hz | 176 Hz |
| 90th percentile power frequency | 331 Hz | 486 Hz | 439 Hz |
| 125–500 Hz share | 73.8% | 43.1% | 57.0% |
| Above 1 kHz | 1.1% | 3.6% | 2.6% |
| 250 ms spread | 1.7 dB | 2.03 dB | 1.44 dB |

The generated cabin has more power above 1 kHz than the 737. With full
turbulence at the Cruise altitude and cabin hush settings, the absolute
sample peak fell from 0.759 to 0.703 over 60 seconds at 32 kHz.

For Light Chop, the difference between the 95th and 5th percentiles of
200 ms mono levels fell from 4.27–5.00 dB to 2.49–3.01 dB. These ranges
cover three 60-second renders at 32 kHz with seeds 32, 7 and 83261.

## Measurement

The tables compare 0.29.1 with fresh voices at the same default settings.
Both use the first 48 seconds at 48 kHz, seed 32 from the quality tests
and 128-frame blocks before the mixer. Power shares and percentiles use
Welch spectra averaged across channels, with 8,192-sample Hann windows
and 50% overlap. Levels use consecutive windows of stereo RMS in dB.
Spread is the 90th minus the 10th percentile. The train recordings are
ESC-50 clips 3-157492-A-45 and 4-165606-A-45 at 44.1 kHz. The 737 column
uses the published measurements from the linked study.

Mono retained 95.8% of Sleeper Car’s power and 92.1% of Cruise’s.
Six-second checks at 32, 44.1, 48 and 96 kHz covered all eight slider
extremes and cycling between them every 128 frames. The largest
absolute samples were 0.609 for Train and 0.693 for Airplane. These
checks describe the signal. Actual speakers and playback levels vary.
