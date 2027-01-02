// starlight — procedural sound generators. Each builds a loop-conditioned
// 32s WAV from the shared DSP helpers; regenerateSound() re-renders a sound
// with new tuning params (used by the editor's WAV-backed sounds).

import {
  SR, N, encodeCalibrated, gen, genStereo, lp1, hp1, bp2, smoothRandomLfo, rand,
  whiteNoise, brownNoise, pinkNoise, random, seedRandom, hashSeed, LOOP_OVERLAP_S,
} from './dsp';

import { RainLayer, rainLayerDefaults } from './rainLayer';
import { renderFire } from './fire';
import { ambient, type AmbientId } from './ambient';
import { NoiseVoice, controls, defaults, type Colour } from './noise';

// Fallback weather follows the same 128-frame clock as live playback.
// Keep the absolute level and stereo image instead of peak-normalising
// every time the user touches a control.
function genAmbient(id: AmbientId, params: Record<string, number> = {}) {
  const { Voice, keys, defaults } = ambient[id];
  const [a, b, c, d = 0] = keys.map((key, i) => params[key] ?? defaults[i]);
  const voice = new Voice(SR, random);
  const left = new Float32Array(N), right = new Float32Array(N);
  for (let i = 0; i < N; i += 128) {
    voice.render(left.subarray(i, i + 128), right.subarray(i, i + 128), a, b, c, d);
  }
  return encodeCalibrated(left, right);
}

// Two players overlap while the loop hands over. Fit a whole number of
// tick-tocks between handovers so both keep the same beat.
function genClock(params: Record<string, number> = {}) {
  const loop = N / SR - LOOP_OVERLAP_S;
  const pair = 4 * 4 ** -(params.pace ?? .5);
  const fitted = loop / Math.round(loop / pair);
  return genAmbient('clock', { ...params, pace: 1 - Math.log2(fitted) / 2 });
}

function genNoise(colour: Colour, params: Record<string, number> = {}) {
  const [a, b, c] = controls[colour].map((key, i) => params[key] ?? defaults[colour][i]);
  const left = new Float32Array(N);
  const right = colour === 'brown' ? left : new Float32Array(N);
  new NoiseVoice(colour, SR, random).render(left, right, a, b, c);
  return encodeCalibrated(left, left === right ? undefined : right);
}

function genRain(params: Record<string, number> = {}): string {
  const voice = new RainLayer(SR, random);
  const settings = { ...rainLayerDefaults, ...params };
  const left = new Float32Array(N), right = new Float32Array(N);
  for (let i = 0; i < N; i += 128) {
    voice.render(left.subarray(i, i + 128), right.subarray(i, i + 128), settings);
  }
  return encodeCalibrated(left, right);
}

function genFire(params: Record<string, number> = {}): string {
  const left = new Float32Array(N), right = new Float32Array(N);
  renderFire(SR, random, left, right, params);
  return encodeCalibrated(left, right);
}

function genBirdsong(params?: Record<string, number>): string {
  // Birdsong: varied bird calls without ambience bed. Honors the editor's
  // birdsong params so the fallback's variants (Distant / Garden / Dawn Chorus)
  // differ like the live worklet's. gen() peak-normalizes, so the per-element
  // *relative* volumes, call/trill/peep densities and pitches carry the variant
  // character; the global `gain` is renormalized away and so is unused here.
  const {
    callRate = 2.0, callPitch = 0.5, callVol = 1.0, callVariety = 0.5,
    trillRate = 0.30, trillPitch = 0.5, trillVol = 1.0, trillSpeed = 0.5,
    peepRate = 0.50, peepVol = 0.5,
  } = params ?? {};
  // Densities are normalized so the defaults reproduce the original loop; a chip
  // that raises callRate/trillRate/peepRate packs the events tighter.
  const callDensity = Math.max(0.3, callRate / 2);
  const trillDensity = 0.3 + trillRate * 2.33;
  const peepDensity = 0.3 + peepRate * 1.4;
  // callPitch sets the band centre; callVariety widens both the band and the
  // per-chirp glide so a varied chorus spreads across more notes.
  const callLo = 1500 + callPitch * 1800;
  const callSpan = 600 + callVariety * 2400;

  // ── 1. Bird calls: short melodic chirps at varied pitches ──
  const calls = new Float32Array(N);
  let callPos = Math.floor(SR * rand(0.3, 1.2));
  while (callPos < N) {
    // Each bird call is a series of 2–6 chirps
    const numChirps = Math.floor(rand(2, 7));
    const baseFreq = rand(callLo, callLo + callSpan);
    const chirpGap = rand(0.06, 0.14);
    const callAmp = rand(0.08, 0.25) * callVol;

    let chirpPos = callPos;
    for (let c = 0; c < numChirps && chirpPos < N; c++) {
      const chirpLen = Math.floor(SR * rand(0.03, 0.09));
      const freq = baseFreq * rand(1 - callVariety * 0.25, 1 + callVariety * 0.3);
      const freqEnd = freq * rand(0.7 - callVariety * 0.2, 1.3 + callVariety * 0.2); // pitch glide
      let ph = 0;
      for (let i = 0; i < chirpLen && chirpPos + i < N; i++) {
        const p = i / chirpLen;
        // Bell-shaped envelope: smooth attack and decay
        const env = Math.sin(Math.PI * p) * callAmp;
        const f = freq + (freqEnd - freq) * p;
        ph += (2 * Math.PI * f) / SR;
        calls[chirpPos + i] += Math.sin(ph) * env;
      }
      chirpPos += Math.floor(SR * (chirpLen / SR + chirpGap));
    }

    // Gap between bird calls, tighter as call density climbs.
    callPos = chirpPos + Math.floor(SR * rand(0.8, 4.0) / callDensity);
  }
  hp1(calls, 1200);
  lp1(calls, 8000);

  // ── 2. Trills: rapid warbling sequences ──
  const trills = new Float32Array(N);
  let trillPos = Math.floor(SR * rand(1.5, 4.0));
  const trillLo = 2000 + trillPitch * 2000;
  const warbleRate = 12 + trillSpeed * 30;
  while (trillPos < N) {
    const trillLen = Math.floor(SR * rand(0.3, 0.8));
    const trillFreq = rand(trillLo, trillLo + 1600);
    const trillAmp = rand(0.06, 0.16) * trillVol;
    let ph = 0;
    for (let i = 0; i < trillLen && trillPos + i < N; i++) {
      const p = i / trillLen;
      // Fade in/out envelope
      const env = Math.sin(Math.PI * p) * trillAmp;
      // Frequency modulation for warble effect
      const fMod = trillFreq + Math.sin(2 * Math.PI * warbleRate * (i / SR)) * trillFreq * 0.15;
      ph += (2 * Math.PI * fMod) / SR;
      trills[trillPos + i] += Math.sin(ph) * env;
    }
    trillPos += trillLen + Math.floor(SR * rand(2.5, 8.0) / trillDensity);
  }
  hp1(trills, 1800);
  lp1(trills, 9000);

  // ── 3. Distant soft peeps: very quiet background birds ──
  const peeps = new Float32Array(N);
  let peepPos = Math.floor(SR * rand(0.5, 2.0));
  const peepAmpScale = peepVol * 2;
  while (peepPos < N) {
    const peepLen = Math.floor(SR * rand(0.015, 0.04));
    const peepFreq = rand(3000, 6000);
    const peepAmp = rand(0.02, 0.06) * peepAmpScale;
    let ph = 0;
    for (let i = 0; i < peepLen && peepPos + i < N; i++) {
      const p = i / peepLen;
      const env = Math.sin(Math.PI * p) * peepAmp;
      ph += (2 * Math.PI * peepFreq) / SR;
      peeps[peepPos + i] += Math.sin(ph) * env;
    }
    peepPos += Math.floor(SR * rand(0.3, 1.8) / peepDensity);
  }
  lp1(peeps, 7000);

  // ── Mix ──
  const mix = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    mix[i] = calls[i] * 0.55 + trills[i] * 0.30 + peeps[i] * 0.15;
  }
  return gen(mix, 0.93);  // +1.5x headroom (default volume lowered to match)
}

// ── Sound regeneration ────────────────────────────────────────────────────

const generatorMap: Record<string, (params?: Record<string, number>) => string> = {
  rain: genRain,
  stream: params => genAmbient('stream', params),
  ocean: params => genAmbient('ocean', params),
  wind: params => genAmbient('wind', params),
  thunder: params => genAmbient('thunder', params),
  forest: params => genAmbient('forest', params),
  fire: genFire,
  'white-noise': params => genNoise('white', params),
  'pink-noise': params => genNoise('pink', params),
  'brown-noise': params => genNoise('brown', params),
  train: params => genAmbient('train', params),
  fan: params => genAmbient('fan', params),
  night: genSpace,
  underwater: params => genAmbient('underwater', params),
  shower: params => genAmbient('shower', params),
  waterfall: params => genAmbient('waterfall', params),
  traffic: params => genAmbient('traffic', params),
  leaves: params => genAmbient('leaves', params),
  dryer: params => genAmbient('dryer', params),
  vinyl: params => genAmbient('vinyl', params),
  drive: params => genAmbient('drive', params),
  typing: params => genAmbient('typing', params),
  boat: params => genAmbient('boat', params),
  pencil: params => genAmbient('pencil', params),
  airplane: params => genAmbient('airplane', params),
  birdsong: genBirdsong,
  heartbeat: genHeartbeat,
  purr: genPurr,
  chimes: params => genAmbient('chimes', params),
  clock: genClock,
};

/** Regenerate a sound's WAV blob URL with the given tuning parameters. The PRNG
 *  is seeded from the sound id + params, so the same inputs always render the
 *  exact same loop (deterministic across reloads and in tests). */
export function regenerateSound(soundId: string, params: Record<string, number>): string | null {
  const generator = generatorMap[soundId];
  if (!generator) return null;
  seedRandom(hashSeed(`${soundId}:${JSON.stringify(params)}`));
  return generator(params);
}

function genSpace(params?: Record<string, number>): string {
  // Night Insects: discrete tonal cricket/cicada bands that drift in and out.
  // High Q (15-28) keeps each band narrow and tonal — no broadband noise floor.
  const { void: voidParam = 0, cosmic = 0.4, pulse = 0.3 } = params ?? {};

  // Three insect-frequency bands: each independently gated so they feel like
  // distinct species rather than a single wash.
  const bandDefs = [
    { fc: 2600 + cosmic * 800,  q: 22 + cosmic * 8 },   // low cricket tone
    { fc: 4000 + cosmic * 1200, q: 18 + cosmic * 10 },  // mid chirp band
    { fc: 5800 + cosmic * 800,  q: 15 + cosmic * 8 },   // upper shimmer
  ];

  const depth = 0.12 + pulse * 0.20;
  // Each band gets its own slow gate so they fade independently
  const gate0 = smoothRandomLfo(0.0, 1.0, 1.6, 4.0);
  const gate1 = smoothRandomLfo(0.0, 1.0, 2.2, 5.5);
  const gate2 = smoothRandomLfo(0.0, 1.0, 1.8, 4.8);
  const gates = [gate0, gate1, gate2];

  const pulseLfo = smoothRandomLfo(1 - depth, 1.0, 1.2, 3.0);

  // Each insect band sits at its own place across the field, so the night
  // surrounds you rather than chirping from one point.
  const pans = [-0.55, 0.5, 0.1];
  const left = new Float32Array(N);
  const right = new Float32Array(N);
  for (let b = 0; b < bandDefs.length; b++) {
    const { fc, q } = bandDefs[b];
    const buf = whiteNoise();
    bp2(buf, fc, q);
    const g = gates[b];
    const gain = 0.10 * (0.5 + cosmic);
    const pl = Math.cos((pans[b] + 1) * Math.PI / 4);
    const pr = Math.sin((pans[b] + 1) * Math.PI / 4);
    for (let i = 0; i < N; i++) {
      const s = buf[i] * gain * g[i] * pulseLfo[i];
      left[i] += s * pl; right[i] += s * pr;
    }
  }

  if (voidParam > 0) {
    const voidBuf = brownNoise();
    lp1(voidBuf, 60 + voidParam * 40);
    lp1(voidBuf, 60 + voidParam * 40);
    for (let i = 0; i < N; i++) { left[i] += voidBuf[i] * voidParam * 0.6; right[i] += voidBuf[i] * voidParam * 0.6; }
  }
  return genStereo(left, right, 0.55);
}

function genHeartbeat(params?: Record<string, number>): string {
  // Heartbeat: the two heart sounds with real cardiac timing — S1 ("lub") at
  // the start of systole, a softer, slightly higher S2 ("dub") about a third
  // of the cycle later, then the long diastolic rest. Each sound is a soft
  // pressure thump whose pitch *falls* as it decays (a valve closing into
  // tissue, not a note), and no two beats land identically. `flow` gates a
  // circulatory rush to the cycle — raise it with the muffle and the beat
  // becomes the womb heard from inside.
  const { rate = 0.5, chest = 0.6, muffle = 0.5, flow = 0.15 } = params ?? {};
  const bpm = 50 + rate * 30;
  const interval = (SR * 60) / bpm;

  const buf = new Float32Array(N);
  const flowEnv = new Float32Array(N);

  // Tissue murmur one-pole state: the previous cut mixed RAW broadband white
  // noise into every thump, which put a wideband vertical transient — a
  // keyboard-key "tick" — on top of each low beat. A real heart sound is
  // low-frequency; the murmur is now heavily lowpassed (~180 Hz) and much
  // quieter, so it's felt as body, not heard as a click.
  const aTissue = Math.exp((-2 * Math.PI * 180) / SR);
  const thump = (at: number, f0: number, durS: number, amp: number): void => {
    const len = Math.floor(SR * durS);
    let ph = random() * 2 * Math.PI;
    let lpT = 0;
    for (let i = 0; i < len && at + i < N; i++) {
      const p = i / len;
      // ~24 ms rise (softer onset), then an exponential release.
      const env = p < 0.22 ? 0.5 - 0.5 * Math.cos(Math.PI * (p / 0.22)) : Math.exp(-3.0 * (p - 0.22));
      const f = f0 * (1.3 - 0.4 * Math.min(1, p * 1.2)); // pitch falls as it decays
      ph += (2 * Math.PI * f) / SR;
      lpT = aTissue * lpT + (1 - aTissue) * (random() * 2 - 1);
      const tissue = lpT * 1.7; // gain back the energy the lowpass removed
      buf[at + i] += (Math.sin(ph) + tissue * 0.35) * env * amp;
    }
  };

  // Raised-cosine surge into the flow envelope.
  const surge = (at: number, durS: number, amp: number): void => {
    const len = Math.floor(SR * durS);
    for (let i = 0; i < len && at + i < N; i++) {
      flowEnv[at + i] += amp * 0.5 * (1 - Math.cos((2 * Math.PI * i) / len));
    }
  };

  const s1F = 36 + chest * 16;
  // [0.0.41] Respiratory sinus arrhythmia: a resting heart doesn't jitter
  // white — it swings smoothly with breathing (faster on the inhale, slower
  // on the exhale), a few percent either way over each ~4 s breath, and it's
  // strongest in exactly the relaxed state this sound is for. The old render
  // drew every interval i.i.d. (±2.25 %), so successive beats were
  // uncorrelated. Now a slow loop-closed wander (±4 %, breathing-paced holds)
  // carries the rate, with only a small white tremor (±1 %) on top. Mean
  // rate, S1/S2 voicing and timing are untouched.
  const rsa = smoothRandomLfo(0.96, 1.04, 1.8, 3.2);
  let beatAt = SR * 0.3;
  while (beatAt < N) {
    const s1 = Math.floor(beatAt);
    const s2 = Math.floor(beatAt + interval * 0.33 * rand(0.94, 1.06));
    const weight = 0.9 + random() * 0.2;
    thump(s1, s1F, 0.11, 0.30 * weight);
    thump(s2, s1F * 1.35, 0.075, 0.17 * weight);
    // Systolic ejection: the rush swells right after S1; a smaller return
    // follows S2.
    surge(s1 + Math.floor(SR * 0.02), (interval / SR) * 0.34, weight);
    surge(s2 + Math.floor(SR * 0.03), (interval / SR) * 0.22, 0.55 * weight);
    beatAt += interval * rsa[Math.min(N - 1, s1)] * (1 + (random() - 0.5) * 0.02);
  }

  // The circulatory bed the beats sit in — silent-ish at low flow, the whole
  // point of the womb setting at high flow.
  const rush = brownNoise();
  hp1(rush, 40);
  lp1(rush, 330);
  const flowW = 0.04 + flow * 0.55;
  for (let i = 0; i < N; i++) buf[i] += rush[i] * (0.10 + flowEnv[i]) * flowW;

  // Chest floor, then the muffle: two poles — heard through a body, not
  // under a blanket.
  const bed = brownNoise();
  lp1(bed, 65);
  for (let i = 0; i < N; i++) buf[i] += bed[i] * 0.05;
  const cut = 900 - muffle * 620;
  lp1(buf, cut);
  lp1(buf, cut * 1.9);
  return gen(buf, 0.6);
}

function genPurr(params?: Record<string, number>): string {
  // Cat Purr: a ~25 Hz glottal pulse train that breathes. A real purr runs
  // through the whole respiratory cycle — a louder, slightly lower exhale, a
  // brief turnaround, then a softer, slightly higher inhale — and, crucially,
  // no two breaths are alike: the length, pitch, weight and exhale share all
  // wander a little, and the pitch settles as each exhale runs out. Breath
  // lengths are drawn per cycle and scaled to close the loop exactly.
  const { rate = 0.45, rumble = 0.6, softness = 0.55 } = params ?? {};

  // ~3.4 s per breath at the default (≈18 breaths/min — a settled, sleepy
  // cat). The first cut ran ~2.1 s (≈28/min), which reads as panting, and a
  // listener entrains to the breath rate — too fast is actively un-calming.
  const idealPeriod = 4.4 - 2.2 * rate;                    // seconds per breath
  const cycles = Math.max(1, Math.round(N / SR / idealPeriod));

  // Uneven breath lengths that sum exactly to the loop.
  const weights: number[] = [];
  let weightSum = 0;
  for (let c = 0; c < cycles; c++) { const w = 1 + (random() - 0.5) * 0.17; weights.push(w); weightSum += w; }
  const bounds: number[] = [0];
  let acc = 0;
  for (let c = 0; c < cycles; c++) { acc += (weights[c] / weightSum) * N; bounds.push(Math.min(N, Math.round(acc))); }
  bounds[cycles] = N;

  // Per-breath character. [0.0.42] The body resonance drifts per breath too:
  // a real cat against you shifts a little with every breath, and the
  // chest/throat coupling — the resonant colour the pulses ring — moves with
  // it. The old render held one fixed body frequency for the whole 32 s.
  const f0Base = 21.5 + rumble * 4.5;
  const breathF0: number[] = [], breathLvl: number[] = [], exShare: number[] = [];
  const breathBody: number[] = [], breathThroat: number[] = [];
  for (let c = 0; c < cycles; c++) {
    breathF0.push(f0Base + (random() - 0.5) * 1.7);
    breathLvl.push(0.9 + random() * 0.16);
    exShare.push(0.52 + (random() - 0.5) * 0.07);
    breathBody.push(1 + (random() - 0.5) * 0.08);   // ±4 % resonance drift
    breathThroat.push(0.32 + random() * 0.12);      // throat partial weight
  }

  const GAP = 0.065, INHALE_END = 0.94;
  const ramp = (t: number, len: number, edge: number): number => {
    const w = Math.min(1, Math.min(t / edge, (len - t) / edge));
    return w <= 0 ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, w));
  };

  // Per-sample envelope, pulse rate and breath-noise weight for the whole
  // loop, from the per-breath parameters.
  const envAmp = new Float32Array(N);
  const envF0 = new Float32Array(N);
  const envAir = new Float32Array(N);
  for (let c = 0; c < cycles; c++) {
    const b0 = bounds[c], len = bounds[c + 1] - b0;
    const ex = exShare[c], f0 = breathF0[c], lvl = breathLvl[c];
    for (let i = 0; i < len; i++) {
      const u = i / len;
      let amp = 0, f = f0, air = 1;
      if (u < ex) {
        amp = lvl * ramp(u, ex, 0.10);
        f = f0 * (1.035 - 0.055 * (u / ex));   // settles as the exhale empties
      } else if (u >= ex + GAP && u < INHALE_END) {
        amp = 0.62 * lvl * ramp(u - ex - GAP, INHALE_END - ex - GAP, 0.11);
        f = f0 + 3.5;
        air = 1.5;                              // breath reads on the intake
      }
      envAmp[b0 + i] = amp;
      envF0[b0 + i] = f;
      envAir[b0 + i] = amp * air;
    }
  }

  // A slow, unsynchronised sway under everything — the cat shifting its
  // weight, not a machine holding a level.
  const sway = smoothRandomLfo(0.93, 1.07, 0.9, 2.8);

  const buf = new Float32Array(N);
  // Body resonances the pulses ring: chest (~85–145 Hz) plus a softer throat
  // partial. Each glottal pulse drops one short damped grain into the buffer.
  const bodyF = 82 + rumble * 62;
  const throatF = bodyF * 2.3;
  const grainLen = Math.floor(SR * 0.032);
  const attack = Math.floor(SR * 0.0025);      // eased onset — no broadband click
  let t = 0;
  let cyc = 0; // current breath, for the per-breath body drift
  while (t < N) {
    while (cyc < cycles - 1 && t >= bounds[cyc + 1]) cyc++;
    const amp = envAmp[t];
    if (amp <= 0.001) { t += Math.floor(SR * 0.004); continue; }
    const jitter = 1 + (random() - 0.5) * 0.09;
    const level = amp * (0.82 + random() * 0.36) * sway[t];
    const bF = bodyF * breathBody[cyc];
    const thF = throatF * breathBody[cyc];
    const thW = breathThroat[cyc];
    for (let i = 0; i < grainLen && t + i < N; i++) {
      const ts = i / SR;
      const body = Math.sin(2 * Math.PI * bF * ts) * Math.exp(-ts / 0.009);
      const throat = Math.sin(2 * Math.PI * thF * ts) * Math.exp(-ts / 0.0042) * thW;
      const on = i < attack ? 0.5 - 0.5 * Math.cos(Math.PI * (i / attack)) : 1;
      buf[t + i] += (body + throat) * level * on * 0.5;
    }
    t += Math.max(8, Math.floor((SR / envF0[t]) * jitter));
  }

  // Breath noise: a faint band of air that follows the envelope (a touch more
  // on the inhale), so the purr sits inside breathing rather than a dry buzz.
  const breath = pinkNoise();
  hp1(breath, 280);
  lp1(breath, 1100);
  for (let i = 0; i < N; i++) buf[i] += breath[i] * envAir[i] * sway[i] * 0.055;

  // Chest warmth under it all, then the muffle: softness closes the top like
  // a cat settled against you rather than mic'd up close.
  const bed = brownNoise();
  lp1(bed, 55);
  for (let i = 0; i < N; i++) buf[i] += bed[i] * 0.05;
  // Two passes (12 dB/oct): one pole leaves enough pulse edge to rasp.
  const muffle = 980 - softness * 620;
  lp1(buf, muffle);
  lp1(buf, muffle * 1.8);
  return gen(buf, 0.62);
}

