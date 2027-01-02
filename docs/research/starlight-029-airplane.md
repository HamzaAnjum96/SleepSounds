# Airplane in 0.29.0

I measured 89 seconds inside a 737,
[In-flight Ambience - Boeing - 737-838.wav by digifishmusic](https://freesound.org/people/digifishmusic/sounds/47254/).
Starlight generates every sound on the device.

## What shaped the sound

The old cabin was mostly hiss. More than a quarter of its power sat above
1 kHz, where the recording has about 1%. A real cabin is a muffled roar with a
little quiet air on top.

The roar comes from everywhere at once. Both ears share its low notes, and
each hears more of its own above those. Two engines hum beneath it at almost
the same speed, near 77 Hz in Cruise, and they slide in and out of step every
few seconds. The recording has the same engine note, with an overtone at
153.5 Hz.

**Altitude** raises the engines and opens up the roar. **Cabin hush** adds the
soft air from the vents. **Turbulence** comes in patches. Inside one the cabin
sinks and shudders, and smoother air always follows.

It plays live in place of a 32-second loop.

## Measurements

| Measure | Recording | 0.28 | 0.29 |
| --- | ---: | ---: | ---: |
| Median power frequency | 172 Hz | 217 Hz | 138 Hz |
| 90th percentile power frequency | 331 Hz | 3,197 Hz | 495 Hz |
| Power below 125 Hz | 21.5% | 39.8% | 46.9% |
| 125 to 500 Hz | 73.8% | 23.9% | 43.3% |
| 500 Hz to 1 kHz | 3.6% | 8.8% | 6.1% |
| Above 1 kHz | 1.1% | 27.6% | 3.8% |
| 250 ms level spread | 1.7 dB | 2.6 dB | 1.9 dB |
| Left–right correlation around 125 Hz | 0.91 | 0.99 | 0.89 |
| Left–right correlation around 1 kHz | −0.02 | 0.28 | 0.19 |
| Distance from the recording | | 13.7 dB | 6.2 dB |
| Loss on a small phone speaker | 10.7 dB | 2.4 dB | 7.3 dB |

A second cabin recording I measured sits 6.5 dB from this one, so Cruise is
about as close as another plane would be. Over the Wing is the closest preset,
at 4.2 dB.

A muffled sound is quieter on a phone's own speaker, because the speaker can't
play the low notes. Cruise loses 7.3 dB there, where 0.28 lost 2.4. It keeps a
little more air on top than the recording has, which helps.

I measured 0.28 over its 32-second loop and 0.29 over 96 seconds at 48 kHz.
Frequency measurements average the channels’ Welch power spectra. Level spread
is the difference between the 90th and 10th percentiles of RMS levels in
consecutive windows. The distance is the RMS difference between half-octave
levels from 45 Hz to 8 kHz. Phone loss is the K-weighted level that disappears
below a steep 450 Hz high-pass filter.

## Playback checks

Cruise measures −15.3 LUFS, and 0.28 measured −14.2. At 32, 44.1, 48 and
96 kHz I ran the defaults and all eight slider extremes for 30 seconds each.
The highest absolute sample was 0.76. At the top of the climb in rough air,
2.5% of samples reach the soft limiter. Averaging the channels of Cruise
retains 92% of the power.
