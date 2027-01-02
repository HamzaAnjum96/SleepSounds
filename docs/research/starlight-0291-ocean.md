# Ocean in 0.29.1

## Timing the shore

In [tec studios’ recording at Keʻe Beach, Kauaʻi](https://freesound.org/people/tec%20studios/sounds/222638/),
two broad swells crest about 11 seconds apart. The brightest part of
the foam arrives 1.6 and 0.8 seconds after the two crests. The first
wave takes another five seconds to subside. The previous Ocean brought
the low water and the spray up almost together.

The Kauaʻi recording has very little bass. We used it for timing and
kept [Estoril](starlight-028-ocean.md) as a reference for low water
sound. The Kauaʻi source is Freesound 222638, listed as CC0 in FSD50K.
The player synthesises both channels on the device.

## What changed

Each swell now leads a rush of water. Foam spreads across the beach,
then a softer band around 790 Hz moves back in the opposite direction.
A second, quieter swell offshore carries on between the waves. The
period, height, slope and direction vary with each wave. Adjusting a
slider eases the change over the current wave without starting it over.

Wave size sets the pace, Crash & foam changes the contrast and the
brightness of the wash, and Undertow controls the low water. The
existing presets and scene settings keep their slider values. Gentle
Tide uses 78%, 10% and 42% respectively.

## The first sixteen seconds

| Measure | Keʻe Beach | Previous Rolling Waves | Rolling Waves in 0.29.1 |
| --- | ---: | ---: | ---: |
| Time between first two crests | 11.0 s | 6.6 s | 10.6 s |
| Delay to 4–8 kHz foam at those crests | 1.6, 0.8 s | 0.0, 0.4 s | 0.8, 1.0 s |
| 200 ms level spread | 8.69 dB | 9.07 dB | 6.22 dB |
| Standard deviation of successive changes | 0.78 dB | 1.36 dB | 0.53 dB |
| Largest absolute change | 2.44 dB | 4.11 dB | 1.46 dB |

For a sleep setting the generator deliberately moves less in level than
the beach recording. Short samples show how the wave unfolds. They
cannot predict every randomly generated crest.

The comparison uses the first 16 seconds of the FSD50K mono recording
resampled at 32 kHz, and fresh voices at the same rate with 128-frame
blocks, seed 83261 and default controls. Average the stereo samples
before measuring RMS in consecutive 200 ms windows. Spread is the 95th
minus the 5th percentile of those levels in dB. For timing only, smooth
the levels with a Gaussian of standard deviation 300 ms. Compare the
broadband maxima with the nearest wash of foam in a fourth-order
Butterworth band-pass, filtered forward and backward.

## Longer checks

Across 80 seconds with the same seed, Rolling Waves had about 10 seconds
between main crests. Gentle Tide averaged 14 seconds and Lapping Shore
about seven. The 200 ms level spread was 6.29 dB for Rolling Waves and
5.19 dB for Gentle Tide.

An accelerated hour of Rolling Waves at 48 kHz, seed 20270102,
retained 93.3% of its stereo energy in mono. Its absolute sample peak
was 0.447. Minute averages ranged from −25.66 to −24.83 dBFS before
the mixer. The live voice runs continuously. For devices using the
32-second WAV fallback, a simulated 1.4-second equal-power overlap
kept the largest 200 ms change near the join below 1.5 dB in each of
the five presets. These checks cover the signal. Overnight playback on a phone still needs a device test.
