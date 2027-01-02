# Fan in 0.29.0

I measured four recordings of fans running at home:
[Fan.wav by kretopi](https://freesound.org/people/kretopi/sounds/406448/),
[Fan.wav by suzzy457](https://freesound.org/people/suzzy457/sounds/268146/),
[ventilador.wav by kintana24](https://freesound.org/people/kintana24/sounds/371510/) and
[floor fan 2.wav by 3863](https://freesound.org/people/3863/sounds/235362/).
Three more were mostly motor hum or an overloaded microphone, so I left them
out. Starlight generates every sound on the device.

## What shaped the sound

The old fan was steady noise with a hum laid over it. In a real fan the blades
shape the air they push. Now four blades on one shaft cut the rush, so the
flutter, the drone and the rush all follow the same turning speed. No two
blades are quite alike, and the small differences come round once a turn.

Across a room the top of the rush is soft. The first draft of this version
was brighter than any of the four recordings, so I rolled the top off.

**Speed** turns the blades faster and opens the sound up. **Hum** brings up the
blade drone and the motor. **Airflow** pushes more air. **Fan size** runs from a
small purifier to a slow shop fan with more weight in the low notes. The four
presets now sound like four machines.

The fan stays in the centre. Spreading it between the ears thinned its hush.

It plays live in place of a 32-second loop.

## Measurements

| Measure | Four real fans | 0.28 | 0.29 |
| --- | ---: | ---: | ---: |
| Median power frequency | 102–564 Hz | 488 Hz | 346 Hz |
| 90th percentile power frequency | 844–1,342 Hz | 1,670 Hz | 1,190 Hz |
| Distance from their average | 2.7–4.7 dB | 3.0 dB | 2.7 dB |
| Strongest flutter from 200 to 800 Hz | 7–20% | none found | 9% |
| Loss on a small phone speaker | 1.1–4.6 dB | 2.0 dB | 3.2 dB |

Air Purifier, Box Fan and Shop Fan sit 2.8–2.9 dB from the same average.

I measured Bedroom Fan over 96 seconds at 48 kHz and 0.28 over its 32-second
loop. Frequency measurements average the channels’ Welch power spectra with
half-second Hann windows. The distance is the RMS difference between
half-octave levels from 90 Hz to 8 kHz. Flutter is the depth of regular level
changes between 0.6 and 160 Hz, counted when they stand well clear of the
random ones. Phone loss is the K-weighted level that disappears below a steep
450 Hz high-pass filter.

## Playback checks

Bedroom Fan measures −14.2 LUFS, and 0.28 measured −13.8. At 32, 44.1, 48 and
96 kHz I ran the defaults and all sixteen slider extremes for 30 seconds each.
The highest absolute sample was 0.80. Both channels are the same.
