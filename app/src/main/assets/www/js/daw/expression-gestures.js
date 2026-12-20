// Pupitre 5.6 : gestes rapides d'expression orchestrale sur la timeline,
// dessin libre lissé et orchestration intelligente des articulations.
import { inst } from '../instruments.js';
import { BEATS_PER_BAR, phrasesOf, r6, autoValue } from './song.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const EXPRESSION_GESTURES = Object.freeze([
  { id: 'cresc', sym: '<', name: 'Crescendo', help: 'Montée fluide du doux au fort sur la zone choisie.' },
  { id: 'decresc', sym: '>', name: 'Decrescendo', help: 'Retombée maîtrisée et chaleureuse vers le piano.' },
  { id: 'swell', sym: '<>', name: 'Soufflet', help: 'Messa di voce : enfle vers le cœur puis s’éteint.' },
  { id: 'sfz', sym: 'sfz', name: 'Sforzando', help: 'Impact dramatique, chute immédiate puis remontée orchestrale.' },
  { id: 'arch', sym: '⌒', name: 'Phrasé auto', help: 'Sculpte une arche dynamique sur chaque phrase et son sommet mélodique.' },
  { id: 'breathe', sym: '∨', name: 'Respirations', help: 'Creuse de fines respirations d’archet ou de souffle avant les phrases et grands sauts.' },
  { id: 'climax', sym: '⚡', name: 'Climax', help: 'Montée en tension avec léger retenu juste avant l’apogée.' },
  { id: 'smooth', sym: '∿', name: 'Lisser', help: 'Adoucit la courbe existante et supprime les angles brusques.' },
]);

const CONTINUOUS_FAMS = new Set(['cordes', 'bois', 'cuivres', 'voix', 'epique']);
export function supportsLinkedMod(track) {
  if (!track || track.type === 'audio') return false;
  const I = inst(track.inst);
  return !!(I && CONTINUOUS_FAMS.has(I.fam));
}

function roundVal(v, min, max, step = false) {
  const c = clamp(v, min, max);
  if (step) return c >= (min + max) / 2 ? max : min;
  return Math.round(c * 1000) / 1000;
}

// Convertit une intensité normalisée u ∈ [0, 1] dans la plage du paramètre cible
function mapNorm(u, param, meta) {
  const { min, max, def } = meta;
  if (param === 'vol') {
    // Volume : plage musicale 0.25..1.12 autour de 1.0 sans couper à 0 ni saturer
    return roundVal(0.25 + clamp(u, 0, 1) * 0.87, min, max);
  }
  if (param === 'pan') {
    return roundVal((clamp(u, 0, 1) - 0.5) * 1.4, min, max);
  }
  if (param === 'pitch') {
    return roundVal(0.5 + (clamp(u, 0, 1) - 0.5) * 0.6, min, max);
  }
  if (param === 'sustain') {
    return u >= 0.45 ? 1 : 0;
  }
  if (param === 'emotion') {
    return roundVal(0.08 + clamp(u, 0, 1) * 0.88, min, max);
  }
  if (param === 'mod') {
    return roundVal(0.2 + clamp(u, 0, 1) * 0.76, min, max);
  }
  // expr / pressure par défaut : 0.26..0.98
  return roundVal(min + (0.24 + clamp(u, 0, 1) * 0.74) * (max - min), min, max, !!meta.step);
}

// Calcule la plage cible d'un geste sur la timeline (clip sélectionné, boucle, mesures, ou étendue des notes)
export function gestureTargetRange(song, track, { selClipId = null, barSel = null, cursor = 0 } = {}) {
  const bpb = BEATS_PER_BAR || 4;
  if (selClipId && track) {
    const clip = (track.clips || []).find(c => c.id === selClipId);
    if (clip && clip.len > 0) {
      return { from: r6(clip.start), to: r6(clip.start + clip.len), label: clip.name || 'Clip choisi' };
    }
  }
  const bsFrom = barSel ? (barSel.from ?? barSel.a) : null;
  const bsTo = barSel ? (barSel.to ?? barSel.b) : null;
  if (barSel && Number.isFinite(bsFrom) && Number.isFinite(bsTo) && bsTo > bsFrom) {
    return { from: r6(bsFrom * bpb), to: r6(bsTo * bpb), label: `Mes. ${bsFrom + 1}–${bsTo}` };
  }
  if (song?.loop?.on && song.loop.end > song.loop.start + 0.25) {
    return { from: r6(song.loop.start), to: r6(song.loop.end), label: 'Boucle' };
  }
  // Si un clip se trouve sous le curseur, on l'utilise en priorité
  if (track?.clips?.length) {
    const under = track.clips.find(c => cursor >= c.start - 1e-6 && cursor < c.start + c.len);
    if (under) return { from: r6(under.start), to: r6(under.start + under.len), label: under.name || 'Clip au curseur' };
    const start = Math.min(...track.clips.map(c => c.start));
    const end = Math.max(...track.clips.map(c => c.start + c.len));
    if (end > start + 0.25) return { from: r6(start), to: r6(end), label: 'Toute la piste' };
  }
  const from = r6(Math.floor(Math.max(0, cursor) / bpb) * bpb);
  const to = r6(Math.min((song?.bars || 8) * bpb, from + 2 * bpb));
  return { from, to: Math.max(from + bpb, to), label: '2 mesures' };
}

function cleanSorted(pts) {
  const sorted = pts.slice().sort((a, b) => a.b - b.b);
  const out = [];
  for (const p of sorted) {
    if (!Number.isFinite(p.b) || !Number.isFinite(p.v)) continue;
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev.b - p.b) < 0.025) out[out.length - 1] = { b: r6(p.b), v: p.v };
    else out.push({ b: r6(p.b), v: p.v });
  }
  return out;
}

/**
 * Applique un geste orchestral sur une courbe d'automation existante dans [from, to],
 * tout en préservant proprement les points extérieurs à la plage.
 */
export function applyGestureToCurve(existingPts, gestureId, {
  from = 0,
  to = 8,
  param = 'expr',
  meta = { min: 0, max: 1, def: 1 },
  track = null,
  intensity = 1,
} = {}) {
  const pts = cleanSorted(existingPts || []);
  const span = Math.max(0.5, to - from);
  const k = clamp(intensity, 0.25, 1.5);
  const before = pts.filter(p => p.b < from - 0.02);
  const after = pts.filter(p => p.b > to + 0.02);
  const inside = pts.filter(p => p.b >= from - 0.02 && p.b <= to + 0.02);
  const def = meta.def ?? 1;
  const valAt = u => mapNorm(clamp(0.5 + (u - 0.5) * k, 0, 1), param, meta);

  if (gestureId === 'smooth') {
    const src = inside.length >= 3 ? inside : pts;
    if (src.length < 3) return pts;
    const smoothed = src.map((p, i) => {
      if (i === 0 || i === src.length - 1) return { ...p };
      const v = src[i - 1].v * 0.24 + p.v * 0.52 + src[i + 1].v * 0.24;
      return { b: p.b, v: roundVal(v, meta.min, meta.max, !!meta.step) };
    });
    const reduced = simplifyFreehandPoints(smoothed, { min: meta.min, max: meta.max, tolerance: (meta.max - meta.min) * 0.018, step: 0.125 });
    return inside.length >= 3 ? cleanSorted([...before, ...reduced, ...after]) : reduced;
  }

  const gen = [];
  const sampleCurve = (count, fn) => {
    for (let i = 0; i <= count; i++) {
      const frac = i / count;
      gen.push({ b: r6(from + span * frac), v: valAt(fn(frac)) });
    }
  };

  if (gestureId === 'cresc') {
    // Courbe légèrement convexe (départ posé, accélération expressive vers la fin)
    sampleCurve(6, x => 0.18 + 0.8 * Math.pow(x, 1.35));
  } else if (gestureId === 'decresc') {
    // Retombée chaleureuse avec soutien harmonique au milieu
    sampleCurve(6, x => 0.94 - 0.78 * Math.pow(x, 0.85));
  } else if (gestureId === 'swell') {
    // Messa di voce orchestrale : apogée vers 56 %, retour doux
    sampleCurve(8, x => {
      const peak = 0.56;
      const shape = x <= peak
        ? Math.sin((x / peak) * (Math.PI / 2))
        : Math.cos(((x - peak) / (1 - peak)) * (Math.PI / 2));
      return 0.16 + 0.8 * Math.pow(Math.max(0, shape), 1.15);
    });
  } else if (gestureId === 'sfz') {
    // Impact immédiat, chute subite (subito piano), puis remontée dramatique
    const dropT = Math.min(0.35, span * 0.16);
    const holdT = Math.min(0.6, span * 0.28);
    gen.push(
      { b: r6(from), v: valAt(0.98) },
      { b: r6(from + dropT), v: valAt(0.18) },
      { b: r6(from + holdT), v: valAt(0.24) },
      { b: r6(from + span * 0.68), v: valAt(0.66) },
      { b: r6(to), v: valAt(0.95) },
    );
  } else if (gestureId === 'climax') {
    // Montée progressive, micro-respiration d'anticipation à 76 %, puis sommet à 92 %
    gen.push(
      { b: r6(from), v: valAt(0.26) },
      { b: r6(from + span * 0.35), v: valAt(0.46) },
      { b: r6(from + span * 0.62), v: valAt(0.68) },
      { b: r6(from + span * 0.76), v: valAt(0.54) },
      { b: r6(from + span * 0.92), v: valAt(1.0) },
      { b: r6(to), v: valAt(0.84) },
    );
  } else if (gestureId === 'arch' && track) {
    const phrases = phrasesOf(track).filter(ph => {
      const b0 = ph[0].b, b1 = Math.max(...ph.map(g => g.e));
      return b1 > from + 0.05 && b0 < to - 0.05;
    });
    if (!phrases.length) {
      return applyGestureToCurve(pts, 'swell', { from, to, param, meta, track, intensity });
    }
    for (const ph of phrases) {
      const b0 = Math.max(from, ph[0].b);
      const b1 = Math.min(to, Math.max(...ph.map(g => g.e)));
      if (b1 - b0 < 0.35) continue;
      // Sommet mélodique pondéré par hauteur et durée
      let peakG = ph[0], best = -Infinity;
      for (const g of ph) {
        const sc = g.m + 2.2 * Math.min(2, g.e - g.b);
        if (sc >= best) { best = sc; peakG = g; }
      }
      const bPeak = clamp(peakG.b + Math.min(0.6, (peakG.e - peakG.b) * 0.45), b0 + 0.12, b1 - 0.12);
      const bPre = b0 + (bPeak - b0) * 0.5;
      const bPost = bPeak + (b1 - bPeak) * 0.55;
      gen.push(
        { b: r6(b0), v: valAt(0.28) },
        { b: r6(bPre), v: valAt(0.62) },
        { b: r6(bPeak), v: valAt(0.92) },
        { b: r6(bPost), v: valAt(0.58) },
        { b: r6(b1), v: valAt(0.24) },
      );
    }
  } else if (gestureId === 'breathe' && track) {
    // Creuse des respirations réalistes avant chaque nouvelle phrase et avant les grands sauts ascendants (>= 5 st)
    const baseAt = b => pts.length ? autoValue(pts, b, def) : valAt(0.68);
    const breathBeats = [];
    const phrases = phrasesOf(track);
    phrases.forEach((ph, idx) => {
      const b0 = ph[0].b;
      if (idx > 0 && b0 > from + 0.2 && b0 < to - 0.1) breathBeats.push({ b: b0, depth: 0.24, width: 0.3 });
      for (let i = 1; i < ph.length; i++) {
        const prev = ph[i - 1], cur = ph[i];
        if (cur.b > from + 0.2 && cur.b < to - 0.1 && cur.m - prev.m >= 5 && cur.b - prev.b >= 0.35) {
          breathBeats.push({ b: cur.b, depth: 0.16, width: 0.22 });
        }
      }
    });
    if (!breathBeats.length) {
      // S'il n'y a pas encore de notes, place une respiration au milieu de la plage
      breathBeats.push({ b: r6(from + span * 0.5), depth: 0.22, width: 0.28 });
    }
    const basePts = inside.length ? inside.map(p => ({ ...p })) : [{ b: r6(from), v: baseAt(from) }, { b: r6(to), v: baseAt(to) }];
    const carved = [...basePts];
    for (const br of breathBeats) {
      const vBase = baseAt(br.b);
      const spanRange = meta.max - meta.min;
      const dipV = roundVal(vBase - br.depth * spanRange * k, meta.min, meta.max, !!meta.step);
      const recoverV = roundVal(Math.min(meta.max, vBase + 0.04 * spanRange * k), meta.min, meta.max, !!meta.step);
      carved.push(
        { b: r6(Math.max(from, br.b - br.width)), v: roundVal(vBase, meta.min, meta.max, !!meta.step) },
        { b: r6(Math.max(from, br.b - br.width * 0.32)), v: dipV },
        { b: r6(Math.min(to, br.b + 0.06)), v: recoverV },
      );
    }
    return cleanSorted([...before, ...carved, ...after]);
  }

  if (!gen.length) return pts;

  // Raccord doux avec la valeur précédente et suivante si des points existaient hors de la plage
  const result = [...before];
  if (before.length && from - before[before.length - 1].b > 0.15) {
    result.push({ b: r6(from - 0.08), v: autoValue(pts, from - 0.08, def) });
  }
  result.push(...gen);
  if (after.length && after[0].b - to > 0.15) {
    result.push({ b: r6(to + 0.08), v: autoValue(pts, to + 0.08, def) });
  }
  result.push(...after);
  return cleanSorted(result);
}

/**
 * Réduit et lisse les points capturés au doigt / stylet sur la lane d'automation
 * (algorithme de Ramer-Douglas-Peucker pondéré temps/valeur) pour garder un tracé
 * organique mais facile à retoucher point par point.
 */
export function simplifyFreehandPoints(rawPts, {
  min = 0,
  max = 1,
  step = 0.125,
  tolerance = null,
} = {}) {
  if (!rawPts?.length) return [];
  const span = Math.max(1e-6, max - min);
  const eps = tolerance ?? span * 0.022;
  // Quantifier légèrement en temps puis dédupliquer dans l'ordre chronologique
  const qPts = [];
  const sorted = rawPts.slice().sort((a, b) => a.b - b.b);
  for (const p of sorted) {
    const qb = Math.max(0, r6(Math.round(p.b / step) * step));
    const qv = roundVal(p.v, min, max);
    const prev = qPts[qPts.length - 1];
    if (prev && Math.abs(prev.b - qb) < 1e-4) prev.v = qv;
    else qPts.push({ b: qb, v: qv });
  }
  if (qPts.length <= 2) return qPts;

  // Petit lissage passe-bas avant décimation pour effacer le tremblement tactile
  const smooth = qPts.map((p, i) => {
    if (i === 0 || i === qPts.length - 1) return p;
    return { b: p.b, v: roundVal(qPts[i - 1].v * 0.22 + p.v * 0.56 + qPts[i + 1].v * 0.22, min, max) };
  });

  const rdp = (arr, a, b, out) => {
    const pa = arr[a], pb = arr[b];
    const db = Math.max(1e-6, pb.b - pa.b);
    let maxDist = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const pi = arr[i];
      const expected = pa.v + (pb.v - pa.v) * ((pi.b - pa.b) / db);
      const dist = Math.abs(pi.v - expected);
      if (dist > maxDist) { maxDist = dist; idx = i; }
    }
    if (maxDist > eps && idx > a && idx < b) {
      rdp(arr, a, idx, out);
      out.push(arr[idx]);
      rdp(arr, idx, b, out);
    }
  };

  const kept = [smooth[0]];
  rdp(smooth, 0, smooth.length - 1, kept);
  kept.push(smooth[smooth.length - 1]);
  return kept;
}

/**
 * Fusionne un tracé libre (dessiné entre minB et maxB) dans une courbe existante.
 */
export function mergeFreehandStroke(existingPts, rawStroke, opts = {}) {
  const simplified = simplifyFreehandPoints(rawStroke, opts);
  if (!simplified.length) return cleanSorted(existingPts || []);
  const a = simplified[0].b, b = simplified[simplified.length - 1].b;
  const outside = (existingPts || []).filter(p => p.b < a - 0.02 || p.b > b + 0.02);
  return cleanSorted([...outside, ...simplified]);
}

/**
 * Orchestre automatiquement les articulations d'un clip selon le caractère musical
 * (mélodie liée, notes longues gonflées, appuis métriques, passages rapides détachés).
 * Renvoie { notes, counts } sans toucher aux notes de percussion.
 */
export function autoOrchestrateArticulations(inputNotes, {
  instId = 'vln1',
  availableArts = [],
  beatsPerBar = BEATS_PER_BAR || 4,
  style = 'lyrique',
} = {}) {
  const I = instId ? inst(instId) : null;
  const fam = I?.fam || 'cordes';
  if (!inputNotes?.length || fam === 'percu' || I?.drum || I?.hits) {
    return { notes: (inputNotes || []).map(n => ({ ...n })), counts: {} };
  }
  const has = a => availableArts.includes(a);
  const notes = inputNotes.map(n => ({ ...n }));
  const sorted = notes.slice().sort((a, b) => a.t - b.t || a.m - b.m);
  const counts = {};
  const setArt = (n, a) => {
    if (a) { n.art = a; counts[a] = (counts[a] || 0) + 1; }
    else delete n.art;
  };

  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i];
    const prev = i > 0 ? sorted[i - 1] : null;
    const next = i + 1 < sorted.length ? sorted[i + 1] : null;
    const isChord = (prev && Math.abs(prev.t - n.t) < 0.03) || (next && Math.abs(next.t - n.t) < 0.03);
    const beatInBar = ((n.t % beatsPerBar) + beatsPerBar) % beatsPerBar;
    const downbeat = beatInBar < 0.06 || Math.abs(beatInBar - beatsPerBar) < 0.06;
    const gapNext = next ? next.t - (n.t + n.d) : 1;
    const intervalNext = next ? Math.abs(next.m - n.m) : 12;
    const vel = n.v ?? 0.75;

    if (style === 'intime') {
      if (n.d >= 2.5 && has('swell')) setArt(n, 'swell');
      else if (n.d >= 1.5 && vel < 0.65 && has('flaut')) setArt(n, 'flaut');
      else if (n.d >= 1.25 && has('tasto') && vel < 0.62) setArt(n, 'tasto');
      else if (!isChord && gapNext <= 0.12 && intervalNext <= 5 && has('leg')) setArt(n, 'leg');
      else if (n.d >= 0.75 && has('ten')) setArt(n, 'ten');
      else setArt(n, null);
    } else if (style === 'epique') {
      if (n.d >= 2.0 && vel >= 0.85 && fam === 'cuivres' && has('cuivre')) setArt(n, 'cuivre');
      else if (n.d >= 2.5 && has('cresc')) setArt(n, 'cresc');
      else if (downbeat && vel >= 0.85 && n.d <= 1.0 && has('marc')) setArt(n, 'marc');
      else if (n.d <= 0.35 && has('spic')) setArt(n, 'spic');
      else if (n.d <= 0.45 && has('stac')) setArt(n, 'stac');
      else if (downbeat && vel >= 0.8 && has('accent')) setArt(n, 'accent');
      else if (n.d >= 1.0 && has('ten')) setArt(n, 'ten');
      else setArt(n, null);
    } else {
      // lyrique (par défaut)
      if (n.d >= 3.0 && has('swell')) setArt(n, 'swell');
      else if (n.d <= 0.3 && gapNext > 0.08 && has('spic')) setArt(n, 'spic');
      else if (n.d <= 0.4 && gapNext > 0.1 && has('stac')) setArt(n, 'stac');
      else if (!isChord && gapNext <= 0.08 && intervalNext > 0 && intervalNext <= 5 && n.d >= 0.4 && has('leg')) setArt(n, 'leg');
      else if (n.d >= 1.5 && vel >= 0.82 && has('vib')) setArt(n, 'vib');
      else if (downbeat && n.d >= 0.75 && n.d < 2.0 && has('ten')) setArt(n, 'ten');
      else if (n.d >= 0.5 && n.d <= 1.25 && gapNext > 0.06 && gapNext < 0.3 && has('portato')) setArt(n, 'portato');
      else setArt(n, null);
    }
  }
  return { notes, counts };
}
