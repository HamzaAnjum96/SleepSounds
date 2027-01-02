# Stream in 0.28.3

The previous Babbling Brook had a bright hiss, especially on headphones.
The two banks now have separate currents. Each ear hears more of the
opposite bank in the lower wash than in the fine spray. Air pockets
break into groups of two to six bubbles around a stone. Each group has a
common position and a range of pitches, with uneven gaps between groups.

**Flow** fills the gaps between splashes and brings up the wash.
**Sparkle** lifts the fine ripples and shifts smaller bubbles upward
in pitch. **Depth** adds weight to the pool and lowers the sound of the
larger bubbles. The presets and saved settings keep their existing keys
and ranges. The voice starts at the requested settings and smooths
changes with a 24 ms time constant.

## Babbling Brook

The reference is *Shallow small river with stony riverbed* by stephan,
17 April 2007, PDSounds, public domain, hosted by Wikimedia Commons.
The app synthesises the stream on the device.

About 38% of the recording’s energy sits below 125 Hz. To compare the
sound of water over the stones separately from this low rumble, I
applied the same third-order Butterworth high-pass filter at 120 Hz
to the recording and both renders. I used seconds 1–9 of all three.
The measurements below describe the filtered signals.

| Measure | 0.28.2 | River | 0.28.3 |
| --- | ---: | ---: | ---: |
| Below 125 Hz | 0.39% | 0.44% | 0.08% |
| 125–250 Hz | 5.81% | 3.70% | 3.70% |
| 250–500 Hz | 15.90% | 19.84% | 20.22% |
| 500 Hz–1 kHz | 28.07% | 35.06% | 35.36% |
| 1–2 kHz | 21.23% | 24.05% | 24.62% |
| 2–4 kHz | 13.69% | 13.16% | 12.82% |
| 4–8 kHz | 9.36% | 3.26% | 3.16% |
| Above 8 kHz | 5.55% | 0.48% | 0.03% |
| Power-weighted centroid | 2,268 Hz | 1,250 Hz | 1,196 Hz |
| 4 ms level spread | 5.67 dB | 4.94 dB | 4.92 dB |
| 20 ms level spread | 3.93 dB | 2.62 dB | 2.47 dB |
| 200 ms level spread | 2.91 dB | 1.11 dB | 0.96 dB |
| 500 ms level spread | 2.20 dB | 0.68 dB | 0.52 dB |

The new model is still darker at the top than the field recording.
The strongest individual splashes are gentler. The highest 4 ms level
was 4.93 dB above the median, compared with 10.29 dB on the river.

For a separate check, I compared seconds 10–16 of the river with
seconds 1–7 of eight fresh renders per version, seeded 1 through 8.
Across the seven bands from 125 Hz up, the mean absolute difference
between the generated and recorded power shares fell from 3.48 to
0.66 percentage points. The mean 200 ms level spread fell from 2.16
to 1.14 dB. This section of the river measured 0.97 dB.

## Trickle and Rushing Creek

I also used *Swale* by Ksd5, CC0, Wikimedia Commons, as a reference
for a lighter trickle. With the same filter and timing, the 2–4 kHz
band accounts for 34.04% of its power. Trickle moved from 24.12% to
36.97%. It still has more low current and less variation between
splashes than this recording. Rushing Creek keeps a stronger wash
with more overlap between impacts.

| One-minute unfiltered RMS | 0.28.2 | 0.28.3 |
| --- | ---: | ---: |
| Trickle | −22.23 dBFS | −22.69 dBFS |
| Babbling Brook | −20.71 dBFS | −20.92 dBFS |
| Rushing Creek | −16.97 dBFS | −17.09 dBFS |

I ran each of the eight slider corners for five seconds at 32, 44.1,
48 and 96 kHz. The largest absolute sample was 0.7111. Averaging the
channels preserved at least 86.4% of their mean power. Automated
tests also switch directly from Trickle to Rushing Creek at each rate
and check the first sample for an abrupt jump.

## Method

The renders use 128-frame blocks at 48 kHz before master processing
unless otherwise noted. Each starts at seed 42 unless a separate seed
is given. The random generator uses multiplier 1664525 and increment
1013904223 modulo 2³². The spectra average both channels’ Welch power
estimates with 8,192-sample Hann windows and 50% overlap. Level spread
is the difference between the 95th and 5th percentiles of consecutive
stereo RMS levels in dB. The mono check divides the power of the
averaged channels by their mean power.
