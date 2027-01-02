# Distant Traffic, Night Drive, Tumble Dryer and Rustling Leaves

Each comparison uses the same excerpt and default controls as the
linked study. The previous renders use the 0.29.1 voices. Both sets of
renders start fresh, before the mixer, with seed 32 from the voice tests
and 128-frame buffers. These recordings serve as references only. The
app generates the sound locally.

Levels use the mean square across both channels in consecutive windows,
expressed in dB. Spread is the 95th minus the 5th percentile for 200 ms
windows and the 90th minus the 10th for 250 ms windows. Band levels use
SciPy Butterworth filters of order four for the first three sounds and
order three for leaves. Spectral measurements use the mean of the two
channels’ Welch power spectra, with Hann windows and 50% overlap. The
window length is 16,384 samples for both road sounds, two seconds for
the dryer and 8,192 samples for leaves.

## Distant Traffic

[Highway from Bridge, Center](starlight-0282-traffic.md), 123–139 s
at 44.1 kHz. The high spray changes more than the engine rumble on
the bridge. Night Road keeps that difference. A car now spends longer
approaching and trailing away, with a quieter peak against the other
lane. The front and rear tyres still cross the same patches in sequence.
A shorter pan limits the pull towards one ear.

| Measure | Bridge | Previous | Updated |
| --- | ---: | ---: | ---: |
| Median power frequency | 921 Hz | 929 Hz | 929 Hz |
| 250 ms spread, 40–500 Hz | 7.89 dB | 5.30 dB | 3.88 dB |
| 250 ms spread, 2–12 kHz | 14.13 dB | 11.83 dB | 9.14 dB |
| 250 ms spread, full band | 9.60 dB | 7.71 dB | 5.81 dB |
| Largest 250 ms change | 3.40 dB | 1.90 dB | 1.53 dB |
| Largest left/right difference in 250 ms | 4.91 dB | 2.77 dB | 2.12 dB |

## Night Drive

[Driving in a Car Bumpy Road Windows Up Ambience](starlight-028-drive.md),
110.5–126.5 s at 44.1 kHz. The car has a strong bass resonance and brief
bursts from the trim. In Passenger Seat, the engine follows changes in
load more slowly. The floor and roof resonances are a little broader.
Each axle still excites the window trim, about 135 ms apart, but the
softer contact builds over 2 ms and leaves a longer panel vibration.
The tyres carry a little more of the road around 310 Hz. The cabin
lining damps the upper edge so the wind stays close to the recording
in the midrange.

| Measure | Car | Previous | Updated |
| --- | ---: | ---: | ---: |
| Median power frequency | 108 Hz | 105 Hz | 108 Hz |
| 250–550 Hz relative to total power | −15.47 dB | −15.63 dB | −13.09 dB |
| 500 Hz–1 kHz relative to total power | −22.85 dB | −21.47 dB | −22.43 dB |
| 4–12 kHz maximum above mean, 10 ms levels in dB | 18.01 dB | 13.24 dB | 10.73 dB |
| 200 ms spread | 4.09 dB | 3.10 dB | 2.54 dB |
| Standard deviation of successive 200 ms changes | 1.31 dB | 1.40 dB | 1.16 dB |
| Level loss through a simulated small speaker | 17.12 dB | 17.85 dB | 15.51 dB |

The small-speaker check averages both channels and applies a fourth-order
Butterworth band-pass from 320 Hz to 8 kHz. Loss compares the filtered
signal with the original stereo RMS. Actual phone speakers vary.

## Tumble Dryer

[loudernoises’ Tumble dryer](starlight-028-dryer.md), 3–19 s at
44.1 kHz. The turning load has a slow, regular pulse. The cloth rubbing
against the drum is less regular. Cotton Sheets keeps the drum speed and
the cabinet vibration, with less variation in the motor as it lifts the
load. Fabric can catch twice or miss a contact. A longer rub and a softer
high resonance make fewer of those contacts stand out.

| Measure | Dryer | Previous | Updated |
| --- | ---: | ---: | ---: |
| 199–201 Hz relative to total power | −17.31 dB | −17.54 dB | −17.04 dB |
| 250 ms spread | 2.66 dB | 2.56 dB | 1.88 dB |
| 5–10 kHz, 99th percentile above median | 11.62 dB | 11.12 dB | 8.31 dB |
| Rattles above threshold | 42 | 40 | 28 |
| Median width at half prominence | 39 ms | 34 ms | 43 ms |

The rattle detector follows 10 ms levels at 5–10 kHz. It counts peaks
at least 5 dB above the median with 6 dB prominence and a minimum
separation of 70 ms, as in the earlier study.

## Rustling Leaves

[WIND AND LEAVES - 3](starlight-028-leaves.md), 46–54 s at 48 kHz.
The recording has broader gusts with finer sounds between them. In
Under the Trees, twigs still respond to a short puff of wind, while the
main branches move less. Contacts build more slowly. As a leaf folds
and springs back, the rub carries more of the sound and the initial
scrape carries less. The top end is deliberately softer than Monieux.

| Measure | Monieux | Previous | Updated |
| --- | ---: | ---: | ---: |
| Power above 8 kHz | 12.64% | 12.95% | 10.15% |
| 2–4 kHz maximum above mean, 2 ms levels in dB | 11.87 dB | 13.18 dB | 10.19 dB |
| 4–8 kHz maximum above mean, 2 ms levels in dB | 10.89 dB | 11.13 dB | 8.84 dB |
| 2 ms spread, 95th minus 5th percentile | 5.87 dB | 6.93 dB | 5.67 dB |
| 200 ms spread | 3.98 dB | 3.96 dB | 3.27 dB |

## Longer checks

Two minutes at 48 kHz with seed 20270102 and default settings. The
first two columns compare the largest absolute change between adjacent
200 ms windows. Mono power compares the power of the averaged channels
with their mean power.

| Voice | Previous | Updated | Updated RMS | Mono power |
| --- | ---: | ---: | ---: | ---: |
| Night Road | 2.26 dB | 1.81 dB | −26.18 dBFS | 86.5% |
| Passenger Seat | 5.29 dB | 4.67 dB | −25.31 dBFS | 91.9% |
| Cotton Sheets | 2.94 dB | 2.27 dB | −26.25 dBFS | 98.0% |
| Under the Trees | 3.21 dB | 2.37 dB | −23.78 dBFS | 85.0% |

Separate six-second runs at 32, 44.1, 48 and 96 kHz covered all eight
slider extremes and cycling through them every 128 frames, with seed
32. The highest absolute samples were 0.632 for traffic, 0.371 for
the car, 0.305 for the dryer and 0.696 for leaves.

For the WAV fallback, I rendered all 16 presets at 32 kHz with the
app’s sound and parameter seeds, using an empty parameter object for
each default. I simulated a 1.4-second equal-power overlap on each
32-second file. Across the resulting loops, all 16 had a narrower
200 ms level spread. RMS stayed within 0.31 dB of the previous version.
The biggest 200 ms step at the Passenger Seat join fell from 2.72 to
2.27 dB. Some individual steps elsewhere grew larger. These are signal checks
on specific renders. They do not measure device playback or sleep.
