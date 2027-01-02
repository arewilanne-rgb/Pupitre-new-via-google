// Classification pure des fichiers trouvés sur la tablette pour le nettoyage du stockage.
// Aucun accès DOM : 100 % testable dans Node.js.
// Règle absolue : un fichier n'est classé « sans risque » que si sa copie interne est confirmée.

function packLabel(p) {
  return p?.nom || p?.id || 'Banque sans nom';
}

function uniquePacks(list) {
  const seen = new Set();
  const out = [];
  for (const p of list || []) {
    if (!p || !p.id || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}

function indexBySourceHash(packs) {
  const map = new Map();
  for (const p of packs || []) {
    const h = typeof p?.sourceHash === 'string' ? p.sourceHash.toLowerCase() : '';
    if (!h) continue;
    const arr = map.get(h);
    if (arr) arr.push(p);
    else map.set(h, [p]);
  }
  return map;
}

function indexByPresetSha(packs) {
  const map = new Map();
  for (const p of packs || []) {
    const presets = p?.decentSource?.presets;
    if (!Array.isArray(presets)) continue;
    for (const pr of presets) {
      const h = typeof pr?.sha256 === 'string' ? pr.sha256.toLowerCase() : '';
      if (!h) continue;
      const arr = map.get(h);
      if (arr) arr.push(p);
      else map.set(h, [p]);
    }
  }
  return map;
}

function indexBySourceName(packs) {
  const map = new Map();
  for (const p of packs || []) {
    const names = new Set();
    for (const inst of p?.instruments || []) {
      if (typeof inst?.source === 'string' && inst.source) names.add(inst.source.toLowerCase());
    }
    for (const entry of Object.values(p?.manifest || {})) {
      if (typeof entry?.source === 'string' && entry.source) names.add(entry.source.toLowerCase());
    }
    for (const n of names) {
      const arr = map.get(n);
      if (arr) arr.push(p);
      else map.set(n, [p]);
    }
  }
  return map;
}

function needsUpdateFirst(matchedPacks, isOutdated, isUpdatable) {
  return matchedPacks.some(p => isOutdated(p) && !isUpdatable(p));
}

function buildArchiveItem(archive, matchedPacks, extra = {}) {
  return {
    path: archive.path,
    sourceId: archive.sourceId || '',
    name: archive.name || '',
    dir: archive.dir || '',
    size: Math.max(0, Number(archive.size) || 0),
    modified: Number(archive.modified) || 0,
    kind: archive.kind || 'archive',
    packs: matchedPacks.map(p => ({ id: p.id, name: packLabel(p) })),
    packRefs: matchedPacks,
    ...extra,
  };
}

function bySizeDesc(a, b) {
  return (b.size - a.size) || String(a.name).localeCompare(String(b.name), 'fr');
}

export function classifyCleanupReport(scanData, {
  packs = [],
  rememberedSources = new Map(),
  isOutdated = () => false,
  isUpdatable = () => false,
} = {}) {
  const packMap = new Map();
  for (const p of packs || []) {
    if (p && p.id) packMap.set(p.id, p);
  }
  const sources = rememberedSources instanceof Map
    ? rememberedSources
    : new Map(Object.entries(rememberedSources || {}));
  const bySourceHash = indexBySourceHash(packs);
  const byPresetSha = indexByPresetSha(packs);
  const bySourceName = indexBySourceName(packs);

  const safeArchives = [];
  const updateFirstArchives = [];
  const partialArchives = [];

  for (const a of Array.isArray(scanData?.archives) ? scanData.archives : []) {
    if (!a || !a.path) continue;
    const identity = `${Number(a.size) || 0}:${Number(a.modified) || 0}`;
    let matched = false;

    // Règle A : index pupitre-scan-index strict (sourceId + taille:date + id & contentHash)
    const rec = a.sourceId ? sources.get(a.sourceId) : null;
    if (rec && rec.identity === identity && Array.isArray(rec.banks) && rec.banks.length > 0) {
      const resolved = [];
      let allPresent = true;
      for (const ref of rec.banks) {
        const p = ref && ref.id ? packMap.get(ref.id) : null;
        if (!p || !ref.hash || p.contentHash !== ref.hash) {
          allPresent = false;
          break;
        }
        resolved.push(p);
      }
      if (allPresent && resolved.length > 0) {
        const uniq = uniquePacks(resolved);
        const item = buildArchiveItem(a, uniq, { matchMethod: 'index' });
        if (needsUpdateFirst(uniq, isOutdated, isUpdatable)) {
          updateFirstArchives.push({
            ...item,
            reason: 'Ancienne banque Decent : mets-la d’abord à jour depuis cette archive avant de la supprimer.',
          });
        } else {
          safeArchives.push(item);
        }
        matched = true;
      }
    }
    if (matched) continue;

    // Règle B : empreintes SHA-256 des presets XML Decent (.dspreset)
    if (a.kind === 'decent-archive' && Array.isArray(a.presetHashes) && a.presetHashes.length > 0) {
      let covered = 0;
      const foundPacks = [];
      for (const rawH of a.presetHashes) {
        const h = typeof rawH === 'string' ? rawH.toLowerCase() : '';
        const hits = h ? byPresetSha.get(h) : null;
        if (hits && hits.length > 0) {
          covered++;
          foundPacks.push(...hits);
        }
      }
      if (covered > 0) {
        const uniq = uniquePacks(foundPacks);
        const total = a.presetHashes.length;
        if (covered === total) {
          const item = buildArchiveItem(a, uniq, { matchMethod: 'preset-sha256', covered, total });
          if (needsUpdateFirst(uniq, isOutdated, isUpdatable)) {
            updateFirstArchives.push({
              ...item,
              reason: 'Ancienne banque Decent : mets-la d’abord à jour depuis cette archive avant de la supprimer.',
            });
          } else {
            safeArchives.push(item);
          }
        } else {
          partialArchives.push(buildArchiveItem(a, uniq, {
            matchMethod: 'preset-sha256-partial',
            covered,
            total,
            reason: `Import partiel : ${covered} preset(s) sur ${total} sont installés dans Pupitre.`,
          }));
        }
        continue;
      }
    }

    // Règle C : empreinte SHA-256 complète (sourceHash) pour SFZ, pupitre-pack et SF2
    const sha = typeof a.sha256 === 'string' ? a.sha256.toLowerCase() : '';
    if (a.kind === 'sfz-archive' && Array.isArray(a.sfzEntryHashes) && a.sfzEntryHashes.length > 1) {
      let covered = 0;
      const foundPacks = [];
      for (const rawEh of a.sfzEntryHashes) {
        const eh = typeof rawEh === 'string' ? rawEh.toLowerCase() : '';
        const hits = eh ? bySourceHash.get(eh) : null;
        if (hits && hits.length > 0) {
          covered++;
          foundPacks.push(...hits);
        }
      }
      if (covered > 0) {
        const uniq = uniquePacks(foundPacks);
        const total = a.sfzEntryHashes.length;
        if (covered === total) {
          safeArchives.push(buildArchiveItem(a, uniq, { matchMethod: 'source-sha256', covered, total }));
        } else {
          partialArchives.push(buildArchiveItem(a, uniq, {
            matchMethod: 'source-sha256-partial',
            covered,
            total,
            reason: `Import partiel : ${covered} programme(s) SFZ sur ${total} sont installés dans Pupitre.`,
          }));
        }
        continue;
      }
    }

    if (sha && bySourceHash.has(sha)) {
      const uniq = uniquePacks(bySourceHash.get(sha));
      if (a.kind === 'sf2') {
        partialArchives.push(buildArchiveItem(a, uniq, {
          matchMethod: 'source-sha256-sf2',
          reason: 'Fichier SF2 trouvé dans Pupitre — vérifie que tous ses programmes utiles ont été importés avant suppression.',
        }));
      } else {
        safeArchives.push(buildArchiveItem(a, uniq, { matchMethod: 'source-sha256' }));
      }
    }
  }

  safeArchives.sort(bySizeDesc);
  updateFirstArchives.sort(bySizeDesc);
  partialArchives.sort(bySizeDesc);

  // Dossiers décompressés (.sfz / .dspreset) : information manuelle uniquement, jamais supprimables en bloc.
  const manualFolders = [];
  for (const folder of Array.isArray(scanData?.folders) ? scanData.folders : []) {
    if (!folder || !folder.path || !Array.isArray(folder.files)) continue;
    const foundPacks = [];
    for (const f of folder.files) {
      if (!f) continue;
      const rec = f.sourceId ? sources.get(f.sourceId) : null;
      if (rec && Array.isArray(rec.banks)) {
        for (const ref of rec.banks) {
          const p = ref && ref.id ? packMap.get(ref.id) : null;
          if (p) foundPacks.push(p);
        }
      }
      const lowName = typeof f.name === 'string' ? f.name.toLowerCase() : '';
      if (lowName && bySourceName.has(lowName)) {
        foundPacks.push(...bySourceName.get(lowName));
      }
    }
    const uniq = uniquePacks(foundPacks);
    if (uniq.length > 0) {
      manualFolders.push({
        path: folder.path,
        dir: folder.dir || folder.path,
        size: Math.max(0, Number(folder.size) || 0),
        fileCount: folder.files.length,
        packs: uniq.map(p => ({ id: p.id, name: packLabel(p) })),
      });
    }
  }
  manualFolders.sort(bySizeDesc);

  // Sauvegardes complètes : la plus récente est toujours protégée.
  const rawBackups = (Array.isArray(scanData?.backups) ? scanData.backups : [])
    .filter(b => b && b.path)
    .map(b => ({
      path: b.path,
      sourceId: b.sourceId || '',
      name: b.name || '',
      dir: b.dir || '',
      size: Math.max(0, Number(b.size) || 0),
      modified: Number(b.modified) || 0,
    }))
    .sort((a, b) => (b.modified - a.modified) || String(b.name).localeCompare(String(a.name), 'fr'));

  const backups = rawBackups.map((b, i) => ({
    ...b,
    protected: i === 0,
    reason: i === 0 ? 'Sauvegarde la plus récente — protégée' : 'Sauvegarde plus ancienne',
  }));
  const protectedBackup = backups[0] || null;
  const oldBackups = backups.filter(b => !b.protected);

  // Anciens APK / installateurs Pupitre
  const installers = (Array.isArray(scanData?.installers) ? scanData.installers : [])
    .filter(x => x && x.path)
    .map(x => ({
      path: x.path,
      sourceId: x.sourceId || '',
      name: x.name || '',
      dir: x.dir || '',
      size: Math.max(0, Number(x.size) || 0),
      modified: Number(x.modified) || 0,
    }))
    .sort((a, b) => (b.modified - a.modified) || String(b.name).localeCompare(String(a.name), 'fr'));

  const safeArchiveBytes = safeArchives.reduce((n, x) => n + x.size, 0);
  const oldBackupBytes = oldBackups.reduce((n, x) => n + x.size, 0);
  const installerBytes = installers.reduce((n, x) => n + x.size, 0);

  return {
    safeArchives,
    updateFirstArchives,
    partialArchives,
    manualFolders,
    backups,
    protectedBackup,
    oldBackups,
    installers,
    summary: {
      safeArchiveBytes,
      oldBackupBytes,
      installerBytes,
      totalReclaimableBytes: safeArchiveBytes + oldBackupBytes + installerBytes,
      safeArchiveCount: safeArchives.length,
      updateFirstCount: updateFirstArchives.length,
      partialCount: partialArchives.length,
      manualFolderCount: manualFolders.length,
      oldBackupCount: oldBackups.length,
      installerCount: installers.length,
      protectedBackup,
    },
  };
}
