# Stream, Shower, Underwater and Waterfall

The comparisons use the field recordings from the linked studies. The app
synthesises each sound locally. All four keep their preset values and
slider ranges.

## Stream

In [stephan’s shallow river](starlight-0283-stream.md), seconds 1–9,
the fine splashes vary less than they did in Babbling Brook. A faster
eddy still produces more bubbles, but now each bubble gains less volume
as the current picks up. A slower onset and steadier ripples soften the
brightest splashes. Trickle keeps more variation in its shallow water.

| Measure | River | Previous | Updated |
| --- | ---: | ---: | ---: |
| 20 ms spread above 2.5 kHz | 2.29 dB | 3.90 dB | 2.54 dB |
| 2–4 kHz power | 13.16% | 12.67% | 13.03% |
| 4–8 kHz power | 3.26% | 3.08% | 3.17% |

## Shower

[metrostock99’s bathroom shower](starlight-0283-shower.md), seconds
8–16, has a broad spray. Steady now spreads the jets over a wider band.
When several drops arrive together, each adds progressively less spray.
Steam brings out more of the sound of the basin.

| Measure | Shower recording | Previous | Updated |
| --- | ---: | ---: | ---: |
| 4 ms maximum above median | 2.06 dB | 2.55 dB | 2.31 dB |
| 2–4 kHz power | 21.63% | 25.07% | 23.99% |
| 4–8 kHz power | 40.99% | 47.50% | 44.12% |
| Power above 12 kHz | 9.91% | 2.53% | 3.19% |

## Underwater

[Félix Blume’s recording in Ilo harbour](starlight-0283-underwater.md),
seconds 12–20, has strong low pressure and large surges. Gentle Current
keeps much smaller changes in volume. A bubble now rings more softly
and its foam builds over about 14 ms. The foam takes longer to disperse
between groups.

The first revision put more energy below 35 Hz. A 40 Hz high-pass
now takes the deepest rumble out of the pressure band. Restoring a
little of the remaining pressure keeps the current low and full.
The harbour recording has considerably more sub-bass than either
synthesised version.

| Measure | Harbour | Previous | Updated |
| --- | ---: | ---: | ---: |
| 20 ms maximum above median, above 850 Hz | 16.52 dB | 7.35 dB | 5.71 dB |
| 1–3 kHz power | 3.70% | 4.40% | 4.00% |
| Power below 35 Hz | 40.72% | 12.75% | 4.53% |
| Centre of spectral power | 165 Hz | 200 Hz | 192 Hz |

## Waterfall

[Antti Leppänen’s Rovijokkfossen](starlight-0282-waterfall.md), seconds
4.5–12.5, has a broad rush near 6 kHz and very little hiss above 8 kHz.
High Falls now uses staggered filters to soften the upper edge. The
mist lingers longer after each impact and follows the falling sheet
more closely as flow increases. Live edits ease in over 24 ms.

| Measure | Falls | Previous | Updated |
| --- | ---: | ---: | ---: |
| 200 ms spread | 0.82 dB | 0.79 dB | 0.83 dB |
| 4–8 kHz power | 30.07% | 30.19% | 29.69% |
| Power above 8 kHz | 0.014% | 0.196% | 0.134% |

## Measurement

Each previous and updated figure averages six measurements with seeds
1–6 from the generator in `tests/waterSleep.test.ts`. Both versions
use the default controls, seconds 1–9 at 48 kHz, 128-frame buffers and
no master processing. The previous voices are from 0.29.1.

Power shares use the mean of both channels’ Welch spectra, with Hann
windows of 8,192 samples (16,384 for Underwater) and 50% overlap.
Stream measurements first remove low rumble with a third-order
Butterworth high-pass at 120 Hz on both renders and recording.
For the high-frequency levels, a fourth-order Butterworth high-pass
isolates the indicated band. Levels are stereo RMS in dB over consecutive
windows. Spread is the 95th percentile minus the 5th.

Separate eight-second checks covered all eight slider extremes and
cycling through them every 128 frames at 32, 44.1, 48 and 96 kHz. The
largest absolute sample was 0.713. Mono retained at least 77.8% of
the channels’ mean power.
