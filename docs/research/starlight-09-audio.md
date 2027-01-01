# Starlight 0.9 listening report

## Listening guide

Use a comfortable volume and keep it fixed for each pair. The A/B player
switches between two 12-second clips at the same elapsed time. Its first five
pairs compare the original 0.8 loops with captures of the 0.9 live generators.
The final three pairs capture the whole mixer in both versions, including
layer shaping, EQ, compression and limiting.

The two short reels give each version six seconds. A 400 ms gap separates
0.8 from 0.9 and a one-second gap separates pairs. Each excerpt has a fixed
gain targeting −26 LUFS and a short edge fade. The clips contain only
Starlight synthesis. External examples are listening references.

| Reel | Start | Pair | Listen for |
| --- | --- | --- | --- |
| Generators | 00:00 | Ocean | The wave breaking, the wash of foam and the retreat |
| | 00:13 | Stream | Bursts of air on opposite sides of a steady current |
| | 00:27 | Wind | Gusts gathering at different speeds |
| | 00:40 | Shower | The spray hitting surfaces and the room’s short reflections |
| | 00:54 | Underwater | A submerged current and groups of bubbles |
| Scenes | 00:00 | Fireside | The hearth above the breeze |
| | 00:13 | Night Train | Rain against the window alongside the rails |
| | 00:27 | Snowfall | A slow stream with fire and pines in the background |

The encoded generator reel measured −26.07 LUFS, with a −12.5 dBTP peak.
The scene reel measured −26.08 LUFS and −9.7 dBTP. Loudness matching lets
listeners compare texture. To judge the default level of each scene, use
the app directly.

## Ocean and a recorded coast

The [0.8 listening check](starlight-08-audio.md) flagged how much of Ocean
sat in the low end. The new synthesis gives each breaker its own rise, foam
and returning water. More of the wash now sits in the midrange.

| Source | Below 250 Hz | 250 Hz to 4 kHz | 4 to 16 kHz | Level spread |
| --- | ---: | ---: | ---: | ---: |
| Ocean 0.8 | 81.99% | 17.60% | 0.40% | 6.76 dB |
| Ocean 0.9 | 34.48% | 62.40% | 3.11% | 7.43 dB |
| [Nature Sounds TV · windy coast](https://naturesounds.tv/wp-content/uploads/Howling-wind-and-ocean-waves-crashing.wav) | 27.44% | 69.11% | 3.45% | 6.49 dB |
| [Nature Sounds TV · exposed shore](https://naturesounds.tv/wp-content/uploads/Ocean-waves-crashing-against-the-shore.wav) | 11.04% | 79.85% | 9.11% | 18.84 dB |

Use seconds 1–21 of each source in mono at 32 kHz. The app sources here are
seeded default WAV renders. Estimate power with Welch’s method using 4,096
samples per segment. The spread is P95 minus P5 of half-second RMS levels.
The two recordings illustrate how much coasts can differ. The windy coast
has a steadier bed, closer to the intended sleep setting. These are the
publisher’s public samples. Direct playback of the [YouTube video](https://www.youtube.com/watch?v=lL_mxUHoLuQ)
was unavailable during the comparison.

## Other changes

- **Shower** uses separate spray impacts and short damped reflections. The
  share of energy above 10 kHz moved from 24.5% to 5.8%. Folding stereo
  to mono lost 0.7 dB, previously 2.5 dB.
- **Underwater** uses filtered currents and small, intermittent bubbles.
  The share of energy below 35 Hz moved from 30.8% to 0.8%. For Shower
  and Underwater the power checks use the whole seeded 32-second WAV,
  folded to mono at 32 kHz with 16,384-sample Welch segments.
- **Fire** uses one render path for live playback and fallback, with less
  rumble and a soft peak limit. The same seed at 32 kHz produced identical
  raw samples after the initial live fade. In a 48 kHz check Hearth measured
  −28.5 LUFS and Campfire −28.7 LUFS. The difference is mainly in the
  density and prominence of crackles.
- **Playback** now uses live synthesis for 12 of the 17 visible sounds on
  compatible browsers. The fallback still crossfades 32-second WAVs.
  Personal mixes keep their saved settings. Timbre and level can change
  when the underlying synthesis changes.

## Scene balance

The table estimates each layer’s contribution in LUFS before the mixer’s
EQ, automatic layer shaping and limiter. Measure the dry source for 32
seconds at 32 kHz and add 20 log₁₀ of the product of the layer and master
faders. The estimates use repeatable seeded sources where available.
Continuous playback varies, particularly with wind and sparse events.

| Scene | Layer | 0.8 | 0.9 |
| --- | --- | ---: | ---: |
| Fireside | Fire | −48.3 | −34.6 |
| | Wind | −34.5 | −43.3 |
| Night Train | Train | −26.2 | −29.9 |
| | Rain | −55.9 | −39.2 |
| Snowfall | Stream | −26.0 | −32.3 |
| | Fire | −54.7 | −39.6 |
| | Forest | −41.3 | −39.7 |

Rainfall, Hidden Falls, Windy Forest, Distant Storm, Window Seat and
Fan & Rain also have adjusted characters or levels.

## Continuous playback

Run `npm run build` followed by `node scripts/measure-noise.mjs --ambient`
and `node scripts/measure-noise.mjs --fire`. Each row below is a 96-second
capture of the production processor in Chromium 148 at 44.1 kHz, before the
mixer. Every second of both channels carried signal and no samples clipped.
The last three columns are mono Pearson correlations at fixed lags. The old
32-second WAVs overlap by 1.4 seconds, so their starts are 30.6 seconds apart.

| Sound | RMS dBFS | Peak dBFS | 5 s | 30.6 s | 32 s |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ocean | −23.79 | −5.98 | −0.00227 | −0.00142 | 0.00459 |
| Stream | −20.88 | −4.24 | −0.00039 | −0.00050 | 0.00047 |
| Wind | −21.24 | −5.51 | −0.00205 | −0.00314 | 0.00077 |
| Shower | −23.49 | −8.39 | −0.00239 | −0.00093 | −0.00138 |
| Underwater | −22.67 | −8.85 | −0.00628 | −0.00138 | −0.00114 |
| Fire | −30.85 | −14.27 | −0.00384 | 0.00094 | 0.00576 |

The small correlations show no repeat at those lags in these captures.
They cannot rule out every perceptual pattern. New runs use fresh randomness.
The next listening check is on a physical phone, including a long session
with the screen locked, a Bluetooth route change and a return to the speaker.
