# Tumble Dryer · 0.28.0

[Compare the recording and Cotton Sheets](comparisons/dryer-028.mp3).
Listen for the soft rattle several times per turn and the low hum beneath it.
The recording plays for 16 seconds. Starlight begins at 16.5 seconds.

The reference is [Tumble dryer by loudernoises](https://freesound.org/people/loudernoises/sounds/333928/),
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
We used seconds 3–19 of the [mono Ogg preview](https://cdn.freesound.org/previews/333/333928_5859881-hq.ogg),
copied to both channels as in the [earlier comparison](starlight-026-dryer.md).
Both excerpts have 60 ms raised-cosine fades and equal gain targets of
−26 dBFS RMS. The decoded levels agree within 0.01 dB. Only the comparison
contains recorded audio.

## What changed

On listening, the steady fan masked the turning load in the previous version.
A quieter fan now leaves room for the motor harmonics and a narrow 200 Hz
cabinet vibration. The drum drives brief, filtered rattles with a soft onset.
Their spacing, strength and decay vary as the drum turns. The recorded
rattles still linger a little longer. The controls and defaults are unchanged.

| Measure over 16 seconds | Field | 0.27 | 0.28 |
| --- | ---: | ---: | ---: |
| Rattles detected | 42 | 0 | 40 |
| Median width at half prominence | 39 ms | — | 34 ms |
| Bright detail, 99th percentile above median | 11.6 dB | 1.9 dB | 11.1 dB |
| Power from 199 to 201 Hz relative to total | −17.3 dB | −24.8 dB | −17.5 dB |
| 250 ms level spread, 90th minus 10th percentile | 2.66 dB | 2.26 dB | 2.56 dB |
| RMS before gain or fades | −28.96 dBFS | −26.06 dBFS | −26.15 dBFS |

Both renders used a fresh voice, seed 32 from the dryer tests, 44.1 kHz,
128-frame blocks and Cotton Sheets defaults (0.50, 0.45, 0.40).
For bright detail, we applied a 5–10 kHz Butterworth bandpass (SciPy order 4)
and measured stereo power in consecutive 10 ms windows in dB. We counted
peaks at least 5 dB above the median with 6 dB prominence and 70 ms minimum
separation. Cabinet power uses Welch spectra averaged across channels with
two-second Hann windows and 50% overlap.
