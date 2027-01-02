# Wind Chimes in 0.29.0

I measured three sets of chimes:
[Wind Chimes by jk44manny](https://freesound.org/people/jk44manny/sounds/426921/),
[Wind_Chimes_Jul_07_2012-001.wav by Mark_Ward](https://freesound.org/people/Mark_Ward/sounds/169281/) and
[Wind Chimes by bone666138](https://freesound.org/people/bone666138/sounds/198863/).
I also measured single tubes struck one at a time by beskhu, tuned to
[C](https://freesound.org/people/beskhu/sounds/273887/),
[E♭](https://freesound.org/people/beskhu/sounds/273893/),
[F](https://freesound.org/people/beskhu/sounds/273885/) and
[G](https://freesound.org/people/beskhu/sounds/273883/).
Starlight generates every sound on the device.

## What shaped the sound

Five deep porch tubes, A3 to F♯4, hang around one wooden clapper on a cord. The
breeze pushes the clapper, and its swings decide every note. Flurries, doubles
and rests come by themselves.

A tube rings at uneven steps above its lowest note: about 2.7, 5.1, 8.1 and
11.4 times as high. No drawn tube is perfectly round, so each note is really
two notes a hair apart, and the ring shimmers as they slide past each other.
In the recordings the two sit 0.1–1.1% apart.

The clapper touches a tube for about half a millisecond. That gives each strike
a bright edge, which fades quickly and leaves the low note ringing.

**Breeze strength** sets how often the clapper reaches a tube: about 20 strikes
a minute in Still Evening, 45 in On a Breeze and 100 in Dancing. **Brightness**
hardens the clapper. **Ring** sets how long the notes last. The first strike
comes about two seconds after you press play. Nothing hisses underneath, so a
rest is silent.

The chimes play live in place of a 32-second loop.

## Measurements

| Measure | Recordings | 0.28 | 0.29 |
| --- | ---: | ---: | ---: |
| Shimmer in a ringing note | 2.5–3.0 dB | 0.5 dB | 2.5 dB |
| Brightness of a strike beside the settled note | 3.0–5.7 times | 1.5 times | 2.6 times |
| 90th percentile power frequency | | 371 Hz | 665 Hz |
| Loss on a small phone speaker | | 10.6 dB | 7.3 dB |

Shimmer comes from the three sets and brightness from the four single tubes.
The recorded sets are smaller and higher than these tubes, so I didn't compare
pitch. I kept the strikes a little softer than the real ones.

I measured On a Breeze over 96 seconds at 48 kHz and 0.28 over its 32-second
loop. Shimmer is how far a note strays from a straight fade, as an RMS figure
over its first three seconds. Brightness is the power of the signal's slope
over the power of the signal. I compared the first 50 ms of each strike with
0.4–0.6 s later. Phone loss is the K-weighted level that disappears below a
steep 450 Hz high-pass filter.

## Playback checks

On a Breeze measures −19.7 LUFS over ten minutes, and 0.28 measured −20.2. The
other presets sit between −19.4 and −20.2. At 32, 44.1, 48 and 96 kHz I ran the
defaults and all eight slider extremes for 30 seconds each. The highest
absolute sample was 0.76. Averaging the channels retains 90% of the power.
