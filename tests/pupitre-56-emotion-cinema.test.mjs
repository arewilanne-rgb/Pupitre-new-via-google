import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Prevent module-level autosave intervals (state.js) from keeping Node alive after tests complete.
const origSetInterval = globalThis.setInterval;
globalThis.setInterval = (...args) => {
  const id = origSetInterval(...args);
  if (id && typeof id.unref === 'function') id.unref();
  return id;
};

globalThis.document ??= Object.assign(new EventTarget(), {
  createElement() { return { style: {}, classList: { add() {}, remove() {}, toggle() {} }, append() {}, setAttribute() {}, removeAttribute() {} }; },
  getElementById() { return null; },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  body: { append() {}, classList: { add() {}, remove() {}, toggle() {} } },
});
globalThis.window ??= Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
globalThis.scheduler ??= { yield: () => Promise.resolve() };
if (!globalThis.localStorage) {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
}
if (typeof globalThis.OfflineAudioContext === 'undefined') {
  globalThis.OfflineAudioContext = class OfflineAudioContext {};
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = '../app/src/main/assets/www/js/';
const wwwJs = path.resolve(__dirname, '../app/src/main/assets/www/js');

function makeParam(initial = 0, name = '', log = null) {
  const p = {
    value: initial,
    events: [],
    cancelScheduledValues(t) { this.events.push({ op: 'cancel', t }); },
    cancelAndHoldAtTime(t) { this.events.push({ op: 'hold', t }); },
    setValueAtTime(v, t) { this.value = v; this.events.push({ op: 'set', v, t }); if (log) log.push({ name, op: 'set', v, t }); },
    setTargetAtTime(v, t, tau) { this.value = v; this.events.push({ op: 'target', v, t, tau }); if (log) log.push({ name, op: 'target', v, t, tau }); },
    linearRampToValueAtTime(v, t) { this.value = v; this.events.push({ op: 'ramp', v, t }); if (log) log.push({ name, op: 'ramp', v, t }); },
  };
  return p;
}

function makeMockAudioContext({ native = false, caps = [] } = {}) {
  const capSet = new Set(caps);
  const counts = { waveShaper: 0, compressor: 0, delay: 0, tplimiter: 0, studioPro: 0, convolver: 0 };
  const created = { filters: [], gains: [], tplimiters: [], studioPros: [], convolvers: [] };
  const ctx = {
    __native: native,
    state: 'running',
    currentTime: 0,
    sampleRate: 48000,
    supports: c => capSet.has(c),
    createGain() {
      const n = { gain: makeParam(1), connect() {}, disconnect() {} };
      created.gains.push(n);
      return n;
    },
    createBiquadFilter() {
      const n = { type: 'lowpass', frequency: makeParam(1000), gain: makeParam(0), Q: makeParam(1), connect() {}, disconnect() {} };
      created.filters.push(n);
      return n;
    },
    createDelay() {
      counts.delay++;
      return { delayTime: makeParam(0.02), connect() {}, disconnect() {} };
    },
    createStereoPanner() {
      return { pan: makeParam(0), connect() {}, disconnect() {} };
    },
    createWaveShaper() {
      counts.waveShaper++;
      return { curve: null, oversample: 'none', connect() {}, disconnect() {} };
    },
    createDynamicsCompressor() {
      counts.compressor++;
      return {
        threshold: makeParam(-24), knee: makeParam(30), ratio: makeParam(12),
        attack: makeParam(0.003), release: makeParam(0.25), reduction: 0,
        connect() {}, disconnect() {},
      };
    },
    createConvolver() {
      counts.convolver++;
      const n = { buffer: null, normalize: true, connect() {}, disconnect() {} };
      created.convolvers.push(n);
      return n;
    },
    createBuffer(ch, len) {
      const chans = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, getChannelData: i => chans[i], copyToChannel: (src, i) => chans[i].set(src) };
    },
    createOscillator() {
      return { frequency: makeParam(1), connect() {}, start() {}, stop() {}, disconnect() {} };
    },
    counts,
    created,
  };
  if (native && capSet.has('tplimiter')) {
    ctx.createTruePeakLimiter = () => {
      counts.tplimiter++;
      const n = { ceiling: makeParam(-1), release: makeParam(0.08), makeup: makeParam(0), connect() {}, disconnect() {} };
      created.tplimiters.push(n);
      return n;
    };
  }
  if (native && capSet.has('studio45')) {
    ctx.studioProcessor = kind => {
      if (kind === 'pro') counts.studioPro++;
      const n = {
        kind,
        threshold: makeParam(-16), ratio: makeParam(2), attackMs: makeParam(25),
        releaseMs: makeParam(110), hpf: makeParam(110), opto: makeParam(0),
        frequency: makeParam(2200), q: makeParam(1), depth: makeParam(2.5),
        shelf: makeParam(0), external: makeParam(0),
        connect() {}, disconnect() {},
      };
      created.studioPros.push(n);
      return n;
    };
  }
  return ctx;
}

test('5.6.cinema.1 Emotion DSP: cantabile swell (>1.10), zero agile onset dip, roomInput 210 Hz, Frisson cello >=0.20, and reduced hasRoom width/room', async () => {
  const { makeEmotionBus } = await import(root + 'emotion-bus.js');
  const { colors, nuance, scoreEmotion, emotionConfig } = await import(root + 'emotion.js');

  // 1. Track gain node target calls on emotion-bus for sustained cantabile vs agile passages
  const ctx = makeMockAudioContext({ native: false });
  const bus = makeEmotionBus(ctx, 'cinema_test_bus', {
    inst: 'vln1', name: 'Violons I', family: 'cordes', scene: 'peak', amount: 1.0, frisson: true,
  });

  // Verify roomInput HPF raised to 210 Hz and zero WaveShaper / delay mutations
  assert.equal(ctx.counts.waveShaper, 0, 'Emotion bus must never instantiate WaveShaperNode');
  assert.ok(ctx.created.filters.some(f => f.type === 'highpass' && Math.abs(f.frequency.value - 210) < 0.5),
    'roomInput HPF must be 210 Hz');

  // Sustained cantabile note (dur = 1.6s, rising lyrical peak)
  ctx.created.gains.forEach(g => { g.gain.events.length = 0; });
  const cantabileRes = bus.perform(69, 0.2, 1.6, 0.9, null, false, false);
  assert.ok(cantabileRes.cantabile > 0.25, `Expected cantabile > 0.25 on sustained lyrical note, got ${cantabileRes.cantabile}`);
  const allGainTargets = ctx.created.gains.flatMap(g => g.gain.events.filter(e => e.op === 'target'));
  const maxSurge = Math.max(...allGainTargets.map(e => e.v));
  const surgeEventsOnPeak = ctx.created.gains
    .filter(g => g.gain.events.some(e => e.op === 'target' && e.v > 1.10 && e.t > 0.25 && e.tau >= 0.20));
  assert.ok(surgeEventsOnPeak.length >= 1, `Expected surge.gain > 1.10 bloom after onset on cantabile note (max target=${maxSurge.toFixed(3)})`);
  const surgeNode = surgeEventsOnPeak[0];
  const onsetTargets = surgeNode.gain.events.filter(e => e.op === 'target' && Math.abs(e.t - 0.2) < 1e-6);
  assert.ok(onsetTargets.some(e => e.v < 1 && e.v >= 0.90), 'Sustained cantabile note should have gentle breath onset dip (0.90..1.0)');
  const peakTargets = surgeNode.gain.events.filter(e => e.op === 'target' && e.v > 1.10 && e.t > 0.25);
  assert.ok(peakTargets.length >= 1 && peakTargets[0].v > 1.10, `Expected surge.gain peak > 1.10, got ${peakTargets[0]?.v}`);

  // Fast / agile note after sustained note: ZERO onset dip on surge.gain
  surgeNode.gain.events.length = 0;
  const agileRes = bus.perform(71, 1.75, 0.14, 0.8, null, false, false);
  assert.ok(agileRes.agility > 0.7, `Expected high agility on 0.14s note, got ${agileRes.agility}`);
  const agileTargets = surgeNode.gain.events.filter(e => e.op === 'target');
  assert.ok(agileTargets.length >= 1, 'Agile note must schedule surge.gain target');
  assert.ok(agileTargets.every(e => Math.abs(e.v - 1) < 1e-6),
    `Fast/agile note must keep surge.gain strictly at 1 (zero onset dip), got ${JSON.stringify(agileTargets)}`);
  bus.stop();

  // 2. hasRoom: true trims both room and width substantially
  const cleanCfg = emotionConfig({ id: 't1', inst: 'vln1', name: 'Violons I', live: { inst: 'vln1', emotion: 1, scene: 'cathedral' } }, 'cordes');
  const roomCfg = emotionConfig({ id: 't2', inst: 'vln1', name: 'Violons I', ambiance: 'sty_neoclassique', live: { inst: 'vln1', emotion: 1, scene: 'cathedral' } }, 'cordes');
  const cClean = colors(cleanCfg, 1);
  const cRoom = colors(roomCfg, 1);
  assert.ok(cRoom.room < cClean.room * 0.55, `Expected reduced room wash with hasRoom (${cRoom.room} vs ${cClean.room})`);
  assert.ok(cRoom.width > 0 && cRoom.width < cClean.width * 0.55, `Expected reduced width wash with hasRoom (${cRoom.width} vs ${cClean.width})`);

  // 3. Expressive ascending phrase contour in nuance()
  const prev = { midi: 60, at: 0, end: 1.0, chord: false, cadence: 0.5 };
  const asc = nuance(prev, 67, 1.0, 1.5, 0.85, 1.0, 'peak', false, true, 0, false);
  const desc = nuance(prev, 55, 1.0, 1.5, 0.85, 1.0, 'peak', false, true, 0, false);
  assert.ok(asc.level > desc.level * 1.12, `Expected ascending lyrical phrase level (${asc.level.toFixed(3)}) noticeably above descending (${desc.level.toFixed(3)})`);

  // 4. Strengthened Frisson octave cello layer (>= 0.20 * octave) in scoreEmotion()
  const song = {
    bpm: 90,
    tracks: [{
      id: 'mel', name: 'Violons I', inst: 'vln1',
      live: { inst: 'vln1', emotion: 1.0, scene: 'peak', frisson: true },
      clips: [{
        id: 'c1', start: 0, len: 16,
        notes: [
          { t: 0, d: 2, m: 64, v: 0.65 },
          { t: 2, d: 2, m: 67, v: 0.72 },
          { t: 4, d: 2, m: 71, v: 0.84 },
          { t: 6, d: 3, m: 76, v: 0.98 },
          { t: 9, d: 2, m: 74, v: 0.88 },
        ],
      }],
    }],
  };
  const events = song.tracks[0].clips[0].notes.map((n, i) => ({
    bus: 'mel', inst: 'vln1', beat: n.t, dur: n.d, midi: n.m, vel: n.v,
    at: n.t * (60 / 90), end: (n.t + n.d) * (60 / 90),
    id: `n${i}`, opts: { bus: 'mel' },
  }));
  scoreEmotion(events, song, () => 'cordes', () => 1);
  const layered = events.find(e => e.opts.layer && e.opts.layer.some(l => l.emotionBass));
  assert.ok(layered, 'Expected scoreEmotion to trigger Frisson cello octave layer on climax');
  const layer = layered.opts.layer.find(l => l.emotionBass);
  assert.equal(layer.inst, 'vc');
  assert.equal(layer.shift, -12);
  assert.ok(layer.gain >= 0.20 * layered.opts.emotional.octave - 1e-6,
    `Expected Frisson cello gain >= 0.20 * octave (${(0.20 * layered.opts.emotional.octave).toFixed(4)}), got ${layer.gain}`);
  assert.ok(Math.abs(layer.gain - 0.24 * layered.opts.emotional.octave) < 1e-6);
});

test('5.6.cinema.2 Native Mastering Routing: mlimit & studiolimit use TruePeakLimiter (0 WaveShaper/compressor), glue uses studioProcessor(pro) (0 Delay/compressor)', async () => {
  const { createEffect } = await import(root + 'fxrack.js');
  const { createStudioEffect } = await import(root + 'fx-studio.js');

  // 1. mlimit native fast-path
  const ctxLim = makeMockAudioContext({ native: true, caps: ['tplimiter'] });
  const mlim = createEffect(ctxLim, 'mlimit', { gain: 3.5, ceiling: -1.5, release: 'lent' });
  assert.equal(ctxLim.counts.tplimiter, 1, 'Native mlimit must use createTruePeakLimiter()');
  assert.equal(ctxLim.counts.waveShaper, 0, 'Native mlimit must NOT fall back to WaveShaper');
  assert.equal(ctxLim.counts.compressor, 0, 'Native mlimit must NOT fall back to DynamicsCompressor');
  const limNode = ctxLim.created.tplimiters[0];
  assert.equal(limNode.ceiling.value, -1.5, 'Native TruePeakLimiter ceiling must be in dB');
  assert.equal(limNode.release.value, 0.45, 'lent release must map to 0.45 s');
  assert.equal(limNode.makeup.value, 0, 'Native TruePeakLimiter makeup must stay 0 dB');
  mlim.stop();

  // 2. studiolimit native fast-path
  const ctxSLim = makeMockAudioContext({ native: true, caps: ['tplimiter'] });
  const slim = createStudioEffect(ctxSLim, 'studiolimit', { gain: 2, ceiling: -1, release: 250, quality: '4×' });
  assert.equal(ctxSLim.counts.tplimiter, 1, 'Native studiolimit must use createTruePeakLimiter()');
  assert.equal(ctxSLim.counts.waveShaper, 0, 'Native studiolimit must NOT use WaveShaper');
  assert.equal(ctxSLim.counts.compressor, 0, 'Native studiolimit must NOT fall back to DynamicsCompressor');
  const sLimNode = ctxSLim.created.tplimiters[0];
  assert.equal(sLimNode.ceiling.value, -1);
  assert.equal(sLimNode.release.value, 0.25);
  assert.equal(sLimNode.makeup.value, 0);
  slim.stop();

  // 3. glue native fast-path via studioProcessor('pro')
  const ctxGlue = makeMockAudioContext({ native: true, caps: ['studio45'] });
  const glue = createEffect(ctxGlue, 'glue', { threshold: -10, ratio: '1,5:1', attack: '30 ms', release: '0,6 s', makeup: 0, mix: 0.65 });
  assert.equal(ctxGlue.counts.studioPro, 1, 'Native glue must use studioProcessor("pro") when studio45 is supported');
  assert.equal(ctxGlue.counts.compressor, 0, 'Native glue must NOT instantiate WebAudio DynamicsCompressor');
  assert.equal(ctxGlue.counts.delay, 0, 'Native zero-lookahead glue must NOT instantiate COMP_LOOKAHEAD DelayNode');
  const proNode = ctxGlue.created.studioPros[0];
  assert.equal(proNode.threshold.value, -10);
  assert.equal(proNode.ratio.value, 1.5);
  assert.equal(proNode.attackMs.value, 30);
  assert.equal(proNode.releaseMs.value, 600);
  assert.equal(proNode.hpf.value, 95);
  assert.equal(proNode.opto.value, 1);
  // makeup gain must be exact dbLin(0) = 1.0 (no WebAudio compMakeupTrim!)
  assert.ok(ctxGlue.created.gains.some(g => Math.abs(g.gain.value - 1.0) < 1e-6));
  assert.ok(ctxGlue.created.gains.some(g => Math.abs(g.gain.value - 0.35) < 1e-6), 'dry gain must equal 1 - mix = 0.35');
  assert.ok(ctxGlue.created.gains.some(g => Math.abs(g.gain.value - 0.65) < 1e-6), 'wet gain must equal mix = 0.65');
  glue.stop();
});

test('5.6.cinema.3 AutoMaster & Audio Pipeline: cinema_emotion preset, slow -18 glue, PLR_FLOOR headroom, clean bankDestination & Abbey Road sends', async () => {
  const { MASTER_PRESETS, TARGETS, proposeChain, autoMaster } = await import(root + 'daw/automaster.js');

  // 1. cinema_emotion preset exists at top with glue.threshold > -8
  assert.equal(MASTER_PRESETS[0].id, 'cinema_emotion', 'cinema_emotion must be flagship first preset');
  for (const preset of MASTER_PRESETS) {
    const g = preset.chain().find(f => f.type === 'glue');
    if (g) assert.ok(g.params.threshold > -8, `Preset ${preset.id} glue threshold must stay > -8, got ${g.params.threshold}`);
  }
  const ceGlue = MASTER_PRESETS[0].chain().find(f => f.type === 'glue');
  assert.equal(ceGlue.params.release, '0,6 s');
  assert.equal(ceGlue.params.mix, 0.65);

  // 2. TARGETS includes -18 Cinéma / Nuancé
  const t18 = TARGETS.find(t => t.value === -18);
  assert.ok(t18 && /Cinéma/i.test(t18.label));

  // 3. proposeChain for -18 uses slower cinematic glue release ('0,6 s') and parallel mix (0.65)
  const analysis = { lufs: -24, tp: -6, plr: 18, crest: 16, balance: { low: -3, lowmid: -1, high: -9, air: -17 }, dynamic: true };
  const c18 = proposeChain(analysis, -18);
  const g18 = c18.find(f => f.type === 'glue');
  assert.ok(g18, 'proposeChain(-18) must include glue');
  assert.equal(g18.params.release, '0,6 s');
  assert.equal(g18.params.threshold, -10);
  assert.equal(g18.params.ratio, '1,5:1');
  assert.equal(g18.params.mix, 0.65);

  const c14 = proposeChain(analysis, -14);
  const g14 = c14.find(f => f.type === 'glue');
  assert.equal(g14.params.release, '0,3 s');
  assert.equal(g14.params.mix, 0.85);

  // 4. PLR_FLOOR preserves dynamic headroom in autoMaster (-18 floor = 13.5, -14 floor = 10.5, -10 floor = 7.5)
  const automasterSrc = fs.readFileSync(path.join(wwwJs, 'daw/automaster.js'), 'utf8');
  assert.match(automasterSrc, /PLR_FLOOR\s*=\s*\{\s*'-18':\s*13\.5,\s*'-14':\s*10\.5,\s*'-10':\s*7\.5\s*\}/,
    'PLR_FLOOR must preserve dynamic headroom (-18: 13.5, -14: 10.5, -10: 7.5)');
  const mkStereo = (len = 48000, amp = 0.08, spikeAmp = 0.45) => {
    const ch = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      // Base tone + brief musical peak so PLR lands around ~12.7 dB (above old 12.0 floor, below new 13.5 floor)
      ch[i] = amp * Math.sin(2 * Math.PI * 440 * i / 48000);
    }
    for (let i = 10000; i < 10020; i++) ch[i] = spikeAmp * Math.sin(2 * Math.PI * 1200 * (i - 10000) / 48000);
    return { sampleRate: 48000, length: len, numberOfChannels: 2, getChannelData: () => ch };
  };
  let calls = 0;
  const res = await autoMaster(
    async () => mkStereo(48000, 0.06, 0.25),
    async (_buf, chain) => {
      calls++;
      const lim = chain.find(f => f.type === 'mlimit');
      const g = Math.pow(10, (lim ? lim.params.gain : 0) / 20);
      const raw = mkStereo(48000, 0.06, 0.25);
      const src = raw.getChannelData(0);
      const out = new Float32Array(src.length);
      for (let i = 0; i < src.length; i++) out[i] = Math.max(-0.89, Math.min(0.89, src[i] * g));
      return { sampleRate: 48000, length: out.length, numberOfChannels: 2, getChannelData: () => out };
    },
    -18,
  );
  assert.ok(res.after.plr < 13.5, `Expected synthetic test buffer PLR < 13.5, got ${res.after.plr}`);
  assert.ok(res.capped, `Expected autoMaster(-18) PLR_FLOOR=13.5 guard to cap/back off limiter gain (plr=${res.after.plr.toFixed(2)})`);
  assert.ok(calls >= 2);

  // 5. audio.js static verification: zero acousticDensity WaveShaper, softened FINISH() glue, 180/8800 Abbey Road sends, 0.45 fallback room scaling
  const audioSrc = fs.readFileSync(path.join(wwwJs, 'audio.js'), 'utf8');
  assert.equal(/acousticDensity/.test(audioSrc), false, 'audio.js must contain zero acousticDensity WaveShaperNode references');
  assert.match(audioSrc, /revHp\.frequency\.value\s*=\s*180\b/, 'buildSends() HPF must be 180 Hz');
  assert.match(audioSrc, /revLp\.frequency\.value\s*=\s*8800\b/, 'buildSends() LP must be 8800 Hz');
  assert.match(audioSrc, /threshold:\s*-10,\s*ratio:\s*'1,5:1',\s*attack:\s*'30 ms',\s*release:\s*'0,6 s',\s*makeup:\s*0,\s*mix:\s*0\.6/,
    'FINISH() glue must be softened to -10 dB / 1,5:1 / 30 ms / 0,6 s / mix 0.6');
  assert.match(audioSrc, /DEFAULT_DRY_ROOM_SEND\s*\*\s*\(\s*b\.stage\s*\|\|\s*b\.cinema\s*\?\s*\.45\s*:\s*1\s*\)/,
    'updateBankSend must scale DEFAULT_DRY_ROOM_SEND by 0.45 when stage/cinema active');
});

function analyzeStereoIR(ir, sr) {
  const [L, R] = ir;
  assert.equal(L.length, R.length);
  const n = L.length;
  let energyL = 0, energyR = 0, peak = 0, erMaxSq = 0;
  const erEnd = Math.min(n, Math.floor(sr * 0.1));
  for (let i = 0; i < n; i++) {
    assert.ok(Number.isFinite(L[i]) && Number.isFinite(R[i]), `Non-finite IR sample at ${i}`);
    const l2 = L[i] * L[i], r2 = R[i] * R[i];
    energyL += l2; energyR += r2;
    const ap = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    if (ap > peak) peak = ap;
    if (i < erEnd && l2 > erMaxSq) erMaxSq = l2;
  }
  assert.ok(peak > 0 && peak < 10, `IR peak out of reasonable bounds: ${peak}`);
  const erPeakRatio = erMaxSq / Math.max(1e-12, energyL);

  // Measure low-band (< 250 Hz) vs high-band (> 4500 Hz) energy in early vs late window
  const aL = 1 - Math.exp(-2 * Math.PI * 250 / sr);
  const aH = 1 - Math.exp(-2 * Math.PI * 4500 / sr);
  let loL = 0, loR = 0, hiLpL = 0, hiLpR = 0;
  const w1a = Math.floor(sr * 0.12), w1b = Math.floor(sr * 0.35);
  const w2a = Math.floor(sr * 0.90), w2b = Math.min(n, Math.floor(sr * 1.15));
  let e1L = 0, e2L = 0, e1H = 0, e2H = 0;
  let cLL = 0, cLR = 0, cRR = 0, hLL = 0, hLR = 0, hRR = 0;
  for (let i = 0; i < w2b; i++) {
    loL += (L[i] - loL) * aL;
    loR += (R[i] - loR) * aL;
    hiLpL += (L[i] - hiLpL) * aH;
    hiLpR += (R[i] - hiLpR) * aH;
    const hiL = L[i] - hiLpL;
    const hiR = R[i] - hiLpR;
    if (i >= w1a && i < w1b) { e1L += loL * loL; e1H += hiL * hiL; }
    if (i >= w2a && i < w2b) {
      e2L += loL * loL; e2H += hiL * hiL;
      cLL += loL * loL; cLR += loL * loR; cRR += loR * loR;
      hLL += hiL * hiL; hLR += hiL * hiR; hRR += hiR * hiR;
    }
  }
  const lowDecayDb = 10 * Math.log10(Math.max(1e-18, e2L) / Math.max(1e-18, e1L));
  const highDecayDb = 10 * Math.log10(Math.max(1e-18, e2H) / Math.max(1e-18, e1H));
  const lowCorr = cLR / Math.sqrt(Math.max(1e-18, cLL * cRR));
  const highCorr = hLR / Math.sqrt(Math.max(1e-18, hLL * hRR));
  return { energyL, energyR, peak, erPeakRatio, lowDecayDb, highDecayDb, lowCorr, highCorr };
}

test('5.6.cinema.4 Acoustic Stereo IRs (room-ir-data & studio-ir-data): finite bounded, 3-band decay, diffused ER, low>high L/R correlation', async () => {
  const { computeIR, computeSpaceIR, cooperativeRoomIR } = await import(root + 'room-ir-data.js');
  const { generateStudioIR } = await import(root + 'studio-ir-data.js');
  const { SPACES } = await import(root + 'spaces.js');
  const sr = 44100;

  // 1. Common hall IR
  const commonStats = analyzeStereoIR(computeIR(sr, 3.2, 0.5), sr);
  assert.ok(commonStats.erPeakRatio < 0.05, `Diffused ER must not have isolated dominant spike (ratio=${commonStats.erPeakRatio})`);
  assert.ok(commonStats.lowDecayDb > commonStats.highDecayDb,
    `Low band must decay slower than high band (low=${commonStats.lowDecayDb.toFixed(2)} dB vs high=${commonStats.highDecayDb.toFixed(2)} dB)`);
  assert.ok(commonStats.lowCorr > commonStats.highCorr + 0.25,
    `Low-band L/R correlation (${commonStats.lowCorr.toFixed(3)}) must exceed high-band (${commonStats.highCorr.toFixed(3)})`);

  // 2. All SPACES profiles finite & bounded, plus cooperative generator matches computeSpaceIR
  for (const [id, spec] of Object.entries(SPACES)) {
    const ir = computeSpaceIR(sr, spec, id);
    assert.equal(ir.length, 2);
    for (let ch = 0; ch < 2; ch++) {
      for (let i = 0; i < ir[ch].length; i++) {
        assert.ok(Number.isFinite(ir[ch][i]), `Non-finite sample in space ${id} ch=${ch} i=${i}`);
      }
    }
  }
  const coop = await cooperativeRoomIR('space', sr, ['scene', SPACES.scene]);
  const sync = computeSpaceIR(sr, SPACES.scene, 'scene');
  assert.equal(coop[0].length, sync[0].length);
  assert.equal(coop[0][1000], sync[0][1000]);

  // 3. Studio IR (salle)
  const studio = generateStudioIR(sr, { model: 'salle', decay: 2.2, lowDecay: 1.25, highDecay: 0.55, diffusion: 0.85, early: 0.5 });
  const studioStats = analyzeStereoIR(studio, sr);
  assert.ok(Math.abs(studioStats.energyL - 0.64) < 1e-3, `Expected studio IR normalized energyL=0.64, got ${studioStats.energyL}`);
  assert.ok(Math.abs(studioStats.energyR - 0.64) < 1e-3, `Expected studio IR normalized energyR=0.64, got ${studioStats.energyR}`);
  assert.ok(studioStats.erPeakRatio < 0.05, `Studio IR ER must be diffused (ratio=${studioStats.erPeakRatio})`);
  assert.ok(studioStats.lowDecayDb > studioStats.highDecayDb,
    `Studio IR low band must decay slower than high band (low=${studioStats.lowDecayDb.toFixed(2)} dB vs high=${studioStats.highDecayDb.toFixed(2)} dB)`);
  assert.ok(studioStats.lowCorr > studioStats.highCorr + 0.25,
    `Studio IR low-band L/R correlation (${studioStats.lowCorr.toFixed(3)}) must exceed high-band (${studioStats.highCorr.toFixed(3)})`);
});

test('5.6.cinema.5 AutoMix Cinematic: family-aware lowcut (40/65/90/0), close-vs-far reverb (0.09/0.06/0.19/0.33), tight lead pan (<=0.16), softer cuts', async () => {
  const { proposeMix, BANDS } = await import(root + 'daw/automix.js');
  const win = (hotBand = 2) => ({ bands: BANDS.map((_, k) => k === hotBand ? 1e-2 : 1e-6), loud: -20 });
  const makeTrack = (id, name, inst, midi = 64) => ({
    id, name, inst, vol: 0.8, pan: 0,
    clips: [{ id: `c_${id}`, start: 0, len: 8, notes: [{ t: 0, d: 4, m: midi, v: 0.8 }] }],
  });
  const song = {
    tracks: [
      makeTrack('lead_vln', 'Violons I', 'vln1', 72),
      makeTrack('bass_cb', 'Contrebasse', 'cb', 40),
      makeTrack('piano_ctr', 'Piano', 'piano', 60),
      makeTrack('horn_ctr', 'Cors', 'cor', 55),
      makeTrack('cello_hrm', 'Violoncelles', 'vc', 48),
      makeTrack('choir_hrm', 'Choeur', 'choeur', 64),
      makeTrack('flute_ctr', 'Flûte', 'fl', 76),
    ],
  };
  const roles = {
    lead_vln: 'lead',
    bass_cb: 'bass',
    piano_ctr: 'counter',
    horn_ctr: 'counter',
    cello_hrm: 'harmony',
    choir_hrm: 'harmony',
    flute_ctr: 'counter',
  };
  const meas = {
    winBeats: 4, W: 2,
    tracks: Object.fromEntries(song.tracks.map(t => [t.id, {
      lufs: -20, levels: [-20, -20], peak: -8,
      win: [win(t.id === 'lead_vln' || t.id === 'cello_hrm' || t.id === 'choir_hrm' ? 3 : 2), win(t.id === 'lead_vln' || t.id === 'cello_hrm' || t.id === 'choir_hrm' ? 3 : 2)],
      active: [true, true],
      pitch: t.clips[0].notes[0].m,
    }])),
  };
  const prop = proposeMix(song, roles, meas, { space: true, pans: true, follow: true, masking: true });

  // 1. Family-aware lowcut
  assert.equal(prop.per.bass_cb.lowcut, 0, 'bass must keep lowcut=0');
  assert.equal(prop.per.piano_ctr.lowcut, 40, 'piano must get 40 Hz lowcut');
  assert.equal(prop.per.horn_ctr.lowcut, 40, 'horn must get 40 Hz lowcut');
  assert.equal(prop.per.cello_hrm.lowcut, 40, 'low cello (MIDI 48 < 56) must get 40 Hz lowcut');
  assert.equal(prop.per.lead_vln.lowcut, 65, 'violin must get 65 Hz lowcut');
  assert.equal(prop.per.choir_hrm.lowcut, 65, 'voice/choir (MIDI 64 >= 56) must get 65 Hz lowcut');
  assert.equal(prop.per.flute_ctr.lowcut, 90, 'flute (bois) must get 90 Hz lowcut');

  // 2. Close-vs-far reverb separation
  assert.equal(prop.per.lead_vln.rev, 0.09, 'lead reverb send must be 0.09');
  assert.equal(prop.per.bass_cb.rev, 0.06, 'bass reverb send must be 0.06');
  assert.equal(prop.per.piano_ctr.rev, 0.19, 'counter/zone-1 reverb send must be 0.19');
  assert.equal(prop.per.cello_hrm.rev, 0.33, 'harmony/zone-2 reverb send must be 0.33');
  assert.ok(prop.per.lead_vln.rev < prop.per.cello_hrm.rev);

  // 3. Tighter lead pan (<= 0.16)
  assert.ok(Math.abs(prop.per.lead_vln.pan) <= 0.16,
    `Lead pan must stay centered within ±0.16, got ${prop.per.lead_vln.pan}`);

  // 4. Softer rides maxCut (<= 2.5 dB) and static masking cut cap when lead dynamicKey applies
  for (const [id, p] of Object.entries(prop.per)) {
    assert.ok(p.rideMax <= 2.5 + 1e-6, `Track ${id} rideMax must stay <= 2.5 dB, got ${p.rideMax}`);
    for (const eq of p.eq) {
      assert.ok(eq.g >= -3.0 - 1e-6, `Track ${id} static masking cut must stay >= -3 dB, got ${eq.g}`);
    }
    if (p.dynamicKey && p.dynamicKey.sourceId === 'lead_vln') {
      assert.ok(p.eq.length <= 2, `Track ${id} with lead dynamicKey must cap static p.eq at <= 2 bands, got ${p.eq.length}`);
    }
  }
});
