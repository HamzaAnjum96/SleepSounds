// starlight — procedural sound generators. Each builds a loop-conditioned
// 32s WAV from the shared DSP helpers; regenerateSound() re-renders a sound
// with new tuning params (used by the editor's WAV-backed sounds).

import {
  SR, N, encodeCalibrated, gen, genStereo, decorrelateMono, lp1, hp1, bp2, smoothRandomLfo, rand, lockFreq, chance,
  whiteNoise, brownNoise, pinkNoise, random, seedRandom, hashSeed,
} from './dsp';

import { renderFire } from './fire';
import { ambient, type AmbientId } from './ambient';
import { NoiseVoice, controls, defaults, type Colour } from './noise';

// Fallback weather follows the same 128-frame clock as live playback.
// Keep the absolute level and stereo image instead of peak-normalising
// every time the user touches a control.
function genAmbient(id: AmbientId, params: Record<string, number> = {}) {
  const { Voice, keys, defaults } = ambient[id];
  const [a, b, c] = keys.map((key, i) => params[key] ?? defaults[i]);
  const voice = new Voice(SR, random);
  const left = new Float32Array(N), right = new Float32Array(N);
  for (let i = 0; i < N; i += 128) {
    voice.render(left.subarray(i, i + 128), right.subarray(i, i + 128), a, b, c);
  }
  return encodeCalibrated(left, right);
}

function genNoise(colour: Colour, params: Record<string, number> = {}) {
  const [a, b, c] = controls[colour].map((key, i) => params[key] ?? defaults[colour][i]);
  const left = new Float32Array(N);
  const right = colour === 'brown' ? left : new Float32Array(N);
  new NoiseVoice(colour, SR, random).render(left, right, a, b, c);
  return encodeCalibrated(left, left === right ? undefined : right);
}

function genForest(params?: Record<string, number>): string {
  const { leaves = 0.7, twigs: twigsParam = 0.35, breeze = 0.5 } = params ?? {};
  const leavesMix = 0.5 + leaves * 0.5;
  const twigAmpScale = twigsParam * 2.0;
  const twigGapScale = 1.5 - twigsParam;
  // Forest canopy: leafy broadband bed + twig flicks. The canopy breathes on
  // a loop-closed random gust walk (the old fixed-frequency |sin| repeated
  // its swell every ~15–30 s), and the twigs ride the same gusts — branch
  // noise happens when the wind moves, not on a metronome.
  const buf = pinkNoise();
  hp1(buf, 120);
  lp1(buf, 1800);
  const gustHold = 2.0 + (1 - breeze) * 2.5;
  const gust = smoothRandomLfo(0.55, 1.15, gustHold, gustHold * 2.4);
  for (let i = 0; i < N; i++) buf[i] *= gust[i];

  const twigsBuf = new Float32Array(N);
  let twigPos = Math.floor(SR * 0.2);
  while (twigPos < N) {
    // Twigs mostly crack when the canopy is actually moving.
    const g = (gust[twigPos] - 0.55) / 0.6;
    if (chance(0.25 + 0.75 * Math.max(0, g))) {
      const len = Math.floor(SR * rand(0.004, 0.018));
      const gustAmp = 0.5 + 0.7 * Math.max(0, g);
      for (let i = 0; i < len && twigPos + i < N; i++) {
        const env = Math.exp(-7.5 * (i / len));
        twigsBuf[twigPos + i] += (random() * 2 - 1) * env * rand(0.04, 0.14) * twigAmpScale * gustAmp;
      }
    }
    twigPos += Math.floor(SR * rand(0.11 * twigGapScale, 0.55 * twigGapScale));
  }
  hp1(twigsBuf, 1000);
  lp1(twigsBuf, 3200); // matches the worklet's darker leaf voice

  const canopy = new Float32Array(N);
  for (let i = 0; i < N; i++) canopy[i] = buf[i] * leavesMix + twigsBuf[i] * (1 - leavesMix);
  return gen(canopy, 0.58);
}

function genFan(params?: Record<string, number>): string {
  const { speed = 0.1, hum: humParam = 0.4, airflow: airflowParam = 0.6, size = 0.2 } = params ?? {};

  // size=0: small bedroom fan (soft, warm, muffled)
  // size=1: large industrial fan (bright, buzzy, prominent tones)

  // Blade-pass frequency
  const bpfBase = 50 + speed * 70 + size * 110;
  const bpf  = lockFreq(bpfBase);
  const bpf2 = lockFreq(bpfBase * 2);
  const bpf3 = lockFreq(bpfBase * 3);

  const motorF  = lockFreq(60);
  const motorF2 = lockFreq(120);

  // Dual airflow model (per research): warm body layer + surface turbulence layer,
  // each with its own LFO so they breathe independently — closer to real fan acoustics
  // than a single pink-noise band.
  const bodyBuf = pinkNoise();               // 180–1800 Hz: the main "whoosh"
  hp1(bodyBuf, 180 + speed * 60);
  lp1(bodyBuf, 1500 + speed * 300 + size * 200);

  const surfaceBuf = pinkNoise();            // 500–3200 Hz: vortex / turbulent eddies
  hp1(surfaceBuf, 480 + speed * 180 + size * 80);
  lp1(surfaceBuf, 2600 + speed * 400 + size * 500);

  // Two narrow casing resonance peaks (higher Q than before for more defined character)
  const casing1 = whiteNoise();
  bp2(casing1, 420 + size * 180, 5.0 + size * 2.0);  // ~420–600 Hz
  const casing2 = whiteNoise();
  bp2(casing2, 700 + size * 220, 5.5 + size * 2.5);  // ~700–920 Hz

  // Motor-mount sub-warmth
  const bearingBuf = brownNoise();
  lp1(bearingBuf, 70 + size * 40);

  // Grill/edge hiss: barely audible on home fans
  const hissBuf = whiteNoise();
  hp1(hissBuf, 3000 + size * 800);
  lp1(hissBuf, 6000);

  const bodyLfo    = smoothRandomLfo(0.90, 1.0, 2.5, 7.0);
  const surfaceLfo = smoothRandomLfo(0.84, 1.0, 3.5, 9.0);   // slower, deeper variation
  // Blade amplitude drift: simulates subtle motor speed variation (tones swell/recede)
  const bladeAmp   = smoothRandomLfo(0.72, 1.0, 1.8, 5.5);
  const phaseJitter = smoothRandomLfo(-0.022, 0.022, 0.5, 2.0);

  const h2amp = 0.10 + size * 0.28;
  const h3amp = 0.02 + size * 0.13;

  const bodyW    = 0.40 + airflowParam * 0.28;
  const surfaceW = (0.16 + airflowParam * 0.12) * (0.5 + speed * 0.5);
  const casing1W = 0.016 + humParam * 0.014;
  const casing2W = 0.010 + humParam * 0.010;
  const bearingW = 0.022 + humParam * 0.024;
  const hissW    = (0.003 + size * 0.022) * (0.4 + speed * 0.6);
  const bladeW   = humParam * (0.012 + size * 0.042);
  const motorW   = humParam * (0.009 + size * 0.007);

  const mix = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const t      = (2 * Math.PI * i) / SR;
    const jitter = phaseJitter[i];

    // Asymmetric half-wave blade pulse, now with amplitude drift for motor variation
    const bladeRaw = Math.sin(bpf * t + jitter);
    const blade = ((bladeRaw > 0 ? bladeRaw * 0.85 : bladeRaw * 0.15)
                + Math.sin(bpf2 * t + jitter * 1.5) * h2amp
                + Math.sin(bpf3 * t + jitter * 2.2) * h3amp) * bladeAmp[i];

    const motor = Math.sin(motorF * t) * 0.65 + Math.sin(motorF2 * t + 1.1) * 0.28;

    mix[i] = bodyBuf[i]    * bodyW    * bodyLfo[i]
           + surfaceBuf[i] * surfaceW * surfaceLfo[i]
           + casing1[i]    * casing1W
           + casing2[i]    * casing2W
           + bearingBuf[i] * bearingW
           + hissBuf[i]    * hissW
           + blade * bladeW
           + motor * motorW;
  }

  // Final roll-off: removes top-end harshness, softer for small fans
  lp1(mix, 2800 + size * 4000);

  // Keep the fan fully mono (centred). Splitting the airflow into a widened
  // bed (0.0.9) measured cleanly but sounded worse by ear — the decorrelation
  // thinned the whoosh and unsettled the steady hush that makes a fan calming.
  // A fan is a compact source; stereo placement is the mixer's job, not the
  // generator's.
  return gen(mix, 0.65);
}

function genRain(params?: Record<string, number>): string {
  const {
    intensity = 0.48, heaviness = 0.42, surface = 0.55, bed = 0.62,
    drops = 0.07, movement = 0.22, space = 0.18, metallic = 0,
  } = params ?? {};

  // A shared low centre and independent high detail keep the curtain
  // spacious on headphones without a delayed copy combing in mono.
  const mid = pinkNoise();
  const side = pinkNoise();
  const centre = 1310 - 320 * heaviness - 210 * surface + 480 * metallic;
  const cutoff = 4680 - surface * 800 + metallic * 4200;
  for (const channel of [mid, side]) {
    bp2(channel, centre, 0.36);
    lp1(channel, cutoff);
  }
  hp1(side, 360);
  const gust = smoothRandomLfo(1 - 0.38 * movement, 1 + 0.38 * movement, 1.7, 8);
  const width = 0.62 + space * 0.5;

  // A short, independently excited splash for each arrival. Sprays from
  // the same patch share a direction, but vary in weight and timing.
  const left = new Float32Array(N);
  const right = new Float32Array(N);
  const rate = (0.08 + intensity * 1.4) * 44;
  const dropGain = 0.5 + drops * 3;
  let pos = 0;
  while (pos < N) {
    pos += 1 + Math.floor(-Math.log(1 - random()) * SR / (rate * gust[pos]));
    const direction = rand(-0.82, 0.82);
    const count = chance(0.04 + movement * 0.08) ? 2 + Math.floor(random() * 5) : 1;
    for (let j = 0; j < count && pos < N; j++) {
      const start = pos + Math.floor(j * rand(0.008, 0.034) * SR);
      const pan = (direction + rand(-0.16, 0.16)) * Math.min(1, width);
      const weight = (0.6 + 0.8 * heaviness) * rand(0.55, 1.45);
      const amp = dropGain * (0.012 + Math.pow(random(), 3) * 0.069) * weight;
      const l = amp * Math.sqrt((1 - pan) * 0.5);
      const r = amp * Math.sqrt((1 + pan) * 0.5);
      const length = Math.floor(SR * weight * rand(0.025, 0.12));
      const decay = Math.exp(-7 / length);
      const attack = Math.floor(SR * (0.0012 + 0.0016 * surface));
      let env = 1;
      for (let i = 0; i < length && start + i < N; i++) {
        const burst = (random() * 2 - 1) * env * Math.min(1, i / attack);
        left[start + i] += l * burst;
        right[start + i] += r * burst;
        env *= decay;
      }
    }
  }
  for (const channel of [left, right]) {
    bp2(channel, centre + 1800 * metallic, 0.59 + metallic * 0.66);
    lp1(channel, 2600 + metallic * 6500);
  }

  const level = (0.12 + 0.55 * intensity) * (0.39 + 0.14 * heaviness) * bed;
  for (let i = 0; i < N; i++) {
    const wash = level * gust[i];
    left[i] += (mid[i] + side[i] * width) * wash;
    right[i] += (mid[i] - side[i] * width) * wash;
  }
  // A quiet drizzle must not jump to full volume on worklet failure.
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

function genThunder(params?: Record<string, number>): string {
  const { stormIntensity = 0.5, rumble = 0.6, distance = 0.4 } = params ?? {};
  const boomGapMin = 2 + (1 - stormIntensity) * 4;
  const boomGapMax = 6 + (1 - stormIntensity) * 8;
  const rollMix = 0.5 + rumble * 0.48;
  const masterLp = 1200 + (1 - distance) * 6000;
  // Distant thunder roll with occasional low booms. Critically, the roll is
  // NOT a constant bed: the live worklet falls to true silence between strikes
  // (7.21 — "no constant noise floor"), and the fallback used to run a
  // continuous brown-noise rumble that read as a static wash. Now the roll is
  // gated by a per-strike bloom envelope, so between strikes it decays to near
  // silence, matching the worklet.
  const rollSrc = brownNoise();
  hp1(rollSrc, 24);
  lp1(rollSrc, 420);
  const rollEnv = new Float32Array(N); // 0 between strikes, blooms around each

  const booms = new Float32Array(N);
  // The live worklet holds its first strike back 9–21 s so starting the
  // sound never startles; the fallback opens with the same lull (loop-safe:
  // on repeat it reads as a natural pause between strikes) and its first
  // boom lands softened.
  let pos = Math.floor(SR * rand(8, 15));
  let firstBoom = true;
  while (pos < N) {
    const len = Math.floor(SR * rand(0.7, 2.2));
    const amp = rand(0.12, 0.34) * (firstBoom ? 0.6 : 1);
    const f0 = rand(36, 95);
    let ph = 0;
    for (let i = 0; i < len && pos + i < N; i++) {
      const p = i / Math.max(1, len - 1);
      const env = Math.exp(-4.6 * p);
      const f = f0 * (1 - p * 0.35);
      ph += (2 * Math.PI * f) / SR;
      booms[pos + i] += Math.sin(ph) * env * amp;
    }
    // The rolling rumble that blooms with this strike and rolls away over
    // several seconds (longer when the storm is far), fading to silence before
    // the next one — the "rolls, then quiet" shape, not a constant hum.
    const rise = Math.floor(SR * rand(0.4, 1.2));
    const fall = Math.floor(SR * (2.5 + distance * 4) * rand(0.7, 1.3));
    const bloom = (firstBoom ? 0.6 : 1) * (0.7 + rumble * 0.6);
    for (let i = -rise; i < fall && pos + i < N; i++) {
      if (pos + i < 0) continue;
      const e = i < 0 ? 0.5 - 0.5 * Math.cos(Math.PI * (1 + i / rise)) : Math.exp(-3.0 * (i / fall));
      if (e > rollEnv[pos + i]) rollEnv[pos + i] = e * bloom;
    }
    firstBoom = false;
    pos += Math.floor(SR * rand(boomGapMin, boomGapMax));
  }
  hp1(booms, 24);
  lp1(booms, 240);

  const flutter = smoothRandomLfo(0.8, 1.15, 0.6, 2.2); // micro-variation inside a roll
  const mix = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    mix[i] = rollSrc[i] * rollMix * rollEnv[i] * flutter[i] + booms[i] * 0.16;
  }
  lp1(mix, masterLp);
  return gen(mix, 0.7);
}

function genTrain(params?: Record<string, number>): string {
  const { speed = 0.5, rumble: rumbleParam = 0.5, clatter = 0.35 } = params ?? {};
  // A train carriage carries two time structures at once: a continuous,
  // speed-dependent floor (body boom, rolling band, rail mid, wheel top,
  // traction at low speed, aero hiss at high), and an event layer of joint
  // clacks that arrive in axle pairs at rail-length intervals — never as a
  // metronome of single clicks.

  // ── Continuous floor ──────────────────────────────────────────────
  // Body / bogie boom: the deep underfloor weight (sub-220 Hz).
  const body = brownNoise();
  hp1(body, 26);
  lp1(body, 90 + rumbleParam * 130);
  const sway = smoothRandomLfo(0.8, 1.15, 1.2, 4.5);

  // Rolling noise: the broadband wheel-on-rail band, with roughness
  // micro-flutter so it never reads as static hiss.
  const rolling = pinkNoise();
  hp1(rolling, 240);
  lp1(rolling, 620 + speed * 780);
  lp1(rolling, 2000); // second pole: the band must never read as open hiss
  const roughness = smoothRandomLfo(0.72, 1.28, 0.08, 0.3);

  // Rail-dominant middle band (~1 kHz). (The old wheel-top and aero hiss
  // sources are deliberately gone — see the floor mix below.)
  const railMid = whiteNoise();
  bp2(railMid, 850 + speed * 350, 1.6);

  // Traction / auxiliaries: motors, compressors, fans. Dominant at low
  // speed, receding as rolling noise takes over.
  const traction = pinkNoise();
  hp1(traction, 85);
  lp1(traction, 520);
  const humF = lockFreq(46 + speed * 28);

  // ── Event layer: joints under both bogies ─────────────────────────
  // [0.0.39] A coach rides on TWO bogies (two axles each, ~2.6 m apart) whose
  // centres sit ~15.7 m apart under a ~20 m body, on ~19 m rails. Each joint
  // therefore fires four clacks — leading pair, then the trailing pair — and
  // because the bogie spacing is close to the rail length, the trailing pair
  // of one joint lands just before the leading pair of the next: the classic
  // "da-da … da-da ……" gallop. The old render fired a single pair per joint,
  // which is the rhythm of a two-axle freight wagon, not a passenger coach.
  // Per-clack strength is scaled ×0.72 so doubling the events keeps the
  // clack-band energy at its old level (see docs/research/tail-sounds-…md).
  const mps = (40 + speed * 180) / 3.6;     // 40–220 km/h
  const jointGapS = 19 / mps;               // ~19 m rail lengths
  const axleGapS = 2.6 / mps;               // bogie axle spacing
  const bogieGapS = 15.7 / mps;             // bogie-centre spacing
  const clacks = new Float32Array(N);
  const thumps = new Float32Array(N);
  let jPos = SR * rand(0.2, 1.0);
  while (jPos < N) {
    // Some joints are welded out, so the rhythm breathes instead of ticking.
    if (chance(0.85)) {
      const strength = rand(0.5, 1.0) * (0.45 + clatter * 0.9) * 0.72;
      for (const bogie of [0, 1] as const) {
        const bPos = jPos + bogie * bogieGapS * SR * rand(0.99, 1.01);
        const bogieW = bogie === 0 ? 1 : rand(0.7, 0.95); // trailing bogie a touch softer
        for (const axle of [0, 1] as const) {
          const aPos = Math.floor(bPos + axle * axleGapS * SR * rand(0.92, 1.08));
          const len = Math.floor(SR * rand(0.003, 0.009));
          const amp = strength * bogieW * rand(0.6, 1.0) * (axle === 0 ? 1 : rand(0.55, 0.85));
          // [0.0.45] Raised-cosine attack (~1.2 ms): the burst used to start at
          // full amplitude on its first sample — an instant broadband edge that
          // reads as a keyboard key, not a wheel. This was the one discrete
          // event in the library violating the no-clicks rule (an eased onset
          // on every event); the splatter above the clack's own lowpass is
          // what made it cut through as "not a train".
          const atk = Math.max(2, Math.min(Math.floor(SR * 0.0012), Math.floor(len / 3)));
          for (let i = 0; i < len && aPos + i < N; i++) {
            const on = i < atk ? 0.5 - 0.5 * Math.cos(Math.PI * (i / atk)) : 1;
            clacks[aPos + i] += (random() * 2 - 1) * amp * on * Math.exp(-9 * (i / len));
          }
          // The heavier hits put a soft thump into the floor as well. (Chance
          // halved from the pair-per-joint days: twice the clacks, same thumps.)
          if (chance(0.28)) {
            const thLen = Math.floor(SR * rand(0.05, 0.09));
            const f0 = rand(46, 64);
            let ph = 0;
            for (let i = 0; i < thLen && aPos + i < N; i++) {
              ph += (2 * Math.PI * f0) / SR;
              thumps[aPos + i] += Math.sin(ph) * Math.exp(-5.5 * (i / thLen)) * amp * 0.5;
            }
          }
        }
      }
    }
    jPos += jointGapS * SR * rand(0.85, 1.15);
  }
  hp1(clacks, 1100);
  lp1(clacks, 2400 + clatter * 3800);
  lp1(thumps, 160);

  // The floor is rumble-led: the broadband bands sit *under* the body, or the
  // whole carriage reads as static instead of a rolling machine.
  const tractionW = 0.12 * (1 - speed * 0.75);
  // The wheel-top (2.3–5.2 kHz) and aero (1.5–6.4 kHz) hiss layers are GONE:
  // at sleep volumes they only ever read as static (feedback said so twice —
  // 9.1.6 halved them, which wasn't enough). A sleeping carriage is rumble,
  // sway and joint clacks; any residual brightness belongs to the clatter.
  // What remains of the mid floor rides the sway/roughness so nothing holds
  // one frozen level.
  const floor = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const humPh = (2 * Math.PI * humF * i) / SR;
    const hum = Math.sin(humPh) * 0.6 + Math.sin(2 * humPh + 0.8) * 0.3;
    floor[i] =
      body[i] * (0.38 + rumbleParam * 0.32) * sway[i] +
      rolling[i] * (0.04 + speed * 0.06) * roughness[i] * (0.55 + 0.45 * sway[i]) +
      railMid[i] * (0.010 + speed * 0.016) * roughness[i] +
      (traction[i] * 0.8 + hum * 0.18) * tractionW;
  }
  const floorSt = decorrelateMono(floor, 13);
  const clackSt = decorrelateMono(clacks, 9);
  const left = new Float32Array(N);
  const right = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const thump = thumps[i] * (0.30 + rumbleParam * 0.25);
    left[i]  = floorSt.left[i]  + clackSt.left[i]  * 0.30 + thump;
    right[i] = floorSt.right[i] + clackSt.right[i] * 0.30 + thump;
  }
  // Encode gain 0.68 → 0.60: the four-clack rhythm lowered the crest factor
  // (softer stacks, lower raw peak), so peak-normalisation ran up to +2 dB
  // hot; 0.60 puts every variant back within ~1 dB of its 0.0.38 loudness.
  return genStereo(left, right, 0.60);
}

// ── Sound regeneration ────────────────────────────────────────────────────

const generatorMap: Record<string, (params?: Record<string, number>) => string> = {
  rain: genRain,
  stream: params => genAmbient('stream', params),
  ocean: params => genAmbient('ocean', params),
  wind: params => genAmbient('wind', params),
  thunder: genThunder,
  forest: genForest,
  fire: genFire,
  'white-noise': params => genNoise('white', params),
  'pink-noise': params => genNoise('pink', params),
  'brown-noise': params => genNoise('brown', params),
  train: genTrain,
  fan: genFan,
  night: genSpace,
  underwater: params => genAmbient('underwater', params),
  shower: params => genAmbient('shower', params),
  airplane: genAirplane,
  birdsong: genBirdsong,
  heartbeat: genHeartbeat,
  purr: genPurr,
  chimes: genChimes,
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

function genAirplane(params?: Record<string, number>): string {
  const { altitude = 0.5, cabin = 0.6, turbulence = 0.3 } = params ?? {};
  // Modeled on in-flight cabin measurements (DLR A320): a broadband engine
  // bed with a faint tonal scaffold underneath, the turbulent-boundary-layer
  // "airborne blanket" filling the 0.8–4 kHz mids, a secondary ventilation
  // bed, sub-80 Hz structural weight, and rough-air swells that arrive as
  // irregular events rather than a steady wobble.

  // 1. Engine bed: the broadband low-frequency body.
  const engine = brownNoise();
  hp1(engine, 28 + altitude * 14);
  lp1(engine, 230 + altitude * 110);
  lp1(engine, 420);
  const engDrift = smoothRandomLfo(0.88, 1.05, 3.0, 8.0);

  // 2. Faint engine orders, loop-locked. [0.0.40] Two engines, not one: twin
  //    jets never hold exactly the same shaft speed in cruise, and the two
  //    cabin fundamentals a fraction of a Hz apart *beat* — the slow wah…wah
  //    swell that is one of the most recognisable cabin signatures. The
  //    engines sit 0.3125 Hz apart (10 exact loop-grid steps, so the beat
  //    phase closes over the 32 s seam), each at 1/√2 of the old single-tone
  //    amplitude — total tonal power unchanged.
  const f1 = lockFreq(88 + altitude * 38);
  const f1b = lockFreq(f1 + 0.3125);
  const f2 = lockFreq(f1 * 2.02);
  const toneBeat = smoothRandomLfo(0.55, 1.0, 2.5, 7.0);

  // 3. Boundary-layer airflow: what makes a cabin feel airborne, not just
  //    mechanical. Rises and brightens with altitude (cruise speed).
  const airflow = pinkNoise();
  hp1(airflow, 550 + altitude * 450);
  lp1(airflow, 3200 + altitude * 1500);
  const airDrift = smoothRandomLfo(0.9, 1.06, 1.5, 5.0);

  // 4. Ventilation: secondary by design — measurements put HVAC well under
  //    the boundary-layer and jet contributions in cruise.
  const vents = pinkNoise();
  hp1(vents, 220);
  lp1(vents, 2600 + cabin * 1600);

  // 5. Structure: seat-rail and floor weight, felt more than heard.
  const structure = brownNoise();
  lp1(structure, 80);
  lp1(structure, 80);
  const structureSwell = smoothRandomLfo(0.7, 1.0, 4.0, 10.0);

  // 6. Rough air: shallow raised-cosine swells, seconds long and far apart,
  //    thickening the low end and slightly widening the mid-band hiss.
  const turbEnv = new Float32Array(N);
  let tPos = Math.floor(SR * rand(1, 6));
  while (tPos < N) {
    const dur = Math.floor(SR * rand(0.5, 2.8));
    const depth = rand(0.35, 1.0) * turbulence;
    for (let i = 0; i < dur && tPos + i < N; i++) {
      turbEnv[tPos + i] += depth * 0.5 * (1 - Math.cos(2 * Math.PI * (i / dur)));
    }
    tPos += dur + Math.floor(SR * rand(3, 6 + 20 * (1 - turbulence)));
  }

  const airW = 0.15 + altitude * 0.11;
  const ventW = 0.05 + cabin * 0.11;
  // The boundary-layer "airborne blanket" (airflow + vents) surrounds you, so it
  // widens; the engine body, structural weight, and engine-order tones are felt
  // in the body and stay centred.
  const centre = new Float32Array(N);
  const blanket = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const t = (2 * Math.PI * i) / SR;
    const tone = (Math.sin(f1 * t) + Math.sin(f1b * t + 2.3)) * 0.495 + Math.sin(f2 * t + 1.1) * 0.45;
    const turb = turbEnv[i];
    centre[i] =
      engine[i] * 0.30 * engDrift[i] * (1 + 0.7 * turb) +
      tone * 0.035 * toneBeat[i] +
      structure[i] * 0.16 * structureSwell[i] * (1 + 0.9 * turb);
    blanket[i] =
      airflow[i] * airW * airDrift[i] * (1 + 0.3 * turb) +
      vents[i] * ventW;
  }
  const wide = decorrelateMono(blanket, 12);
  const left = new Float32Array(N);
  const right = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    left[i]  = centre[i] + wide.left[i];
    right[i] = centre[i] + wide.right[i];
  }
  return genStereo(left, right, 0.66);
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

function genChimes(params?: Record<string, number>): string {
  // Wind Chimes: five low pentatonic tubes (A3–F#4 — deep porch chimes, not
  // bright bells) struck in gust-driven clusters. Each strike rings the first
  // four transverse modes of a free tube (1 : 2.76 : 5.40 : 8.93) with the
  // higher modes dying faster, and each tube hangs at its own point in the
  // stereo field. Between gusts the chimes genuinely rest — the silences are
  // as much the character as the notes: true quiet, no noise bed under them.
  const { activity = 0.42, tone = 0.45, sustain = 0.5 } = params ?? {};

  const notes = [220.0, 246.94, 277.18, 329.63, 369.99]; // A pentatonic
  const pans = [-0.6, -0.28, 0, 0.28, 0.6];
  const RATIOS = [1, 2.76, 5.40, 8.93];
  const modeAmps = [1, 0.22 + 0.38 * tone, 0.05 + 0.20 * tone, 0.02 + 0.09 * tone];

  const left = new Float32Array(N);
  const right = new Float32Array(N);
  const gust = smoothRandomLfo(0, 1, 2.8, 7.5);

  const strike = (pos: number, tube: number, amp: number): void => {
    const f = notes[tube] * (1 + (random() - 0.5) * 0.005);
    // Fundamental ring time; `sustain` swings it from damped (~½) to long (~1.45×).
    const tau1 = (2.6 * Math.pow(300 / f, 0.6) + 0.4) * (0.55 + sustain * 0.9);
    const taus = [tau1, tau1 * 0.32, tau1 * 0.14, tau1 * 0.07];
    const len = Math.min(Math.floor(SR * tau1 * 4), N - pos);
    const pl = Math.cos((pans[tube] + 1) * Math.PI / 4);
    const pr = Math.sin((pans[tube] + 1) * Math.PI / 4);
    const attack = Math.floor(SR * 0.004);
    // [0.0.43] Strike-point variation: which modes a hit excites depends on
    // where the clapper lands, so the mode balance is drawn per strike —
    // barely on the fundamental, progressively wider on the higher modes
    // (they're far more sensitive to contact position). The mean is the old
    // fixed balance, so the `tone` voicing is unchanged in expectation.
    const mj = [1, rand(0.85, 1.15), rand(0.7, 1.3), rand(0.6, 1.4)];
    // Each mode is a damped resonator run as a two-tap recurrence
    // (y[n] = 2r·cos(w)·y[n-1] − r²·y[n-2] ≡ rⁿ·sin(wn)) — the strikes are the
    // whole render cost, and sin·exp per sample per mode is ~10× slower.
    const co = new Float64Array(4), r2 = new Float64Array(4);
    const y1 = new Float64Array(4), y2 = new Float64Array(4);
    for (let m = 0; m < 4; m++) {
      const w = (2 * Math.PI * f * RATIOS[m]) / SR;
      const r = Math.exp(-1 / (taus[m] * SR));
      co[m] = 2 * r * Math.cos(w);
      r2[m] = r * r;
      y1[m] = r * Math.sin(w); // y[1]; y[0] = 0 keeps the onset clickless
      y2[m] = 0;
    }
    for (let i = 1; i < len; i++) {
      let s = 0;
      for (let m = 0; m < 4; m++) {
        s += y1[m] * modeAmps[m] * mj[m];
        const nxt = co[m] * y1[m] - r2[m] * y2[m];
        y2[m] = y1[m];
        y1[m] = nxt;
      }
      if (i < attack) s *= 0.5 - 0.5 * Math.cos(Math.PI * (i / attack));
      s *= amp * 0.30;
      left[pos + i] += s * pl;
      right[pos + i] += s * pr;
    }
  };

  // Gust-driven scheduling: strike probability rides the square of the gust
  // level (calm air is truly quiet), and a strike often swings the clapper on
  // into a neighbouring tube — that little melodic stumble is what separates
  // chimes from a sequencer. Nothing new fires in the last beat of the loop,
  // so the seam only ever crossfades ring tails.
  const hop = Math.floor(SR * 0.02);
  const lastStart = N - Math.floor(SR * 0.7);
  const ratePerSec = 0.12 + activity * 1.45;
  // [0.0.43] A clapper that swings into a tube often re-contacts it ~40–90 ms
  // later at a fraction of the energy — the soft "to-tok" double every real
  // set makes. 22 % of strikes get one, never inside the loop-seam guard.
  const strikeWithBounce = (pos: number, tube: number, amp: number): void => {
    strike(pos, tube, amp);
    if (chance(0.22)) {
      const bPos = pos + Math.floor(SR * rand(0.04, 0.09));
      if (bPos < lastStart) strike(bPos, tube, amp * rand(0.25, 0.45));
    }
  };
  // [0.0.46] Open with a strike. Without one guaranteed early hit, the sound
  // could open on nothing but the dying ring tail the loop blend copies
  // forward — a chime you never heard struck — with the first real strike
  // 4–22 s away (gust²-gated scheduling). Placement matters twice over: it
  // sits just past the mixer's 1.6 s fade-in (so it's actually heard on first
  // play) and past the 1.2 s loop-blend zone (so it isn't copied into the
  // seam). A likely second swing keeps the opening from reading staged.
  {
    const openAt = Math.floor(SR * rand(1.7, 2.6));
    const openTube = Math.floor(random() * 5);
    strikeWithBounce(openAt, openTube, rand(0.5, 0.85));
    if (chance(0.6)) {
      const swingTube = Math.max(0, Math.min(4, openTube + (chance(0.5) ? -1 : 1)));
      strikeWithBounce(openAt + Math.floor(SR * rand(0.09, 0.28)), swingTube, rand(0.3, 0.55));
    }
  }
  // A lull is part of the character, but a loop can't go dead for ten straight
  // seconds — when the wind has been quiet too long, one soft lone strike
  // bridges it (a real set stirs eventually).
  let sinceStrike = 0;
  let maxLull = Math.floor(SR * rand(3.5, 6.5));
  // [0.0.46] …and go quiet into the seam: strike chance and strength taper
  // away over the last ~3 s before the seam guard, so the material the loop
  // blend copies forward is near-silence rather than a fresh ring. The blend
  // still runs (seam continuity is untouched); there's just little to smear.
  const taperStart = N - Math.floor(SR * 3.7);
  for (let p = Math.floor(SR * 0.3); p < lastStart; p += hop) {
    const g = gust[p];
    const tf = p <= taperStart ? 1 : Math.max(0.05, 1 - (p - taperStart) / (lastStart - taperStart));
    const forced = sinceStrike > maxLull && tf === 1; // no forced stirs inside the taper
    if (!forced && !chance((hop / SR) * ratePerSec * g * g * tf)) { sinceStrike += hop; continue; }
    sinceStrike = 0;
    maxLull = Math.floor(SR * rand(3.5, 6.5));
    let tube = Math.floor(random() * 5);
    let pos = p;
    let amp = (forced ? rand(0.25, 0.45) : rand(0.35, 1.0) * (0.55 + 0.45 * g)) * tf;
    strikeWithBounce(pos, tube, amp);
    if (forced) continue; // a lone stir, not a cluster
    let swings = 0;
    while (swings < 3 && chance(0.55)) {
      pos += Math.floor(SR * rand(0.07, 0.3));
      if (pos >= lastStart) break;
      tube = Math.max(0, Math.min(4, tube + (chance(0.5) ? -1 : 1)));
      amp *= rand(0.6, 0.9);
      strikeWithBounce(pos, tube, amp);
      swings++;
    }
  }

  return genStereo(left, right, 0.52);
}

function genClock(params?: Record<string, number>): string {
  // Ticking Clock: the bare mechanism IS the sound. The base render is the
  // naked escapement click — crisp ring + a breath of contact noise + the
  // tiny secondary contact, true silence between beats — which is the
  // character listeners actually pick when given the sliders. So the sliders
  // don't bury it under case knocks and room tone any more; they vary real
  // qualities of the mechanism instead:
  //   pace       — the beat, a slow 2 s pendulum through the 1 s default to a
  //                quick ½ s pocket-watch tick (snapped to an even count per
  //                loop so the tick/tock alternation survives the seam)
  //   contrast   — how differently the two escapement faces are voiced
  //                (0 = one even tick, 1 = strongly two-toned)
  //   brightness — the click's tone, darker to glassier
  const { pace = 0.5, contrast = 0.5, brightness = 0.5 } = params ?? {};

  const interval = 2.0 * Math.pow(4, -pace);   // seconds per beat
  const beats = Math.max(2, 2 * Math.round(N / SR / (2 * interval)));
  const step = N / beats;                       // samples per beat (even count)

  const tickF = 1400 + brightness * 1700;
  const tockF = tickF * (1 - 0.42 * contrast);
  const tockLevel = 1 - 0.30 * contrast;

  const buf = new Float32Array(N);
  for (let k = 0; k < beats; k++) {
    const isTick = k % 2 === 0;
    const at = Math.floor((k + 0.25) * step + rand(-0.002, 0.002) * SR);
    const f = isTick ? tickF : tockF;
    const level = (isTick ? 1 : tockLevel) * (0.92 + random() * 0.16);

    // The click: the same sharp attack ring as always, plus a quiet ~11 ms
    // resonant tail under it (the gear train ringing on after the contact).
    // The tail is what lets the clock carry real energy — 12 ms clicks alone
    // left the whole render ~20 dB under the rest of the library, inaudible
    // in any mix (accents get no masking compensation by design).
    // [0.0.47] Two faint INHARMONIC partials (1.63× and 2.47×, per-beat
    // micro-detuned, faster-decaying) ring with the fundamental: a single
    // decaying sine is literally the woodblock model — "too much like wood"
    // was exactly right — where metal reads as inharmonic partials. The
    // partials sit under the top-safety shelf; they raise the click's raw
    // peak slightly, which peak-normalisation absorbs, so the fundamental
    // stays untrimmed to hold the render at its old loudness.
    const clickLen = Math.floor(SR * 0.030);
    const d2 = 1.63 * (1 + (random() - 0.5) * 0.02);
    const d3 = 2.47 * (1 + (random() - 0.5) * 0.02);
    const p2ph = random() * 2 * Math.PI;
    const p3ph = random() * 2 * Math.PI;
    for (let i = 0; i < clickLen && at + i < N; i++) {
      const ts = i / SR;
      const ring =
        Math.sin(2 * Math.PI * f * ts) *
          (Math.exp(-ts / 0.0030) + 0.38 * Math.exp(-ts / 0.011)) +
        Math.sin(2 * Math.PI * f * d2 * ts + p2ph) * Math.exp(-ts / 0.0022) * 0.42 +
        Math.sin(2 * Math.PI * f * d3 * ts + p3ph) * Math.exp(-ts / 0.0015) * 0.22;
      const noise = (random() * 2 - 1) * Math.exp(-ts / 0.0020) * 0.5;
      buf[at + i] += (ring + noise) * level * 0.5;
    }
    // The escapement's tiny secondary contact right behind the beat.
    // [0.0.44] It rings, too: a real second contact excites the same
    // plate/gear resonance as the main one, only weaker and darker — the old
    // pure-noise burst read "tk…sh" where a mechanism goes "tk…t". The echo
    // is now a small damped ring at 0.85× the beat's own frequency under a
    // reduced noise share (energy split so its total level is unchanged),
    // and its delay wobbles ±1.5 ms per beat (mechanical variation).
    const echoAt = at + Math.floor(SR * (0.011 + rand(-0.0015, 0.0015)));
    const echoLen = Math.floor(SR * 0.008);
    for (let i = 0; i < echoLen && echoAt + i < N; i++) {
      const ts = i / SR;
      const ring = Math.sin(2 * Math.PI * f * 0.85 * ts) * Math.exp(-ts / 0.0025) * 0.75;
      const noise = (random() * 2 - 1) * Math.exp(-ts / 0.0016) * 0.65;
      buf[echoAt + i] += (ring + noise) * level * 0.14;
    }
  }

  // Only the gentle top-safety the bare voicing always had — no distance
  // muffle, no room-tone floor. Peak 0.8: sparse transients read far quieter
  // than continuous beds at equal peak, so the clock needs the headroom just
  // to be heard beside them.
  lp1(buf, 5200);
  lp1(buf, 9000);
  return gen(buf, 0.8);
}
