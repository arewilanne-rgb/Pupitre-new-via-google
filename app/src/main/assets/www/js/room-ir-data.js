// 3-band frequency-dependent decaying stereo acoustic impulse responses with
// correlated low-frequency foundation, decorrelated mid/high field, and
// diffused multi-sample early reflection clusters.
export const irSeconds = rt => Math.min(9, Math.max(0.3, rt) * 0.9 + 0.08);
const ROOM_TAPS = [0.0042, 0.0067, 0.0093, 0.0121, 0.0154, 0.0188, 0.0231, 0.0279];
const HALL_TAPS = [0.011, 0.019, 0.027, 0.037, 0.049, 0.061, 0.077];

const CLUSTER_OFFSETS = [
  [0, 0.56],
  [0.00085, 0.42],
  [0.00195, 0.30],
  [0.00325, 0.20],
];

// Gentle 5-sample wall-absorption kernel (sum = 1) to eliminate metallic 1-sample spikes.
const WALL_KERNEL = [0.10, 0.22, 0.36, 0.22, 0.10];

function addCluster(d, len, rate, tSec, gain, spread = 1, absorb = 0.78) {
  for (let m = 0; m < CLUSTER_OFFSETS.length; m++) {
    const [dt, w] = CLUSTER_OFFSETS[m];
    const center = Math.floor((tSec + dt * spread) * rate);
    const amp = gain * w * Math.pow(absorb, m) * (m % 2 ? -0.9 : 1);
    if (center >= 2 && center < len - 2) {
      d[center - 2] += amp * WALL_KERNEL[0];
      d[center - 1] += amp * WALL_KERNEL[1];
      d[center]     += amp * WALL_KERNEL[2];
      d[center + 1] += amp * WALL_KERNEL[3];
      d[center + 2] += amp * WALL_KERNEL[4];
    } else if (center >= 0 && center < len) {
      d[center] += amp * WALL_KERNEL[2];
    }
  }
}

function* generateThreeBandStereo(rate, len, rt, tone, {
  plate = false,
  envScale = 1.4,
  fadeSec = 0.012,
  seed = 0x9e3779b9,
  tailFadeSec = 0.1,
} = {}) {
  const safeRt = Math.max(0.2, rt);
  const clampedTone = Math.max(0, Math.min(1, tone));
  const tailFade = Math.max(1, Math.floor(rate * tailFadeSec));
  const fadeLen = Math.max(1, Math.floor(rate * fadeSec));

  // Frequency-dependent RT60: warm lows, lush mids, silky damped highs
  const rtL = safeRt * 1.12;
  const rtM = safeRt;
  const highScale = plate ? (0.50 + 0.50 * clampedTone) : (0.38 + 0.50 * clampedTone);
  const rtH = Math.max(0.08, safeRt * highScale);

  const kL = Math.exp(-6.9 / rtL / rate);
  const kM = Math.exp(-6.9 / rtM / rate);
  const kH = Math.exp(-6.9 / rtH / rate);

  // 3-band crossovers: < 280 Hz (2nd-order HP on mid for clean bass isolation),
  // 280–2800 Hz lush mid, > 2800 Hz silky air-damped high.
  const aL = 1 - Math.exp(-2 * Math.PI * 280 / rate);
  const aM = 1 - Math.exp(-2 * Math.PI * 2800 / rate);
  const airHz = Math.min(rate * 0.44, (plate ? 7200 : 5200) + clampedTone * (plate ? 8800 : 7800));
  const aAir = 1 - Math.exp(-2 * Math.PI * airHz / rate);

  // Keep lows strongly correlated across L/R for solid mono/bass foundation,
  // while mid/high bands are fully decorrelated for wide enveloping depth.
  const loCorr = 0.84;
  const loSide = Math.sqrt(1 - loCorr * loCorr);

  // Band weights calibrated so RMS matches legacy room-ir-data levels for SPACES[id].level
  const gL = 1.95;
  const gM = 1.48 + 0.42 * clampedTone;
  const gH = plate ? (0.48 + 0.85 * clampedTone) : (0.34 + 0.72 * clampedTone);

  const dL = new Float32Array(len);
  const dR = new Float32Array(len);

  let sS = (seed | 0) || 0x9e3779b9;
  let s0 = (Math.imul(sS ^ 0x85ebca6b, 0xc2b2ae35) | 0) || 0x2545f491;
  let s1 = (Math.imul(sS ^ 0x27d4eb2f, 0x165667b1) | 0) || 0x94d049bb;

  let loS = 0, lo0 = 0, mid0 = 0, mHp0 = 0, mLp0 = 0, hi0 = 0, hiHp0 = 0;
  let lo1 = 0, mid1 = 0, mHp1 = 0, mLp1 = 0, hi1 = 0, hiHp1 = 0;
  let eL = envScale, eM = envScale, eH = envScale;

  for (let i = 0; i < len; i++) {
    sS ^= sS << 13; sS ^= sS >>> 17; sS ^= sS << 5;
    s0 ^= s0 << 13; s0 ^= s0 >>> 17; s0 ^= s0 << 5;
    s1 ^= s1 << 13; s1 ^= s1 >>> 17; s1 ^= s1 << 5;

    const xS = (sS >>> 0) / 2147483648 - 1;
    const x0 = (s0 >>> 0) / 2147483648 - 1;
    const x1 = (s1 >>> 0) / 2147483648 - 1;

    loS += (xS - loS) * aL;

    lo0 += (x0 - lo0) * aL;
    mid0 += (x0 - mid0) * aM;
    mHp0 += (mid0 - mHp0) * aL;
    mLp0 += ((mid0 - mHp0) - mLp0) * aM;
    const hRaw0 = x0 - mid0;
    hiHp0 += (hRaw0 - hiHp0) * aM;
    hi0 += ((hRaw0 - hiHp0) - hi0) * aAir;

    lo1 += (x1 - lo1) * aL;
    mid1 += (x1 - mid1) * aM;
    mHp1 += (mid1 - mHp1) * aL;
    mLp1 += ((mid1 - mHp1) - mLp1) * aM;
    const hRaw1 = x1 - mid1;
    hiHp1 += (hRaw1 - hiHp1) * aM;
    hi1 += ((hRaw1 - hiHp1) - hi1) * aAir;

    const wOn = i < fadeLen ? i / fadeLen : 1;
    const wOff = i > len - tailFade ? (len - i) / tailFade : 1;
    const win = wOn * wOff;

    const lLow = loCorr * loS + loSide * lo0;
    const rLow = loCorr * loS + loSide * lo1;

    dL[i] = (lLow * gL * eL + mLp0 * gM * eM + hi0 * gH * eH) * win;
    dR[i] = (rLow * gL * eL + mLp1 * gM * eM + hi1 * gH * eH) * win;

    eL *= kL;
    eM *= kM;
    eH *= kH;
    if ((i & 4095) === 4095) yield;
  }
  return [dL, dR];
}

function* commonSteps(rate, size, tone = 0.5) {
  const len = Math.max(1, Math.floor(rate * Math.min(9, size * 0.9 + 0.08)));
  const out = yield* generateThreeBandStereo(rate, len, size, tone, {
    plate: false,
    envScale: 1.4,
    fadeSec: 0.012,
    seed: 0x9e3779b9,
  });
  // Diffused early reflection clusters with alternating L/R lateralization
  HALL_TAPS.forEach((tt, j) => {
    const sign = j % 2 ? -1 : 1;
    const g = (0.72 - j * 0.07) * sign;
    addCluster(out[0], len, rate, tt + 0.0017 * (j % 2), g * (j % 2 === 0 ? 1.05 : 0.72), 1.05, 0.78);
    addCluster(out[1], len, rate, tt + 0.0031 * (j % 3), g * (j % 2 === 1 ? 1.05 : 0.72), 1.05, 0.78);
  });
  return out;
}

function* spaceSteps(rate, S, id = '') {
  const rt = Math.max(0.3, S.rt || 2), tone = S.tone ?? 0.5, er = S.er || 'hall';
  const len = Math.max(1, Math.floor(rate * irSeconds(rt)));
  const plate = er === 'none';
  let seed = 0x2545f491;
  for (const c of String(id)) seed = (Math.imul(seed ^ c.charCodeAt(0), 2654435761) | 0) || 0x2545f491;

  const out = yield* generateThreeBandStereo(rate, len, rt, tone, {
    plate,
    envScale: er === 'slap' ? 0.7 : 1.4,
    fadeSec: plate ? 0.003 : er === 'room' ? 0.006 : 0.012,
    seed,
  });

  if (er === 'hall') {
    HALL_TAPS.forEach((t, j) => {
      const sign = j % 2 ? -1 : 1;
      const g = (0.72 - j * 0.07) * sign;
      addCluster(out[0], len, rate, t + 0.0017 * (j % 2), g * (j % 2 === 0 ? 1.05 : 0.72), 1.05, 0.78);
      addCluster(out[1], len, rate, t + 0.0031 * (j % 3), g * (j % 2 === 1 ? 1.05 : 0.72), 1.05, 0.78);
    });
  }
  if (er === 'room') {
    ROOM_TAPS.forEach((t, j) => {
      const sign = j % 2 ? -1 : 1;
      const g = (0.88 - j * 0.07) * sign;
      addCluster(out[0], len, rate, t + 0.0006 * (j % 2), g * (j % 2 === 0 ? 1.05 : 0.75), 0.75, 0.76);
      addCluster(out[1], len, rate, t + 0.0009 * (j % 3), g * (j % 2 === 1 ? 1.05 : 0.75), 0.75, 0.76);
    });
  }
  if (er === 'flutter') {
    // écho flottant : deux murs parallèles renvoient le son régulièrement (tunnel, grotte)
    const T = S.flutter || 0.035;
    for (let t = 0.012, j = 0; t < Math.min(0.9, rt * 0.4); t += T, j++) {
      const g = 0.72 * Math.exp(-t / 0.28) * (j % 2 ? -1 : 1);
      addCluster(out[0], len, rate, t, g * (j % 2 === 0 ? 1 : 0.55), 0.85, 0.74);
      addCluster(out[1], len, rate, t + T * 0.07, g * (j % 2 === 1 ? 1 : 0.55), 0.85, 0.74);
    }
  }
  if (er === 'slap') {
    [[0.112, 0.85], [0.241, 0.48], [0.388, 0.25]].forEach(([t, g], j) => {
      addCluster(out[0], len, rate, t, g * (j % 2 === 0 ? 1 : 0.7), 0.9, 0.8);
      addCluster(out[1], len, rate, t + 0.004 * (j + 1), g * (j % 2 === 1 ? 1 : 0.7), 0.9, 0.8);
    });
  }
  if (S.metal) {
    // plaque métallique : quelques résonances inharmoniques qui sonnent dans la queue (science-fiction)
    for (let ch = 0; ch < 2; ch++) {
      const d = out[ch];
      for (const [j, [f, a]] of [[1173, 0.07], [2711, 0.055], [4337, 0.04], [5903, 0.03]].entries()) {
        const w = 2 * Math.PI * (f * (1 + ch * 0.003)) / rate, dk = Math.exp(-1 / (rate * rt * 0.35));
        const c = 2 * Math.cos(w);
        let s0 = Math.sin(j), s1 = Math.sin(w + j);
        let e = a;
        for (let i = 0; i < len; i++) {
          d[i] += e * s0;
          const sn = c * s1 - s0;
          s0 = s1;
          s1 = sn;
          e *= dk;
          if ((i & 4095) === 4095) yield;
        }
      }
    }
  }
  const w = S.width ?? 1;
  if (w < 0.999) {
    for (let i = 0; i < len; i++) {
      const m = (out[0][i] + out[1][i]) / 2;
      out[0][i] = m + (out[0][i] - m) * w;
      out[1][i] = m + (out[1][i] - m) * w;
      if ((i & 4095) === 4095) yield;
    }
  }
  return out;
}

function drain(g) { for (;;) { const r = g.next(); if (r.done) return r.value; } }
export const computeIR = (...args) => drain(commonSteps(...args));
export const computeSpaceIR = (...args) => drain(spaceSteps(...args));
export async function cooperativeRoomIR(kind, rate, args) {
  const g = kind === 'common' ? commonSteps(rate, ...args) : spaceSteps(rate, args[1], args[0]);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
    await new Promise(resolve => setTimeout(resolve, 0));
  }
}
