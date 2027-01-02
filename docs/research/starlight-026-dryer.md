# Tumble Dryer · 0.26.0

[Listen to the comparison](comparisons/dryer.mp3). The first 16 seconds are
the field recording. Cotton Sheets starts at 16.5 seconds. Each excerpt has
60 ms raised-cosine fades at both ends and measures −26 dBFS RMS before
MP3 encoding. The decoded excerpts match within 0.01 dB.

## Field reference

[Tumble dryer](https://freesound.org/people/loudernoises/sounds/333928/) by
loudernoises, Freesound 333928, 24 January 2016,
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The recordist
used a Zoom H4N in a small room and cleaned up the recording in Audacity.
The comparison uses 00:03 to 00:19 of the
[high-quality Ogg preview](https://cdn.freesound.org/previews/333/333928_5859881-hq.ogg),
with the mono signal copied to both channels. Starlight generates its own
sound on the device. The field recording appears only in the comparison.

## How the dryer moves

The motor hum has a fundamental near 43.7 Hz. Its third and fifth harmonics,
around 131 and 219 Hz, stand out above the fundamental. The level also swells
about once every 1.2 seconds as the load turns.

Drum speed changes the rate of these swells. The motor slows a little as the
drum lifts a bundle, then recovers as the fabric falls. Each turn varies in
weight and duration. Clothes tumbling controls how strongly the folds land
and how much the motor hum fluctuates. Smaller folds fall at irregular
intervals between the larger swells. Warm air raises the broader noise from
the vent. The cabinet stays centred and only the airflow spreads into stereo.

## Comparison

The generated excerpt starts with a fresh `DryerVoice` at drum speed 0.50,
clothes tumbling 0.45 and warm air 0.40, using the seed-32 generator from
`tests/dryerQuality.test.ts`. Measurements use the two 16-second excerpts
at 44.1 kHz before fades, gain changes or MP3 encoding.

| Measure | Field recording | Generated |
| --- | ---: | ---: |
| Median power frequency | 221 Hz | 221 Hz |
| 90th percentile power frequency | 541 Hz | 573 Hz |
| Power from 125 to 250 Hz relative to total | −2.7 dB | −2.7 dB |
| Power from 250 to 500 Hz relative to total | −5.1 dB | −5.1 dB |
| Power above 4 kHz relative to total | −20.8 dB | −21.3 dB |
| Strongest slow level modulation | 0.875 Hz | 0.875 Hz |
| Level spread from 10th to 90th percentile | 2.66 dB | 2.26 dB |
| Largest change between adjacent 250 ms windows | 3.23 dB | 2.75 dB |
| Power retained after averaging channels | 100% | 97.7% |

The frequency measurements average the channels’ Welch power spectra with
16,384-sample Hann windows and 50% overlap. Levels use the mean square
across both channels in consecutive 250 ms windows, expressed in dB.
The modulation rate is the strongest peak between 0.25 and 2 Hz in the
periodogram of successive 100 ms levels, with a resolution of 0.0625 Hz.

The model has slightly gentler swells. It also leaves out the recording’s
brief bursts of hiss above 8 kHz, where the generated sound has 4.3 dB
less relative power.
