# Softer clock beats and wind chimes

## Ticking Clock

The pallet lands more gently, especially at slow settings where a
long pause makes the next beat stand out. The lock, drop and lighter
tap still happen at the same times. The [longcase clock recorded by
joedeshon](starlight-029-clock.md) has a median power frequency of
1,793 Hz. Bare Tick moved from 1,893 to 1,734 Hz. Its share of power
above 2 kHz fell from 48.7% to 41.6%, below the recording’s 48.2%.

| Preset | Beats in 48 s, both versions | First 50 ms before | First 50 ms after |
| --- | ---: | ---: | ---: |
| Bare Tick | 48 | −19.52 dBFS | −22.51 dBFS |
| Slow Pendulum | 26 | −19.99 dBFS | −25.25 dBFS |

## Wind Chimes

A softer clapper spreads each impact over a longer contact. Strong
swings lose more of their force than light taps. The wind, tube pitches
and free decay stay unchanged. The [individual tubes recorded by
beskhu](starlight-029-chimes.md) begin 3.0–5.7 times brighter than
their settled notes. We kept the attack gentler for quiet listening.

| Preset | Brightness before | Brightness after | First 50 ms before | First 50 ms after |
| --- | ---: | ---: | ---: | ---: |
| On a Breeze | 2.91× | 2.44× | −13.52 dBFS | −18.39 dBFS |
| Still Evening | 2.32× | 1.89× | −12.21 dBFS | −18.95 dBFS |

## Method

Recording figures come from the linked reports. We rendered at 48 kHz
in 128-frame blocks before the mixer and averaged the two channels.
Levels are median unweighted RMS over the first 50 ms of each clock
beat (seed 32) or each opening chime strike (seeds 1–11). Chime
brightness compares the power of successive sample differences divided
by signal power in those 50 ms with the same measure 400–600 ms after
onset. We report the median ratio. Clock spectra use Welch estimates
with 8,192-sample Hann windows and 50% overlap.

In eight seconds per slider corner at 32, 44.1, 48 and 96 kHz, the
largest absolute sample in either channel was 0.615 for Clock and
0.493 for Chimes. We measured only the audio.
