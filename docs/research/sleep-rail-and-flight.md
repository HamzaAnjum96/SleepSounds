# Train and Airplane

## Train

[Two train interiors](starlight-029-train.md) show how much the ride
can vary. These are fresh measurements of the five-second ESC-50 clips
[Inside Train Wagon by caquet](https://freesound.org/people/caquet/sounds/157492/)
and [Inside a train in Buenos Aires by felix.blume](https://freesound.org/people/felix.blume/sounds/165606/).
The carriage in the first clip has a few hard knocks. The Buenos Aires
clip has a steadier roll.

Sleeper Car keeps four wheel contacts at each unwelded joint. A knock
takes a little longer to travel through the floor. The panels vibrate
for longer and the loose fittings come through more quietly. Rail clatter
still brings the joints forward at 35%, with smaller increases at the top
of the slider.

| Measure | Wagon | Buenos Aires | Previous | Updated |
| --- | ---: | ---: | ---: | ---: |
| Median power frequency | 226 Hz | 199 Hz | 205 Hz | 205 Hz |
| 250–500 Hz share | 26.2% | 30.7% | 25.0% | 25.5% |
| 250 ms spread | 5.76 dB | 1.57 dB | 3.53 dB | 3.33 dB |
| 30 ms levels, 99th percentile above median | 13.48 dB | 3.22 dB | 6.01 dB | 5.21 dB |

With speed at 25%, rumble at 50% and clatter fully up, the 99th
percentile of 30 ms mono levels fell from 9.62 to 8.45 dB above the
median over 30 seconds at 32 kHz. At 35% clatter the ratio of the 95th
percentile of power to the median was 2.24, against 1.72 with clatter off.

## Airplane

[The original cabin study](starlight-029-airplane.md) measured 89 seconds
of digifishmusic’s Boeing 737 recording. Most of its sound lies between
125 and 500 Hz. In Cruise a broad vibration around 205 Hz now carries
more of the roar. The two engines still drift in and out of step. Their
beats are quieter and brief shakes of the floor and panels build more
slowly in rough air.

| Measure | Recorded 737 | Previous | Updated |
| --- | ---: | ---: | ---: |
| Median power frequency | 172 Hz | 135 Hz | 170 Hz |
| 90th percentile power frequency | 331 Hz | 486 Hz | 439 Hz |
| 125–500 Hz share | 73.8% | 43.1% | 56.9% |
| Above 1 kHz | 1.1% | 3.6% | 2.6% |
| 250 ms spread | 1.7 dB | 2.03 dB | 1.63 dB |

The generated cabin retains more high air than the 737. With full
turbulence at the Cruise altitude and cabin hush settings, the absolute
sample peak fell from 0.759 to 0.726 over 60 seconds at 32 kHz.

## Measurement

The tables compare 0.29.1 with fresh voices at the same default settings.
Both use the first 48 seconds at 48 kHz, seed 32 from the quality tests
and 128-frame blocks before the mixer. Power shares and percentiles use
Welch spectra averaged across channels, with 8,192-sample Hann windows
and 50% overlap. Levels use consecutive windows of stereo RMS in dB.
Spread is the 90th minus the 10th percentile. The train recordings are
ESC-50 clips 3-157492-A-45 and 4-165606-A-45 at 44.1 kHz. The 737 column
uses the published measurements from the linked study.

Mono retained 94.1% of Sleeper Car’s power and 92.0% of Cruise’s.
Six-second checks at 32, 44.1, 48 and 96 kHz covered all eight slider
extremes and cycling between them every 128 frames. The largest
absolute samples were 0.669 for Train and 0.723 for Airplane. These
checks describe the signal. Actual speakers and playback levels vary.
