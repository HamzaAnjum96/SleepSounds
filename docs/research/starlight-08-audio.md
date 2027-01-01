# Starlight 0.8 listening benchmarks

## Comparing Starlight 0.7 and 0.8
The separate listening reel contains seven pairs of clips synthesized by Starlight before mixer effects. Steady Rain uses the live generator. The other clips use the deterministic renders, including the noise fallback. Each excerpt is gain matched to −26 LUFS. Use the comparison to judge texture. The raw level measurements below show the difference the gain matching hides.

### What changed
- **Steady Rain** had a 22.62 dB gap between live and fallback RMS levels. It fell to 0.37 dB. The live signal moved from −38.00 to −38.43 dBFS, the fallback from −15.38 to −38.80 dBFS. All seven named rain settings stayed within 1.1 dB in the test. Compare 16 s of 48 kHz live audio against the 32 s, 32 kHz fallback, omitting the first 0.5 s and last 0.1 s of each.
- **Ocean** rolls in and recedes more gently. Its 200 ms RMS spread, P95 minus P5, fell from 11.0 to 7.4 dB. Less energy sits below 35 Hz, down from 27% to 7%. The hiss of breaking waves has independent left and right detail.
- **Stream** has a continuous low current and irregular bursts of small rising bubbles. Trickle brings individual splashes closer. Rushing Creek masks them with faster water. The former 18 and 30 ms delays are gone.
- **Wind** uses independent turbulence in each channel. The strongest delayed correlation in the upper band fell from 0.52 to 0.01. White and pink noise also lost their previous fixed offset between the channels.

### Comparing a second generator
[Tone.js 15.1.22](https://github.com/Tonejs/Tone.js/blob/d2d52ffa8803b35debd9f19f2da08ad1c3540de0/Tone/source/Noise.ts) plays a 220,500-frame buffer at its default rate. At 44.1 kHz the samples repeated every five seconds. The correlation at a five-second offset was +1.000 for all three colors.
Starlight 0.8 generates new samples continuously in an AudioWorklet. In two 64-second stereo renders per color from the production build, the absolute mono correlation at both 5 and 32 seconds stayed below 0.01. This checks those intervals in a short render. It cannot predict an overnight listening experience. Browsers without worklet support use a crossfaded 32-second fallback.
- **White** · Removing the 26 ms offset reduced high-frequency delayed correlation from 0.959 to 0.005. Tone.js measured 0.011.
- **Pink** · Removing the 24 ms offset reduced that measure from 0.916 to 0.007. Tone.js measured 0.011.
- **Brown** · The share of power below 35 Hz fell from 78.91% to 9.18%. Tone.js measured 14.73%. Starlight centers this layer to keep the bass consistent when channels are combined.

### Measurement method
Render Tone.Noise with natural playback speed in Chromium for 32 seconds at 44.1 kHz. Resample to 32 kHz to compare against the complete Starlight 0.7 and 0.8 WAV renders at editor defaults. Use a mono Welch spectrum with 16,384-sample Hann windows for bass share. For delayed stereo correlation, high-pass each channel at 1,750 Hz with a fourth-order Butterworth filter. Find the largest absolute cross-correlation at offsets of 50 to 1,600 samples in either direction, normalized by total mean channel energy. Run `node scripts/measure-noise.mjs` after a production build to check the live voices. Random draws change individual results slightly.

## Natural sound

These are measurements of local generator output and openly licensed field recordings. No reference audio ships in Starlight. Testing listener preferences requires a separate listening panel.

| Measure | 0.7 | 0.8 | Field comparison |
| --- | ---: | ---: | ---: |
| Steady rain, 1–4 kHz energy share | 34.39% | 41.29% | 44.25% |
| Steady rain, 4–16 kHz energy share | 1.36% | 3.14% | 3.21% |
| Steady rain, loud events above median (P99 minus P50) | 2.62 dB | 1.71 dB | 1.89 dB |
| Steady rain, central level spread (P95 minus P5) | 4.78 dB | 2.26 dB | 4.53 dB |
| Stream, 4–16 kHz energy share | 18.89% | 6.70% | 2.46% river, 33.85% trickle |
| Stream, 18 ms delayed correlation | +0.2376 | +0.0015 | −0.0059 river, +0.0031 trickle |

Steady rain gained upper detail and reduced short surges. Its level varied less than the field rain. Stream lost a fixed delayed copy that could colour playback when both channels were summed. The large difference between the two real waterways suggests testing both the darker sense of distance and the brightness of a close trickle.

**Method.** Compare seconds 1–9 in mono at 32 kHz. Use the Steady live worklet at 48 kHz with fixed initial randomness and Stream WAV with editor defaults before the mixer. Compute spectral shares from a Welch power spectrum with 4,096-sample Hann segments. Measure nonoverlapping 20 ms RMS frames in decibels. For delayed correlation, band-limit the mono signal to 1.7–9 kHz using a second-order Butterworth prototype and correlate it with a copy 576 samples later. These short windows do not measure overnight repetition or end-device speaker response.

**Sources.** [Rain by ジダネ](https://commons.wikimedia.org/wiki/File:Rain.ogg) and [Shallow small river with stony riverbed by stephan](https://commons.wikimedia.org/wiki/File:Shallow_small_river_with_stony_riverbed.ogg) are public domain. [Swale by Ksd5](https://commons.wikimedia.org/wiki/File:Swale.ogg) is CC0.

## Nature Sounds TV audio comparison

The channel publishes a [separate catalogue of playable WAVs](https://www.naturesounds.tv/). The comparison uses opening excerpts of four catalogue recordings. Their relationship to the YouTube mixes is unknown. The measurements below use only the publisher’s website audio and local Starlight renders.

| Sound | 0.7 | 0.8 | Nature Sounds TV |
| --- | ---: | ---: | ---: |
| Steady rain | 3.37 dB | 0.98 dB | [Rain sound for sleep and relaxation](https://naturesounds.tv/wp-content/uploads/Rain-sound-for-sleep-and-relaxation.wav) 1.07 dB |
| Stream | 3.84 dB | 2.95 dB | [Small stream falling on the rocks](https://naturesounds.tv/wp-content/uploads/Small-stream-falling-on-the-rocks.wav) 1.61 dB |
| Ocean | 8.95 dB | 6.76 dB | [Waves crashing against the shore](https://naturesounds.tv/wp-content/uploads/Ocean-waves-crashing-against-the-shore.wav) 18.84 dB · [Howling wind and ocean waves](https://naturesounds.tv/wp-content/uploads/Howling-wind-and-ocean-waves-crashing.wav) 6.49 dB |

**How to read this table.** Each number is the central 90% spread of half-second RMS levels (P95 minus P5). A smaller number means less variation over half-second intervals. These longer windows capture swells and lulls. The earlier 20 ms measurements capture brief events. The publisher excerpts use complete frames of 44.1 kHz stereo PCM, folded down and resampled to mono 32 kHz. Compare the same passage lengths on each side, seconds 1–9 for rain and stream and 1–21 for ocean. These short excerpts do not establish how an entire track behaves.

- **Rain** stays nearly as even as the publisher sample over half-second intervals. The 1–4 kHz share rose from 34.39% to 41.29%, below the publisher’s 60.95%.
- **Stream** has a softer top end. Its 4–16 kHz share fell from 18.89% to 6.70%. The publisher’s close splashing water reaches 35.20%. Try a brighter Stream preset when individual splashes should stand out.
- **Ocean** has a level spread close to the windy coast sample. The separate shore recording has much larger peaks and lulls. Starlight still concentrates 81.99% of energy below 250 Hz, down from 90.62%, compared with 11.05% for the shore and 27.46% for the windy coast. A phone speaker may lose much of that low end.

### Suggested listening check

1. At a comfortable low volume, match perceived loudness separately for each pair. Alternate the two Starlight builds and the catalogue example on headphones, then on a phone speaker. Keep the order hidden if another listener is available.
2. Compare Steady against the publisher’s rain. Notice whether individual drops interrupt the steady wash. For Stream, compare the sound of nearby splashes with the quieter body of the water.
3. Play Ocean alone beside the shore example, then compare Ocean with a little Wind against the windy coast. Listen for the start of a breaker, its hiss and its retreat. On the phone, check that those stages remain distinct even when the low rumble drops away. Record any distracting surges and the device used.

## Public sound generators and YouTube

The product comparison uses published controls and creator descriptions. YouTube playback was unavailable. The linked publisher pages identify the corresponding YouTube uploads and durations. The audio measurements above used the separate website catalogue, public-domain or CC0 recordings and local generator output.

| Reference | Relevant feature | What to check in Starlight |
| --- | --- | --- |
| [myNoise Rain Noise](https://mynoise.net/NoiseMachines/rainNoiseGenerator.php) and [Unreal Ocean](https://mynoise.net/NoiseMachines/oceanNoiseGenerator.php) | Frequency controls, selectable stereo width, near and distant shore presets | Compare bass and high detail on mono speakers and headphones. |
| [A Soft Murmur](https://asoftmurmur.com/) | Meander changes individual sound levels at random. | Check that the texture evolves while a listener’s layer gains stay fixed. |
| [Noises.Online](https://noises.online/) | Moving sound further away softens detail and narrows its width. | Check that a quiet stream gains depth without losing its water texture. |
| Nature Sounds TV, [rain over a stream](https://www.youtube.com/watch?v=fr9JtTG3m_8) · [creator details](https://www.naturesounds.tv/rain-and-stream-sounds/) | Rain and stream in a forest for 8 h 00 min 34 s | Combine the two layers and listen for detail masking or synchronized loops. |
| Nature Sounds TV, [waves on a windy shore](https://www.youtube.com/watch?v=lL_mxUHoLuQ) · [creator details](https://www.naturesounds.tv/nature-sound-of-waves-crashing/) | A windy Norwegian coast for 4 hours | Listen for recurring wave peaks over several minutes of Ocean and Wind. |
