# Quieter contacts in four sleep sounds

The comparisons use the CC0 excerpts linked below. The app generates
all four sounds locally. We measured the audio before the mixer at
48 kHz with seed 32 from each voice’s quality test. The default renders
use 128-frame blocks and run for eight seconds except where noted.
The figures describe the sounds. We did not measure sleep.

| Measure | Recording | Before | After |
| --- | ---: | ---: | ---: |
| Vinyl Crackle, distinct ticks | 61 | 57 | 60 |
| Vinyl Crackle, strongest bright peak relative to RMS | 8.80× | 3.70× | 3.32× |
| Vinyl Crackle, power below 125 Hz | 84.34% | 89.25% | 84.93% |
| Soft Typing, bright contacts | 61 | 60 | 61 |
| Soft Typing, loudest 5 ms above median | 32.92 dB | 18.06 dB | 16.65 dB |
| Wooden Boat, 250 ms level spread | 2.59 dB | 2.60 dB | 2.60 dB |
| Pencil Writing, detected strokes | 39 | 37 | 37 |
| Pencil Writing, power above 8 kHz | 29.79% | 30.14% | 17.12% |
| Pencil Writing, loudest 5 ms above median | 14.68 dB | 14.30 dB | 12.70 dB |

**Vinyl Crackle.** [Vinyl Crackle Infinite Groove 03](starlight-028-vinyl.md)
by hardcore scm, seconds 1–9, guided the balance of platter and arm
vibration. More medium contacts and a lower ceiling on the strength
and pitch of dust hits keep the groove audible. The bright peak is the
largest absolute sample in either channel after subtracting a 1 kHz
one-pole low pass, divided by the original stereo RMS.

**Soft Typing.** [laptopkeyboard2](starlight-028-typing.md) by
guitarguy1985, seconds 7–15, guided the timing. The keycap and switch
take longer to reach full force. A slightly stronger return keeps quick
pairs audible. The room and desk levels stay unchanged.

**Wooden Boat.** [Sunset Editorial S29-34](starlight-0284-boat.md),
seconds 14–22, guided the water level changes. The water stays intact.
The rope resonance is broader and lower. Each catch now changes
pressure over about 4 ms. To isolate the effect, we subtracted a
matching water-only render at minimum wash from a minute with each
detail separately at maximum. The largest change between adjacent
samples in either channel fell from 0.073 to 0.013 for timber and
0.105 to 0.016 for rope. The table uses seconds 0.5–60 of At Anchor.

**Pencil Writing.** [Pencil Drawing on Paper](starlight-028-pencil.md)
by rylandbrooks, seconds 1–9, guided stroke timing. The point now
responds more gradually to the grain. Broader, quieter resonances soften
the fine scratch. The 10 ms level spread from the 5th to 95th percentile
fell from 20.54 to 19.13 dB, compared with 17.63 dB in the recording.

Counts use the detectors in each voice’s quality test. The power shares
use mean channel Welch spectra with 8,192-sample Hann windows and 50%
overlap. Level comparisons use consecutive, non-overlapping windows of
unweighted stereo RMS. The boat spread runs from the 10th to the 90th
percentile. Repeating the eight-second renders with seeds 1–6 reduced
the vinyl peak ratio and both 5 ms contrasts for every seed.
