// Pupitre 5.5 : phrasé expressif et réalisme musical par famille d'instruments.
// Transforme des notes MIDI mécaniques en phrases vivantes (arches dynamiques, respirations,
// agogique, arpègement naturel des accords et courbes d'expression CC11 / modulation CC1).
import { inst } from '../instruments.js';
import { BEATS_PER_BAR, r6 } from './song.js';

export const PHRASE_STYLES = Object.freeze([
  {
    id: 'lyrique',
    name: 'Lyrique · Archet & souffle',
    help: 'Arches dynamiques vers le sommet de phrase, respirations avant les grands sauts et courbe d’expression CC11.',
  },
  {
    id: 'rubato',
    name: 'Rubato · Piano & soliste',
    help: 'Léger rubato agogique, voix supérieure mise en relief et léger arpègement naturel sur les accords.',
  },
  {
    id: 'epique',
    name: 'Épique · Ensemble & cuivres',
    help: 'Appui sur les temps forts, gonflement progressif sur les notes tenues et poids orchestral.',
  },
  {
    id: 'chambre',
    name: 'Chambre · Organique',
    help: 'Nuances fines selon la métrique et respirations naturelles entre incises, sans excès.',
  },
  {
    id: 'cinema',
    name: 'Cinéma · Messa di voce',
    help: 'Swells CC11 expressifs sur les notes tenues, arches CC1 vers les sommets et respirations naturelles.',
  },
]);

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Petit bruit déterministe à partir de la position et hauteur (reproductible, jamais chaotique).
function microDet(t, m, seed = 1) {
  const x = Math.sin(t * 12.9898 + m * 78.233 + seed * 37.719) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

// Regroupe une suite de notes triées en phrases séparées par des silences >= 0.45 temps ou toutes les 2 mesures.
function segmentPhrases(sorted, beatsPerBar = 4) {
  if (!sorted.length) return [];
  const phrases = [];
  let cur = [sorted[0]];
  let phraseEnd = sorted[0].t + sorted[0].d;
  let phraseStart = sorted[0].t;
  for (let i = 1; i < sorted.length; i++) {
    const n = sorted[i];
    const gap = n.t - phraseEnd;
    const span = n.t - phraseStart;
    if (gap >= 0.45 || span >= beatsPerBar * 2) {
      phrases.push(cur);
      cur = [n];
      phraseStart = n.t;
      phraseEnd = n.t + n.d;
    } else {
      cur.push(n);
      phraseEnd = Math.max(phraseEnd, n.t + n.d);
    }
  }
  phrases.push(cur);
  return phrases;
}

// Regroupe les notes simultanées (accords) dans une fenêtre de 0.03 temps.
function chordGroups(sorted) {
  const groups = [];
  for (const n of sorted) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(n.t - last[0].t) < 0.03) last.push(n);
    else groups.push([n]);
  }
  return groups;
}

/**
 * Applique un phrasé expressif non destructif (conserve rawT/rawV pour restauration à 0 %).
 * Retourne { notes, exprPoints, modPoints, stats } où les points CC sont en temps absolus (clipStart + t).
 */
export function expressivePhrase(inputNotes, {
  style = 'lyrique',
  clipStart = 0,
  clipLen = 16,
  instId = 'vln1',
  beatsPerBar = BEATS_PER_BAR || 4,
  amount = 0.75,
  withCurves = true,
} = {}) {
  const amt = clamp(Number.isFinite(amount) ? amount : 0.75, 0, 1);
  const I = instId ? inst(instId) : null;
  const fam = I?.fam || 'cordes';
  const isPerc = fam === 'percu' || !!I?.drum;
  const isBowedOrWind = ['cordes', 'bois', 'cuivres', 'voix'].includes(fam);

  const notes = (inputNotes || []).map(n => ({
    ...n,
    rawT: Number.isFinite(n.rawT) ? n.rawT : n.t,
    rawV: Number.isFinite(n.rawV) ? n.rawV : (n.v ?? 0.75),
    rawD: Number.isFinite(n.rawD) ? n.rawD : n.d,
  }));
  if (!notes.length || amt <= 0) {
    return { notes, exprPoints: [], modPoints: [], stats: { phrases: 0, breaths: 0, swells: 0 } };
  }

  const sorted = notes.slice().sort((a, b) => a.rawT - b.rawT || a.m - b.m);
  const phrases = segmentPhrases(sorted, beatsPerBar);
  const groups = chordGroups(sorted);
  const exprPoints = [];
  const modPoints = [];
  let breaths = 0, swells = 0;

  // 1. Voicing d'accords & arpègement léger (surtout piano/cordes pincées/rubato)
  for (const grp of groups) {
    if (grp.length < 2) continue;
    grp.sort((a, b) => a.m - b.m);
    const top = grp[grp.length - 1];
    const rollSpan = style === 'rubato' ? 0.036 * amt : fam === 'claviers' || fam === 'pincees' ? 0.022 * amt : 0.012 * amt;
    grp.forEach((n, idx) => {
      const frac = idx / Math.max(1, grp.length - 1);
      // Voix supérieure mise en valeur, voix intérieures légèrement adoucies
      const voiceBoost = n === top ? 0.07 * amt : idx === 0 ? 0.02 * amt : -0.05 * amt;
      n._vDelta = (n._vDelta || 0) + voiceBoost;
      if (!isPerc && rollSpan > 0.002) {
        n._tDelta = (n._tDelta || 0) + (frac - 0.35) * rollSpan;
      }
    });
  }

  // 2. Arches de phrasé, agogique et respirations naturelles
  for (const phrase of phrases) {
    if (!phrase.length) continue;
    const pStart = phrase[0].rawT;
    const pEnd = Math.max(...phrase.map(n => n.rawT + n.rawD));
    const pSpan = Math.max(0.25, pEnd - pStart);
    // Sommet mélodique de la phrase
    let apex = phrase[0];
    for (const n of phrase) if (n.m > apex.m || (n.m === apex.m && n.rawD > apex.rawD)) apex = n;
    const apexPos = clamp((apex.rawT - pStart) / pSpan, 0.25, 0.85);

    // Arche CC1 (modulation / vibrato) à l'échelle de la phrase vers le sommet mélodique pour le style cinéma
    if (style === 'cinema' && withCurves && isBowedOrWind && !isPerc && pSpan >= 1.25) {
      const pb0 = clipStart + pStart;
      const pbApex = clipStart + clamp(apex.rawT + Math.min(0.45, apex.rawD * 0.45), pStart + 0.08, Math.min(clipLen, pEnd));
      const pbEnd = clipStart + Math.min(clipLen, pEnd);
      const startM = clamp(0.28 + 0.08 * amt, 0.18, 0.55);
      const apexM = clamp(0.56 + 0.32 * amt, 0.42, 0.96);
      const endM = clamp(0.30 + 0.06 * amt, 0.18, 0.58);
      modPoints.push(
        { b: r6(pb0), v: +startM.toFixed(3) },
        { b: r6(pbApex), v: +apexM.toFixed(3) },
        { b: r6(pbEnd), v: +endM.toFixed(3) },
      );
    }

    for (let i = 0; i < phrase.length; i++) {
      const n = phrase[i];
      const prev = i > 0 ? phrase[i - 1] : null;
      const next = i + 1 < phrase.length ? phrase[i + 1] : null;
      const pos = clamp((n.rawT - pStart) / pSpan, 0, 1);

      // Courbe en arche centrée sur le sommet mélodique
      const arch = pos <= apexPos
        ? Math.sin((pos / Math.max(0.05, apexPos)) * (Math.PI / 2))
        : Math.cos(((pos - apexPos) / Math.max(0.05, 1 - apexPos)) * (Math.PI / 2));

      // Poids métrique (temps fort / temps faible)
      const beatInBar = ((n.rawT % beatsPerBar) + beatsPerBar) % beatsPerBar;
      const isDownbeat = beatInBar < 0.08 || Math.abs(beatInBar - beatsPerBar) < 0.08;
      const isHalfBeat = Math.abs(beatInBar - beatsPerBar / 2) < 0.08;
      const metricBoost = isDownbeat ? 0.05 : isHalfBeat ? 0.02 : -0.025;

      let vShift = 0;
      let tShift = 0;
      let dScale = 1;

      if (style === 'lyrique') {
        vShift = (arch - 0.45) * 0.22 * amt + metricBoost * 0.5 * amt;
        tShift = (n === apex ? 0.018 : (pos - 0.5) * 0.012) * amt;
        // Légère retenue + respiration avant un grand saut ascendant (>= 5 demi-tons)
        if (prev && Math.abs(n.rawT - prev.rawT) > 0.03 && n.m - prev.m >= 5) {
          tShift += 0.016 * amt;
          vShift += 0.05 * amt;
          if (prev.rawD > 0.35 && prev.rawT + prev.rawD >= n.rawT - 0.02) {
            prev._breathTrim = Math.max(prev._breathTrim || 0, Math.min(0.08, prev.rawD * 0.14) * amt);
            breaths++;
          }
        }
      } else if (style === 'cinema') {
        vShift = (arch - 0.44) * 0.26 * amt + metricBoost * 0.45 * amt;
        // Souple et retenu sur le sommet mélodique, léger élan avant l'apex
        tShift = (n === apex ? 0.022 : pos < apexPos ? (pos - 0.35) * 0.010 : (pos - apexPos) * 0.016) * amt;
        // Respiration expressive avant un grand saut ascendant (>= 4 demi-tons)
        if (prev && Math.abs(n.rawT - prev.rawT) > 0.03 && n.m - prev.m >= 4) {
          tShift += 0.014 * amt;
          vShift += 0.045 * amt;
          if (prev.rawD > 0.35 && prev.rawT + prev.rawD >= n.rawT - 0.03) {
            prev._breathTrim = Math.max(prev._breathTrim || 0, Math.min(0.09, prev.rawD * 0.14) * amt);
            breaths++;
          }
        }
        // Respiration naturelle en fin de phrase tenue
        if (!isPerc && !next && i === phrase.length - 1 && n.rawD >= 0.75) {
          n._breathTrim = Math.max(n._breathTrim || 0, Math.min(0.08, n.rawD * 0.08) * amt);
          breaths++;
        }
      } else if (style === 'rubato') {
        vShift = (arch - 0.42) * 0.24 * amt + metricBoost * 0.6 * amt;
        // Légère accélération vers le sommet puis retenue sur la résolution
        const rub = pos < apexPos ? -0.018 * Math.sin((pos / apexPos) * Math.PI) : 0.028 * ((pos - apexPos) / Math.max(0.1, 1 - apexPos));
        tShift = rub * amt;
        if (i === phrase.length - 1) dScale = 1 + 0.06 * amt;
      } else if (style === 'epique') {
        vShift = (arch - 0.35) * 0.18 * amt + metricBoost * 1.15 * amt;
        // Cuivres / graves légèrement posés au fond du temps pour l'assise
        tShift = (fam === 'cuivres' ? 0.014 : isDownbeat ? 0 : 0.008) * amt;
      } else {
        // chambre : nuances fines et régulières
        vShift = (arch - 0.48) * 0.14 * amt + metricBoost * 0.7 * amt;
        tShift = microDet(n.rawT, n.m, 3) * 0.012 * amt;
      }

      // Micro-humanisation organique déterministe
      vShift += microDet(n.rawT, n.m, 1) * (style === 'cinema' ? 0.022 : 0.028) * amt;
      if (!isPerc && n.rawT > 0.04) tShift += microDet(n.rawT, n.m, 2) * (style === 'cinema' ? 0.006 : 0.007) * amt;

      // Respiration subtile en fin de phrase (avant silence ou phrase suivante)
      if (!isPerc && !next && i === phrase.length - 1 && n.rawD >= 0.4) {
        vShift -= (style === 'cinema' ? 0.055 : 0.04) * amt;
      }

      n._vDelta = (n._vDelta || 0) + vShift;
      n._tDelta = (n._tDelta || 0) + tShift;
      n._dScale = dScale;

      // Gonflement CC11/CC1 sur les notes tenues des instruments à archet/vent
      if (style === 'cinema') {
        if (withCurves && isBowedOrWind && n.rawD >= 1.25) {
          const b0 = clipStart + n.rawT;
          const bRise = clipStart + n.rawT + n.rawD * 0.22;
          const bMid = clipStart + n.rawT + n.rawD * (n === apex ? 0.52 : 0.58);
          const bFall = clipStart + n.rawT + n.rawD * 0.84;
          const bEnd = clipStart + Math.min(clipLen, n.rawT + n.rawD);
          const isLast = i === phrase.length - 1;
          const baseE = clamp(0.46 + (arch - 0.35) * 0.16 * amt, 0.28, 0.72);
          const riseE = clamp(baseE + 0.15 * amt, 0.36, 0.88);
          const peakE = clamp(baseE + (n === apex ? 0.36 : 0.30) * amt, 0.52, 0.98);
          const fallE = clamp(baseE + (isLast ? 0.04 : 0.11) * amt, 0.32, 0.86);
          const tailE = clamp(baseE - (isLast ? 0.14 : 0.05) * amt, 0.24, 0.78);
          exprPoints.push(
            { b: r6(b0), v: +baseE.toFixed(3) },
            { b: r6(bRise), v: +riseE.toFixed(3) },
            { b: r6(bMid), v: +peakE.toFixed(3) },
            { b: r6(bFall), v: +fallE.toFixed(3) },
            { b: r6(bEnd), v: +tailE.toFixed(3) },
          );
          const baseM = clamp(0.30 + arch * 0.24 * amt, 0.18, 0.72);
          const peakM = clamp(baseM + (n === apex ? 0.30 : 0.22) * amt, 0.34, 0.96);
          modPoints.push(
            { b: r6(b0), v: +baseM.toFixed(3) },
            { b: r6(bMid), v: +peakM.toFixed(3) },
            { b: r6(bEnd), v: +(baseM * (isLast ? 0.84 : 0.92)).toFixed(3) },
          );
          swells++;
        }
      } else if (withCurves && isBowedOrWind && n.rawD >= 1.0) {
        const b0 = clipStart + n.rawT;
        const bMid = clipStart + n.rawT + n.rawD * (style === 'epique' ? 0.65 : 0.52);
        const bEnd = clipStart + Math.min(clipLen, n.rawT + n.rawD);
        const baseE = clamp(0.58 + (arch - 0.4) * 0.22 * amt, 0.35, 0.92);
        const peakE = clamp(baseE + (style === 'epique' ? 0.24 : 0.18) * amt, 0.45, 0.98);
        const tailE = clamp(baseE - (i === phrase.length - 1 ? 0.16 : 0.06) * amt, 0.32, 0.9);
        exprPoints.push({ b: r6(b0), v: +baseE.toFixed(3) }, { b: r6(bMid), v: +peakE.toFixed(3) }, { b: r6(bEnd), v: +tailE.toFixed(3) });
        const baseM = clamp(0.32 + arch * 0.28 * amt, 0.2, 0.85);
        const peakM = clamp(baseM + 0.18 * amt, 0.3, 0.95);
        modPoints.push({ b: r6(b0), v: +baseM.toFixed(3) }, { b: r6(bMid), v: +peakM.toFixed(3) }, { b: r6(bEnd), v: +(baseM * 0.92).toFixed(3) });
        swells++;
      }
    }
  }

  // 3. Application bornée sans jamais tronquer ni créer de coupure artificielle
  for (const n of notes) {
    const newT = n.rawT <= 0.02 ? n.rawT : clamp(n.rawT + (n._tDelta || 0), 0, Math.max(0, clipLen - 0.05));
    const trimmed = Math.max(0.12, n.rawD * (n._dScale || 1) - (n._breathTrim || 0));
    n.t = r6(newT);
    n.d = r6(Math.min(Math.max(0.08, clipLen - n.t), trimmed));
    n.v = Math.round(clamp(n.rawV + (n._vDelta || 0), 0.18, 1) * 100) / 100;
    delete n._vDelta;
    delete n._tDelta;
    delete n._dScale;
    delete n._breathTrim;
  }

  // Dédupliquer/trier les points CC générés
  const cleanCurve = pts => {
    pts.sort((a, b) => a.b - b.b);
    const out = [];
    for (const p of pts) {
      if (out.length && Math.abs(out[out.length - 1].b - p.b) < 0.03) out[out.length - 1] = p;
      else out.push(p);
    }
    return out;
  };

  return {
    notes,
    exprPoints: cleanCurve(exprPoints),
    modPoints: cleanCurve(modPoints),
    stats: { phrases: phrases.length, breaths, swells },
  };
}

export function restoreOriginalPhrase(inputNotes) {
  return (inputNotes || []).map(n => ({
    ...n,
    t: Number.isFinite(n.rawT) ? r6(n.rawT) : n.t,
    v: Number.isFinite(n.rawV) ? n.rawV : n.v,
    d: Number.isFinite(n.rawD) ? r6(n.rawD) : n.d,
  }));
}

const MAX_AUTO_POINTS = 50000;

function mergeAutoCurve(existing, generated, ranges) {
  const inRanges = b => ranges.some(([a, z]) => b >= a && b <= z);
  const kept = (existing || []).filter(p => Number.isFinite(p?.b) && !inRanges(p.b));
  const merged = kept.concat(generated).sort((a, b) => a.b - b.b);
  const out = [];
  for (const p of merged) {
    if (out.length && Math.abs(out[out.length - 1].b - p.b) < 0.025) out[out.length - 1] = p;
    else out.push(p);
  }
  if (out.length <= MAX_AUTO_POINTS) return out;
  const step = out.length / MAX_AUTO_POINTS;
  const bounded = [];
  for (let i = 0; i < MAX_AUTO_POINTS; i++) bounded.push(out[Math.floor(i * step)]);
  return bounded;
}

/**
 * Applique expressivePhrase de façon non destructive à tous les clips MIDI d'une piste
 * et fusionne proprement les courbes CC11/CC1 dans track.auto.expr / track.auto.mod.
 */
export function applyExpressivePhraseToTrack(song, trackId, styleId = 'cinema', { amount = 0.78, withCurves = true } = {}) {
  const track = song?.tracks?.find(t => t.id === trackId);
  if (!track) return { clips: 0, phrases: 0, swells: 0, breaths: 0 };
  const meterNum = parseInt(String(song?.meter || '').split('/')[0], 10);
  const beatsPerBar = Number.isFinite(meterNum) && meterNum > 0 ? meterNum : (BEATS_PER_BAR || 4);
  const style = PHRASE_STYLES.some(s => s.id === styleId) ? styleId : 'cinema';

  let clips = 0, phrases = 0, swells = 0, breaths = 0;
  const allExpr = [], allMod = [];
  const exprRanges = [], modRanges = [];

  for (const c of (track.clips || [])) {
    if (c.audio || !c.notes?.length) continue;
    const res = expressivePhrase(c.notes, {
      style,
      clipStart: c.start,
      clipLen: c.len,
      instId: track.inst,
      beatsPerBar,
      amount,
      withCurves,
    });
    c.notes = res.notes;
    clips++;
    phrases += res.stats.phrases;
    swells += res.stats.swells;
    breaths += res.stats.breaths;
    const range = [c.start - 1e-4, c.start + c.len + 1e-4];
    if (withCurves && res.exprPoints.length) {
      exprRanges.push(range);
      allExpr.push(...res.exprPoints);
    }
    if (withCurves && res.modPoints.length) {
      modRanges.push(range);
      allMod.push(...res.modPoints);
    }
  }

  if (withCurves && (allExpr.length || allMod.length)) {
    track.auto = track.auto || {};
    if (allExpr.length) track.auto.expr = mergeAutoCurve(track.auto.expr, allExpr, exprRanges);
    if (allMod.length) track.auto.mod = mergeAutoCurve(track.auto.mod, allMod, modRanges);
  }

  return { clips, phrases, swells, breaths };
}

