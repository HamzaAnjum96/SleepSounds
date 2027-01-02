# Water against the hull in 0.30.2

The previous boat matched the overall level changes in a recording of
bow wash, but the hollow bottom and the spray swelled together. The
sound gave little sense of a solid surface. The aim here was to hear a
small craft in the first few seconds without bringing back loud creaks.

## What to listen for

A low, soft contact on one side sets two parts of the hull vibrating.
A smaller lap sometimes catches the same side. The water runs back
down after a short delay, carrying little pockets of air. The other
side follows its own timing. The board and rim have slightly different
resonances on each side, including a midrange response that survives
a phone speaker. A short attack rounds the front of each contact.
The drive to each bubble tapers off at the loud end.

Hull wash controls this movement. Timber creaks and Mooring ropes still
control separate, sparse movements of the boat. Sheltered Cove keeps
those movements off. No recordings play in the app.

## References and checks

- [Sunset Editorial S29-34](starlight-0284-boat.md), seconds 14–22,
  gives the sound of water against a bow underway.
- [Harbor Ambience 2](https://freesound.org/people/cliftonmcarlson/sounds/254130/)
  by cliftonmcarlson, from FSD50K development clip 254130, captures
  boats at the dock in Marina del Rey. The recording includes flags and
  has a bass roll-off. It gives a second comparison for how the lap
  changes from moment to moment. Both recordings are CC0.

| Mono comparison | Bow | Marina | Previous At Anchor | New At Anchor |
| --- | ---: | ---: | ---: | ---: |
| 1 second level spread, dB | 2.45 | 2.43 | 1.42 | 2.15 |
| 1 second spread from 400 to 5,200 Hz, dB | 3.74 | 2.50 | 1.77 | 2.89 |
| Strongest 20 ms over the median, dB | 7.87 | 10.24 | 3.79 | 6.20 |

The table uses consecutive RMS windows at 48 kHz. Spread is the
90th percentile minus the 10th. The middle row uses a second-order
Butterworth bandpass as a rough check on small speakers. For each
generator the channels were averaged before measurement, using seconds
0.5–60, seed 32 from the boat test and blocks of 128 frames. The new
stereo render was 0.21 LU louder by ungated K-weighted power. The
short contacts stand out more even at the same listening volume.

The regression test measures the time between low hull pressure and
higher spray in 50 ms windows. The strongest association now comes
200–350 ms later. This timing is a design choice for a boat at anchor.
In a separate hour of stereo At Anchor at 48 kHz, seed 495772, the peak
sample was 0.345 and the loudest and quietest minutes were 0.47 dB
apart. All eight slider corners and rapid edits passed at 32, 44.1, 48
and 96 kHz. Mono retained at least 86% of stereo power in those checks.
