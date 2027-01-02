# Vinyl Crackle in 0.28.0

[Compare the recording and Runout Groove](comparisons/vinyl-028.mp3).
The first eight seconds come from the empty groove of a record. The generator
starts at 8.5 seconds. Listen for a soft, persistent hum and the little
clusters of ticks as a worn part of the groove passes the stylus.

The source is [Vinyl Crackle Infinite Groove 03 by hardcore scm](https://freesound.org/people/hardcore%20scm/sounds/838458/),
seconds 1–9 of the [stereo preview](https://cdn.freesound.org/previews/838/838458_1882330-hq.ogg),
released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
This section contains only the unmodulated groove. The recording stays in the
comparison. The app generates all the sound locally.

## Listening and measurement

The [previous version](starlight-026-vinyl.md) had a broad, shifting rumble.
In the recording the loudest frequency stayed near 50 Hz. I brought the
platter resonance down from 54 Hz, added a quiet 50 Hz tone and a weaker
second harmonic, and changed the shape of the tonearm and groove resonances.
The synthetic record passes through a worn patch every 1.8 seconds at
33⅓ rpm. Only the chance of dust contact increases there. Each tick still
has its own time, position, strength, polarity and decay.

For eight seconds at 48 kHz, with the generator seeded at 32 as in
`tests/vinylQuality.test.ts`, I averaged the power in one-second FFTs over
both channels. After excluding the recording’s DC offset, the power in the
50 Hz bin is about 27% of the recording’s total. It is about 20% in the
new generator. The model keeps some of the wider vibration, so the low
sound still varies more than in the recording. Summing to mono retained
88.3% of the generated power. The maximum sample fell from 0.391 to 0.293.

I matched the average levels and applied 50 ms raised-cosine fades before
encoding at 224 kb/s. The excerpts measured −25.32 dBFS RMS within 0.01 dB.
