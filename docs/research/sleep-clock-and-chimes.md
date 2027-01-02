# Ticking Clock and Wind Chimes

## The start of a sound

The first chime used to ring out more loudly on Still Evening than
On a Breeze. Now the first strike is lighter after a silence. As the
wind picks up, tubes already ringing leave less room for a new note.
The clock has a softer contact between the pallet and wheel, especially
at slower speeds. The lock, drop and lighter tap keep their timing.

| First 50 ms, median RMS | 0.29.1 | Updated |
| --- | ---: | ---: |
| Bare Tick | −19.52 dBFS | −22.07 dBFS |
| Slow Pendulum | −19.99 dBFS | −26.03 dBFS |
| Even Beat | −18.73 dBFS | −21.32 dBFS |
| Pocket Watch | −19.12 dBFS | −23.14 dBFS |
| On a Breeze | −13.52 dBFS | −19.66 dBFS |
| Still Evening | −12.21 dBFS | −21.15 dBFS |
| Deep Tubes | −13.21 dBFS | −20.88 dBFS |
| Dancing | −16.38 dBFS | −22.12 dBFS |

## Comparison with recordings

In [joedeshon’s longcase clock recording](starlight-029-clock.md),
the median power frequency is 1,793 Hz. In Bare Tick it moved from
1,893 Hz to 1,734 Hz. The proportion of power above 2 kHz fell from
48.7% to 41.9%, a little below the recording’s 48.2%. We detected the
same number of beats in each version for all four presets.

[The individual tubes recorded by beskhu](starlight-029-chimes.md)
started 3.0–5.7 times brighter than their settled notes. Dancing
starts 3.09 times brighter. The quieter presets keep a softer attack.
On a Breeze moved from 2.91 to 2.44 and Still Evening from 2.32 to 2.08.

## Measurements

We used 48 kHz audio in 128-frame blocks before the mixer and averaged
both channels. For the clock, each preset ran for 48 seconds with seed
32. We detected a beat when the absolute sample value crossed 0.0001
after at least 100 ms below that threshold. Spectra used Welch averaging
with 8,192-sample Hann windows and half overlap.

For the chimes we took the median of the opening strikes from seeds
1–11, each rendered for four seconds. Brightness is the power of first
differences divided by signal power. The ratios compare the first
50 ms with the 400–600 ms window after onset. Later notes can overlap
these windows.
