# Ticking Clock in 0.29.0

I measured a full minute of a longcase clock,
[grandfather_clock_ticking_60_seconds.wav by joedeshon](https://freesound.org/people/joedeshon/sounds/127108/).
Starlight generates every sound on the device.

## What shaped the sound

The old tick was a single short tone. In the recording I found 24 resonances,
from 355 Hz to 8.2 kHz, and measured how long each one rings and how strongly
each side of the escapement sets it off. A tick and a tock ring the same metal
from different places, so they share every frequency and differ only in
balance. Within a beat the tooth drops and bounces for about 15 ms, and a
lighter tap follows 25–35 ms after it starts.

Over the minute the real ticks vary by 1.1 dB and the tocks by 0.5 dB. In a
synthetic beat, small changes in timing can make the parts reinforce or cancel,
so the generator works out the energy of each beat in advance. It then lets
each one land slightly harder or softer than the last. I kept that steadier
than the real clock, so that no single tick stands out in a quiet room.

The clock now plays live in place of a 32-second loop. Between beats there
is complete silence.

## Measurements

| Measure | Recording | 0.28 | 0.29 |
| --- | ---: | ---: | ---: |
| Median power frequency | 1,793 Hz | 2,176 Hz | 1,893 Hz |
| 90th percentile power frequency | 3,569 Hz | 2,336 Hz | 2,643 Hz |
| Power from 500 Hz to 1 kHz | 10.8% | 0.8% | 15.9% |
| Power above 2 kHz | 48.2% | 55.9% | 48.7% |
| Level 16–20 ms into a beat | −3 dB | −21 dB | −4 dB |
| Level 30–35 ms into a beat | −11 dB | −45 dB | −8 dB |
| Variation between ticks | 1.1 dB | 0.4 dB | 0.4 dB |
| Variation between tocks | 0.5 dB | 0.4 dB | 0.4 dB |
| Tick louder than tock by | 0.0 dB | 1.7 dB | 1.8 dB |

The recording's tick and tock are equally loud. A softer tock is a choice, and
**tick–tock** changes it. The recording also has more above 4 kHz, which
**brightness** raises.

Levels within a beat are relative to its loudest stretch. I measured 0.28 over
its 32-second loop and 0.29 over 96 seconds at 48 kHz. Frequency measurements
average the channels’ Welch power spectra with 8,192-sample Hann windows and
50% overlap. Variation is the standard deviation of K-weighted energy over
200 ms.

## Playback checks

Bare Tick measures −24.4 LUFS, and 0.28 measured −24.0. At 32, 44.1, 48 and
96 kHz I ran the defaults and all eight slider extremes for 30 seconds each.
The highest absolute sample was 0.70. The output is identical in any buffer
size and both channels are the same.
