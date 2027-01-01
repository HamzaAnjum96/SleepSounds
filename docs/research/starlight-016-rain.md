# Starlight 0.16.0 · Comparing the generator with real rain

Start quietly with [Rainfall](https://starlight.rest/?scene=builtin-rainfall).
In the Rain editor, switch between On a Roof, At a Window and Steady.
The roof should sound sheltered, with a few distinct taps above a low
wash. Listen for more detail on glass and finer spray out in the open.
Turn up **Softness** to blend the taps together. At **Close drops** zero
the foreground and runoff stop, leaving distant spray and fine patter.

## Listening references

The listening comparison pairs ten seconds of each recording with
seconds 5–15 of the corresponding generator. Each excerpt has a 90 ms
fade at either end and a fixed gain to reach −30 LUFS. The field audio
stays separate from the web and Android builds. Both generate all the
rain on the listener's device.

| Preset | Reference and excerpt | What guided the tuning |
| --- | --- | --- |
| On a Roof | [Tiled roof from the attic, Beeld en Geluid](https://commons.wikimedia.org/wiki/File:Regen_op_een_pannendak_-_SoundCloud_-_Beeld_en_Geluid.ogg), 13–23 s | Bring up the low wash that comes through the roof. Keep the sound of wooden boards in Starlight. |
| At a Window | [Rain against the window, cori](https://commons.wikimedia.org/wiki/File:Rain_against_the_window.ogg), 5–15 s | Separate the short glass taps from the muffled rain outside. Wind dominates the recording's bass. |
| Steady | [Bourne Woods, Robert EA Harvey](https://commons.wikimedia.org/wiki/File:Bourne_woods_rain_2020-05-10_0757.mp3), 13–23 s | Scatter fine impacts across the stereo field. The outdoor recording has a brighter top end. |
| Downpour | [Veranda roof, ezwa](https://commons.wikimedia.org/wiki/File:Rain_on_a_veranda_and_t.ogg), 2–12 s | Overlap heavier drops until they form a continuous wash. |
| Drizzle | [Falling Rain, valvalion](https://commons.wikimedia.org/wiki/File:Falling_Rain_SFX_1_2016-11-19.oga), 1–11 s | Keep a soft, even texture with little foreground activity. |
| Light Rain | [Light rainfall, Mijesty](https://commons.wikimedia.org/wiki/File:Sound_of_light_rainfall.ogg), 12–22 s | Keep the fine spray audible between lighter hits. Leave out the gusts. |
| Tin Roof | [Rain on sheet metal, Doggo19292](https://commons.wikimedia.org/wiki/File:Lluvia_en_techo_de_lamina.wav), 1–11 s | Keep a brief metal ring and soften the clatter for sleep. |
| Puddles | [Rain on a street, Beeld en Geluid](https://commons.wikimedia.org/wiki/File:Het_kletteren_van_regen_op_straat_-_SoundCloud_-_Beeld_en_Geluid.ogg), 14–24 s | Use wet pavement as a reference for scattered splashes. The recording includes the wider street. |

In the attic excerpt, 40.7% of the energy below 20 kHz is below 360 Hz.
On a Roof moved from 20.1% to 31.7%. In the light rainfall recording,
34.9% is between 4.2 and 20 kHz. Light Rain moved from 17.9% to 23.6%.
These are power shares before fades, averaged across channels and
non-overlapping 25 ms Hann windows at 48 kHz. Microphones, surroundings
and wind affect these numbers. Matching a recording exactly would also
bring in the rumble and large changes in level.

## What caused the swell and the pops

Movement used to drive both the background and the arrival rate of
foreground drops. They got louder together. Movement now changes the
positions and colours of successive impacts in small groups. Each layer
keeps its own arrival clock. Softness spreads energy over more overlapping
drops with gentler attacks. A small scatter of spray replaces the rising
tone that sounded like a bubble popping.

| Preset | One-second level variation, 0.15 → 0.16 | Loud taps above nearby rain, 0.15 → 0.16 |
| --- | ---: | ---: |
| On a Roof | 2.36 → 0.31 dB | 8.23 → 4.78 dB |
| At a Window | 2.08 → 0.33 dB | 8.15 → 4.15 dB |
| Steady | 1.68 → 0.29 dB | 7.80 → 4.05 dB |
| Downpour | 2.48 → 0.35 dB | 7.42 → 4.33 dB |
| Drizzle | 2.03 → 0.21 dB | 6.16 → 2.96 dB |
| Light Rain | 2.04 → 0.33 dB | 11.42 → 4.95 dB |
| Tin Roof | 1.92 → 0.52 dB | 8.97 → 4.42 dB |
| Puddles | 2.31 → 0.54 dB | 11.13 → 5.45 dB |

For each release, render 96 seconds of each production preset before the
mixer at 48 kHz stereo in 128-frame blocks. Seed the 32-bit random source
at 85412, with multiplier 1664525 and increment 1013904223. Discard the
first second for startup.

- **Level variation** is the 95th minus the 5th percentile of one-second
  K-weighted stereo power in dB.
- **Loud taps** use the 99.9th percentile of unweighted 4 ms stereo power
  relative to the median in each half-second block, in dB. Advance 2 ms
  at a time. This catches short spikes that barely affect the longer
  measurement. It does not classify individual sounds by ear.

The tests in `tests/rainQuality.test.ts` cover mono and stereo levels,
short peaks, relative surface tone, control response and the fallback
renderer. Run `npm test -- tests/rainQuality.test.ts` for a fresh check.
