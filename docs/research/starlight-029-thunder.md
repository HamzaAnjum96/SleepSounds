# Thunder in 0.29.0

I measured whole rolls from a real storm,
[2011julius1902.wav by csengeri](https://freesound.org/people/csengeri/sounds/125071/).
In its first 17 minutes, seven rolls stand clear enough of the background to
follow from start to finish. Starlight generates every sound on the device.

## What shaped the sound

Lightning is kilometres long and crooked, and all of it sounds at once. We
hear it laid out by distance. Stretches that run across our line of sight
arrive together as a surge. Stretches that run away from us arrive one after
another as a roll. The generator draws a new channel of 900 segments for
every strike and plays each segment when its sound would reach you. Hills
and cloud return it for several seconds afterwards.

**Distance** moves the strike away, which darkens and lengthens it.
**Rumble** deepens it. **Activity** changes how often strikes come. Turning it
up during a long rest shortens that rest, so at full Activity the next roll is
never more than about 20 seconds away.

Nothing lands as a crack. The first stretch of every strike fades in, and
turbulence spreads each part over tens of milliseconds. Now and then many
stretches land together. The generator listens a quarter of a second ahead
and eases back the strongest surges before you hear them.

The first roll now comes 5–10 seconds after you press play, and another
follows 6–14 seconds later. In 0.28 the first took 9–21 seconds.

## Measurements

Each figure is the median over whole rolls. Those of 0.28 and 0.29 come from
25 minutes of Rolling Storm with five seeds.

| Measure | Real storm | 0.28 | 0.29 |
| --- | ---: | ---: | ---: |
| Rolls measured | 7 | 36 | 31 |
| Time to the loudest moment | 4.5 s | 1.8 s | 5.0 s |
| Time spent within 10 dB of it | 4.6 s | 6.1 s | 4.9 s |
| First to last moment within 20 dB of it | 15.0 s | 14.2 s | 15.5 s |
| Median power frequency at the loudest | 115 Hz | 72 Hz | 127 Hz |
| The same over the last five seconds | 119 Hz | 65 Hz | 129 Hz |
| Level spread | 16.5 dB | 15.6 dB | 15.3 dB |
| Loss on a small phone speaker | 14.4 dB | 18.1 dB | 13.3 dB |

The old version swelled early and sank into a rumble too low for a phone to
play. Rolls now build and fade at the pace of the real ones.

I measured everything from 25 Hz to 1.5 kHz, to keep the recording's hiss out.
Level spread is the difference between the 90th and 10th percentiles of RMS
levels in consecutive 125 ms windows. Phone loss is the K-weighted level that
disappears below a steep 450 Hz high-pass filter.

## Playback checks

Over the same 25 minutes the loudest half-second of Rolling Storm was
−20.2 dBFS RMS, against −18.1 in 0.28. Higher notes sound louder, so I also
compared levels weighted for the ear. Nine rolls in ten peak below −22.7 LUFS
in both versions, and a typical roll peaks 1.6 dB higher than before. Rolling
Storm measures −30.3 LUFS overall, and 0.28 measured −31.3.

At 32, 44.1, 48 and 96 kHz I ran the defaults and all eight slider extremes
for 30 seconds each. The highest absolute sample was 0.35, and 0.38 in the
longer runs. Averaging the channels of Rolling Storm retains 86% of the power.
