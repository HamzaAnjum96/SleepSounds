# Starlight 0.11.0 rain listening notes

## What changed

In 0.10.1, Steady and On a Roof sounded like a continuous wash. At a Window had isolated knocks. In two field recordings the brief, bright splash often starts just before a lower tap. Many small splashes overlap between the more distinct drops.

The new rain generator separates the distant spray from two independent streams of drops. Each arrival varies in size, direction and timing. A close drop can have a second, lighter impact nearby. The initial splash and the slower surface response share a position. The roof has a low thump, glass has a shorter bright tap, and tin has two longer sheet resonances. Earlier trials let individual resonances ring too long, especially on Tin Roof. We reduced the ringing after listening at matched volume.

The web and Android apps use the same generator. The live processor continues synthesizing as long as it plays. The fallback still crossfades a 32-second local render. Both paths use the same eight controls. Saved mixes retain their levels and parameter values.

We listened to Rainfall, Night Train, Window Seat, Fan & Rain and Distant Storm through the full mixer. The fan masked most of the window taps. We tried three balances and chose 12% fan and 75% rain for the built-in Fan & Rain scene, keeping its master volume at 80%. The other four scenes retain their original mix settings.

## Listening guide

Start at low volume. In the comparison reel, A is 0.10.1 and B is 0.11.0. Each example lasts seven seconds, with 400 ms between A and B. The separate interactive player covers all seven presets. Both use the generator before mixer processing, with a fixed gain for each excerpt to reach −26 LUFS. After MP3 encoding the largest difference within a pair was 0.01 LU.

| Start | Preset | What to listen for |
| --- | --- | --- |
| 0:00 | Steady | Scattered splashes across a soft background |
| 0:16 | On a Roof | Low, close patter in the Rainfall scene |
| 0:32 | At a Window | Small bright taps in the gaps between heavier hits |
| 0:48 | Downpour | Overlapping impacts that stay distinct as the rain thickens |

## Short-term variation

| Excerpt | Bright peaks per second | Spread in 20 ms levels |
| --- | ---: | ---: |
| Steady, 0.10.1 → 0.11.0 | 0.0 → 7.0 | 2.3 → 3.2 dB |
| On a Roof | 0.0 → 4.7 | 2.6 → 3.3 dB |
| At a Window | 1.2 → 5.7 | 3.2 → 3.6 dB |
| Downpour | 0.0 → 7.3 | 2.4 → 3.7 dB |
| [Rain by ジダネ](https://commons.wikimedia.org/wiki/File:Rain.ogg) | 4.9 | 4.3 dB |
| [Rain sound for sleep and relaxation by Nature Sounds TV](https://naturesounds.tv/wp-content/uploads/Rain-sound-for-sleep-and-relaxation.wav) | 7.1 | 3.7 dB |

These counts measure brief changes in energy. Several drops can contribute to one peak. The recordings served only as listening and measurement references. All app and comparison audio is synthesized locally.

For each excerpt, take seconds 1 through 10, resample to 32 kHz and average the channels. Use fourth-order Butterworth bandpass filters. Count local maxima in 2 ms frames at 4–15 kHz at least 5 dB over the median frame power, with a minimum separation of 12 ms. For spread, take the difference between the 95th and 5th percentiles of 20 ms RMS levels at 50 Hz–15 kHz. The automated regression test uses a cheaper first difference to emphasize rapid changes and has its own thresholds.

## Playback checks

Each preset kept its original average level within 0.6 dB in the 16-second, 48 kHz stereo renders. Steady went from −38.46 to −38.71 dBFS RMS. The tallest sample among the seven new renders was −15.3 dBFS. This leaves room for the brief splashes before scene gain and master processing.

Run `npm run build` and `node scripts/measure-noise.mjs --rain` for a fresh 96-second render of the production worklet. In Chromium at 44.1 kHz, Steady measured −38.61 dBFS RMS with a peak of −18.14 dBFS. Correlation at 5, 30.6 and 32 seconds stayed below 0.002 in absolute value. New renders vary. These checks cover specific repeat intervals and leave long listening sessions on phone speakers and headphones for device testing.
