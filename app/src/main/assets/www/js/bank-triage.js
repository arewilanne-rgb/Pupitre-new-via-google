import { probableDuplicates } from './bank-config.js';
import { bankCoverage } from './bank-coverage.js';
import { qualityKey } from './instrument-quality.js';

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Collecte tous les identifiants d'instruments référencés par un projet (studio, pistes gelées, ateliers)
export function projectInstrumentIds(project) {
  const ids = new Set();
  if (!project || typeof project !== 'object') return ids;
  const add = id => { if (typeof id === 'string' && id) ids.add(id); };
  for (const t of project.song?.tracks || []) {
    if (!t) continue;
    add(t.inst);
    if (t.artMap && typeof t.artMap === 'object') Object.values(t.artMap).forEach(add);
    const orig = t.freeze?.original;
    if (orig) {
      add(orig.inst);
      if (orig.artMap && typeof orig.artMap === 'object') Object.values(orig.artMap).forEach(add);
    }
  }
  add(project.melodyInst);
  add(project.padInst);
  for (const l of Object.values(project.layers || {})) {
    if (!l) continue;
    add(l.inst);
    add(l.dbl);
  }
  for (const t of project.tracks || []) add(t?.inst);
  for (const s of project.arr?.sections || []) add(s?.theme);
  return ids;
}

// Vérifie si une banque est utilisée dans le projet ouvert ou dans le carnet
export function collectPackUsage(pack, { project = null, carnet = [] } = {}) {
  const instIds = new Set((pack?.instruments || []).map(I => I.id));
  const currentTracks = (project?.song?.tracks || []).filter(t => {
    if (!t) return false;
    if (instIds.has(t.inst)) return true;
    if (Object.values(t.artMap || {}).some(id => instIds.has(id))) return true;
    const orig = t.freeze?.original;
    if (orig && (instIds.has(orig.inst) || Object.values(orig.artMap || {}).some(id => instIds.has(id)))) return true;
    return false;
  }).length;
  const currentProjectIds = projectInstrumentIds(project);
  let currentOther = 0;
  for (const id of instIds) if (currentProjectIds.has(id)) currentOther++;
  const carnetProjects = [];
  const seenNames = new Set();
  for (const p of Array.isArray(carnet) ? carnet : []) {
    const usedIds = projectInstrumentIds(p);
    let hit = false;
    for (const id of instIds) { if (usedIds.has(id)) { hit = true; break; } }
    if (hit) {
      const label = String(p?.name || 'Morceau du carnet').trim();
      if (!seenNames.has(label)) { seenNames.add(label); carnetProjects.push(label); }
    }
  }
  const inCurrent = currentTracks > 0 || currentOther > 0;
  const inUse = inCurrent || carnetProjects.length > 0;
  return { currentTracks, inCurrent, carnetProjects, inUse };
}

function isPercussiveInstrument(I, entry) {
  if (!I) return false;
  if (I.drum || I.hits || I.kit || I.drumNames) return true;
  if (I.fam === 'percu' || I.fam === 'epique') return true;
  if (entry?.profile?.kind === 'drum') return true;
  return /\b(drum|drums|perc|kit|taiko|timp|cymbal|snare|kick|impact|hit|hits|sfx|fx|riser|boom|slam|whoosh)\b/i.test(I.nom || '');
}

function isSustainedFamily(I, entry) {
  const fam = I?.fam;
  if (['cordes', 'bois', 'cuivres', 'voix', 'synthe'].includes(fam)) return true;
  if (['strings', 'winds', 'brass', 'choir', 'pad', 'organ'].includes(entry?.profile?.kind)) return true;
  return /\b(violin|violon|viola|cello|violoncelle|bass|string|corde|flute|oboe|clarinet|horn|brass|trumpet|trombone|choir|choeur|voice|vox|pad|drone|organ|orgue)\b/i.test(I?.nom || '');
}

function velocityLayerCount(regions) {
  if (!regions.length) return 0;
  const bands = new Set(regions.map(r => `${r.lovel ?? 0}-${r.hivel ?? 127}`));
  return bands.size;
}

function median(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Analyse structurelle et qualité objective d'un instrument d'une banque importée
export function analyzePackInstrument(I, entry, { packBytes = 0, instrumentCount = 1 } = {}) {
  const issues = [];
  let score = 74;
  let broken = false;

  if (!I || I.missing) {
    return {
      score: 0,
      broken: true,
      playableRegions: 0,
      uniqueRoots: 0,
      velLayers: 0,
      roundRobins: 1,
      sampleRate: null,
      coveragePct: 0,
      issues: ['Instrument manquant ou illisible'],
    };
  }

  if (Array.isArray(I.stack) && I.stack.length) {
    return {
      score: 72,
      broken: false,
      playableRegions: I.stack.length,
      uniqueRoots: I.stack.length,
      velLayers: 1,
      roundRobins: 1,
      sampleRate: null,
      coveragePct: 100,
      issues: [],
    };
  }

  if (!entry) {
    return {
      score: 5,
      broken: true,
      playableRegions: 0,
      uniqueRoots: 0,
      velLayers: 0,
      roundRobins: 1,
      sampleRate: null,
      coveragePct: 0,
      issues: ['Aucun fichier audio associé'],
    };
  }

  const percussive = isPercussiveInstrument(I, entry);
  const sustained = !percussive && isSustainedFamily(I, entry);
  const allRegions = Array.isArray(entry.regions) ? entry.regions : [];
  const playable = allRegions.filter(r => r && r.art !== '__ir' && !r.recordedInterval && (!r.trigger || r.trigger === 'attack'));
  const keys = Array.isArray(entry.keys) ? entry.keys : [];
  const range = Array.isArray(I.comfort) && I.comfort.length === 2 ? I.comfort : (Array.isArray(I.range) && I.range.length === 2 ? I.range : [48, 72]);
  const span = Math.max(1, (range[1] ?? 72) - (range[0] ?? 48));

  const uniqueRoots = playable.length
    ? new Set(playable.map(r => r.root)).size
    : new Set(keys).size;
  const playableCount = playable.length || keys.length;

  if (playableCount === 0) {
    return {
      score: 0,
      broken: true,
      playableRegions: 0,
      uniqueRoots: 0,
      velLayers: 0,
      roundRobins: 1,
      sampleRate: null,
      coveragePct: 0,
      issues: ['Aucune zone jouable'],
    };
  }

  const velLayers = playable.length ? velocityLayerCount(playable) : 1;
  const roundRobins = playable.length ? Math.max(1, ...playable.map(r => r.rrLength || 1)) : 1;
  const sampleRates = playable.map(r => r.sampleRate).filter(x => Number.isFinite(x) && x > 0);
  const minSampleRate = sampleRates.length ? Math.min(...sampleRates) : null;
  const bitDepths = playable.map(r => r.bitDepth).filter(x => Number.isFinite(x) && x > 0);
  const minBitDepth = bitDepths.length ? Math.min(...bitDepths) : null;
  const allMono = playable.length > 0 && playable.every(r => r.channels === 1);
  const hasLoop = playable.some(r => typeof r.loopMode === 'string' && r.loopMode.startsWith('loop_'));

  const durations = playable
    .map(r => {
      const sr = r.sampleRate || 44100;
      const len = Math.max(0, (r.end ?? r.frames ?? 0) - (r.offset || 0));
      return len > 0 ? len / sr : 0;
    })
    .filter(d => d > 0);
  const medDuration = median(durations);

  // Vérification de la couverture structurelle sur la tessiture de confort
  let coveragePct = 100;
  let stretchedRatio = 0;
  let missingRatio = 0;
  let shortRatio = 0;
  if (!percussive && (playable.length || keys.length)) {
    const cov = bankCoverage(entry, range);
    const totalNotes = Math.max(1, cov.notes.length);
    const goodCount = cov.notes.filter(n => n.status === 'covered' || n.status === 'legacy').length;
    coveragePct = Math.round((goodCount / totalNotes) * 100);
    stretchedRatio = cov.notes.filter(n => n.status === 'stretched').length / totalNotes;
    missingRatio = cov.notes.filter(n => n.status === 'missing' || n.status === 'partial').length / totalNotes;
    shortRatio = cov.notes.filter(n => n.status === 'short').length / totalNotes;
  }

  // 1. Nombre d'échantillons / étirement excessif
  if (!percussive) {
    if (uniqueRoots <= 1 && span >= 16) {
      score -= 42;
      issues.push('1 seul échantillon étiré sur toute la tessiture');
    } else if (uniqueRoots <= 2 && span >= 20) {
      score -= 32;
      issues.push('Seulement 2 notes enregistrées, très fort étirement');
    } else if (uniqueRoots <= 4 && span >= 30) {
      score -= 22;
      issues.push('Très peu de notes enregistrées (fort étirement)');
    } else if (span / Math.max(1, uniqueRoots) > 6 && uniqueRoots < 8) {
      score -= 14;
      issues.push('Échantillons très espacés');
    }
  } else if (playableCount <= 1) {
    score -= 18;
    issues.push('Un seul coup enregistré');
  }

  // 2. Couverture réelle (trous / étirements / prises trop courtes)
  if (!percussive) {
    if (missingRatio >= 0.45) {
      score -= 28;
      issues.push('Nombreuses notes sans échantillon dans sa tessiture');
    } else if (missingRatio >= 0.2) {
      score -= 12;
      issues.push('Registre partiellement incomplet');
    }
    if (stretchedRatio >= 0.65 && uniqueRoots > 1) {
      score -= 16;
      issues.push('Majorité des notes fortement transposées');
    }
    if (sustained && !hasLoop && medDuration !== null && medDuration < 1.1) {
      score -= 22;
      issues.push('Prises très courtes sans boucle pour un instrument tenu');
    } else if (sustained && shortRatio >= 0.5) {
      score -= 16;
      issues.push('Tenues inférieures à 1 s sans boucle');
    }
  }

  // 3. Qualité technique des échantillons (fréquence, résolution, silence)
  if (minSampleRate !== null && minSampleRate < 24000) {
    score -= 30;
    issues.push(`Fréquence très basse (${Math.round(minSampleRate / 1000)} kHz)`);
  } else if (minSampleRate !== null && minSampleRate < 38000) {
    score -= 16;
    issues.push(`Fréquence réduite (${Math.round(minSampleRate / 1000)} kHz)`);
  }
  if (minBitDepth !== null && minBitDepth <= 8) {
    score -= 26;
    issues.push('Résolution audio 8 bits très dégradée');
  }
  if (playable.length && playable.every(r => r.sustain === 0 && !r.decay)) {
    score -= 45;
    broken = true;
    issues.push('Enveloppe silencieuse (sustain et decay à zéro)');
  }

  // 4. Dynamique, richesse et poids des données
  const bytesPerInst = instrumentCount > 0 ? packBytes / instrumentCount : packBytes;
  if (!percussive && bytesPerInst > 0 && bytesPerInst < 350 * 1024 && uniqueRoots <= 4) {
    score -= 16;
    issues.push('Banque très pauvre en données audio');
  } else if (!percussive && bytesPerInst > 0 && bytesPerInst < 180 * 1024) {
    score -= 14;
    issues.push('Empreinte audio minuscule');
  }

  if (!percussive && velLayers <= 1) {
    score -= 6;
    if (allMono && uniqueRoots <= 6) {
      score -= 8;
      issues.push('Mono, 1 seule nuance et peu d’échantillons');
    }
  }

  // Bonus pour les banques riches et soignées
  if (velLayers >= 3) score += 12;
  else if (velLayers >= 2) score += 6;
  if (roundRobins >= 2) score += 7;
  if (uniqueRoots >= 12) score += 8;
  else if (uniqueRoots >= 7) score += 4;
  if (entry.recordedLegato) score += 10;
  if (minSampleRate !== null && minSampleRate >= 44100 && !allMono) score += 5;
  if (Array.isArray(I.controls) && I.controls.length >= 2) score += 3;

  // Fiche de fidélité : trop d'éléments ignorés par le lecteur
  if (I.fidelity && Array.isArray(I.fidelity.ignored) && I.fidelity.ignored.length >= 4 && (!I.fidelity.reproduced || I.fidelity.reproduced.length <= 1)) {
    score -= 14;
    issues.push('Nombreux paramètres du preset d’origine non pris en charge');
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  return {
    score,
    broken,
    playableRegions: playableCount,
    uniqueRoots,
    velLayers,
    roundRobins,
    sampleRate: minSampleRate,
    coveragePct,
    allMono,
    medDuration,
    issues: [...new Set(issues)],
  };
}

// Clé normalisée pour repérer les doublons par nom proche (même si la taille diffère légèrement)
function canonicalBankName(pack) {
  return norm(pack?.nom || pack?.id || '')
    .replace(/\b(sfz|sf2|ds|dslibrary|dspreset|v\d+( \d+)*|ver\d+|copy|copie|final|new|test|zip)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Trie les banques importées en 3 groupes clairs pour validation par l'utilisateur :
 * - recommended : à supprimer conseillé (inutile, doublon redondant, cassée ou très basse qualité, et non utilisée)
 * - review      : à vérifier (qualité moyenne / limitée, ou basse qualité mais utilisée dans un projet)
 * - keep        : à conserver (bonne qualité ou marquée conservée par l'utilisateur)
 */
export function triagePacks(packs, { project = null, carnet = [], qualityChoices = {} } = {}) {
  const list = Array.isArray(packs) ? packs.filter(Boolean) : [];
  if (!list.length) {
    return {
      items: [],
      recommended: [],
      review: [],
      keep: [],
      summary: { total: 0, recommendedCount: 0, reviewCount: 0, keepCount: 0, reclaimableBytes: 0, totalBytes: 0 },
    };
  }

  // 1. Analyse de base de chaque banque
  const baseById = new Map();
  for (const pack of list) {
    const instruments = Array.isArray(pack.instruments) ? pack.instruments : [];
    const usage = collectPackUsage(pack, { project, carnet });
    const instAnalyses = instruments.map(I => {
      const entry = I?.sample ? pack.manifest?.[I.sample] : null;
      const a = analyzePackInstrument(I, entry, { packBytes: pack.bytes || 0, instrumentCount: instruments.length });
      const userChoice = qualityChoices?.[qualityKey(I)]?.status || null;
      return { I, ...a, userChoice };
    });

    const broken = !instruments.length || instAnalyses.every(x => x.broken);
    const avgScore = instAnalyses.length
      ? Math.round(instAnalyses.reduce((s, x) => s + x.score, 0) / instAnalyses.length)
      : 0;
    const bestScore = instAnalyses.length ? Math.max(...instAnalyses.map(x => x.score)) : 0;
    // Une banque multi-instruments est évaluée par un compromis entre sa moyenne et son meilleur instrument
    let score = instruments.length > 1 ? Math.round(avgScore * 0.7 + bestScore * 0.3) : avgScore;

    const allMarkedKeep = instAnalyses.length > 0 && instAnalyses.every(x => x.userChoice === 'keep');
    const anyMarkedReview = instAnalyses.some(x => x.userChoice === 'review');

    const reasons = [];
    if (!instruments.length) {
      score = 0;
      reasons.push('Banque vide : aucun instrument jouable');
    } else {
      // Agrège les raisons les plus fréquentes / parlantes
      const issueCounts = new Map();
      for (const a of instAnalyses) {
        for (const msg of a.issues) issueCounts.set(msg, (issueCounts.get(msg) || 0) + 1);
      }
      const sortedIssues = [...issueCounts.entries()].sort((a, b) => b[1] - a[1]).map(([msg]) => msg);
      reasons.push(...sortedIssues.slice(0, 3));
    }

    if (anyMarkedReview) {
      score = Math.min(score, 48);
      reasons.unshift('Déjà marquée « À revoir » dans tes avis');
    }
    if (allMarkedKeep) {
      score = Math.max(score, 82);
    }

    const totalRegions = instAnalyses.reduce((s, x) => s + x.playableRegions, 0);
    const maxRoots = instAnalyses.length ? Math.max(...instAnalyses.map(x => x.uniqueRoots)) : 0;
    const maxVelLayers = instAnalyses.length ? Math.max(...instAnalyses.map(x => x.velLayers)) : 0;
    const avgCoverage = instAnalyses.length
      ? Math.round(instAnalyses.reduce((s, x) => s + x.coveragePct, 0) / instAnalyses.length)
      : 0;
    const minSr = instAnalyses.map(x => x.sampleRate).filter(Boolean);

    baseById.set(pack.id, {
      pack,
      id: pack.id,
      name: pack.nom || pack.id,
      bytes: pack.bytes || 0,
      score,
      broken,
      usage,
      allMarkedKeep,
      anyMarkedReview,
      reasons,
      duplicateOf: null,
      stats: {
        instruments: instruments.length,
        regions: totalRegions,
        uniqueRoots: maxRoots,
        velLayers: maxVelLayers,
        coveragePct: avgCoverage,
        sampleRate: minSr.length ? Math.min(...minSr) : null,
      },
    });
  }

  // 2. Détection des doublons (exact / probableDuplicates + noms canoniques identiques)
  const dupGroups = [];
  const groupedIds = new Set();

  for (const g of probableDuplicates(list)) {
    if (g.length > 1) {
      dupGroups.push(g);
      g.forEach(p => groupedIds.add(p.id));
    }
  }

  // Complète par contenu identique (contentHash) ou nom canonique + même famille/nb d'instruments
  const byContent = new Map();
  const byName = new Map();
  for (const p of list) {
    if (groupedIds.has(p.id)) continue;
    if (p.contentHash) {
      if (!byContent.has(p.contentHash)) byContent.set(p.contentHash, []);
      byContent.get(p.contentHash).push(p);
    }
    const cname = canonicalBankName(p);
    if (cname.length >= 4) {
      if (!byName.has(cname)) byName.set(cname, []);
      byName.get(cname).push(p);
    }
  }
  for (const g of [...byContent.values(), ...byName.values()]) {
    const fresh = g.filter(p => !groupedIds.has(p.id));
    if (fresh.length > 1) {
      dupGroups.push(fresh);
      fresh.forEach(p => groupedIds.add(p.id));
    }
  }

  for (const group of dupGroups) {
    // On garde la meilleure copie : utilisée en priorité, puis meilleur score, puis plus complète / récente
    const ranked = group
      .map(p => baseById.get(p.id))
      .filter(Boolean)
      .sort((a, b) =>
        (b.usage.inUse ? 1 : 0) - (a.usage.inUse ? 1 : 0)
        || (b.allMarkedKeep ? 1 : 0) - (a.allMarkedKeep ? 1 : 0)
        || b.score - a.score
        || b.stats.regions - a.stats.regions
        || (b.pack.installedAt || 0) - (a.pack.installedAt || 0)
      );
    const keeper = ranked[0];
    for (let i = 1; i < ranked.length; i++) {
      const dup = ranked[i];
      dup.duplicateOf = keeper.name;
      dup.score = Math.min(dup.score, 26);
      dup.reasons.unshift(`Doublon de « ${keeper.name} »`);
    }
  }

  // 3. Classification finale en 3 tiers clairs
  const items = [];
  for (const item of baseById.values()) {
    const { usage, broken, duplicateOf, allMarkedKeep, score } = item;
    const isLowQuality = broken || Boolean(duplicateOf) || score < 48;
    let tier = 'keep';
    let badge = 'Bonne qualité';

    if (allMarkedKeep && !broken) {
      tier = 'keep';
      badge = 'Conservée par toi';
    } else if (isLowQuality) {
      if (usage.inUse) {
        tier = 'review';
        badge = broken ? 'Incomplète · utilisée' : duplicateOf ? 'Doublon · utilisée' : 'Basse qualité · utilisée';
      } else {
        tier = 'recommended';
        badge = broken ? 'Vide / cassée' : duplicateOf ? 'Doublon inutile' : 'Basse qualité';
      }
    } else if (score < 68 || item.anyMarkedReview) {
      tier = 'review';
      badge = usage.inUse ? 'Qualité moyenne · utilisée' : 'À vérifier';
    } else {
      tier = 'keep';
      badge = usage.inUse ? 'Utilisée · bonne qualité' : 'Bonne qualité';
    }

    const reasons = [...new Set(item.reasons)];
    if (!usage.inUse && tier === 'recommended') reasons.push('Non utilisée dans tes projets');
    if (usage.currentTracks > 0) reasons.push(`Utilisée sur ${usage.currentTracks} piste(s) du studio`);
    else if (usage.inCurrent) reasons.push('Utilisée dans le projet ouvert');
    if (usage.carnetProjects.length > 0) {
      const names = usage.carnetProjects.slice(0, 2).join(', ');
      reasons.push(`Utilisée dans le carnet (${names}${usage.carnetProjects.length > 2 ? '…' : ''})`);
    }
    if (!reasons.length) {
      if (tier === 'keep') {
        const parts = [];
        if (item.stats.uniqueRoots >= 8) parts.push(`${item.stats.uniqueRoots} notes enregistrées`);
        if (item.stats.velLayers >= 2) parts.push(`${item.stats.velLayers} couches de nuance`);
        if (item.stats.sampleRate) parts.push(`${Math.round(item.stats.sampleRate / 1000)} kHz`);
        reasons.push(parts.length ? parts.join(' · ') : 'Banque complète et exploitable');
      } else {
        reasons.push('Qualité modeste : écoute-la avant de décider');
      }
    }

    items.push({
      ...item,
      tier,
      badge,
      reasons,
      // Jamais pré-cochée si utilisée dans un projet ou marquée à conserver
      preselected: tier === 'recommended' && !usage.inUse && !allMarkedKeep,
    });
  }

  const byPriority = (a, b) => a.score - b.score || b.bytes - a.bytes || a.name.localeCompare(b.name, 'fr');
  const recommended = items.filter(x => x.tier === 'recommended').sort(byPriority);
  const review = items.filter(x => x.tier === 'review').sort(byPriority);
  const keep = items.filter(x => x.tier === 'keep').sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'fr'));

  return {
    items: [...recommended, ...review, ...keep],
    recommended,
    review,
    keep,
    summary: {
      total: items.length,
      recommendedCount: recommended.length,
      reviewCount: review.length,
      keepCount: keep.length,
      reclaimableBytes: recommended.reduce((s, x) => s + x.bytes, 0),
      totalBytes: items.reduce((s, x) => s + x.bytes, 0),
    },
  };
}
