// Feuille « Nettoyage du stockage » : caches internes (disque natif + PCM + RAM + exports temporaires),
// archives de banques déjà copiées dans Pupitre, anciennes sauvegardes complètes et anciens APK.
import { h, sheet, toast, confirmSheet, haptic, bridge } from './ui.js';
import { installedPacks } from './packs.js';
import { decentOutdated, decentUpdatable } from './decent-staged.js';
import { sampleCacheSummary, releaseUnusedSamples, sampleLoadingStats } from './samples.js';
import { transport, audioStats } from './audio.js';
import { decodedPCMStats, refreshDecodedPCMBytes, clearDecodedPCM } from './decoded-pcm-store.js';
import { listRememberedSources, forgetSource } from './scan-index.js';
import { classifyCleanupReport } from './storage-cleanup.js';

const fmtSize = bytes => {
  const n = Math.max(0, Number(bytes) || 0);
  if (n >= 1024 * 1024 * 1024) return (n / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',') + ' Gio';
  return (n / 1048576).toFixed(n >= 100 * 1048576 ? 0 : 1).replace('.', ',') + ' Mio';
};

const fmtDate = ms => {
  const n = Number(ms) || 0;
  if (!n) return 'date inconnue';
  try {
    return new Date(n).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch (_) {
    return 'date inconnue';
  }
};

function canClearCaches() {
  const s = audioStats(false);
  const jobs = sampleLoadingStats();
  if (transport.playing || s.voices || s.resources.auxiliaryVoices || jobs.active || jobs.pending || s.cache.preloads.activeGroups || s.cache.loading.active || s.cache.persistentPCM.writeActive) {
    toast('Arrête la lecture et attends la fin des chargements avant de vider les caches.');
    return false;
  }
  return true;
}

function readNativeCacheStats() {
  if (!bridge?.storageCacheStats) return { diskSampleBytes: 0, exportsCacheBytes: 0, totalBytes: 0 };
  try {
    const raw = bridge.storageCacheStats();
    const obj = JSON.parse(raw || '{}');
    return {
      diskSampleBytes: Math.max(0, Number(obj.diskSampleBytes) || 0),
      exportsCacheBytes: Math.max(0, Number(obj.exportsCacheBytes) || 0),
      totalBytes: Math.max(0, Number(obj.totalBytes) || 0),
    };
  } catch (_) {
    return { diskSampleBytes: 0, exportsCacheBytes: 0, totalBytes: 0 };
  }
}

function buildKnownIdentityMap(remembered) {
  const obj = {};
  for (const [k, v] of remembered.entries()) {
    if (v && typeof v.identity === 'string' && Array.isArray(v.banks) && v.banks.length > 0) {
      obj[k] = v.identity;
    }
  }
  return obj;
}

function removePathsFromScanData(scanData, deletedSet) {
  if (!scanData) return null;
  const keep = item => item && !deletedSet.has(item.path);
  return {
    ...scanData,
    archives: (scanData.archives || []).filter(keep),
    backups: (scanData.backups || []).filter(keep),
    installers: (scanData.installers || []).filter(keep),
  };
}

let activeScanCb = null;

export function openStorageCleanupSheet({ onDone = () => {} } = {}) {
  let scanning = false;
  let progressText = '';
  let lastError = '';
  let needPermission = false;
  let scanData = null;
  let report = null;
  let remembered = new Map();
  let nativeCache = readNativeCacheStats();
  let pcmBytes = decodedPCMStats().bytes || 0;
  let ramCache = sampleCacheSummary();
  let deleting = false;
  const selectedPaths = new Set();
  const sourceByPath = new Map();

  const hasNative = !!bridge?.scanStorageCleanup;

  sheet('Nettoyage du stockage', (body, close) => {
    const wrap = h('div', { class: 'triage-sheet' });
    let closed = false;

    const recomputeReport = () => {
      if (!scanData) { report = null; return; }
      report = classifyCleanupReport(scanData, {
        packs: installedPacks(),
        rememberedSources: remembered,
        isOutdated: decentOutdated,
        isUpdatable: decentUpdatable,
      });
      sourceByPath.clear();
      for (const x of [...report.safeArchives, ...report.partialArchives, ...report.oldBackups, ...report.installers]) {
        if (x.path && x.sourceId) sourceByPath.set(x.path, x.sourceId);
      }
      const validPaths = new Set([
        ...report.safeArchives.map(x => x.path),
        ...report.partialArchives.map(x => x.path),
        ...report.oldBackups.map(x => x.path),
        ...report.installers.map(x => x.path),
      ]);
      for (const p of [...selectedPaths]) if (!validPaths.has(p)) selectedPaths.delete(p);
    };

    const allSafePaths = () => {
      if (!report) return [];
      return [
        ...report.safeArchives.map(x => x.path),
        ...report.oldBackups.map(x => x.path),
        ...report.installers.map(x => x.path),
      ];
    };

    const selectableBytesMap = () => {
      const m = new Map();
      if (!report) return m;
      for (const x of [...report.safeArchives, ...report.partialArchives, ...report.oldBackups, ...report.installers]) {
        m.set(x.path, { size: x.size, name: x.name, dir: x.dir });
      }
      return m;
    };

    const refreshCacheMetrics = async () => {
      nativeCache = readNativeCacheStats();
      pcmBytes = await refreshDecodedPCMBytes();
      ramCache = sampleCacheSummary();
      if (!closed) draw();
    };

    const startScan = async (askPermission = false) => {
      if (!hasNative || scanning) return;
      scanning = true;
      lastError = '';
      needPermission = false;
      progressText = 'Préparation de l’analyse…';
      draw();
      remembered = await listRememberedSources();
      if (closed) { scanning = false; return; }
      const knownJson = JSON.stringify(buildKnownIdentityMap(remembered));
      try {
        if (askPermission && !bridge.storageScanAccess?.()) {
          bridge.requestStorageCleanupAccess();
        } else {
          bridge.scanStorageCleanup(knownJson);
        }
      } catch (e) {
        scanning = false;
        lastError = e?.message || 'Analyse impossible.';
        draw();
      }
    };

    const stopScan = () => {
      try { bridge?.cancelStorageCleanup?.(); } catch (_) {}
      progressText = 'Arrêt demandé…';
      draw();
    };

    const clearAllCaches = async () => {
      if (!canClearCaches()) return;
      let freed = 0;
      const ramRes = releaseUnusedSamples(null);
      freed += ramRes?.releasedBytes || 0;
      freed += await clearDecodedPCM();
      if (bridge?.clearNativeCaches) {
        try {
          const obj = JSON.parse(bridge.clearNativeCaches() || '{}');
          freed += Math.max(0, Number(obj.freedBytes) || 0);
        } catch (_) {}
      }
      await refreshCacheMetrics();
      haptic('success');
      toast(freed > 0 ? `${fmtSize(freed)} de caches libérés (aucun projet ni banque supprimé)` : 'Caches déjà vides.', 'gold');
    };

    const executeDelete = () => {
      if (!report || deleting || !selectedPaths.size) return;
      const bMap = selectableBytesMap();
      const chosen = [...selectedPaths].filter(p => bMap.has(p));
      if (!chosen.length) return;
      const totalBytes = chosen.reduce((n, p) => n + (bMap.get(p)?.size || 0), 0);

      confirmSheet(
        'Supprimer de la tablette',
        `Supprimer ${chosen.length} fichier${chosen.length > 1 ? 's' : ''} (${fmtSize(totalBytes)}) du stockage de la tablette ? Les banques déjà installées dans Pupitre et la sauvegarde la plus récente restent intactes.`,
        `Supprimer (${chosen.length})`,
        async () => {
          if (deleting) return;
          deleting = true;
          try {
            let result = { deleted: [], failed: [], freedBytes: 0 };
            try {
              result = JSON.parse(bridge.deleteCleanupFiles(JSON.stringify(chosen)) || '{}');
            } catch (e) {
              toast(e?.message || 'Suppression impossible.');
              return;
            }
            const deletedList = Array.isArray(result.deleted) ? result.deleted : [];
            const failedList = Array.isArray(result.failed) ? result.failed : [];
            const deletedSet = new Set(deletedList);
            for (const p of deletedList) {
              selectedPaths.delete(p);
              const srcId = sourceByPath.get(p);
              if (srcId) await forgetSource(srcId);
            }
            scanData = removePathsFromScanData(scanData, deletedSet);
            recomputeReport();
            haptic('success');
            if (deletedList.length && !failedList.length) {
              toast(`${deletedList.length} fichier(s) supprimé(s) · ${fmtSize(result.freedBytes || totalBytes)} libérés`, 'gold');
            } else if (deletedList.length) {
              toast(`${deletedList.length} supprimé(s), ${failedList.length} refusé(s) · ${fmtSize(result.freedBytes || 0)} libérés`);
            } else {
              toast(failedList[0]?.reason || 'Aucun fichier supprimé.');
            }
            onDone(result);
            draw();
          } finally {
            deleting = false;
          }
        }
      );
    };

    const renderCheckCard = (item, { badgeText, badgeCls, subtitle, extraNote = null }) => {
      const checked = selectedPaths.has(item.path);
      const toggle = () => {
        haptic('select');
        if (selectedPaths.has(item.path)) selectedPaths.delete(item.path);
        else selectedPaths.add(item.path);
        draw();
      };
      const cb = h('input', {
        type: 'checkbox',
        class: 'bank-check-input',
        checked,
        'aria-label': `Sélectionner ${item.name}`,
      });
      cb.addEventListener('change', e => { e.stopPropagation(); toggle(); });

      return h('section', {
        class: `pack-card triage-card${checked ? ' selected' : ''}`,
        onclick: e => { if (e.target.closest('button,input')) return; toggle(); },
      },
      h('div', { class: 'triage-card-head' },
        cb,
        h('div', { class: 'triage-card-title' },
          h('b', {}, item.name),
          h('div', { class: 'triage-badges' },
            h('span', { class: `triage-badge ${badgeCls}` }, badgeText),
            h('span', { class: 'triage-meta' }, fmtSize(item.size)),
            item.dir ? h('span', { class: 'triage-meta' }, item.dir) : null),
          h('p', { class: 'fine' }, subtitle),
          extraNote ? h('p', { class: 'fine' }, extraNote) : null)));
    };

    const draw = () => {
      const keepScroll = body.scrollTop;
      wrap.replaceChildren();

      // 1. Caches internes (toujours disponible)
      const cacheTotal = nativeCache.totalBytes + pcmBytes + (ramCache?.bytes || 0);
      wrap.append(
        h('p', { class: 'sheet-label' }, 'Caches internes (sans risque)'),
        h('section', { class: 'pack-card bank-tool-card triage-summary' },
          h('div', { class: 'triage-summary-text' },
            h('b', {}, `${fmtSize(cacheTotal)} de caches reconstruisibles`),
            h('p', { class: 'fine' }, 'Ces données sont régénérées automatiquement quand tu rejoues un morceau. Aucun projet ni aucune banque importée n’est touché.'),
            h('div', { class: 'triage-kpis' },
              bridge?.storageCacheStats ? h('span', { class: 'triage-kpi' }, `Disque natif : ${fmtSize(nativeCache.diskSampleBytes)}`) : null,
              bridge?.storageCacheStats ? h('span', { class: 'triage-kpi' }, `Partages temp. : ${fmtSize(nativeCache.exportsCacheBytes)}`) : null,
              h('span', { class: 'triage-kpi' }, `PCM IndexedDB : ${fmtSize(pcmBytes)}`),
              h('span', { class: 'triage-kpi' }, `Mémoire RAM : ${fmtSize(ramCache?.bytes || 0)}`)),
            h('div', { class: 'row-gap wrap' },
              h('button', { class: 'btn small primary', onclick: clearAllCaches }, `Vider tous les caches internes (${fmtSize(cacheTotal)})`),
              h('button', { class: 'btn small ghost', onclick: refreshCacheMetrics }, 'Actualiser')))));

      // 2. Fichiers téléchargés sur la tablette
      wrap.append(h('p', { class: 'sheet-label' }, 'Fichiers téléchargés sur la tablette'));
      if (!hasNative) {
        wrap.append(
          h('section', { class: 'pack-card bank-tool-card' },
            h('p', { class: 'fine' }, 'L’analyse et la suppression des fichiers téléchargés sont disponibles dans l’application Android Pupitre. Sur ordinateur, supprime tes anciennes sauvegardes depuis ton dossier Téléchargements › Pupitre.')));
        body.scrollTop = keepScroll;
        return;
      }

      const accessOk = !!bridge.storageScanAccess?.();
      wrap.append(
        h('section', { class: 'pack-card bank-tool-card' },
          h('p', { class: 'fine' }, 'Pupitre compare tes archives téléchargées (.zip, .dslibrary, .sf2) avec les banques réellement copiées dans l’appli, repère les anciens APK et protège automatiquement ta sauvegarde la plus récente.'),
          h('div', { class: 'row-gap wrap' },
            scanning
              ? h('button', { class: 'btn small ghost', onclick: stopScan }, 'Arrêter l’analyse')
              : h('button', { class: 'btn small primary', onclick: () => startScan(!accessOk) },
                  accessOk ? (report ? 'Relancer l’analyse' : 'Analyser le stockage de la tablette') : 'Autoriser l’accès et analyser')),
          scanning ? h('p', { class: 'fine', role: 'status' }, progressText || 'Analyse en cours…') : null,
          needPermission ? h('p', { class: 'fine' }, 'Active « Accès à tous les fichiers » pour Pupitre dans Android puis relance l’analyse.') : null,
          lastError ? h('p', { class: 'fine' }, lastError) : null));

      if (!report) {
        body.scrollTop = keepScroll;
        return;
      }

      const safePaths = allSafePaths();
      const bMap = selectableBytesMap();
      const selectedCount = [...selectedPaths].filter(p => bMap.has(p)).length;
      const selectedBytes = [...selectedPaths].reduce((n, p) => n + (bMap.get(p)?.size || 0), 0);
      const { summary } = report;

      // KPI de synthèse
      wrap.append(
        h('section', { class: 'pack-card bank-tool-card triage-summary' },
          h('div', { class: 'triage-kpis' },
            h('span', { class: 'triage-kpi good' }, `${fmtSize(summary.totalReclaimableBytes)} récupérables sans risque`),
            h('span', { class: 'triage-kpi' }, `${summary.safeArchiveCount} archive(s) copiée(s)`),
            h('span', { class: 'triage-kpi' }, `${summary.oldBackupCount} ancienne(s) sauvegarde(s)`),
            h('span', { class: 'triage-kpi' }, `${summary.installerCount} APK/installateur(s)`)),
          safePaths.length ? h('div', { class: 'row-gap wrap' },
            h('button', {
              class: 'btn small',
              onclick: () => {
                haptic('select');
                for (const p of safePaths) selectedPaths.add(p);
                draw();
              },
            }, `Cocher tout ce qui est sûr (${safePaths.length})`),
            selectedCount ? h('button', {
              class: 'btn small ghost',
              onclick: () => { haptic('tap'); selectedPaths.clear(); draw(); },
            }, 'Tout décocher') : null) : null));

      // A. Archives de banques déjà importées (sans risque)
      wrap.append(h('p', { class: 'sheet-label' }, `Archives déjà importées · sans risque (${report.safeArchives.length})`));
      if (report.safeArchives.length) {
        for (const item of report.safeArchives) {
          const packNames = item.packs.map(p => p.name).join(' · ');
          const method = item.matchMethod === 'index' ? 'Index vérifié' : 'Empreinte SHA-256 vérifiée';
          wrap.append(renderCheckCard(item, {
            badgeText: 'Copié dans Pupitre',
            badgeCls: 'good',
            subtitle: `Installée : ${packNames}`,
            extraNote: `${method} · ${fmtDate(item.modified)}`,
          }));
        }
      } else {
        wrap.append(h('p', { class: 'fine' }, 'Aucune archive de banque en double détectée sur la tablette.'));
      }

      // B. Anciennes sauvegardes complètes (plus récente verrouillée)
      if (report.backups.length) {
        wrap.append(h('p', { class: 'sheet-label' }, `Sauvegardes complètes (${report.backups.length})`));
        for (const b of report.backups) {
          if (b.protected) {
            wrap.append(
              h('section', { class: 'pack-card triage-card triage-keep' },
                h('div', { class: 'triage-card-title' },
                  h('b', {}, b.name),
                  h('div', { class: 'triage-badges' },
                    h('span', { class: 'triage-badge used' }, 'Plus récente · protégée'),
                    h('span', { class: 'triage-meta' }, fmtSize(b.size)),
                    b.dir ? h('span', { class: 'triage-meta' }, b.dir) : null),
                  h('p', { class: 'fine' }, `Conservée automatiquement · ${fmtDate(b.modified)}`))));
          } else {
            wrap.append(renderCheckCard(b, {
              badgeText: 'Ancienne sauvegarde',
              badgeCls: 'good',
              subtitle: `Remplacée par « ${report.protectedBackup?.name || 'plus récente'} » · ${fmtDate(b.modified)}`,
            }));
          }
        }
      }

      // C. Anciens APK / installateurs
      if (report.installers.length) {
        wrap.append(h('p', { class: 'sheet-label' }, `Anciens APK et installateurs Pupitre (${report.installers.length})`));
        for (const inst of report.installers) {
          wrap.append(renderCheckCard(inst, {
            badgeText: 'Installateur',
            badgeCls: 'good',
            subtitle: `Supprimable si Pupitre est déjà installé · ${fmtDate(inst.modified)}`,
          }));
        }
      }

      // D. À mettre à jour d'abord (anciennes banques Decent non auto-màj)
      if (report.updateFirstArchives.length) {
        wrap.append(
          h('p', { class: 'sheet-label' }, `À mettre à jour avant suppression (${report.updateFirstArchives.length})`),
          h('p', { class: 'fine' }, 'Ces archives correspondent à des banques Decent installées par un ancien lecteur : mets-les à jour avant de supprimer leur fichier source.'));
        for (const item of report.updateFirstArchives) {
          const targetPack = item.packRefs?.find(p => decentOutdated(p) && !decentUpdatable(p)) || item.packRefs?.[0];
          wrap.append(
            h('section', { class: 'pack-card triage-card triage-review' },
              h('div', { class: 'triage-card-title' },
                h('b', {}, item.name),
                h('div', { class: 'triage-badges' },
                  h('span', { class: 'triage-badge warn' }, 'À mettre à jour d’abord'),
                  h('span', { class: 'triage-meta' }, fmtSize(item.size)),
                  item.dir ? h('span', { class: 'triage-meta' }, item.dir) : null),
                h('p', { class: 'fine' }, item.reason),
                targetPack ? h('div', { class: 'row-gap wrap' },
                  h('button', {
                    class: 'btn small primary',
                    onclick: () => import('./bank-manager-ui.js').then(m => m.updateBankSheet(targetPack)),
                  }, 'Mettre à jour')) : null)));
        }
      }

      // E. Imports partiels / SF2 à vérifier (non pré-cochés)
      if (report.partialArchives.length) {
        wrap.append(
          h('p', { class: 'sheet-label' }, `Imports partiels ou SF2 à vérifier (${report.partialArchives.length})`),
          h('p', { class: 'fine' }, 'Jamais cochés automatiquement : vérifie que tu n’as plus besoin des presets restants avant de supprimer.'));
        for (const item of report.partialArchives) {
          wrap.append(renderCheckCard(item, {
            badgeText: 'À vérifier',
            badgeCls: 'warn',
            subtitle: `Installée : ${item.packs.map(p => p.name).join(' · ')}`,
            extraNote: item.reason,
          }));
        }
      }

      // F. Dossiers décompressés (information manuelle uniquement)
      if (report.manualFolders.length) {
        wrap.append(
          h('details', { class: 'triage-keep-group' },
            h('summary', { class: 'sheet-label' }, `Dossiers décompressés · suppression manuelle (${report.manualFolders.length})`),
            h('p', { class: 'fine' }, 'Par sécurité, Pupitre ne supprime jamais un dossier entier automatiquement (il peut contenir d’autres fichiers personnels).'),
            ...report.manualFolders.map(folder =>
              h('section', { class: 'pack-card triage-card' },
                h('div', { class: 'triage-card-title' },
                  h('b', {}, folder.dir),
                  h('div', { class: 'triage-badges' },
                    h('span', { class: 'triage-meta' }, fmtSize(folder.size)),
                    h('span', { class: 'triage-meta' }, `${folder.fileCount} fichier(s) preset/SFZ`)),
                  h('p', { class: 'fine' }, `Installée(s) : ${folder.packs.map(p => p.name).join(' · ')}`))))));
      }

      // Barre d'action groupée
      wrap.append(
        h('div', { class: 'bank-batch-bar triage-footer' },
          h('div', { class: 'bank-batch-info' },
            h('b', {}, selectedCount ? `${selectedCount} fichier${selectedCount > 1 ? 's' : ''} sélectionné${selectedCount > 1 ? 's' : ''}` : 'Aucun fichier sélectionné'),
            h('span', { class: 'fine' }, selectedCount ? `${fmtSize(selectedBytes)} seront libérés` : 'Coche les fichiers à supprimer de la tablette.')),
          h('div', { class: 'row-gap wrap' },
            h('button', { class: 'btn small ghost', onclick: close }, 'Fermer'),
            h('button', {
              class: 'btn small danger',
              disabled: !selectedCount || deleting,
              onclick: executeDelete,
            }, selectedCount ? `Supprimer de la tablette (${selectedCount})` : 'Supprimer de la tablette'))));

      body.scrollTop = keepScroll;
    };

    activeScanCb = data => {
      if (closed) return;
      if (data?.progress) {
        progressText = `Analyse du stockage · ${data.visited || 0} entrées parcourues`;
        draw();
        return;
      }
      scanning = false;
      if (data?.needPermission) {
        needPermission = true;
        draw();
        return;
      }
      if (data?.error) {
        lastError = data.error;
        draw();
        return;
      }
      if (data?.done) {
        scanData = data;
        selectedPaths.clear();
        recomputeReport();
        if (data.stopped) toast('Analyse arrêtée (résultats partiels affichés).');
        else if (report.summary.totalReclaimableBytes > 0) {
          toast(`${fmtSize(report.summary.totalReclaimableBytes)} récupérables sans risque`, 'gold');
        }
        draw();
      }
    };
    window.pupitreStorageCleanup = data => activeScanCb?.(data);

    body.append(wrap);
    draw();
    refreshCacheMetrics();
  }, {
    onClose: () => {
      activeScanCb = null;
      if (scanning) try { bridge?.cancelStorageCleanup?.(); } catch (_) {}
    },
  });
}
