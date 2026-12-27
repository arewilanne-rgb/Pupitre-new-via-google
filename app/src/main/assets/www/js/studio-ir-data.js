// 3-band stereo studio impulse response with shared low-band mono foundation,
// decorrelated mid/high stereo field, and diffused early-reflection clusters.
const CLUSTER_OFFSETS = [
  [0, 0.56],
  [0.00085, 0.42],
  [0.0019, 0.30],
  [0.00315, 0.20],
];
const WALL_KERNEL = [0.10, 0.22, 0.36, 0.22, 0.10];

function addCluster(d, n, sr, tSec, gain, spread = 1, absorb = 0.78) {
  for (let m = 0; m < CLUSTER_OFFSETS.length; m++) {
    const [dt, w] = CLUSTER_OFFSETS[m];
    const center = Math.round((tSec + dt * spread) * sr);
    const amp = gain * w * Math.pow(absorb, m) * (m % 2 ? -0.9 : 1);
    if (center >= 2 && center < n - 2) {
      d[center - 2] += amp * WALL_KERNEL[0];
      d[center - 1] += amp * WALL_KERNEL[1];
      d[center]     += amp * WALL_KERNEL[2];
      d[center + 1] += amp * WALL_KERNEL[3];
      d[center + 2] += amp * WALL_KERNEL[4];
    } else if (center >= 0 && center < n) {
      d[center] += amp * WALL_KERNEL[2];
    }
  }
}

export function generateStudioIR(sr, p) {
  const seconds = Math.min(14, p.decay * Math.max(p.lowDecay, p.highDecay, 1) + 0.12);
  const n = Math.ceil(sr * seconds);
  const models = {
    pièce: [0.012, 0.003, 1],
    salle: [0.075, 0.015, 1],
    plaque: [0.006, 0.004, 0],
    chambre: [0.035, 0.008, 1],
    ambiante: [0.16, 0.02, 0.5],
  };
  const [rise, spread, taps] = models[p.model];

  const kL = Math.exp(-6.91 / (p.decay * p.lowDecay * sr));
  const kM = Math.exp(-6.91 / (p.decay * sr));
  const kH = Math.exp(-6.91 / (p.decay * p.highDecay * sr));
  const aL = 1 - Math.exp(-2 * Math.PI * 250 / sr);
  const aM = 1 - Math.exp(-2 * Math.PI * 2800 / sr);
  const density = 0.25 + 0.75 * p.diffusion;
  const stride = Math.max(1, Math.round(9 * (1 - p.diffusion)));

  // Strongly correlated low band (< 250 Hz) for tight bass/mono coherence;
  // fully decorrelated mid/high bands for wide enveloping stereo space.
  const loCorr = 0.85;
  const loSide = Math.sqrt(1 - loCorr * loCorr);

  const dL = new Float32Array(n);
  const dR = new Float32Array(n);

  let sS = 57193;
  let s0 = 0x5f3759df;
  let s1 = 0x9e3779b9;
  let loS = 0, lo0 = 0, mid0 = 0, mHp0 = 0, mLp0 = 0, hiHp0 = 0;
  let lo1 = 0, mid1 = 0, mHp1 = 0, mLp1 = 0, hiHp1 = 0;
  let eL = 1, eM = 1, eH = 1;

  for (let i = 0; i < n; i++) {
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

    lo1 += (x1 - lo1) * aL;
    mid1 += (x1 - mid1) * aM;
    mHp1 += (mid1 - mHp1) * aL;
    mLp1 += ((mid1 - mHp1) - mLp1) * aM;
    const hRaw1 = x1 - mid1;
    hiHp1 += (hRaw1 - hiHp1) * aM;

    const onset = 1 - Math.exp(-i / (sr * rise));
    const grain0 = (i % stride) === 0 ? 1 : 0;
    const grain1 = ((i + 31) % stride) === 0 ? 1 : 0;

    const lLow = loCorr * loS + loSide * lo0;
    const rLow = loCorr * loS + loSide * lo1;

    dL[i] = (lLow * eL + mLp0 * eM + (hRaw0 - hiHp0) * eH) * onset * (density + (1 - density) * grain0);
    dR[i] = (rLow * eL + mLp1 * eM + (hRaw1 - hiHp1) * eH) * onset * (density + (1 - density) * grain1);

    eL *= kL;
    eM *= kM;
    eH *= kH;
  }

  if (taps > 0 && p.early > 0) {
    const erSpread = Math.max(0.6, Math.min(1.2, spread / 0.012));
    [0.011, 0.019, 0.031, 0.047, 0.067, 0.089].forEach((t, j) => {
      const sign = j % 2 ? -1 : 1;
      const g = p.early * (0.9 - j * 0.09) * taps * sign;
      addCluster(dL, n, sr, t, g * (j % 2 === 0 ? 1.05 : 0.75), erSpread, 0.78);
      addCluster(dR, n, sr, t + spread * (j % 2 ? 0.6 : 1), g * (j % 2 === 1 ? 1.05 : 0.75), erSpread, 0.78);
    });
  }

  const out = [dL, dR];
  for (let c = 0; c < 2; c++) {
    const d = out[c];
    let energy = 0;
    for (let i = 0; i < n; i++) {
      d[i] *= Math.min(1, (n - i) / (sr * 0.08));
      energy += d[i] * d[i];
    }
    const gain = 0.8 / Math.sqrt(Math.max(1e-12, energy));
    for (let i = 0; i < n; i++) d[i] *= gain;
  }
  return out;
}
