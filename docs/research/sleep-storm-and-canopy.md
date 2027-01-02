# Windy Forest and Thunder

## Windy Forest

[TheSoundcatcher’s small forest and dobroide’s wind recordings](starlight-029-forest.md)
give four examples of how the air moves through trees. In Breezy
Canopy, each gust still travels through five trees. Air keeps moving
between gusts and the leaves flutter more slowly. Branches now move
with the canopy around them. A twig brushes another before it knocks,
and each creak builds gradually as the bough bends.

| Measure | Small forest | Previous | Updated |
| --- | ---: | ---: | ---: |
| Median power frequency | 590 Hz | 703 Hz | 638 Hz |
| Power above 3 kHz | 1.53% | 4.08% | 2.71% |
| 250 ms level spread | 4.33 dB | 6.57 dB | 3.8 dB |

Each render contributes seconds 10–90, after the opening lull. Spread
means the 90th minus the 10th percentile of consecutive stereo RMS
levels. The four five-second clips span 1.22–4.33 dB. These short
recordings capture only part of a gust. In mono the new forest
retains 84.7% of the channels’ mean power.

With Branch detail at maximum, the largest 20 ms knock above the
preceding second fell from 9.64 to 6.10 dB. This check uses the
250 Hz–1.5 kHz band in mono with seeds 32, 1 and 2 and the other
sliders at halfway, as in the forest quality test.

## Thunder

The [study of seven rolls in csengeri’s storm](starlight-029-thunder.md)
found a median power frequency of 115 Hz at the loudest moment and
4.6 seconds within 10 dB of it. Rolling Storm now looks ahead for a
sudden rise in level, even when the roll starts quietly. Changing
Distance gradually adjusts the echo from the hills. A gentler peak
means that more of the roll remains close to it.

| Measure | Previous | Updated |
| --- | ---: | ---: |
| Median power frequency at the peak | 164 Hz | 160 Hz |
| Median time within 10 dB of the peak | 5.1 s | 5.6 s |
| Loudest 20 ms | −16.19 dBFS | −19.51 dBFS |
| Loudest half second | −21.75 dBFS | −22.87 dBFS |

The recording figures come from the earlier study of complete rolls.
For the three-minute renders, a fourth-order Butterworth bandpass from
25 Hz to 1.5 kHz isolates the thunder. Find local peaks above −33 dBFS
in 125 ms stereo RMS levels, at least 24 seconds apart, leaving 12
seconds for the tail. This gives 17 previous and 17 updated peaks.
Measure frequency over one second around each peak and count time
near it within 12 seconds either side. The two loudest levels use
unfiltered audio across all five runs.

The largest 60 ms rise near the peak fell from 16.82 to 7.47 dB.
This check uses four minutes per seed for seeds 1–3. Compare mono
40 ms RMS levels 60 ms apart, counting rises that end within 15 dB
of the loudest 20 ms window.

Both comparisons use default presets, 128-frame blocks at 32 kHz
before the mixer and seeds 1–5 from the quality tests. Forest values
average the five runs. Spectra average the channels’ Welch power with
8,192-sample Hann windows and half overlap. The previous voices are
from 0.29.1.
