# Starlight 0.12.0 rain listening notes

## Listening guide

Open [Rainfall](https://starlight.rest/?scene=builtin-rainfall) for the wooden roof. In Sounds, open the sliders on the Rain card and try Steady, At a Window and Puddles. Use a low, comfortable volume. Listen on headphones for the direction of the spray, then in mono for the relative weight of the taps.

| Reel start | Preset | Listen for |
| --- | --- | --- |
| 0:00 | Steady | Patches of spray that build and fade at different times |
| 0:16 | On a Roof | Light ticks between larger drops that excite the wood |
| 0:32 | At a Window | A few smaller beads following a heavier impact |
| 0:48 | Downpour | A changing density of drops under the heavier wash |

The reel plays seven seconds of 0.11.1, a 400 ms pause and seven seconds of 0.12.0 for each pair. The interactive comparison covers all seven existing presets with 20 seconds per version. The new Puddles preset has a separate sample. All excerpts use Starlight synthesis before the mixer, matched to −26 LUFS. The largest difference within a pair was 0.02 LU after encoding.

## Timing and stereo placement

The previous version had individual splashes but little variation from second to second. The new version gives the left and right patches their own timing. The density of close drops follows the more distant rain with a short lag. Drops can split into groups of smaller beads, each from approximately the same direction. In Puddles a small pocket of air gives the splash a brief rising pitch.

| Measure | 0.11.1 | 0.12.0 |
| --- | ---: | ---: |
| Steady, average level | −38.72 dBFS | −38.63 dBFS |
| Steady, spread of one-second levels | 0.6 dB | 1.6 dB |
| Steady, stereo correlation at 70–450 Hz | 0.47 | 0.63 |
| Steady, stereo correlation at 4–12 kHz | 0.32 | 0.13 |
| On a Roof, average level | −33.15 dBFS | −33.45 dBFS |
| On a Roof, spread of one-second levels | 0.5 dB | 2.7 dB |

For each version, render 24 seconds of the production worklet at 48 kHz stereo. Use the whole render for RMS level. Discard the first second for variation and stereo measurements, resample to 32 kHz and use fourth-order Butterworth bandpass filters. Spread is the 95th percentile minus the 5th percentile of one-second RMS levels over 70 Hz–15 kHz with power averaged across channels. Stereo correlation compares left and right samples within each band. A higher value means more shared sound.

The two [field references from the earlier comparison](starlight-011-rain.md) each measured about 2.1 dB of one-second variation. In a separate two-minute render of the new generator, Steady measured 1.63 dB and On a Roof measured 2.25 dB. Each shower varies. These excerpts help compare the texture and cannot establish a universal preference. No reference audio is included.

## Playback and processing

The generator keeps up to 128 impact tails active and advances them in short blocks. Each has its own noise seed. The fallback uses the same synthesis at 32 kHz. A 96-second Chromium render at 44.1 kHz produced a peak of −17.85 dBFS, with absolute correlations below 0.003 at 5, 30.6 and 32 seconds. Run `npm run build` and `node scripts/measure-noise.mjs --rain` for a fresh render.

A separate 96 kHz stress check compared the new model with a version computing each impact in full when it arrived. For 45 seconds at maximum controls and minimum surface softness, the busiest 128-frame block fell from 72,730 to 8,673 impact filter iterations. On a Roof fell from 26,217 to 4,126. The block schedule redistributes work. These counts do not measure battery use or elapsed time on a phone.
