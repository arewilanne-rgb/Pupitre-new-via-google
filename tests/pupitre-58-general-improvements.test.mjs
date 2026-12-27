import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

// Prevent module-level autosave timers (state.js) from keeping Node alive.
const origSetInterval = globalThis.setInterval;
globalThis.setInterval = (...args) => {
  const id = origSetInterval(...args);
  if (id && typeof id.unref === 'function') id.unref();
  return id;
};
const origSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (...args) => {
  const id = origSetTimeout(...args);
  if (id && typeof id.unref === 'function') id.unref();
  return id;
};

// Minimal DOM/storage/IndexedDB mocks for backup.js and recovery.js in Node.
function createFakeIndexedDB() {
  const dbs = new Map();
  function getStores(name) {
    let entry = dbs.get(name);
    if (!entry) {
      entry = new Map();
      dbs.set(name, entry);
    }
    return entry;
  }
  function makeDB(name) {
    const stores = getStores(name);
    return {
      createObjectStore(storeName, opts = {}) {
        if (!stores.has(storeName)) stores.set(storeName, { map: new Map(), keyPath: opts.keyPath ?? null });
        return {};
      },
      transaction(storeName) {
        const storeEntry = stores.get(storeName);
        if (!storeEntry) throw new Error(`Missing object store ${storeName}`);
        const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
        let pending = 0;
        let finished = false;
        const maybeComplete = () => {
          if (pending === 0 && !finished) {
            finished = true;
            queueMicrotask(() => tx.oncomplete?.());
          }
        };
        tx.objectStore = () => ({
          get(key) {
            const req = { result: undefined, onsuccess: null, onerror: null };
            pending++;
            queueMicrotask(() => {
              req.result = storeEntry.map.get(key);
              req.onsuccess?.();
              pending--;
              maybeComplete();
            });
            return req;
          },
          put(val, key) {
            const req = { result: undefined, onsuccess: null, onerror: null };
            pending++;
            queueMicrotask(() => {
              const k = storeEntry.keyPath ? val[storeEntry.keyPath] : key;
              storeEntry.map.set(k, val);
              req.result = k;
              req.onsuccess?.();
              pending--;
              maybeComplete();
            });
            return req;
          },
          delete(key) {
            const req = { result: undefined, onsuccess: null, onerror: null };
            pending++;
            queueMicrotask(() => {
              storeEntry.map.delete(key);
              req.onsuccess?.();
              pending--;
              maybeComplete();
            });
            return req;
          },
        });
        queueMicrotask(maybeComplete);
        return tx;
      },
    };
  }
  return {
    _dbs: dbs,
    open(name) {
      const existed = dbs.has(name);
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        const db = makeDB(name);
        req.result = db;
        if (!existed) req.onupgradeneeded?.({ target: req });
        req.onsuccess?.({ target: req });
      });
      return req;
    },
  };
}

const lsMap = new Map();
const lsMetrics = { sets: [] };
const fakeLocalStorage = {
  getItem: k => (lsMap.has(k) ? lsMap.get(k) : null),
  setItem: (k, v) => {
    const s = String(v);
    lsMetrics.sets.push({ k, len: s.length });
    lsMap.set(k, s);
  },
  removeItem: k => lsMap.delete(k),
};

const fakeIDB = createFakeIndexedDB();
globalThis.indexedDB = fakeIDB;
globalThis.localStorage = fakeLocalStorage;
globalThis.window ??= Object.assign(new EventTarget(), {
  indexedDB: fakeIDB,
  localStorage: fakeLocalStorage,
  matchMedia: () => ({ matches: false }),
});
globalThis.window.indexedDB = fakeIDB;
globalThis.document ??= Object.assign(new EventTarget(), {
  createElement() {
    return {
      style: {},
      classList: { add() {}, remove() {}, toggle() {} },
      append() {},
      setAttribute() {},
      removeAttribute() {},
    };
  },
  getElementById() { return null; },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
});

test('5.8.1 NativeEngine.java <-> pwa_android.cpp <-> native-audio.js bridge parity', () => {
  const javaPath = path.join(repoRoot, 'app/src/main/java/fr/pupitre/atelier/NativeEngine.java');
  const cppPath = path.join(repoRoot, 'app/src/main/cpp/pwa_android.cpp');
  const jsPath = path.join(repoRoot, 'app/src/main/assets/www/js/native-audio.js');
  const checkApkPath = path.join(repoRoot, 'tools/check-apk.py');

  const java = fs.readFileSync(javaPath, 'utf8');
  const cpp = fs.readFileSync(cppPath, 'utf8');
  const js = fs.readFileSync(jsPath, 'utf8');
  const checkApk = fs.readFileSync(checkApkPath, 'utf8');

  // Verify tools/check-apk.py regex matches every @JavascriptInterface method in NativeEngine.java.
  const checkApkRegexLine = checkApk.match(/required=re\.findall\(r'([^']+)',java\)/);
  assert.ok(checkApkRegexLine, 'tools/check-apk.py should define @JavascriptInterface regex');
  const checkApkRe = new RegExp(checkApkRegexLine[1], 'g');
  const matchedByTool = [...java.matchAll(checkApkRe)].map(m => m[1]);
  const allAnnotated = [...java.matchAll(/@(?:android\.webkit\.)?JavascriptInterface\s+public\s+[\w<>\[\]]+\s+(\w+)\s*\(/g)].map(m => m[1]);
  assert.deepEqual(matchedByTool, allAnnotated, 'tools/check-apk.py regex must match every @JavascriptInterface method');

  // Verify DiskSampleCache is instantiated in NativeEngine.java.
  assert.match(java, /new\s+DiskSampleCache\s*\(/, 'NativeEngine must instantiate DiskSampleCache');

  // Verify all 19 native methods match pwa_android.cpp JNI exports exactly.
  const nativeMethods = [...java.matchAll(/\bnative\s+[\w\[\]]+\s+(\w+)\s*\(/g)].map(m => m[1]).sort();
  assert.equal(nativeMethods.length, 19, `expected 19 native methods in NativeEngine.java, found ${nativeMethods.length}: ${nativeMethods.join(', ')}`);

  const jniExports = [...new Set([...cpp.matchAll(/Java_fr_pupitre_atelier_NativeEngine_(\w+)/g)].map(m => m[1]))].sort();
  assert.deepEqual(jniExports, nativeMethods, 'JNI exports in pwa_android.cpp must exactly match native methods in NativeEngine.java');

  // Verify stream bridge methods are exposed on NativeEngine.java and used in native-audio.js.
  for (const name of ['engineStreamBegin', 'engineStreamPush', 'engineStreamRender', 'engineStreamRead', 'engineStreamEnd']) {
    assert.ok(matchedByTool.includes(name), `${name} must be exposed as @JavascriptInterface in NativeEngine.java`);
  }
  for (const name of ['engineStreamBegin', 'engineStreamPush', 'engineStreamRender', 'engineStreamRead']) {
    assert.ok(js.includes(name), `${name} must be wired in native-audio.js`);
  }
});

test('5.8.2 MainActivity.kt Android lifecycle, audio focus, noisy receiver, multi-file picker, and exports pruning', () => {
  const ktPath = path.join(repoRoot, 'app/src/main/java/fr/pupitre/atelier/MainActivity.kt');
  const kt = fs.readFileSync(ktPath, 'utf8');

  assert.match(kt, /\bAudioFocusRequest\b/, 'MainActivity must manage AudioFocusRequest');
  assert.match(kt, /ACTION_AUDIO_BECOMING_NOISY/, 'MainActivity must handle ACTION_AUDIO_BECOMING_NOISY');
  assert.match(kt, /\.clipData\b/, 'MainActivity must support multi-file picker clipData');
  assert.match(kt, /exports/, 'MainActivity must manage exports cache directory');
  assert.match(kt, /old\.delete\(\)/, 'MainActivity must prune old exports cache files');

  const onPauseMatch = kt.match(/override\s+fun\s+onPause\(\)\s*\{[\s\S]*?\n\s*\}/);
  assert.ok(onPauseMatch, 'onPause() must exist in MainActivity.kt');
  assert.match(onPauseMatch[0], /nativeEngine\.engineSuspend\(true\)/, 'onPause() must call nativeEngine.engineSuspend(true)');

  const onResumeMatch = kt.match(/override\s+fun\s+onResume\(\)\s*\{[\s\S]*?\n\s*\}/);
  assert.ok(onResumeMatch, 'onResume() must exist in MainActivity.kt');
  assert.match(onResumeMatch[0], /nativeEngine\.engineSuspend\(false\)/, 'onResume() must call nativeEngine.engineSuspend(false)');
});

test('5.8.3 pwa_disk.cpp uses memory_order_seq_cst for Dekker servicing_/slot barrier', () => {
  const diskCppPath = path.join(repoRoot, 'app/src/main/cpp/pwa/pwa_disk.cpp');
  const cpp = fs.readFileSync(diskCppPath, 'utf8');

  assert.match(cpp, /servicing_\.exchange\(\s*true\s*,\s*std::memory_order_seq_cst\s*\)/, 'servicing_.exchange must use memory_order_seq_cst');
  assert.match(cpp, /flag\.store\(\s*false\s*,\s*std::memory_order_seq_cst\s*\)/, 'ServicingGuard destructor must release servicing_ with memory_order_seq_cst');
  assert.match(cpp, /slot\.load\(\s*std::memory_order_seq_cst\s*\)\s*!=\s*0/, 'post-guard slot rescan must use memory_order_seq_cst');
});

test('5.8.4 backup.js ZIP/JSON round-trip and recovery.js IndexedDB fallback & >2MB snapshot skip', async () => {
  const { state, newProject } = await import('../app/src/main/assets/www/js/state.js');
  const { backupBytes, backupZipBlob, restoreBackupAuto } = await import('../app/src/main/assets/www/js/backup.js');
  const { STORE, mirrorProject, readBestSavedState, writeSavedState } = await import('../app/src/main/assets/www/js/recovery.js');

  // Seed a project with a known name and song so backup round-trip is verifiable.
  const origProject = structuredClone(state.project);
  try {
    state.project = {
      ...newProject(),
      name: 'Test RoundTrip',
      song: {
        bars: 8,
        loop: { start: 0, end: 8 },
        zoom: 1,
        grid: 0.25,
        tracks: [],
        chords: [],
      },
    };

    // 1. JSON v1 backup round-trip via string.
    const jsonBk = await backupBytes();
    const jsonText = new TextDecoder().decode(jsonBk.bytes);
    const resStr = await restoreBackupAuto(jsonText, null);
    assert.ok(resStr.found >= 1, 'restoreBackupAuto should accept JSON string');

    // 2. ZIP v2 backup round-trip via Blob, ArrayBuffer, and Uint8Array.
    const zipBk = await backupZipBlob();
    assert.ok(zipBk.blob instanceof Blob, 'backupZipBlob should return a Blob');
    assert.ok(zipBk.bytes > 0, 'backupZipBlob should produce non-empty bytes');

    const resBlob = await restoreBackupAuto(zipBk.blob, null);
    assert.ok(resBlob.found >= 1, 'restoreBackupAuto should accept ZIP Blob');

    const zipBuf = await zipBk.blob.arrayBuffer();
    const resBuf = await restoreBackupAuto(zipBuf, null);
    assert.ok(resBuf.found >= 1, 'restoreBackupAuto should accept ZIP ArrayBuffer');

    const zipU8 = new Uint8Array(zipBuf);
    const resU8 = await restoreBackupAuto(zipU8, null);
    assert.ok(resU8.found >= 1, 'restoreBackupAuto should accept ZIP Uint8Array');
  } finally {
    state.project = origProject;
  }

  // 3. recovery.js: readBestSavedState falls back to IndexedDB mirror when localStorage is empty or stale.
  lsMap.clear();
  const makeState = (name, savedAt) => ({
    savedAt,
    project: {
      name,
      song: { bars: 4, loop: { on: false, a: 0, b: 4 }, chords: [], tracks: [] },
    },
    settings: {},
    carnet: [],
  });

  const older = makeState('OlderLS', 1000);
  const newer = makeState('NewerIDB', 2000);
  await mirrorProject(JSON.stringify(newer), 2000);
  const fromEmpty = await readBestSavedState(fakeLocalStorage);
  assert.equal(fromEmpty.recovered, true);
  assert.equal(fromEmpty.source, 'indexeddb');
  assert.equal(fromEmpty.data.project.name, 'NewerIDB');

  fakeLocalStorage.setItem(STORE, JSON.stringify(older));
  const fromStale = await readBestSavedState(fakeLocalStorage);
  assert.equal(fromStale.recovered, true);
  assert.equal(fromStale.source, 'indexeddb');
  assert.equal(fromStale.data.project.name, 'NewerIDB');

  // 4. recovery.js: >2 MB payload skips synchronous LATEST/PREVIOUS snapshots in localStorage.
  lsMap.clear();
  lsMetrics.sets.length = 0;
  const big = makeState('BigProject', 3000);
  big.settings.pad = 'x'.repeat(2 * 1024 * 1024 + 1024);
  const bigRaw = JSON.stringify(big);
  assert.ok(bigRaw.length > 2 * 1024 * 1024);
  writeSavedState(big, fakeLocalStorage, 100_000, bigRaw);
  const writtenKeys = lsMetrics.sets.map(x => x.k);
  assert.ok(writtenKeys.includes(STORE), 'main store key should still be written when under quota');
  assert.ok(!writtenKeys.includes(STORE + '.rescue.latest'), 'LATEST snapshot must be skipped for >2 MB payloads');
  assert.ok(!writtenKeys.includes(STORE + '.rescue.previous'), 'PREVIOUS snapshot must be skipped for >2 MB payloads');
});

test('5.8.5 server.js security headers and configurable HOST defaulting to 127.0.0.1', () => {
  const serverPath = path.join(repoRoot, 'server.js');
  execFileSync(process.execPath, ['--check', serverPath], { cwd: repoRoot });

  const src = fs.readFileSync(serverPath, 'utf8');
  assert.match(src, /const\s+host\s*=\s*process\.env\.HOST\s*\|\|\s*'127\.0\.0\.1'/, 'server.js HOST must default to 127.0.0.1');
  assert.match(src, /app\.listen\(\s*port\s*,\s*host\b/, 'server.js must bind app.listen to configured host');
  assert.match(src, /res\.setHeader\(\s*'X-Content-Type-Options'\s*,\s*'nosniff'\s*\)/, 'server.js must set X-Content-Type-Options: nosniff');
  assert.match(src, /res\.setHeader\(\s*'X-Frame-Options'\s*,\s*'SAMEORIGIN'\s*\)/, 'server.js must set X-Frame-Options: SAMEORIGIN');
  assert.match(src, /res\.setHeader\(\s*'Referrer-Policy'\s*,\s*'no-referrer'\s*\)/, 'server.js must set Referrer-Policy: no-referrer');
  assert.match(src, /app\.get\(\s*'\/healthz'/, 'server.js must expose /healthz endpoint');
});

test('5.8.6 spaces.js includes complementary hall profiles with finite positive parameters', async () => {
  const { SPACES } = await import('../app/src/main/assets/www/js/spaces.js');

  for (const id of ['chambre_boisee', 'scoring_stage', 'cathedrale_claire']) {
    const s = SPACES[id];
    assert.ok(s, `SPACES.${id} must exist`);
    assert.equal(typeof s.nom, 'string');
    assert.ok(s.nom.length > 0, `SPACES.${id}.nom must be non-empty`);
    for (const key of ['rt', 'tone', 'pre', 'level']) {
      assert.ok(Number.isFinite(s[key]) && s[key] > 0, `SPACES.${id}.${key} must be finite and > 0 (got ${s[key]})`);
    }
    assert.ok(s.tone <= 1, `SPACES.${id}.tone must be <= 1`);
  }
});
