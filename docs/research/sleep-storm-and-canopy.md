# Windy Forest and Thunder

## Windy Forest

[TheSoundcatcher’s small forest and dobroide’s wind recordings](starlight-029-forest.md)
give four examples of how the air moves through trees. Breezy Canopy
keeps its five trees and the time a gust takes to cross them. The canopy
now keeps moving between gusts, the leaves flutter more slowly, and at
the default setting a twig knocks more softly.

| Measure | Small forest | Previous | Updated |
| --- | ---: | ---: | ---: |
| Median power frequency | 590 Hz | 703 Hz | 648 Hz |
| Power above 3 kHz | 1.53% | 4.08% | 2.81% |
| 250 ms level spread | 4.33 dB | 6.57 dB | 4.39 dB |

Each render contributes seconds 10–90, after the opening lull. Spread
means the 90th minus the 10th percentile of consecutive RMS levels.
All four five-second clips span 1.22–4.33 dB. These short recordings
capture only part of a gust. In mono the new forest retains 84.6% of
the channels’ mean power.

## Thunder

The [study of seven rolls in csengeri’s storm](starlight-029-thunder.md)
found a median power frequency of 115 Hz at the loudest moment and
4.6 seconds within 10 dB of it. Rolling Storm now spreads clustered
arrivals over a little more time and rounds the initial pressure pulses.
The gain recovers more slowly after a surge. The valley returns a longer
echo, so rolls can stay close to their peak longer than in the recording.

| Measure | Previous | Updated |
| --- | ---: | ---: |
| Median power frequency at the peak | 164 Hz | 148 Hz |
| Median time within 10 dB of the peak | 5.1 s | 6.0 s |
| Loudest 20 ms | −16.19 dBFS | −19.75 dBFS |
| Loudest half second | −21.75 dBFS | −24.69 dBFS |

The recording figures come from the earlier study of complete rolls.
For these three-minute renders, a fourth-order Butterworth bandpass
from 25 Hz to 1.5 kHz isolates the thunder. Find local peaks above
−33 dBFS in 125 ms RMS levels, at least 24 seconds apart, leaving
12 seconds for the tail. This gives 17 peaks per version. Measure
frequency over one second around each peak and count time near it
within 12 seconds either side. The two loudest levels use unfiltered
audio across all five runs.

Both comparisons use the default presets, 128-frame blocks at 32 kHz
before the mixer and seeds 1–5 from the quality tests. Forest values
average the five runs. Spectra average the channels’ Welch power with
8,192-sample Hann windows and half overlap. The previous voices are
from 0.29.1.
