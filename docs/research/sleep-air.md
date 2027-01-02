# Wind and the three noise colours

## Wind

In the [ESC-50](https://github.com/karolpiczak/ESC-50) recordings of wind by
dobroide, the energy shifts upward as the wind strengthens. The spectral
centroid rises from 678 Hz in light wind (1-51035-A) to 733 Hz in medium
wind (1-51036-A) and 1,092 Hz in strong wind (1-51037-A). These are short
examples, each five seconds long. A sheltered spot sounds different.
[ciaranm758’s indoor whistle](https://freesound.org/people/ciaranm758/sounds/422865/)
concentrates almost all its energy around 600 Hz. That sound becomes
tiring in a long mix.

Open Hillside now has two broad bands of moving air in the middle,
with the slower pressure trailing behind. The whistle at the eaves
covers a wider range of frequencies, with less emphasis on the
loudest gusts. In the four presets, a stronger wind still carries
more hiss. The exposed air and quieter return change independently.

| Preset | Previous centroid | New centroid | Previous level spread | New spread |
| --- | ---: | ---: | ---: | ---: |
| Night Breeze | 422 Hz | 584 Hz | 3.15 dB | 2.27 dB |
| Open Hillside | 541 Hz | 692 Hz | 3.90 dB | 2.69 dB |
| Around the Eaves | 614 Hz | 731 Hz | 6.30 dB | 4.05 dB |
| Winter Gale | 872 Hz | 894 Hz | 7.21 dB | 4.37 dB |

Slowing the gusts also lowered the level of Wind in saved mixes. We
adjusted all bands together before limiting peaks. Over 30 seconds
at 48 kHz with the same seed, the change in K-weighted stereo level
from 0.29.1 was −0.03 dB for Night Breeze, −0.04 dB for Open Hillside,
−0.36 dB for Around the Eaves and −0.86 dB for Winter Gale.
Different gusts change those figures. A second run lasting four minutes
with seed 7322 gave +0.39, +0.46, +0.28 and −0.17 dB respectively.
In the same run, the loudest 20 ms above 3 kHz dropped by 1.47 to
3.62 dB across the four presets. That check uses a third-order
Butterworth high-pass on both channels.

For Around the Eaves we also checked whether one narrow whistle
dominates the mix. In 40 seconds at the same seed, the strongest
band accounted for 24.6% of the signal at the 95th percentile,
down to 12.3% after the change. With the whistle slider at zero it
measures 6.7%. This uses 250 ms windows and the loudest of eight
Q 14 filters from 260 to 400 Hz in 20 Hz steps.

## White, pink and brown

The targets here are noise spectra. The [independent Tone.js renders](starlight-08-audio.md)
give a full-band comparison for each colour. Starlight shapes the edges
for long listening while keeping each slope distinct.

| Default | Measured share of energy | Tone.js | Previous | New |
| --- | --- | ---: | ---: | ---: |
| White | Above 8 kHz | 47.97% | 12.71% | 7.03% |
| Pink | Above 5.12 kHz | 13.25% | 2.36% | 1.44% |
| Brown | Below 35 Hz | 14.15% | 8.96% | 5.13% |

White keeps a broad wash with less top-end hiss. Pink keeps a similar
amount of power in each middle octave and softens the highest one.
Brown gives a little more room to sound in the 160–320 Hz band, which
carries better on smaller speakers. All three ease between presets on
the same noise stream. A sustained setting has no added volume cycle.

## Measurement

Render each 0.29.1 and updated voice from rest at 32 kHz for 24 seconds,
using 128-frame buffers and seed 83261 from the Ocean tests. Average the
two channels before measuring. Use the full reference clips resampled
to 32 kHz. Compare Welch power spectra with 8,192-sample Hann windows
and half overlap. Spread here is the difference between the 95th and
5th percentiles of consecutive 200 ms RMS levels in dB. The regression
tests use inexpensive two-pole filters with wider bounds because sound
near each cutoff comes through those filters in part.
