# Rain in 0.28.0

[Listen to the comparison](comparisons/rain-028.mp3). The first eight
seconds are rain in an Illinois forest. After half a second of silence,
Starlight’s Steady preset plays from 8.5 to 16.5 seconds. Listen for the
wash between drops and the softer sound as each splash dies away.

## Field recording

kvgarlic recorded [Light Rain Distant Thunder July 5th 2016.wav](https://commons.wikimedia.org/wiki/File:Light_Rain_Distant_Thunder_July_5th_2016.wav)
with two Sennheiser ME66 microphones and a Marantz PMD661. The
[original on Freesound](https://freesound.org/people/kvgarlic/sounds/349454/)
is available under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
I used seconds 55–63 of the stereo WAV from Wikimedia Commons. This
passage avoids the bird and thunder elsewhere in the recording. A few
drops striking the microphone windscreen stand out above the rain.

Only the research comparison uses recorded audio. The app generates
the rain on the device. For the separate field reference that informed
the In a Tent preset, see [rain heard from inside a tent](starlight-027-tent.md).

## What changed

The old Steady preset had a thin hiss above the splashes. Compared with
the recording, too much energy sat above 8 kHz and too little between 2
and 4 kHz. The revised spray has a broader middle and a gentler top end.
The shortest impacts start more gradually and lose high frequencies as
they decay. Softness reduces the difference between large and small hits
before they overlap.

The distant spray changes locally over tens of milliseconds. Two
independent, smoothed noise signals vary the middle and upper frequencies
in the centre and sides of the stereo image. The low wash stays steady.
No repeating oscillator or peak detector controls the level. Changes to
width and spectral balance now ease over the same 25 ms time constant
as the background level. Drops already in flight finish at their original
positions.

## Steady compared with the recording

| Measure | Forest | 0.27.1 | 0.28.0 |
| --- | ---: | ---: | ---: |
| Power below 500 Hz | 8.65% | 13.65% | 8.68% |
| 500 Hz–2 kHz | 50.45% | 46.30% | 50.56% |
| 2–4 kHz | 28.14% | 21.12% | 27.51% |
| 4–8 kHz | 11.33% | 15.06% | 11.99% |
| Above 8 kHz | 1.44% | 3.87% | 1.25% |
| Power-weighted centroid | 2,180 Hz | 2,444 Hz | 2,188 Hz |
| 2 ms level spread | 5.32 dB | 4.67 dB | 4.93 dB |
| 50 ms level spread | 2.51 dB | 1.26 dB | 1.68 dB |
| 200 ms level spread | 1.56 dB | 0.64 dB | 1.00 dB |
| Peak above RMS | 25.20 dB | 15.88 dB | 16.28 dB |
| Power retained in mono | 53.4% | 68.7% | 66.7% |

The revised rain follows more of the recording’s short variations.
The loudest drops remain gentler, and the narrower stereo image keeps
more rain audible on a single speaker.

I rendered each version of `RainVoice` at the unchanged Steady defaults
in 128-frame blocks. Both used a 32-bit linear congruential generator
seeded at 85412 with multiplier 1664525 and increment 1013904223.
The table compares seconds 1–9 with the field excerpt at 48 kHz stereo,
before fades, gain changes, encoding or master processing.

I averaged the channels’ Welch power spectra using 8,192-sample Hann
windows with 50% overlap, then summed bins in each band. Level spread
is the difference between the 95th and 5th percentiles of stereo RMS
in consecutive windows. Mono retention compares the power of the averaged
channels with their mean power.

For the MP3, I matched both excerpts to −27.5 dBFS RMS with fixed gains
of +7.512 dB for the field recording and +11.207 dB for Steady. I applied
50 ms linear fades at each end and encoded the pair at 224 kb/s. Decoded
levels differ by less than 0.001 dB. The MP3 tags include the source,
licence and edits.

## Longer listening checks

I compared the original eight presets over a minute each, using the
same render method and omitting the first second. The last two columns
show how much the new sound varies at different time scales.

| Preset | 0.27.1 RMS, dBFS | 0.28.0 RMS, dBFS | One-second spread, dB | Loud taps above median, dB |
| --- | ---: | ---: | ---: | ---: |
| Drizzle | −38.59 | −38.62 | 0.43 | 3.23 |
| Light Rain | −45.35 | −45.70 | 0.48 | 4.61 |
| Steady | −38.71 | −38.75 | 0.44 | 4.19 |
| Downpour | −32.39 | −32.47 | 0.38 | 4.37 |
| On a Roof | −32.14 | −32.30 | 0.32 | 4.65 |
| At a Window | −35.71 | −35.94 | 0.34 | 4.20 |
| Tin Roof | −36.22 | −36.41 | 0.53 | 4.16 |
| Puddles | −38.92 | −39.30 | 0.61 | 5.09 |

One-second spread uses K-weighted stereo levels. Loud taps compare the
99.9th percentile of unweighted 4 ms stereo power with the median, with
a 2 ms step. To check for repeated swells I compared 50 ms K-weighted
levels in dB with delayed copies at lags of 0.5–20 seconds in 50 ms
steps. Absolute Pearson correlation stayed below 0.11 in all eight
renders. These checks describe the selected seed and listening windows.

I also stepped the original nine Rain controls through all 512 minimum
and maximum combinations at 32, 44.1, 48 and 96 kHz. Each combination
ran for at least 200 ms without restarting the voice. The highest absolute
sample was 0.264. The tests in `tests/rainQuality.test.ts` check tap
levels, channel balance, live edits and playback through the shared Rain
layer, including In a Tent.

## In a Tent

[Compare the recording and the new preset](comparisons/tent-028.mp3).
The first eight seconds are [kyles’ recording of rain inside a tent](https://freesound.org/people/kyles/sounds/452515/)
under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
We used seconds 128–136 of the [preview](https://cdn.freesound.org/previews/452/452515_612689-hq.mp3).
In a Tent starts at 8.5 seconds. Both excerpts have 50 ms fades and match
within 0.01 dB RMS after decoding. The generated excerpt uses 48 kHz,
seed 32 and the three default controls from the editor.

The [original fabric model](starlight-027-tent.md) now limits the buildup
when several drops strike the same patch. A little vibration carries between
impacts. In the player the fabric output is scaled by 0.225, approximately
−13 dB, so it sits closer to Steady when changing presets. The same Rain
worklet can blend both surfaces for older mixes. The slider for that blend
appears when reopening a mix with both layers. The original outside rain,
fabric rumble and roof patter settings remain independent.
