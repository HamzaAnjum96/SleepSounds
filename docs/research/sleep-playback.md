# Playback checks for 0.30.0

These checks cover the 23 sounds in this pass. All use the generator
before mixing, with the same seeded random function as the sound tests.
They describe the signal. They cannot predict how loudly someone will
play a mix or whether a particular phone will stay awake overnight.

## One hour per sound

At the default settings we rendered an hour of stereo audio for each
sound at 48 kHz in 128-frame blocks, starting with seed 495772. Every
minute had audio and none of the renders clipped. Comparing the first
ten minutes with the last ten, the largest change in stereo RMS was
1.10 dB for Thunder. The time between rolls varies. For all other sounds
the two averages were within 0.38 dB of one another.

## Controls and mono playback

We rendered every combination of slider endpoints, then cycled through
those combinations once per 128-frame block. Fan has four controls and
the other sounds each have three. At 32, 44.1, 48 and 96 kHz this made
860 runs, each seven seconds long or 26 seconds for Thunder and Wind
Chimes. Seeds started at 7322 and stepped by 3011 per combination.
The highest absolute sample was 0.755 or less. Averaging the channels
retained at least 71% of their mean power. For separate 90-second
renders at the defaults with seed 35883 at 48 kHz, it retained at least
84%.

## Fallback playback

We passed the 87 editor presets to the app’s WAV generators, using an
empty parameter object for each default. We simulated the equal-power
overlap between the last 1.4 seconds and the beginning of the same
32-second file at 32 kHz. Every preset had audio and the highest
absolute sample through the overlap and the rest of the loop was 0.727
or less. A device can start a second decoder late, which shortens the
overlap.

## What still varies

Quieter peaks on average do not guarantee every gust or bubble will be
quieter. In five 90-second runs of Deep Woods at 32 kHz, the spread of
200 ms levels narrowed every time. The loudest 20 ms rose in one run.
In Still Depths, the loudest 20 ms averaged 0.6 dB higher while the
overall level changed by 0.14 dB. These comparisons used seeds 1–5
against 0.29.1, stereo RMS and the difference between the 95th and 5th
percentiles after the opening two seconds.

At the lowest Train speed with both rumble and clatter fully up, the
99th percentile of the 45–125 Hz mono level rose 1.09 dB even though
the sample peak fell. In Cruise, Airplane’s overall spread narrowed,
but its largest individual 250 ms change in the [cabin comparison](sleep-rail-and-flight.md)
increased from 1.88 to 2.09 dB.
