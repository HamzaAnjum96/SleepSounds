# Underwater in 0.28.3

## Reference

Félix Blume recorded water moving back and forth over rocks in Ilo
harbour, Peru, in 2012. The field recording is catalogued as PERUT031,
Freesound 705058, under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
I measured seconds 12–20 of the 48 kHz Ogg preview. That file is mono,
so it gives no evidence for the stereo placement. The app synthesises
all of the water locally.

## What changed

The previous model played one short tone at a time above a broad wash.
The new model gives each side its own current. A pocket of air breaks
up into a few smaller bubbles. Their pitches bend upwards as they
decay and their tails can overlap. A brief rush of water follows
each group. The deeper pressure stays in the middle.

- **Depth** moves the balance toward low pressure, darkens the spray
  and lowers the first bubbles of a group.
- **Bubbles** adjusts both the gap between groups and their strength.
  Its timing is independent of the underlying current.
- **Current** changes the strength of the passing water. Each side
  shifts at its own pace over the shared low swell.

All three sliders start at the selected values. Live changes ease in
with a 22 ms time constant. The preset values and saved settings are
unchanged.

## Gentle Current

| Measure | 0.28.2 | Field recording | 0.28.3 |
| --- | ---: | ---: | ---: |
| Centre of spectral power | 239 Hz | 164 Hz | 184 Hz |
| Power below 60 Hz relative to total | −13.0 dB | −2.8 dB | −3.4 dB |
| Power from 1 to 3 kHz relative to total | −18.5 dB | −14.3 dB | −14.0 dB |
| Power from 4 to 8 kHz relative to total | −35.7 dB | −43.6 dB | −44.5 dB |
| Level spread above 850 Hz over 30 ms | 2.6 dB | 23.8 dB | 8.0 dB |
| Overall level spread over 200 ms | 3.3 dB | 14.1 dB | 2.3 dB |

The field recording has much stronger surges. I kept that movement
gentler for sleep while bringing out more of the individual bubble
groups. The extra low pressure will be less apparent on small speakers.

The table uses seconds 1–9 of each render, before mixing and level
adjustment, at 48 kHz and 128 frames per block. Depth was 0.60, Bubbles
0.40 and Current 0.50. The random source matches seed 32 in
`tests/underwaterDynamics.test.ts`. I averaged the channel power spectra
using Welch’s method with 16,384-sample Hann windows and 50% overlap.
Level spread is the difference between 95th and 5th percentile RMS levels
in consecutive stereo windows. A fourth-order Butterworth high-pass
isolated the upper frequencies.

## Additional checks

I repeated the spectral analysis with seeds 1–6. The eight bands
used edges at 0, 60, 120, 250, 500, 1,000, 2,000, 4,000 and 8,000 Hz.
For each band I compared its share of total power in dB with the field
recording. The mean absolute difference across bands and seeds dropped
from 5.06 to 0.89 dB. For seconds 2–6 of the recording, a more turbulent
passage held out from tuning, it dropped from 7.04 to 4.85 dB.
These figures measure spectral balance only.

I checked six seconds each at the defaults, all eight slider extremes,
and cycling through those extremes every 128 frames at 32, 44.1, 48
and 96 kHz. The largest absolute sample was 0.530 or less. Averaging
the channels retained at least 80.6% of the stereo power.
