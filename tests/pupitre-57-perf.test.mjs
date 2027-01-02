import test from 'node:test';
import assert from 'node:assert/strict';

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
globalThis.window ??= Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
globalThis.scheduler ??= { yield: () => Promise.resolve() };

// Instrumented localStorage for state.js flushSave() verification.
const lsStore = new Map();
const lsMetrics = { setCalls: 0, lastKey: null, lastVal: null };
globalThis.localStorage = {
  getItem: k => lsStore.get(k) ?? null,
  setItem: (k, v) => {
    lsMetrics.setCalls++;
    lsMetrics.lastKey = k;
    lsMetrics.lastVal = String(v);
    lsStore.set(k, String(v));
  },
  removeItem: k => lsStore.delete(k),
};

const root = '../app/src/main/assets/www/js/';

const makeHash = ch => ch.repeat(64);
const makeStreamMeta = () => ({
  pack: 'test-pack',
  mapped: true,
  bytes: 32 * 1024 * 1024,
  recordedLegato: false,
  importRole: 'sustain',
});
const makeStreamRegion = hash => ({
  file: 'violon.wav',
  sha256: hash,
  frames: 48000 * 4,
  sampleRate: 48000,
  channels: 2,
});

test('disk-samples: deduplicates concurrent calls by id, promotes priority, and boosts isDiskCached opens', async () => {
  const { loadDiskSample } = await import(root + 'disk-samples.js');
  const order = [];
  const gates = [];
  let openCalls = 0;

  const meta = makeStreamMeta();
  const cachedHash = makeHash('a');
  const cachedSet = new Set([cachedHash]);
  const ctx = {
    supports: cap => cap === 'dfd55',
    isDiskCached: hash => cachedSet.has(String(hash).toLowerCase()),
    async openDiskSample(region, _loop, _readBlob, id) {
      openCalls++;
      order.push(id);
      await new Promise(resolve => gates.push(resolve));
      return { duration: region.frames / region.sampleRate, id };
    },
  };

  // 1) Deduplicate concurrent calls sharing the same id + region.
  const regionA = makeStreamRegion(makeHash('1'));
  const p1 = loadDiskSample(ctx, 'dedup-1', meta, regionA, () => null, 5);
  const p2 = loadDiskSample(ctx, 'dedup-1', meta, regionA, () => null, 50);
  await Promise.resolve();
  await Promise.resolve();
  while (gates.length) gates.shift()();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(openCalls, 1, 'concurrent duplicate loadDiskSample calls must invoke openDiskSample once');
  assert.equal(r1, r2, 'concurrent calls for the same id+region must resolve to the same entry');

  // 2) Fill all 6 concurrency slots so subsequent tasks wait in PriorityTaskQueue,
  // then verify priority promotion AND +20 boost for isDiskCached regions.
  order.length = 0;
  gates.length = 0;
  let openCalls2 = 0;
  const ctx2 = {
    supports: cap => cap === 'dfd55',
    isDiskCached: hash => cachedSet.has(String(hash).toLowerCase()),
    async openDiskSample(region, _loop, _readBlob, id) {
      openCalls2++;
      order.push(id);
      await new Promise(resolve => gates.push(resolve));
      return { duration: region.frames / region.sampleRate, id };
    },
  };

  const blockers = Array.from({ length: 6 }, (_, i) =>
    loadDiskSample(ctx2, `blocker-${i}`, meta, makeStreamRegion(makeHash(String(i + 2))), () => null, 100)
  );
  // Queue 3 pending jobs while all 6 slots are occupied:
  // - low: uncached, priority 10
  // - promoted: uncached, starts at priority 5, promoted to 25 via duplicate call
  // - cached: isDiskCached=true, priority 10 -> effectivePriority = 30
  const lowP = loadDiskSample(ctx2, 'job-low', meta, makeStreamRegion(makeHash('b')), () => null, 10);
  const promReg = makeStreamRegion(makeHash('c'));
  const promP1 = loadDiskSample(ctx2, 'job-promoted', meta, promReg, () => null, 5);
  const promP2 = loadDiskSample(ctx2, 'job-promoted', meta, promReg, () => null, 25);
  const cachedP = loadDiskSample(ctx2, 'job-cached', meta, makeStreamRegion(cachedHash), () => null, 10);

  // Drain all slots step-by-step (each release pumps the next highest-priority pending job).
  const allPromises = [...blockers, lowP, promP1, promP2, cachedP];
  await Promise.resolve();
  await Promise.resolve();
  for (let i = 0; i < 20 && gates.length > 0; i++) {
    gates.shift()();
    await new Promise(r => setImmediate(r));
  }
  await Promise.all(allPromises);
  assert.equal(openCalls2, 9, '6 blockers + 3 unique pending jobs (duplicate promoted job deduplicated)');
  assert.equal(await promP1, await promP2, 'promoting call must resolve to the same entry');

  const pendingOrder = order.slice(6);
  assert.deepEqual(
    pendingOrder,
    ['job-cached', 'job-promoted', 'job-low'],
    `expected cached (eff=30) -> promoted (eff=25) -> low (eff=10), got ${JSON.stringify(pendingOrder)}`
  );
});

test('native-audio: BridgeTransport.cacheDiskSample coalesces concurrent uploads by sha256 and marks isDiskCached', async () => {
  const { BridgeTransport } = await import(root + 'native-audio.js');
  const calls = { begin: 0, append: 0, commit: 0, abort: 0, readBlob: 0 };
  const payload = new Uint8Array(256 * 1024); // > 192 KiB => 2 chunks
  payload.fill(42);
  const blob = new Blob([payload]);
  const hashUpper = makeHash('D').toUpperCase();
  const hashLower = hashUpper.toLowerCase();

  let releaseBlob;
  const blobGate = new Promise(resolve => { releaseBlob = resolve; });

  const bridge = {
    diskSampleBegin(h, size) {
      calls.begin++;
      assert.equal(size, payload.byteLength);
      assert.equal(h.toLowerCase(), hashLower);
      return 'tok-1';
    },
    diskSampleAppend(tok, b64) {
      calls.append++;
      assert.equal(tok, 'tok-1');
      assert.ok(b64.length > 0);
      return true;
    },
    diskSampleCommit(tok) {
      calls.commit++;
      assert.equal(tok, 'tok-1');
      return true;
    },
    diskSampleAbort() {
      calls.abort++;
    },
  };

  const t = new BridgeTransport(bridge);
  assert.equal(t.isDiskCached(hashUpper), false);

  const readBlob = async () => {
    calls.readBlob++;
    await blobGate;
    return blob;
  };
  const p1 = t.cacheDiskSample(hashUpper, readBlob, () => true);
  const p2 = t.cacheDiskSample(hashLower, readBlob, () => true);
  const p3 = t.cacheDiskSample(hashUpper, readBlob, () => true);
  assert.equal(p1, p2, 'mixed-case sha256 calls must coalesce');
  assert.equal(p1, p3);

  releaseBlob();
  const [ok1, ok2, ok3] = await Promise.all([p1, p2, p3]);
  assert.equal(ok1, true);
  assert.equal(ok2, true);
  assert.equal(ok3, true);
  assert.equal(calls.readBlob, 1, 'readBlob called once across 3 coalesced uploads');
  assert.equal(calls.begin, 1, 'diskSampleBegin called once');
  assert.equal(calls.append, 2, '256 KiB payload uploads in 2 chunks of 192 KiB');
  assert.equal(calls.commit, 1, 'diskSampleCommit called once');
  assert.equal(t.isDiskCached(hashLower), true, 'isDiskCached must be true after successful commit');
  assert.equal(t.isDiskCached(hashUpper), true, 'isDiskCached lookup must be case-insensitive');

  // 'ready' fast-path also records isDiskCached(hash) === true.
  const readyHash = makeHash('e');
  const t2 = new BridgeTransport({
    diskSampleBegin: () => 'ready',
    diskSampleAppend: () => { throw new Error('should not append on ready'); },
    diskSampleCommit: () => { throw new Error('should not commit on ready'); },
    diskSampleAbort: () => {},
  });
  const okReady = await t2.cacheDiskSample(readyHash, async () => new Blob([new Uint8Array(64)]), () => true);
  assert.equal(okReady, true);
  assert.equal(t2.isDiskCached(readyHash), true, 'isDiskCached must be true after begin()==="ready"');
});

test('state: flushSave skips redundant localStorage.setItem on unchanged payload and writes on change', async () => {
  const { state, initStore, save, flushSave } = await import(root + 'state.js');
  await initStore();
  lsMetrics.setCalls = 0;

  // First flush after initStore must write to localStorage.
  flushSave();
  const afterFirst = lsMetrics.setCalls;
  assert.ok(afterFirst > 0, `first flushSave must write to localStorage (got ${afterFirst})`);

  // Repeated flushes with unchanged {project, settings, progress} must skip setItem completely.
  flushSave();
  flushSave();
  flushSave();
  assert.equal(lsMetrics.setCalls, afterFirst, 'unchanged payload must skip redundant localStorage.setItem calls');

  // Mutating project and invalidating projCache via save() must trigger a write.
  state.project.title = 'Pupitre 5.7 Perf Check';
  save();
  flushSave();
  const afterProjectEdit = lsMetrics.setCalls;
  assert.ok(afterProjectEdit > afterFirst, 'changed project payload must write to localStorage');
  assert.ok(lsMetrics.lastVal.includes('Pupitre 5.7 Perf Check'));

  // Subsequent unchanged flush skips again.
  flushSave();
  assert.equal(lsMetrics.setCalls, afterProjectEdit, 'unchanged post-edit payload must skip localStorage.setItem');

  // Mutating settings (not cached via projCache) also triggers a write.
  state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
  flushSave();
  assert.ok(lsMetrics.setCalls > afterProjectEdit, 'changed settings payload must write to localStorage');
});

test('room-ir-data & studio-ir-data: fast execution, acoustic invariants, and S.metal coupled oscillator accuracy', async () => {
  const { computeSpaceIR } = await import(root + 'room-ir-data.js');
  const { generateStudioIR } = await import(root + 'studio-ir-data.js');
  const { SPACES } = await import(root + 'spaces.js');

  const sr = 48000;
  // 1) Coupled oscillator recurrence accuracy vs Math.sin over 9 s @ 48 kHz (longest metallic mode).
  const len = sr * 9;
  const rt = 9 / 1.5;
  let maxErr = 0;
  for (const ch of [0, 1]) {
    for (const [j, [f, a]] of [[1173, 0.07], [2711, 0.055], [4337, 0.04], [5903, 0.03]].entries()) {
      const w = (2 * Math.PI * (f * (1 + ch * 0.003))) / sr;
      const dk = Math.exp(-1 / (sr * rt * 0.35));
      const c = 2 * Math.cos(w);
      let s0 = Math.sin(j);
      let s1 = Math.sin(w + j);
      let e = a;
      for (let i = 0; i < len; i += 1) {
        if ((i & 4095) === 0 || i === len - 1) {
          const ref = Math.sin(w * i + j);
          const err = Math.abs(e * (s0 - ref));
          if (err > maxErr) maxErr = err;
        }
        const sn = c * s1 - s0;
        s0 = s1;
        s1 = sn;
        e *= dk;
      }
    }
  }
  assert.ok(maxErr < 1e-9, `coupled oscillator max amplitude error too large: ${maxErr}`);

  // 2) S.metal IR generation speed + sanity (finite, non-silent, stereo).
  const metalSpace = Object.values(SPACES).find(s => s.metal);
  assert.ok(metalSpace, 'SPACES must include a metallic space');
  const t0 = performance.now();
  const metalIR = computeSpaceIR(sr, metalSpace);
  const metalMs = performance.now() - t0;
  assert.equal(metalIR.length, 2);
  let metalEnergy = 0;
  for (let i = 0; i < metalIR[0].length; i++) {
    assert.ok(Number.isFinite(metalIR[0][i]) && Number.isFinite(metalIR[1][i]));
    metalEnergy += metalIR[0][i] * metalIR[0][i] + metalIR[1][i] * metalIR[1][i];
  }
  assert.ok(metalEnergy > 1, 'metallic IR must carry non-trivial energy');
  assert.ok(metalMs < 3000, `metallic IR generation too slow: ${metalMs.toFixed(1)} ms`);

  // 3) Studio IR generation speed + stereo energy norm (~0.64 per channel pair = (.8)^2).
  const t1 = performance.now();
  const studioIR = generateStudioIR(sr, { model: 'salle', decay: 2.4, lowDecay: 1.15, highDecay: 0.72, diffusion: 0.85, preDelay: 0.018 });
  const studioMs = performance.now() - t1;
  assert.equal(studioIR.length, 2);
  let sEnergy = 0;
  for (let i = 0; i < studioIR[0].length; i++) {
    assert.ok(Number.isFinite(studioIR[0][i]) && Number.isFinite(studioIR[1][i]));
    sEnergy += studioIR[0][i] * studioIR[0][i] + studioIR[1][i] * studioIR[1][i];
  }
  assert.ok(Math.abs(sEnergy - 0.64) < 0.02 || Math.abs(sEnergy - 1.28) < 0.05, `unexpected studio IR energy: ${sEnergy}`);
  assert.ok(studioMs < 2000, `studio IR generation too slow: ${studioMs.toFixed(1)} ms`);

  console.log(`IR perf: metal=${metalMs.toFixed(1)}ms maxOscErr=${maxErr.toExponential(3)}, studio=${studioMs.toFixed(1)}ms energy=${sEnergy.toFixed(4)}`);
});

test('daw/playhead: skips redundant animate() (<0.25 px), skips style.transform on success, cancels and clears on stop()', async () => {
  const { playheadAnimator } = await import(root + 'daw/playhead.js');

  function makeEl() {
    const log = { animate: 0, transformWrites: 0, cancels: 0, anims: [] };
    let transform = '';
    const el = {
      log,
      style: {
        get transform() { return transform; },
        set transform(v) { log.transformWrites++; transform = v; },
      },
      animate() {
        log.animate++;
        const a = {
          canceled: false,
          cancel() {
            this.canceled = true;
            log.cancels++;
          },
        };
        log.anims.push(a);
        return a;
      },
    };
    return el;
  }

  const el = makeEl();
  const ph = playheadAnimator([el]);

  // First sync creates 1 animation and does NOT redundantly write style.transform.
  ph.sync([[el, 100.0, 160.0]]);
  assert.equal(el.log.animate, 1);
  assert.equal(el.log.transformWrites, 0, 'must skip redundant style.transform after successful animate()');
  assert.equal(el.log.cancels, 0);

  // Sub-0.25 px jitter reuses the running animation with zero new animate()/cancel()/transform writes.
  ph.sync([[el, 100.12, 160.20]]);
  ph.sync([[el, 100.24, 160.24]]);
  assert.equal(el.log.animate, 1, 'sub-0.25 px delta must skip recreating animation');
  assert.equal(el.log.cancels, 0, 'reused animation must not be canceled');
  assert.equal(el.log.transformWrites, 0);

  // >= 0.25 px move creates a new animation and cancels the old one.
  ph.sync([[el, 100.30, 160.30]]);
  assert.equal(el.log.animate, 2);
  assert.equal(el.log.cancels, 1, 'previous animation must be canceled when replaced');
  assert.equal(el.log.anims[0].canceled, true);
  assert.equal(el.log.anims[1].canceled, false);
  assert.equal(el.log.transformWrites, 0);

  // stop() cancels the active animation and clears the WeakMap cache.
  ph.stop();
  assert.equal(el.log.cancels, 2);
  assert.equal(el.log.anims[1].canceled, true);

  // Identical coords after stop() must create a fresh animation (cache was cleared).
  ph.sync([[el, 100.30, 160.30]]);
  assert.equal(el.log.animate, 3, 'stop() must clear last-coord cache');
  assert.equal(el.log.transformWrites, 0);

  // Fallback path (x1 === null) writes style.transform directly and cancels prior animation.
  ph.sync([[el, 42, null]]);
  assert.equal(el.log.transformWrites, 1);
  assert.equal(el.style.transform, 'translate3d(42px,0,0)');
  assert.equal(el.log.cancels, 3);
});
