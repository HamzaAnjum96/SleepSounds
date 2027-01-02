# Train in 0.29.0

I measured [Inside Train Wagon by caquet](https://freesound.org/people/caquet/sounds/157492/)
and [Inside a train in Buenos Aires by felix.blume](https://freesound.org/people/felix.blume/sounds/165606/).
Starlight generates every sound on the device.

## What shaped the sound

The coach rides on two bogies with two axles each, over 19-metre rails. Every
axle crosses every joint, so one joint is heard four times: da-dum beneath
your seat, then a softer da-dum from the far end. About 15% of joints make no
sound. That rhythm is the same gallop as before, and it still follows
**speed**.

What changed is what a wheel sets ringing. The old version was mostly a hum
below 125 Hz, which many phones can't play. In the recording a blow isn't a
click. It starts as a knock in the floor and then shakes the panels and
fittings for 60–120 ms. Each side of the new carriage has five resonances from
62 to 880 Hz and a muffled rattle that follows the knock. The steady roar has
three bands, centred on 58, 118 and 205 Hz, and opens up as the train speeds
up. **Rumble** deepens the roar and each knock. **Rail clatter** sets how much
of the joints you hear.

## Measurements

| Measure | Real carriage | 0.28 | 0.29 |
| --- | ---: | ---: | ---: |
| Median power frequency | 226 Hz | 78 Hz | 203 Hz |
| 90th percentile power frequency | 668 Hz | 277 Hz | 691 Hz |
| Power below 125 Hz | 19.5% | 70.3% | 33.2% |
| 125 to 250 Hz | 35.2% | 18.1% | 24.8% |
| 250 to 500 Hz | 26.2% | 6.8% | 25.0% |
| 500 Hz to 1 kHz | 14.5% | 2.9% | 11.8% |
| 250 ms level spread | 5.8 dB | 2.2 dB | 3.6 dB |
| Peak above RMS | 20.2 dB | 14.1 dB | 15.1 dB |
| Clear wheel impacts a second | 3.0 | 1.7 | 3.5 |
| Distance from the average recording | 1.6 dB | 5.0 dB | 1.8 dB |
| Loss on a small phone speaker | | 9.6 dB | 5.5 dB |

The real carriage has a few much harder knocks. I kept those gentle on
purpose. The Buenos Aires recording has 4.6 clear impacts a second, so Sleeper
Car falls between the two.

The real carriage in the table is a five-second excerpt of the first
recording, clip 3-157492-A of [ESC-50](https://github.com/karolpiczak/ESC-50).
I measured 0.28 over its 32-second loop and 0.29 over ten minutes. Frequency
measurements average the channels’ Welch power spectra with 8,192-sample Hann
windows and 50% overlap. Level spread is the difference between the 90th and
10th percentiles of RMS levels in consecutive windows. An impact counts when
the level from 300 Hz to 3 kHz rises at least 5 dB above what surrounds it.
The distance compares levels across a bank of auditory filters with the
average of both recordings. Phone loss is the K-weighted level that disappears
below a steep 450 Hz high-pass filter.

## Playback checks

Sleeper Car measures −17.8 LUFS, and 0.28 measured −18.1. At 32, 44.1, 48 and
96 kHz I ran the defaults and all eight slider extremes for 30 seconds each.
The highest absolute sample was 0.70. With every slider up, the train steps
back a little and 3.5% of samples reach its soft limiter. Averaging the
channels of Sleeper Car retains 93% of the power. In a 96-second render the
correlation with itself 30.6 and 32 seconds later was below 0.01, so the
journey no longer repeats.
