# Fan & Rain for sleep in 0.31.0

The scene didn't feel made for sleeping to, so I measured it beside published
sleep sounds of the same kind.

## What I compared

Spotify and YouTube don't let you download their tracks, so I couldn't measure
those. People publish the same kind of long fan and rain recordings on the
Internet Archive. I used up to 200 seconds of each. None of them are in this
repository or its history.

- **Fan with rain:** [box fan](https://archive.org/details/10-hours-fan-and-rain-shower-v-3-flac),
  [metal fan](https://archive.org/details/1-hour-rain-shower-and-metal-fan-v-5-320),
  [industrial fan](https://archive.org/details/10-hours-mountain-rain-shower-and-industrial-fan-v-4-320),
  [medium fan with rapids](https://archive.org/details/10-hours-river-rapids-rain-shower-medium-fan-320) and
  [box fan with mountain rain](https://archive.org/details/1-hour-box-fan-mountain-rain-alpha-binaural-river-flac).
  They look like one person's work, so they show one good answer, not
  everyone's taste.
- **Fans and rain on their own**, from other publishers, to check that answer:
  [Sleep Sounds Collection](https://archive.org/details/SleepSounds),
  [Relaxing Sounds](https://archive.org/details/relaxingsounds),
  [Nature Sounds](https://archive.org/details/relaxingrainsounds) and
  Leonardo Gonzalez's [fan](https://archive.org/details/fan-sound-for-sleep-1) and
  [rain](https://archive.org/details/rain-sounds-for-sleep-1) series.

## What was wrong

The scene had been tuned to bring out taps on a window pane. The fan was kept
low to make room for them. The fan sits in the middle and the rain is wide, so
on headphones nothing covered a tap on one side. The published mixes hide
single drops under a steady wash.

It was also thin in the low notes, strongest between 1 and 2 kHz where the pane
rings, and 4 to 5 dB quieter than most of our other scenes.

## What changed

- The fan is a little larger, with more hum and less hiss. It leads the rain by
  about 4 dB.
- The rain is an even shower in the open. That also suits the painting, where
  the window stands open. At a Window is still there in the Rain editor.
- The scene plays about 5 dB louder, level with Ocean Night and Night Train.

A bigger fan came closer still to the published tone. Its slow blades added a
throb, so I stopped at the largest size without one.

| Measure | Published fan with rain | 0.30 | 0.31 |
| --- | ---: | ---: | ---: |
| Taps over 6 dB at the sides, per minute | 0–2 | 4–10 | 0 |
| How far the sharpest 0.5% rise, at the sides | 2.1–3.4 dB | 4.9–5.0 dB | 3.1–3.2 dB |
| 50–125 Hz against their median | | −4.1 dB | −1.7 dB |
| 1–2 kHz against their median | | +4.3 dB | +3.9 dB |
| 4–8 kHz against their median | | −5.1 dB | −2.8 dB |
| Flutter between 12 and 40 Hz | 6–15% | 12% | 14% |
| Loudness through the mixer | | −29.9 LUFS | −25.1 LUFS |
| Loudness on a small phone speaker | | −33.7 LUFS | −29.2 LUFS |

The figures for 0.31 come from three separate runs of 200 seconds through the
app's own mixer in Chromium at 48 kHz, with the volume at 80%. Tone is compared
at equal loudness. The published files play at −11 to −17 LUFS.

The top end stays 10 dB softer than theirs above 8 kHz on purpose, and 1–2 kHz
is still on the strong side of their range. I can measure these sounds but not
hear them, so a night's sleep is the real test.

A regression test renders both layers and fails if single drops stand out at the
sides again.
