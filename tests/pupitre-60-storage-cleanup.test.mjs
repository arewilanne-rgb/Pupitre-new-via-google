import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { classifyCleanupReport } from '../app/src/main/assets/www/js/storage-cleanup.js';
import { APP_VERSION, APP_VERSION_CODE } from '../app/src/main/assets/www/js/version.js';

function createMockIndexedDB(initial = {}) {
  const dbs = new Map();
  const getDb = name => {
    if (!dbs.has(name)) {
      const stores = new Map();
      const seed = initial[name] || {};
      for (const [sn, entries] of Object.entries(seed)) {
        stores.set(sn, new Map(Object.entries(entries)));
      }
      dbs.set(name, { stores });
    }
    return dbs.get(name);
  };
  return {
    open(name) {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        const mem = getDb(name);
        const db = {
          objectStoreNames: { contains: sn => mem.stores.has(sn) },
          createObjectStore(sn, opts) {
            if (!mem.stores.has(sn)) mem.stores.set(sn, new Map());
            return { keyPath: opts?.keyPath || null };
          },
          transaction(names) {
            const list = Array.isArray(names) ? names : [names];
            const tx = { oncomplete: null, onerror: null, onabort: null };
            let pendingOps = 0;
            let scheduledComplete = false;
            const finishLater = () => {
              if (scheduledComplete) return;
              scheduledComplete = true;
              queueMicrotask(() => {
                if (pendingOps > 0) {
                  scheduledComplete = false;
                  finishLater();
                  return;
                }
                tx.oncomplete?.();
              });
            };
            tx.objectStore = sn => {
              if (!mem.stores.has(sn)) mem.stores.set(sn, new Map());
              const store = mem.stores.get(sn);
              const makeReq = run => {
                pendingOps++;
                const q = { result: undefined, error: null, onsuccess: null, onerror: null };
                queueMicrotask(() => {
                  try { q.result = run(); q.onsuccess?.(); } catch (e) { q.error = e; q.onerror?.(); }
                  pendingOps--;
                  finishLater();
                });
                return q;
              };
              return {
                get: k => makeReq(() => store.get(k)),
                getAll: () => makeReq(() => [...store.values()]),
                put: (v, k) => makeReq(() => {
                  const key = k !== undefined ? k : v?.key;
                  store.set(key, v);
                  return key;
                }),
                delete: k => makeReq(() => { store.delete(k); return undefined; }),
                clear: () => makeReq(() => { store.clear(); return undefined; }),
                openCursor: () => {
                  pendingOps++;
                  const entries = [...store.entries()];
                  let idx = 0;
                  const q = { result: null, error: null, onsuccess: null, onerror: null };
                  const step = () => {
                    if (idx >= entries.length) {
                      q.result = null;
                      q.onsuccess?.();
                      pendingOps--;
                      finishLater();
                      return;
                    }
                    const [key, value] = entries[idx++];
                    q.result = { key, value, continue: () => queueMicrotask(step) };
                    q.onsuccess?.();
                  };
                  queueMicrotask(step);
                  return q;
                },
              };
            };
            void list;
            finishLater();
            return tx;
          },
        };
        req.result = db;
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
    _dump: (name, sn) => dbs.get(name)?.stores.get(sn) || new Map(),
  };
}

test('5.7.2 classifyCleanupReport: index match, stale size, deleted pack', () => {
  const packs = [
    { id: 'pk_a', nom: 'Strings A', contentHash: 'hash_a' },
  ];
  const remembered = new Map([
    ['file:///storage/emulated/0/Download/strings.zip', {
      identity: '1000:200',
      banks: [{ id: 'pk_a', hash: 'hash_a' }],
    }],
    ['file:///storage/emulated/0/Download/changed.zip', {
      identity: '1000:200',
      banks: [{ id: 'pk_a', hash: 'hash_a' }],
    }],
    ['file:///storage/emulated/0/Download/removed.zip', {
      identity: '500:100',
      banks: [{ id: 'pk_missing', hash: 'hash_x' }],
    }],
  ]);

  const report = classifyCleanupReport({
    archives: [
      { path: '/storage/emulated/0/Download/strings.zip', sourceId: 'file:///storage/emulated/0/Download/strings.zip', name: 'strings.zip', size: 1000, modified: 200, kind: 'decent-archive', presetHashes: [] },
      { path: '/storage/emulated/0/Download/changed.zip', sourceId: 'file:///storage/emulated/0/Download/changed.zip', name: 'changed.zip', size: 9999, modified: 200, kind: 'decent-archive', presetHashes: [] },
      { path: '/storage/emulated/0/Download/removed.zip', sourceId: 'file:///storage/emulated/0/Download/removed.zip', name: 'removed.zip', size: 500, modified: 100, kind: 'decent-archive', presetHashes: [] },
    ],
  }, { packs, rememberedSources: remembered });

  assert.equal(report.safeArchives.length, 1);
  assert.equal(report.safeArchives[0].name, 'strings.zip');
  assert.equal(report.safeArchives[0].matchMethod, 'index');
  assert.equal(report.partialArchives.length, 0);
  assert.equal(report.updateFirstArchives.length, 0);
});

test('5.7.2 classifyCleanupReport: Decent XML SHA-256 coverage & outdated protection', () => {
  const packs = [
    { id: 'pk_full', nom: 'Decent Full', externalType: 'decent', decentSource: { reader: '3.29.28', files: [1], presets: [{ sha256: 'aaa' }, { sha256: 'bbb' }] } },
    { id: 'pk_part', nom: 'Decent Part', externalType: 'decent', decentSource: { reader: '3.29.28', files: [1], presets: [{ sha256: 'ccc' }] } },
    { id: 'pk_old', nom: 'Decent Old', externalType: 'decent', decentSource: { reader: '3.10.0', presets: [{ sha256: 'eee' }] } },
  ];

  const report = classifyCleanupReport({
    archives: [
      { path: '/d/full.dslibrary', name: 'full.dslibrary', size: 300, modified: 10, kind: 'decent-archive', presetHashes: ['aaa', 'bbb'] },
      { path: '/d/part.zip', name: 'part.zip', size: 200, modified: 10, kind: 'decent-archive', presetHashes: ['ccc', 'ddd'] },
      { path: '/d/old.zip', name: 'old.zip', size: 400, modified: 10, kind: 'decent-archive', presetHashes: ['eee'] },
    ],
  }, {
    packs,
    isOutdated: p => p.externalType === 'decent' && p.decentSource?.reader !== '3.29.28',
    isUpdatable: p => !!p.decentSource?.files,
  });

  assert.equal(report.safeArchives.length, 1);
  assert.equal(report.safeArchives[0].name, 'full.dslibrary');
  assert.equal(report.safeArchives[0].matchMethod, 'preset-sha256');
  assert.equal(report.partialArchives.length, 1);
  assert.equal(report.partialArchives[0].name, 'part.zip');
  assert.equal(report.partialArchives[0].covered, 1);
  assert.equal(report.partialArchives[0].total, 2);
  assert.equal(report.updateFirstArchives.length, 1);
  assert.equal(report.updateFirstArchives[0].name, 'old.zip');
});

test('5.7.2 classifyCleanupReport: sourceHash SFZ single/multi, pupitre-pack, SF2 & manualFolders', () => {
  const packs = [
    { id: 'pk_s1', nom: 'SFZ One', sourceHash: 's1', instruments: [{ source: 'horn.sfz' }] },
    { id: 'pk_m1', nom: 'SFZ M1', sourceHash: 'm1' },
    { id: 'pk_m2', nom: 'SFZ M2', sourceHash: 'm2' },
    { id: 'pk_p1', nom: 'Pack P1', sourceHash: 'p1' },
    { id: 'pk_sf2', nom: 'Font SF2', sourceHash: 'f1' },
  ];

  const report = classifyCleanupReport({
    archives: [
      { path: '/d/one.zip', name: 'one.zip', size: 10, modified: 1, kind: 'sfz-archive', sha256: 's1', sfzEntries: ['horn.sfz'] },
      { path: '/d/multi-ok.zip', name: 'multi-ok.zip', size: 20, modified: 1, kind: 'sfz-archive', sha256: 'm_all', sfzEntries: ['a.sfz', 'b.sfz'], sfzEntryHashes: ['m1', 'm2'] },
      { path: '/d/multi-part.zip', name: 'multi-part.zip', size: 30, modified: 1, kind: 'sfz-archive', sha256: 'm_part', sfzEntries: ['a.sfz', 'b.sfz'], sfzEntryHashes: ['m1', 'm_missing'] },
      { path: '/d/pack.zip', name: 'pack.zip', size: 40, modified: 1, kind: 'pupitre-pack', sha256: 'p1' },
      { path: '/d/font.sf2', name: 'font.sf2', size: 50, modified: 1, kind: 'sf2', sha256: 'f1' },
    ],
    folders: [
      { path: '/d/HornFolder', dir: 'Download/HornFolder', size: 8000, files: [{ name: 'horn.sfz', sourceId: 'file:///d/HornFolder/horn.sfz' }] },
    ],
  }, { packs });

  assert.deepEqual(report.safeArchives.map(x => x.name).sort(), ['multi-ok.zip', 'one.zip', 'pack.zip']);
  assert.deepEqual(report.partialArchives.map(x => x.name).sort(), ['font.sf2', 'multi-part.zip']);
  assert.equal(report.manualFolders.length, 1);
  assert.equal(report.manualFolders[0].dir, 'Download/HornFolder');
});

test('5.7.2 classifyCleanupReport: protects newest backup and lists old backups & installers', () => {
  const report = classifyCleanupReport({
    backups: [
      { path: '/d/Pupitre-sauvegarde-2026-12-20.json', name: 'Pupitre-sauvegarde-2026-12-20.json', size: 100, modified: 1000 },
      { path: '/d/Pupitre-sauvegarde-2026-12-28.json', name: 'Pupitre-sauvegarde-2026-12-28.json', size: 150, modified: 3000 },
      { path: '/d/Pupitre-sauvegarde-2026-12-25.json', name: 'Pupitre-sauvegarde-2026-12-25.json', size: 120, modified: 2000 },
    ],
    installers: [
      { path: '/d/Pupitre-5.7.0-MAJ-signee-arm64.apk', name: 'Pupitre-5.7.0-MAJ-signee-arm64.apk', size: 337000000, modified: 1500 },
      { path: '/d/Pupitre-5.6.5-Installation.html', name: 'Pupitre-5.6.5-Installation.html', size: 500000, modified: 1000 },
    ],
  });

  assert.equal(report.protectedBackup.name, 'Pupitre-sauvegarde-2026-12-28.json');
  assert.equal(report.backups[0].protected, true);
  assert.deepEqual(report.oldBackups.map(b => b.name), [
    'Pupitre-sauvegarde-2026-12-25.json',
    'Pupitre-sauvegarde-2026-12-20.json',
  ]);
  assert.equal(report.installers.length, 2);
  assert.equal(report.summary.oldBackupBytes, 220);
  assert.equal(report.summary.installerBytes, 337500000);
  assert.equal(report.summary.totalReclaimableBytes, 337500220);
});

test('5.7.2 scan-index listRememberedSources & forgetSource round-trip', async () => {
  const prev = globalThis.indexedDB;
  const mock = createMockIndexedDB({
    'pupitre-scan-index': {
      sources: {
        'file:///a.zip': { identity: '10:20', banks: [{ id: 'pk_1', hash: 'h1' }] },
        'file:///b.zip': { identity: '30:40', banks: [{ id: 'pk_2', hash: 'h2' }] },
      },
    },
  });
  globalThis.indexedDB = mock;
  try {
    const { listRememberedSources, forgetSource } = await import('../app/src/main/assets/www/js/scan-index.js?t=572');
    const all = await listRememberedSources();
    assert.equal(all.size, 2);
    assert.equal(all.get('file:///a.zip').identity, '10:20');
    await forgetSource('file:///a.zip');
    const after = await listRememberedSources();
    assert.equal(after.size, 1);
    assert.equal(after.has('file:///a.zip'), false);
    assert.equal(after.has('file:///b.zip'), true);
  } finally {
    if (prev === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = prev;
  }
});

test('5.7.2 decoded-pcm-store refreshDecodedPCMBytes & clearDecodedPCM round-trip', async () => {
  const prev = globalThis.indexedDB;
  const mock = createMockIndexedDB({
    'pupitre-pcm-cache-v2': {
      pcm: { k1: { key: 'k1' }, k2: { key: 'k2' } },
      meta: { k1: { key: 'k1', bytes: 1024 }, k2: { key: 'k2', bytes: 2048 } },
    },
  });
  globalThis.indexedDB = mock;
  try {
    const { refreshDecodedPCMBytes, clearDecodedPCM, decodedPCMStats } = await import('../app/src/main/assets/www/js/decoded-pcm-store.js?t=572');
    const bytes = await refreshDecodedPCMBytes();
    assert.equal(bytes, 3072);
    assert.equal(decodedPCMStats().bytes, 3072);
    const freed = await clearDecodedPCM();
    assert.equal(freed, 3072);
    assert.equal(decodedPCMStats().bytes, 0);
    assert.equal(mock._dump('pupitre-pcm-cache-v2', 'pcm').size, 0);
    assert.equal(mock._dump('pupitre-pcm-cache-v2', 'meta').size, 0);
  } finally {
    if (prev === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = prev;
  }
});

test('5.7.2 Java StorageCleaner & DiskSampleCache safety contracts', async () => {
  const cleaner = await fs.readFile(new URL('../app/src/main/java/fr/pupitre/atelier/StorageCleaner.java', import.meta.url), 'utf8');
  assert.match(cleaner, /isAllowedCleanupName/, 'Must validate filenames against allowlist');
  assert.match(cleaner, /abs\.equals\(can\)/, 'Must refuse symlinks');
  assert.match(cleaner, /can\.isFile\(\)/, 'Must refuse directories and non-regular files');
  assert.match(cleaner, /\/android\/data\//, 'Must block Android/data');
  assert.match(cleaner, /\/android\/obb\//, 'Must block Android/obb');

  const diskCache = await fs.readFile(new URL('../app/src/main/java/fr/pupitre/atelier/DiskSampleCache.java', import.meta.url), 'utf8');
  assert.match(diskCache, /synchronized\s+long\s+bytesUsed\s*\(/, 'DiskSampleCache must expose bytesUsed()');
  assert.match(diskCache, /synchronized\s+long\s+clearAll\s*\(/, 'DiskSampleCache must expose clearAll()');
  assert.match(diskCache, /isActiveTarget/, 'clearAll() must skip active writes');

  const nativeEngine = await fs.readFile(new URL('../app/src/main/java/fr/pupitre/atelier/NativeEngine.java', import.meta.url), 'utf8');
  assert.doesNotMatch(nativeEngine, /@JavascriptInterface[^\n]*diskCacheBytes|@JavascriptInterface[^\n]*clearDiskCache/, 'Cache helpers must stay package-private');
});

test('5.10.0 Version is 5.10.0 / 231', () => {
  assert.equal(APP_VERSION, '5.10.0');
  assert.equal(APP_VERSION_CODE, 231);
});
