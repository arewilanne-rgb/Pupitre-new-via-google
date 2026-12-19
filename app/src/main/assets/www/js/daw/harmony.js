// Extensions pour le Studio. Les identifiants de triades restent compatibles avec l’École.
import { chordById, getKey, scaleNotes, noteName } from '../theory.js';

export const EXTENSIONS = [
  { value:'', label:'Triade' }, { value:'7', label:'7e' }, { value:'9', label:'9e' },
  { value:'add9', label:'Add9' }, { value:'6', label:'6te' },
  { value:'sus2', label:'Sus2' }, { value:'sus4', label:'Sus4' },
];

// 5.5 (Lot 3 item 15) : 8 couleurs harmoniques cinématographiques avec explication musicale.
export const HARMONIC_COLORS = Object.freeze([
  { id: 'neoclassique', nom: 'Néoclassique', aide: 'Pédale de tonique et accords add9/sus2 lumineux : tension douce, clarté intime.', exts: ['add9', 'sus2', 'add9', ''] },
  { id: 'fantastique', nom: 'Fantastique', aide: 'Accords majeurs avec 7e majeure et emprunts lydiens : sensation d’émerveillement suspendu.', exts: ['7', 'add9', '7', 'sus2'] },
  { id: 'nordique', nom: 'Nordique', aide: 'Quintes ouvertes, sus2/sus4 et basse tenue : ampleur minérale et souffle froid.', exts: ['sus2', 'sus4', '', 'sus2'] },
  { id: 'tragique', nom: 'Tragique', aide: 'Renversements serrés, 6tes et résolutions retardées : poids dramatique et gravité.', exts: ['', '6', '7', 'sus4'] },
  { id: 'aventure', nom: 'Aventure', aide: 'Accords droits ouverts et 9es héroïques : élan clair et projection orchestrale.', exts: ['', 'add9', '', '9'] },
  { id: 'horreur', nom: 'Horreur psychologique', aide: 'Frotti de seconde, 7es tendues et pédales instables : inquiétude sans saturation.', exts: ['7', 'sus2', '7', 'sus4'] },
  { id: 'scifi', nom: 'Science-fiction', aide: 'Empilements de quartes, sus2 et 9es aériennes : espace abstrait et vaste.', exts: ['sus2', '9', 'sus4', 'add9'] },
  { id: 'sacree', nom: 'Sacrée', aide: 'Conduite vocale serrée, suspensions 4–3 et plagalité : recueillement choral.', exts: ['sus4', '', '6', ''] },
]);

const pc = m => ((m % 12) + 12) % 12;
const PCS_CACHE = new Map();
function keyPcs(key) { let v = PCS_CACHE.get(key.id); if (!v) { v = [...new Set(scaleNotes(key, 'key', 0, 127, false).map(pc))]; PCS_CACHE.set(key.id, v); } return v; }
export function resolveChord(entry, keyOrId) {
  if (!entry) return null;
  const key = typeof keyOrId === 'string' ? getKey(keyOrId) : keyOrId;
  const base = chordById(key, entry.id);
  if (!base) return null;
  const extension = EXTENSIONS.some(e => e.value === entry.ext) ? (entry.ext || '') : '';
  const octave = base.rootPc + 60;
  const scalePcs = keyPcs(key);
  // Chercher les degrés par leur distance montante, indépendamment de la tonique.
  const degrees = scalePcs.map(p => ({ p, d:pc(p-base.rootPc) })).sort((a,b)=>a.d-b.d);
  const at = n => degrees[n % 7]?.p ?? pc(base.rootPc + [0,2,4,5,7,9,11][n % 7]);
  let pcs = base.pcs.slice();
  let suffix = extension;
  if (extension === 'sus2' || extension === 'sus4') { pcs[1] = pc(base.rootPc + (extension === 'sus2' ? 2 : 5)); }
  else {
    if (extension === '7' || extension === '9') { pcs.push(at(6)); suffix = (pc(at(6)-base.rootPc) === 11 ? 'maj' : '') + extension; }
    if (extension === '9' || extension === 'add9') pcs.push(pc(base.rootPc+2));
    if (extension === '6') pcs.push(pc(base.rootPc+9));
  }
  pcs = [...new Set(pcs)];
  const inversion = Math.min(pcs.length-1, Math.max(0, Math.trunc(entry.inv || 0)));
  const bassPc = pcs[inversion];
  const name = (base.quality==='dim' && ['7','9'].includes(extension) && pc(at(6)-base.rootPc)===10 ? base.tones[0].name+'ø'+extension : base.name + suffix) + (inversion ? '/' + noteName(octave + pc(bassPc-base.rootPc),key,false) : '');
  return { ...base, pcs, ext:extension, inv:inversion, bassPc, name, roman:base.roman + (extension ? '('+extension+')' : '') };
}

function nearestMidi(pitchClass, target, low, high) {
  let best = low, bestDist = Infinity;
  for (let m = low; m <= high; m++) {
    if (pc(m) !== pitchClass) continue;
    const d = Math.abs(m - target);
    if (d < bestDist) { bestDist = d; best = m; }
  }
  return best;
}

function enumerateUpperVoicings(pcs, low, high, includeOpen = false) {
  const uniq = [...new Set(pcs.map(pc))].sort((a, b) => a - b);
  const n = uniq.length;
  if (!n) return [];
  const cands = [];
  const seen = new Set();
  const add = arr => {
    if (arr[0] < low || arr[arr.length - 1] > high) return;
    const k = arr.join(',');
    if (!seen.has(k)) { seen.add(k); cands.push(arr); }
  };
  for (let inv = 0; inv < n; inv++) {
    for (let oct = 2; oct <= 7; oct++) {
      const start = oct * 12 + uniq[inv];
      if (start < low - 12 || start > high) continue;
      const stack = [start];
      for (let i = 1; i < n; i++) {
        const p = uniq[(inv + i) % n];
        let m = stack[stack.length - 1] + 1;
        while (pc(m) !== p) m++;
        stack.push(m);
      }
      add(stack);
      if (includeOpen && n >= 3) {
        const open = stack.slice();
        open[open.length - 1] += 12;
        add(open);
        if (n >= 3) {
          const drop = [stack[0], ...stack.slice(1).map((x, idx) => idx === 0 ? x + 12 : x)].sort((a, b) => a - b);
          add(drop);
        }
      }
    }
  }
  return cands;
}

function voiceStepCost(prevUpper, cand) {
  if (!prevUpper.length) return 0;
  if (prevUpper.length === cand.length) {
    let s = 0;
    for (let i = 0; i < cand.length; i++) s += Math.abs(cand[i] - prevUpper[i]);
    return s;
  }
  let s = 0;
  for (const m of cand) s += Math.min(...prevUpper.map(p => Math.abs(m - p)));
  return s;
}

// Coût cumulé de déplacement des voix supérieures (en demi-tons).
export function voiceLeadingCost(voicings) {
  let total = 0;
  for (let i = 1; i < voicings.length; i++) {
    total += voiceStepCost(voicings[i - 1].slice(1), voicings[i].slice(1));
  }
  return total;
}

// 5.5 (Lot 3 item 14) : conduite des voix optimisée (notes communes, tessiture, renversements,
// basse indépendante, mouvement contraire, choix entre 'smooth' et 'dramatic').
export function chordVoicings(chords, { style = 'smooth', center = 65, low = 48, high = 88 } = {}) {
  let prevBass = 43;
  let prevUpper = [];
  const dramatic = style === 'dramatic';
  return chords.map((ch, idx) => {
    const bassTarget = idx === 0 ? 43 : prevBass;
    const bass = nearestMidi(ch.bassPc ?? ch.rootPc, bassTarget, 28, 55);
    const upperLow = Math.max(low, bass + 7);
    const cands = enumerateUpperVoicings(ch.pcs, upperLow, high, dramatic);
    let chosen;
    if (!cands.length) {
      const fallback = ch.pcs.map((p, i) => nearestMidi(p, prevUpper[i] ?? (center - 4 + i * 4), upperLow, high)).sort((a, b) => a - b);
      chosen = fallback;
    } else if (idx === 0) {
      // Premier accord : position fondamentale privilégiée autour du centre de tessiture
      const rootPc = pc(ch.rootPc ?? ch.pcs[0]);
      chosen = cands.reduce((best, c) => {
        const mean = c.reduce((a, b) => a + b, 0) / c.length;
        const rootPenalty = pc(c[0]) === rootPc ? 0 : 4;
        const spanPenalty = (c[c.length - 1] - c[0]) > (dramatic ? 19 : 12) ? 3 : 0;
        const sc = Math.abs(mean - center) + rootPenalty + spanPenalty;
        return sc < best.sc ? { sc, c } : best;
      }, { sc: Infinity, c: cands[0] }).c;
    } else {
      const bassDir = Math.sign(bass - prevBass);
      const prevMean = prevUpper.reduce((a, b) => a + b, 0) / prevUpper.length;
      chosen = cands.reduce((best, c) => {
        const move = voiceStepCost(prevUpper, c);
        const mean = c.reduce((a, b) => a + b, 0) / c.length;
        const upperDir = Math.sign(mean - prevMean);
        const common = c.filter(m => prevUpper.includes(m)).length;
        const contrary = bassDir !== 0 && upperDir !== 0 && bassDir !== upperDir ? 1 : 0;
        let sc;
        if (dramatic) {
          // Mouvement dramatique : privilégie les élans contraires et l'ouverture de registre
          const leap = Math.abs(mean - prevMean);
          sc = Math.abs(leap - 5) * 1.1 + Math.abs(mean - (center + 2)) * 0.25 - contrary * 2.2 - common * 0.1 + move * 0.15;
        } else {
          // Conduite fluide : minimise strictement le déplacement total, favorise les notes communes et le mouvement contraire
          sc = move - common * 0.18 - contrary * 0.15 + Math.abs(mean - center) * 0.06;
        }
        return sc < best.sc ? { sc, c } : best;
      }, { sc: Infinity, c: cands[0] }).c;
    }
    prevBass = bass;
    prevUpper = chosen;
    return [bass, ...chosen];
  });
}

// Applique une couleur harmonique nommée à une suite d'entrées d'accords (sans muter l'original).
export function applyHarmonicColor(entries, colorId, keyOrId) {
  const color = HARMONIC_COLORS.find(c => c.id === colorId) || HARMONIC_COLORS[0];
  const key = typeof keyOrId === 'string' ? getKey(keyOrId) : keyOrId;
  const resolved = entries.map((e, i) => {
    const ext = color.exts[i % color.exts.length];
    const next = { ...e, ext: e.ext || ext };
    if (color.id === 'tragique' && i % 2 === 1 && !e.inv) next.inv = 1;
    if (color.id === 'sacree' && i === entries.length - 1) next.ext = '';
    return resolveChord(next, key) || resolveChord(e, key);
  }).filter(Boolean);
  return { color, chords: resolved, voicings: chordVoicings(resolved, { style: color.id === 'aventure' || color.id === 'epique' ? 'dramatic' : 'smooth' }) };
}
