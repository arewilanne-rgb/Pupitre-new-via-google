import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const jsRoot = '../app/src/main/assets/www/js/';

const BUTTERWORTH_DB = 20 * Math.log10(Math.SQRT1_2);

test('6.1 Q-dB parity: lr4/meq/imager/spaceverb/emotion-bus use negative dB Q on LP/HP filters', async () => {
  const { createEffect } = await import(jsRoot + 'fxrack.js');
  const { makeEmotionBus } = await import(jsRoot + 'emotion-bus.js');
  const { NativeAudioContext, RecordingTransport } = await import(jsRoot + 'native-audio.js');
  const ctx = new NativeAudioContext({}, new RecordingTransport(48000, 'studio45,tplimiter'));

  const createdBiquads = [];
  const origCreate = ctx.createBiquadFilter.bind(ctx);
  ctx.createBiquadFilter = () => {
    const f = origCreate();
    createdBiquads.push(f);
    return f;
  };

  const meq = createEffect(ctx, 'meq', { cut: 32 }, {});
  const lpHpMeq = createdBiquads.filter(f => f.type === 'lowpass' || f.type === 'highpass');
  assert.ok(lpHpMeq.length >= 2, 'meq must create 2 Butterworth HP stages');
  assert.ok(Math.abs(lpHpMeq[0].Q.value - 20 * Math.log10(0.5412)) < 0.05, `Expected ~-5.33 dB, got ${lpHpMeq[0].Q.value}`);
  assert.ok(Math.abs(lpHpMeq[1].Q.value - 20 * Math.log10(1.3065)) < 0.05, `Expected ~+2.32 dB, got ${lpHpMeq[1].Q.value}`);
  meq.stop();

  createdBiquads.length = 0;
  const mb = createEffect(ctx, 'mbcomp', {}, {});
  for (const f of createdBiquads.filter(x => x.type === 'lowpass' || x.type === 'highpass')) {
    assert.ok(Math.abs(f.Q.value - BUTTERWORTH_DB) < 0.05, `mbcomp lr4 LP/HP Q must be -3.01 dB, got ${f.Q.value}`);
  }
  mb.stop();

  createdBiquads.length = 0;
  const im = createEffect(ctx, 'imager', { width: 1.1, mono: 120 }, {});
  const imHp = createdBiquads.filter(f => f.type === 'highpass');
  const imAp = createdBiquads.filter(f => f.type === 'allpass');
  assert.equal(imHp.length, 2);
  assert.equal(imAp.length, 2, 'imager must match Mid phase with 2 allpass filters');
  assert.ok(imHp[0].Q.value < -5, `imager HP1 Q must be negative dB, got ${imHp[0].Q.value}`);
  im.stop();

  createdBiquads.length = 0;
  const sv = createEffect(ctx, 'spaceverb', { mix: 0.4 }, {});
  for (const f of createdBiquads.filter(x => x.type === 'lowpass' || x.type === 'highpass')) {
    assert.ok(Math.abs(f.Q.value - BUTTERWORTH_DB) < 0.1, `spaceverb LP/HP Q must be ~-3.01 dB, got ${f.Q.value}`);
  }
  sv.stop();

  createdBiquads.length = 0;
  const eb = makeEmotionBus(ctx, 't1', { scene: 'richter', family: 'cordes', amount: 0.6 });
  for (const f of createdBiquads.filter(x => x.type === 'lowpass' || x.type === 'highpass')) {
    assert.ok(f.Q.value < 0, `emotion-bus LP/HP Q must be negative dB, got ${f.Q.value}`);
  }
  eb.stop();
});

test('6.1 tape & exciter C2 curves: 4097-pt zero-centered and <0.05% THD at -40 dBFS', async () => {
  const { createEffect } = await import(jsRoot + 'fxrack.js');
  const { NativeAudioContext, RecordingTransport } = await import(jsRoot + 'native-audio.js');
  const ctx = new NativeAudioContext({}, new RecordingTransport(48000, 'studio45,tplimiter'));

  let lastCurve = null;
  const origWs = ctx.createWaveShaper.bind(ctx);
  ctx.createWaveShaper = () => {
    const ws = origWs();
    let cv = null;
    Object.defineProperty(ws, 'curve', {
      get: () => cv,
      set: v => { cv = v; lastCurve = v; },
      configurable: true,
    });
    return ws;
  };

  for (const mode of ['bande', 'lampe', 'transfo']) {
    lastCurve = null;
    const tape = createEffect(ctx, 'tape', { mode, drive: 0.5, warmth: 0.5, mix: 1 }, {});
    assert.ok(lastCurve && lastCurve.length === 4097, `${mode} curve must have 4097 points`);
    assert.equal(lastCurve[2048], 0, `${mode} shape(0) must be exact 0 for idle sleep`);

    // Measure THD of a -40 dBFS sine (amplitude 0.01, pre-gain 0.25 -> table input ±0.0025 over ±4)
    const N = 256, amp = 0.01 * 0.25;
    const sampleCurve = x => {
      const idx = Math.max(0, Math.min(4096, ((x / 4) + 1) * 2048));
      const i0 = Math.floor(idx), i1 = Math.min(4096, i0 + 1), fr = idx - i0;
      return lastCurve[i0] * (1 - fr) + lastCurve[i1] * fr;
    };
    let re = 0, im = 0, tot = 0, mean = 0;
    const ys = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      ys[i] = sampleCurve(amp * Math.sin(2 * Math.PI * i / N));
      mean += ys[i];
    }
    mean /= N;
    for (let i = 0; i < N; i++) {
      const v = ys[i] - mean, ang = 2 * Math.PI * i / N;
      re += v * Math.cos(ang);
      im += v * Math.sin(ang);
      tot += v * v;
    }
    const fund = (2 / N) * (re * re + im * im);
    const thdPct = 100 * Math.sqrt(Math.max(0, tot - fund) / Math.max(1e-18, fund));
    assert.ok(thdPct < 0.05, `${mode} THD at -40 dBFS must be < 0.05%, got ${thdPct.toFixed(4)}%`);
    tape.stop();
  }

  lastCurve = null;
  const ex = createEffect(ctx, 'exciter', { drive: 0.5, mix: 0.2 }, {});
  assert.ok(lastCurve && lastCurve.length === 4097);
  assert.equal(lastCurve[2048], 0);
  ex.stop();
});

test('6.1 packs.js accepts negative dB filterQ, 6-pole filters, Decent FX types, and multi-target c.fx arrays', () => {
  const src = fs.readFileSync(path.join(repoRoot, 'app/src/main/assets/www/js/packs.js'), 'utf8');
  assert.match(src, /r\.filterQ<-24\|\|r\.filterQ>24/, 'packs.js must allow negative dB filterQ');
  assert.match(src, /\[1,2,4,6\]\.includes\(r\.filterPoles\)/, 'packs.js must allow 6-pole filters');
  assert.match(src, /'hp','ls','hs','peak','chorus'/, 'packs.js must allow hp/ls/hs/peak/chorus dfx types');
  assert.match(src, /Array\.isArray\(c\.fx\)/, 'packs.js must allow array c.fx bindings');
});

test('6.1 emotion.js scoreEmotion converts beats to seconds & honors emotionGlobal', async () => {
  const { scoreEmotion } = await import(jsRoot + 'emotion.js');
  const makeEvents = () => [
    { beat: 0, dur: 0.5, midi: 60, vel: 0.7, inst: 'vln1', opts: { bus: 't1' } },
    { beat: 0.5, dur: 0.5, midi: 64, vel: 0.75, inst: 'vln1', opts: { bus: 't1' } },
  ];
  const song = {
    emotionGlobal: 0.65,
    tracks: [{ id: 't1', inst: 'vln1', vol: 0.8, clips: [], auto: {} }],
  };
  const resolve = () => ({ fam: 'cordes' });
  const valAt = (_lane, _b, def) => def;

  const ev60 = scoreEmotion(makeEvents(), song, resolve, valAt, 60);
  const ev180 = scoreEmotion(makeEvents(), song, resolve, valAt, 180);
  assert.ok(ev60[1].opts.emotional, 'emotionGlobal must populate emotional metadata');
  assert.ok(ev180[1].opts.emotional);
  assert.notEqual(
    ev60[1].opts.emotional.agility,
    ev180[1].opts.emotional.agility,
    '60 BPM vs 180 BPM must yield different agility values'
  );
});

test('6.1 peak-watch.js is opt-in and allocates zero analysers while disabled', async () => {
  const { watch, unwatch, setPeakWatchEnabled, isPeakWatchEnabled, peakReport } = await import(jsRoot + 'peak-watch.js');
  setPeakWatchEnabled(false);
  assert.equal(isPeakWatchEnabled(), false);

  let created = 0;
  const fakeCtx = {
    sampleRate: 48000,
    state: 'running',
    currentTime: 0,
    supports: () => true,
    stageLevels: () => [],
    createChannelSplitter: () => { created++; return { connect() {}, disconnect() {} }; },
    createAnalyser: () => { created++; return {}; },
  };
  const fakeSrc = { connect() {}, disconnect() {} };
  watch(fakeCtx, 't1', 'beforeInserts', fakeSrc);
  assert.equal(created, 0, 'disabled peak-watch must not allocate splitters or analysers');
  assert.equal(peakReport(fakeCtx).enabled, false);

  setPeakWatchEnabled(true);
  assert.equal(created, 3, 'enabling peak-watch must attach splitter + 2 analysers');
  setPeakWatchEnabled(false);
  unwatch(fakeCtx, 't1');
});

test('6.1 signatures reset clears mastering, FX_GROUPS exposes fdn, effect-tail covers fdn & studiodelay 1/1 & 1/2.', async () => {
  const { applySongSignature } = await import(jsRoot + 'daw/signatures.js');
  const { effectTailSeconds } = await import(jsRoot + 'effect-tail.js');
  const { EFFECTS } = await import(jsRoot + 'fxrack.js');
  const { proposeChain, MASTER_PRESETS } = await import(jsRoot + 'daw/automaster.js');

  const song = { tracks: [], masterFx: [], mastering: null, sendRoom: null };
  applySongSignature(song, 'cinema_symphonique');
  assert.equal(song.mastering.on, true);
  assert.ok(song.mastering.fx.length > 0);
  applySongSignature(song, null);
  assert.equal(song.mastering.on, false);
  assert.equal(song.mastering.fx.length, 0);

  const uiSrc = fs.readFileSync(path.join(repoRoot, 'app/src/main/assets/www/js/daw/fxrackui.js'), 'utf8');
  assert.match(uiSrc, /\['Studio',[^\]]*'fdn'/, 'FX_GROUPS Studio must expose fdn');

  assert.ok(effectTailSeconds([{ type: 'fdn', on: true, params: { decay: 3, lowDecay: 1, pre: 20 } }], 120) > 3.5);
  const d1 = effectTailSeconds([{ type: 'studiodelay', on: true, params: { div: '1/1', fb: 0.5 } }], 120);
  const d2 = effectTailSeconds([{ type: 'studiodelay', on: true, params: { div: '1/2.', fb: 0.5 } }], 120);
  assert.ok(d1 > d2 && d2 > 10, `Expected studiodelay 1/1 > 1/2. > 10s, got ${d1}, ${d2}`);

  const validRatio = EFFECTS.glue.params.ratio.options;
  const validAtt = EFFECTS.glue.params.attack.options;
  const validRel = EFFECTS.glue.params.release.options;
  const fakeAnalysis = { lufs: -20, truePeak: -4, plr: 16, balance: { low: -3, lowmid: -1, high: -9, air: -17 } };
  for (const chain of [proposeChain(fakeAnalysis, -14), proposeChain(fakeAnalysis, -10), ...MASTER_PRESETS.map(p => p.chain())]) {
    const glue = chain.find(f => f.type === 'glue');
    if (!glue) continue;
    assert.ok(validRatio.includes(glue.params.ratio), `Invalid glue ratio ${glue.params.ratio}`);
    assert.ok(validAtt.includes(glue.params.attack), `Invalid glue attack ${glue.params.attack}`);
    assert.ok(validRel.includes(glue.params.release), `Invalid glue release ${glue.params.release}`);
  }
});

test('6.1 audio.js preserves busSection on setTrackStage and keeps sendRevClean revHp->revLp chain intact', () => {
  const audioSrc = fs.readFileSync(path.join(repoRoot, 'app/src/main/assets/www/js/audio.js'), 'utf8');
  assert.match(audioSrc, /if \(d\) busStage\[id\] = d; else \{ delete busStage\[id\]; delete busSection\[id\]; \}/);
  assert.match(audioSrc, /revHp\.connect\(revLp\); sendRevClean = \{ in: revHp, out: revLp \};/);
  assert.match(audioSrc, /sendRev\.connect\(sendRevClean\.in\); sendRevClean\.out\.connect\(sendConv\);/);
  assert.match(audioSrc, /sendMixBus\.connect\(masteringIn\);/);
});
