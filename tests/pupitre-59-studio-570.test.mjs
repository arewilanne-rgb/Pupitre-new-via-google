import test from 'node:test';
import assert from 'node:assert/strict';

const root = '../app/src/main/assets/www/js/';

test('5.7.0 Native StudioRoom exposes all 8 FDN/ER/2-band params', async () => {
  const { NativeAudioContext, RecordingTransport } = await import(root + 'native-audio.js');
  const ctx = new NativeAudioContext({}, new RecordingTransport(48000, 'studio45'));
  const room = ctx.studioProcessor('room');
  const expected = ['decay', 'high', 'motion', 'predelayMs', 'lowDecay', 'early', 'width', 'lowcutHz'];
  for (const name of expected) {
    assert.ok(room[name] && typeof room[name].value === 'number', `Missing param ${name}`);
  }
  assert.equal(room.predelayMs.value, 0);
  assert.equal(room.lowDecay.value, 0.8);
  assert.equal(room.early.value, 0.35);
  assert.equal(room.width.value, 1);
  assert.equal(room.lowcutHz.value, 120);
});

test('5.7.0 fxrack fdn & tape (bande/lampe/transfo) definitions & instantiation', async () => {
  const { EFFECTS, defaultParams, createEffect } = await import(root + 'fxrack.js');
  const { NativeAudioContext, RecordingTransport } = await import(root + 'native-audio.js');

  assert.ok(EFFECTS.fdn, 'EFFECTS.fdn must exist');
  for (const k of ['decay', 'high', 'motion', 'pre', 'early', 'lowDecay', 'lowcut', 'width', 'mix']) {
    assert.ok(k in defaultParams('fdn'), `Missing fdn param ${k}`);
  }
  assert.ok(EFFECTS.tape.params.mode?.options?.includes('bande'));
  assert.ok(EFFECTS.tape.params.mode?.options?.includes('lampe'));
  assert.ok(EFFECTS.tape.params.mode?.options?.includes('transfo'));

  const ctx = new NativeAudioContext({}, new RecordingTransport(48000, 'studio45,tplimiter'));
  const fdn = createEffect(ctx, 'fdn', { decay: 2.2, pre: 25, early: 0.5, lowDecay: 0.75, lowcut: 180, width: 1.2 }, {});
  assert.ok(fdn.input && fdn.output);
  fdn.stop();

  for (const mode of ['bande', 'lampe', 'transfo']) {
    const tape = createEffect(ctx, 'tape', { mode, drive: 0.25, warmth: 0.5, mix: 0.6 }, {});
    assert.ok(tape.input && tape.output);
    tape.stop();
  }
});

test('5.7.0 Flagship spaceverb, fdn, tape presets & 30+ studio channel strips resolve cleanly', async () => {
  const { effectPresets } = await import(root + 'fx-presets.js');
  const sv = effectPresets('spaceverb');
  for (const id of ['scoring-stage', 'wood-chamber', 'emt-plate', 'cathedral-lush', 'cinema-tail']) {
    const hit = sv.find(p => p.id === id);
    assert.ok(hit, `Missing spaceverb preset ${id}`);
    assert.ok(!hit.byInstrument, `${id} must appear in Salle partagée (no byInstrument)`);
  }
  const fdn = effectPresets('fdn');
  for (const id of ['fdn-scoring', 'fdn-chamber', 'fdn-cathedral', 'fdn-plate']) {
    assert.ok(fdn.some(p => p.id === id), `Missing fdn preset ${id}`);
  }
  const tape = effectPresets('tape');
  for (const id of ['tape-velvet', 'tube-warm', 'transfo-punch', 'cinema-silk']) {
    assert.ok(tape.some(p => p.id === id), `Missing tape preset ${id}`);
  }

  // Verify fxrackui.js INST_RECIPES without requiring browser DOM
  const fs = await import('node:fs/promises');
  const uiSrc = await fs.readFile(new URL(root + 'daw/fxrackui.js', import.meta.url), 'utf8');
  const instBlock = uiSrc.match(/const INST_RECIPES\s*=\s*\[([\s\S]*?)\n\];/);
  assert.ok(instBlock, 'Could not locate INST_RECIPES block in fxrackui.js');
  const recipeMatches = [...instBlock[1].matchAll(/chain\(\[([\s\S]*?)\]\)/g)];
  assert.ok(recipeMatches.length >= 30, `Expected >= 30 INST_RECIPES, found ${recipeMatches.length}`);
  for (const m of recipeMatches) {
    const pairs = [...m[1].matchAll(/\['([a-z0-9_]+)'\s*,\s*'([a-z0-9_-]+)'\]/g)];
    assert.ok(pairs.length >= 1, `No preset pairs found in ${m[1]}`);
    for (const [, type, id] of pairs) {
      assert.ok(effectPresets(type).some(p => p.id === id), `Unresolved recipe preset ${type}/${id}`);
    }
  }
});

test('5.7.0 Global SONG_SIGNATURES apply purely in Node & MASTER_PRESETS include 5.7.0 presets', async () => {
  const { SONG_SIGNATURES, songSignatureLabel, applySongSignature } = await import(root + 'daw/signatures.js');
  const fs = await import('node:fs/promises');
  assert.equal(SONG_SIGNATURES.length, 6);
  for (const sig of SONG_SIGNATURES) {
    const song = { tracks: [], masterFx: [], mastering: null, sendRoom: null };
    const applied = applySongSignature(song, sig.id);
    assert.equal(applied.id, sig.id);
    assert.equal(song.signature, sig.id);
    assert.equal(songSignatureLabel(song), sig.name);
    assert.ok(song.sendRoom && typeof song.sendRoom.params === 'object');
    assert.ok(song.mastering && Array.isArray(song.mastering.fx) && song.mastering.fx.length >= 2);
    const glue = song.mastering.fx.find(f => f.type === 'glue');
    if (glue) assert.ok(glue.params.threshold > -8, `Signature ${sig.id} glue threshold must stay > -8`);
  }

  // Verify masteringui.js defines neoclassique_velours and onirique_soie
  const mstSrc = await fs.readFile(new URL(root + 'daw/masteringui.js', import.meta.url), 'utf8');
  assert.ok(mstSrc.includes('neoclassique_velours'));
  assert.ok(mstSrc.includes('onirique_soie'));
});

test('5.7.0 Expressive phrasing cinema style & applyExpressivePhraseToTrack', async () => {
  const { PHRASE_STYLES, expressivePhrase, applyExpressivePhraseToTrack, restoreOriginalPhrase } = await import(root + 'daw/phrasing.js');
  assert.ok(PHRASE_STYLES.some(s => s.id === 'cinema'));

  const res = expressivePhrase(
    [{ t: 0, d: 2, m: 60, v: 0.7 }, { t: 2, d: 2, m: 67, v: 0.7 }],
    { style: 'cinema', instId: 'vln1', clipStart: 0, clipLen: 4, amount: 0.85, withCurves: true }
  );
  assert.ok(res.exprPoints.length >= 6, 'Expected messa di voce CC11 swell points');
  assert.ok(res.stats.swells >= 2);

  const song = {
    tracks: [
      { id: 't1', inst: 'vln1', clips: [{ id: 'c1', start: 0, len: 8, notes: [{ t: 0, d: 2, m: 60, v: 0.7 }, { t: 2, d: 2, m: 64, v: 0.7 }] }], auto: {} },
    ],
  };
  const info = applyExpressivePhraseToTrack(song, 't1', 'cinema', { amount: 0.8, withCurves: true });
  assert.equal(info.clips, 1);
  assert.ok(song.tracks[0].auto.expr?.length >= 4);
  assert.equal(song.tracks[0].clips[0].notes[0].rawV, 0.7);
  const restored = restoreOriginalPhrase(song.tracks[0].clips[0].notes);
  assert.equal(restored[0].v, 0.7);
  assert.equal(restored[0].t, 0);
});

test('5.7.0 custom-ir.js import/list/load/delete round-trip (mocked IndexedDB)', async () => {
  const store = new Map();
  const prevIdb = globalThis.window;
  const mockIdb = {
    open() {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        const db = {
          createObjectStore() {},
          transaction() {
            const tx = { oncomplete: null, onerror: null, onabort: null };
            tx.objectStore = () => ({
              get(k) { const q = { result: store.get(k), onsuccess: null, onerror: null }; queueMicrotask(() => q.onsuccess?.()); return q; },
              put(v, k) { store.set(k, v); queueMicrotask(() => tx.oncomplete?.()); },
              delete(k) { store.delete(k); queueMicrotask(() => tx.oncomplete?.()); },
            });
            return tx;
          },
        };
        req.result = db;
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
  const prevGlobalIdb = globalThis.indexedDB;
  globalThis.window = { indexedDB: mockIdb };
  globalThis.indexedDB = mockIdb;
  try {
    const { importCustomIR, listCustomIRs, loadCustomIRBuffer, deleteCustomIR } = await import(root + 'custom-ir.js');
    const sr = 48000, n = 4800;
    const pcmL = new Float32Array(n), pcmR = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const e = Math.exp(-i / 1200);
      pcmL[i] = e * Math.sin(i * 0.13);
      pcmR[i] = e * Math.cos(i * 0.11);
    }
    const makeBuf = (c0, c1) => ({
      numberOfChannels: 2, length: c0.length, sampleRate: sr, duration: c0.length / sr,
      getChannelData: c => (c === 0 ? c0 : c1),
    });
    const fakeCtx = {
      sampleRate: sr,
      createBuffer: (ch, len) => makeBuf(new Float32Array(len), new Float32Array(len)),
      async decodeAudioData() { return makeBuf(pcmL, pcmR); },
    };
    const meta = await importCustomIR(new Blob([new Uint8Array(64)], { type: 'audio/wav' }), fakeCtx);
    assert.ok(meta.id && meta.sampleRate === sr);
    const list = await listCustomIRs();
    assert.ok(list.some(x => x.id === meta.id));
    const buf1 = await loadCustomIRBuffer(fakeCtx, meta.id);
    const buf2 = await loadCustomIRBuffer(fakeCtx, meta.id);
    assert.equal(buf1, buf2, 'loadCustomIRBuffer must cache per ctx');
    await deleteCustomIR(meta.id);
    const listAfter = await listCustomIRs();
    assert.ok(!listAfter.some(x => x.id === meta.id));
  } finally {
    if (prevIdb === undefined) delete globalThis.window;
    else globalThis.window = prevIdb;
    if (prevGlobalIdb === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = prevGlobalIdb;
  }
});

test('5.7.1 All EFFECTS & internal types expose set/retime/stop on NativeAudioContext', async () => {
  const { EFFECTS, defaultParams, createEffect } = await import(root + 'fxrack.js');
  const { NativeAudioContext, RecordingTransport } = await import(root + 'native-audio.js');
  const ctx = new NativeAudioContext({}, new RecordingTransport(48000, 'studio45,tplimiter'));
  const env = { bpm: () => 120, origin: () => 0, sidechain: () => ctx.createGain() };
  const allTypes = [...Object.keys(EFFECTS), 'level', 'tremor', 'drift', 'spread', 'breathe'];
  for (const type of allTypes) {
    const p = defaultParams(type);
    const fx = createEffect(ctx, type, p, env);
    assert.equal(typeof fx.set, 'function', `${type} missing set()`);
    assert.equal(typeof fx.retime, 'function', `${type} missing retime()`);
    assert.equal(typeof fx.stop, 'function', `${type} missing stop()`);
    fx.set(p);
    fx.retime();
    fx.stop();
  }
});

test('5.7.1 Shared reverb wrapper supports retime() and survives BPM changes without throwing', async () => {
  const { NativeAudioContext, RecordingTransport } = await import(root + 'native-audio.js');
  const prevWin = globalThis.window;
  const prevCtx = globalThis.AudioContext;
  const makeCtx = () => new NativeAudioContext({}, new RecordingTransport(48000, 'studio45,tplimiter'));
  globalThis.AudioContext = function () { return makeCtx(); };
  globalThis.window = { AudioContext: globalThis.AudioContext, addEventListener() {} };
  try {
    const audio = await import(root + 'audio.js');
    audio.ensureAudio();
    audio.warmTrackBuses(['t1']);
    audio.setTrackFx('t1', [
      { id: 'fx-sv', type: 'spaceverb', on: true, params: { decay: 2.2, mix: 0.35 } },
      { id: 'fx-rv', type: 'reverb', on: true, params: { size: 1.8, mix: 0.25 } },
    ]);
    assert.doesNotThrow(() => audio.transport.setBpm(110));
    assert.doesNotThrow(() => audio.transport.setBpm(96));
    assert.doesNotThrow(() => audio.setTrackFx('t1', []));
    const stats = audio.sharedReverbStats();
    assert.equal(stats.buses, 0, 'Shared reverb buses should be released after clearing track FX');
    assert.equal(stats.refs, 0, 'Shared reverb refs should be zero after clearing track FX');
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevCtx === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = prevCtx;
  }
});

test('5.10.0 Version is 5.10.0 / 231', async () => {
  const { APP_VERSION, APP_VERSION_CODE } = await import(root + 'version.js');
  assert.equal(APP_VERSION, '5.10.0');
  assert.equal(APP_VERSION_CODE, 231);
});
