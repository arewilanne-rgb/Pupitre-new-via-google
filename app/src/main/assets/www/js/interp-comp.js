// 3.29.40 : la lecture d'un échantillon à une autre vitesse que 1 (transposition, banque 44,1 kHz sur une sortie
// 48 kHz) passe par une interpolation linéaire, dans Chromium (export) comme dans le moteur natif. Elle atténue les
// aigus selon sinc²(f/F), F = fréquence de l'échantillon × vitesse : −3 dB à 14 kHz et −6 dB à 20 kHz pour une banque
// 44,1 kHz jouée à 48 kHz (mesuré dans Chromium : −2,8 et −5,9 dB). Un plateau aigu par voix rend ces aigus ; ses
// réglages (fréquence/F, gain) sont ajustés hors ligne selon u = F / fréquence de sortie (écart ≤ 0,5 dB jusqu'à 18 kHz, la zone audible qui compte ; un peu moins de correction au-delà).
// Lecture exacte (même fréquence, vitesse 1) : rien. Au-delà de u = 2, la perte est sous 1,3 dB : rien.
// Table : u, fréquence/F, gain (dB) ; plateau « highshelf » Web Audio (pente 1), ajusté par minimax (scipy).
const INTERP_COMP=[[.25,.3195,6.7],[.3,.3166,6.586],[.35,.3134,6.459],[.4,.3101,6.323],[.45,.3066,6.181],[.5,.3031,6.036],[.6,.2963,5.746],[.7,.2903,5.471],[.8,.2853,5.222],[.9,.2796,4.935],[.95,.2643,4.392],[1,.2505,3.936],[1.06,.2359,3.479],[1.12,.2229,3.099],[1.2,.2077,2.683],[1.35,.1842,2.102],[1.5,.1655,1.693],[1.7,.1458,1.311],[2,.1237,.942]];
export function interpComp(srcRate,rate,outRate){
 if(!(srcRate>0&&rate>0&&outRate>0))return null;if(srcRate===outRate&&Math.abs(rate-1)<1e-9)return null;
 const F=srcRate*rate,u=Math.max(.25,F/outRate);if(u>2)return null;
 let i=0;while(i<INTERP_COMP.length-2&&INTERP_COMP[i+1][0]<u)i++;const [u0,c0,g0]=INTERP_COMP[i],[u1,c1,g1]=INTERP_COMP[i+1],w=Math.max(0,Math.min(1,(u-u0)/(u1-u0)));
 const fc=(c0+(c1-c0)*w)*F;if(fc>=outRate*.49)return null;return{fc,g:g0+(g1-g0)*w};
}
export function compShelf(c,comp){const f=c.createBiquadFilter();f.type='highshelf';f.frequency.value=comp.fc;f.gain.value=comp.g;return f;}

// 3.29.41 (Lot 9) : interpolation cubique Hermite 4 points et compensation timbrale/attaque selon la transposition.
export function hermite4(y0, y1, y2, y3, t) {
  const c0 = y1;
  const c1 = 0.5 * (y2 - y0);
  const c2 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
  const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
  return ((c3 * t + c2) * t + c1) * t + c0;
}

export function sampleChannelHermite(data, pos, { loop = false, loopStart = 0, loopEnd = 0 } = {}) {
  const len = data?.length || 0;
  if (!len) return 0;
  const i0 = Math.floor(pos);
  const t = pos - i0;
  const idx = k => {
    if (loop && loopEnd > loopStart) {
      const span = loopEnd - loopStart;
      if (k >= loopEnd) return loopStart + ((k - loopStart) % span + span) % span;
      if (k < loopStart && i0 >= loopStart) return loopStart + ((k - loopStart) % span + span) % span;
    }
    return k < 0 ? 0 : k >= len ? len - 1 : k;
  };
  return hermite4(data[idx(i0 - 1)], data[idx(i0)], data[idx(i0 + 1)], data[idx(i0 + 2)], t);
}

// Compensation timbrale et d'attaque selon l'écart au rootNote (semitoneDelta = midi - root) :
// - Étiré vers le haut (semitoneDelta > +2) :
//   * Atténuation du haut du spectre : -0.6 dB / demi-ton au-dessus de +4 (plafonné à -2.0 dB)
//   * Allongement de l'attaque : +1.5 ms / demi-ton au-dessus de +2
// - Étiré vers le bas (semitoneDelta < -3) :
//   * Renfort de présence autour de 2.8 kHz : +0.4 dB / demi-ton sous -3 (plafonné à +3.5 dB)
export function transpositionCompensation(semitoneDelta) {
  const d = Number.isFinite(semitoneDelta) ? semitoneDelta : 0;
  if (d > 2) {
    const over = d - 2;
    return {
      active: true,
      highShelfDb: -Math.min(2, Math.max(0, d - 4) * 0.6),
      highShelfHz: 4500,
      presenceDb: 0,
      presenceHz: 2800,
      presenceQ: 1.0,
      attackAddSec: over * 0.0015,
    };
  }
  if (d < -3) {
    const under = -3 - d;
    return {
      active: true,
      highShelfDb: 0,
      highShelfHz: 4500,
      presenceDb: Math.min(3.5, under * 0.4),
      presenceHz: 2800,
      presenceQ: 1.0,
      attackAddSec: 0,
    };
  }
  return {
    active: false,
    highShelfDb: 0,
    highShelfHz: 4500,
    presenceDb: 0,
    presenceHz: 2800,
    presenceQ: 1.0,
    attackAddSec: 0,
  };
}



