// 3-band Velvet Noise procedural studio IR with correlated low-band mono foundation,
// diffused early-reflection clusters, and optional 4-channel True-Stereo (LL, LR, RL, RR).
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
  const chCount = p.trueStereo ? 4 : 2;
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
  // Velvet noise cell size shrinks with higher diffusion (sparse organic reflections -> silky dense tail).
  const grid = Math.max(2, Math.round((1 - p.diffusion) * 22 + 4));

  // Strongly correlated low band (< 250 Hz) for tight bass/mono coherence;
  // fully decorrelated Velvet Noise mid/high bands for wide enveloping stereo space.
  const loCorr = 0.85;
  const loSide = Math.sqrt(1 - loCorr * loCorr);

  const sharedLow = new Float32Array(n);
  {
    let sS = 57193;
    const rndS = () => { sS ^= sS << 13; sS ^= sS >>> 17; sS ^= sS << 5; return (sS >>> 0) / 4294967296; };
    for (let base = 0; base < n; base += grid) {
      const pos = base + Math.min(grid - 1, Math.floor(rndS() * grid));
      if (pos < n) sharedLow[pos] = rndS() < 0.5 ? 1 : -1;
    }
    let loS = 0;
    for (let i = 0; i < n; i++) {
      loS += (sharedLow[i] - loS) * aL;
      sharedLow[i] = loS;
    }
  }

  const out = [];
  const erSpread = Math.max(0.6, Math.min(1.2, spread / 0.012));

  for (let c = 0; c < chCount; c++) {
    const d = new Float32Array(n);
    out.push(d);
    let seed = (57193 + Math.imul(c + 1, 1103515245)) | 1;
    const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };

    for (let base = 0; base < n; base += grid) {
      const pos = base + Math.min(grid - 1, Math.floor(rnd() * grid));
      if (pos < n) d[pos] = rnd() < 0.5 ? 1 : -1;
    }

    let lo = 0, mid = 0, mHp = 0, mLp = 0, hiHp = 0;
    let eL = 1, eM = 1, eH = 1;
    for (let i = 0; i < n; i++) {
      const x = d[i];
      lo += (x - lo) * aL;
      mid += (x - mid) * aM;
      mHp += (mid - mHp) * aL;
      mLp += ((mid - mHp) - mLp) * aM;
      const hRaw = x - mid;
      hiHp += (hRaw - hiHp) * aM;
      const onset = 1 - Math.exp(-i / (sr * rise));
      const lowBand = loCorr * sharedLow[i] + loSide * lo;
      d[i] = (lowBand * eL + mLp * eM + (hRaw - hiHp) * eH) * onset;
      eL *= kL;
      eM *= kM;
      eH *= kH;
    }

    if (taps > 0 && p.early > 0) {
      const isCross = chCount === 4 && (c === 1 || c === 2);
      const erScale = isCross ? 0.72 : 1;
      const isRight = (c & 1) === 1;
      [0.011, 0.019, 0.031, 0.047, 0.067, 0.089].forEach((t, j) => {
        const sign = j % 2 ? -1 : 1;
        const jitter = (rnd() - 0.5) * 0.0024;
        const sideW = (isRight ? (j % 2 === 1 ? 1.05 : 0.75) : (j % 2 === 0 ? 1.05 : 0.75));
        const g = p.early * erScale * (0.9 - j * 0.09) * taps * sign * sideW;
        addCluster(d, n, sr, t + jitter + (isRight ? spread * (j % 2 ? 0.6 : 1) : 0), g, erSpread, 0.78);
      });
    }

    let energy = 0;
    for (let i = 0; i < n; i++) {
      d[i] *= Math.min(1, (n - i) / (sr * 0.08));
      energy += d[i] * d[i];
    }
    const gain = (chCount === 4 ? 0.56 : 0.8) / Math.sqrt(Math.max(1e-12, energy));
    for (let i = 0; i < n; i++) d[i] *= gain;
  }
  return out;
}
