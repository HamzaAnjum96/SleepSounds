# Distant Traffic · 0.25.0

[Listen to the comparison](comparisons/traffic.mp3). The first 16 seconds
are the field recording. Night Road starts at 16.5 seconds. Both excerpts
are level matched to −26 dBFS RMS, faded at the edges over 60 ms and
encoded as MP3.

## Field reference

[Highway from Bridge, Center](https://commons.wikimedia.org/wiki/File:Highway_from_bridge_center.ogg)
by stephan, 26 April 2007, PDSounds recording 203. The author released it
into the public domain. The microphone pointed down at four lanes from a bridge
at night. The excerpt from 02:03 to 02:19 captures a quieter stretch with an
audible approach, pass and retreat. The recording serves only as a reference. The app generates
all the audio on the device.

## What changed in the model

The tyre wash swells around 1 kHz and brightens sharply as a vehicle passes.
Two independent lanes let the listener hear another vehicle approaching while
the first one recedes. Each pass shifts the engine and tyre bands with speed
and direction. Density changes the gaps between vehicles and the background
level. Distance broadens each pass and attenuates higher frequencies. The tyre
noise slider controls how much hiss sits above the low rumble.

## Comparison

Both inputs were 16 seconds of stereo audio at 44.1 kHz, before any listening
fades or level matching. The generated sample starts with a fresh
`TrafficVoice` at density 0.50, distance 0.65 and tyres 0.40, using the seed-32
generator in `tests/trafficQuality.test.ts`. These measurements describe that
pair of excerpts. The car timings vary between runs with different seeds.

| Measure | Field recording | Generated |
| --- | ---: | ---: |
| Median power frequency | 921 Hz | 964 Hz |
| 90th percentile power frequency | 1,693 Hz | 1,626 Hz |
| Power below 40 Hz relative to total | −14.8 dB | −24.9 dB |
| Power from 630 to 1,250 Hz relative to total | −4.3 dB | −3.8 dB |
| Level spread from 10th to 90th percentile | 9.6 dB | 6.8 dB |
| Largest change between adjacent 250 ms windows | 3.4 dB | 1.6 dB |
| Power retained after averaging channels | 85.5% | 86.5% |

The comparison averages the channels’ Welch power spectra using 16,384-sample
Hann windows with 50% overlap. Relative band powers differed by at most 0.7 dB
across seven bands with edges at 40, 125, 315, 630, 1,250, 2,500, 5,000 and
22,050 Hz. Levels use the mean square across both channels in consecutive
250 ms windows. The design deliberately reduces deep rumble and
the size of the swells for sleep.
