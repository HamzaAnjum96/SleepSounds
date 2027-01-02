# Windy Forest in 0.29.0

I measured [Wind in small Forrest_01.wav by TheSoundcatcher](https://freesound.org/people/TheSoundcatcher/sounds/136608/)
and three recordings of light, medium and strong wind by dobroide. All four
are five-second clips from [ESC-50](https://github.com/karolpiczak/ESC-50):
3-136608-A, 1-51035-A, 1-51036-A and 1-51037-A. Starlight generates every
sound on the device.

## What shaped the sound

The old forest was two unrelated streams of filtered noise, one for each ear.
Nothing tied the sides together, and half the power disappeared on a mono
speaker. Its four presets shared almost the same colour, with median
frequencies from 691 to 695 Hz.

Now five trees stand around you, each with its own place, pitch and distance.
One wind blows through all of them, and a gust reaches each tree in turn.
Every tree has a low rush from its canopy and a finer rustle from its leaves.
Strong gusts can make a bough creak, and twigs knock now and then.

**Leaf rustle** sets the balance between canopy and leaves, **branch detail**
the creaks and knocks, and **wind speed** how hard it blows. The sound always
opens in a lull.

## Measurements

| Measure | Small forest | Four recordings | 0.28 | 0.29 |
| --- | ---: | ---: | ---: | ---: |
| Median power frequency | 592 Hz | 528–759 Hz | 697 Hz | 715 Hz |
| 90th percentile power frequency | 1,200 Hz | 1,179–2,126 Hz | 1,840 Hz | 2,004 Hz |
| 250 ms level spread | 4.3 dB | 1.2–4.3 dB | 9.5 dB | 7.5 dB |
| Distance from the average recording | | 3.5 dB | 4.1 dB | 3.3 dB |
| Correlation between left and right | | | 0.00 | 0.69 |
| Power retained after averaging channels | | | 50% | 85% |

The overall colour was already close. The space and the movement were not. The
recordings are mono, so they say nothing about width. I set that by design:
the trees share enough to feel like one place.

The level spread of a five-second clip can't show a slow gust, so some of the
remaining difference is expected. Medians for the presets now run from 691 Hz
in Deep Woods to 949 Hz in Before the Storm.

Measurements of 0.28 use 58 seconds and those of 0.29 use ten minutes.
Frequency measurements average the channels’ Welch power spectra with
8,192-sample Hann windows and 50% overlap. Level spread is the difference
between the 90th and 10th percentiles of RMS levels in consecutive windows.
The distance compares levels across a bank of auditory filters. For the
recordings it is the typical distance of one clip from their average.

## Playback checks

Breezy Canopy measures −23.3 LUFS, and 0.28 measured −22.7. At 32, 44.1, 48
and 96 kHz I ran the defaults and all eight slider extremes for 30 seconds
each. The highest absolute sample was 0.69. In a 96-second render the
correlation with itself 30.6 and 32 seconds later was below 0.01, so nothing
repeats.
