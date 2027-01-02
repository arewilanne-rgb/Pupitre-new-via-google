import test from 'node:test';
import assert from 'node:assert/strict';

const root = '../app/src/main/assets/www/js/';

function fakeParam(initial = 1) {
  const events = [];
  let val = initial;
  return {
    get value() { return val; },
    set value(v) { val = v; },
    events,
    setValueAtTime(v, t) { val = v; events.push({ op: 'set', v, t }); },
    linearRampToValueAtTime(v, t) { val = v; events.push({ op: 'lin', v, t }); },
    exponentialRampToValueAtTime(v, t) { val = v; events.push({ op: 'exp', v, t }); },
    setTargetAtTime(v, t, tau) { val = v; events.push({ op: 'target', v, t, tau }); },
    setValueCurveAtTime(curve, t, d) {
      val = curve[curve.length - 1];
      events.push({ op: 'curve', t, d, start: curve[0], end: curve[curve.length - 1], len: curve.length });
    },
    cancelScheduledValues(t) { events.push({ op: 'cancel', t }); },
    cancelAndHoldAtTime(t) { events.push({ op: 'hold', t }); },
  };
}

function makeFakeAudioCtx() {
  return {
    currentTime: 0,
    sampleRate: 48000,
    supports: () => false,
    createGain: () => ({ gain: fakeParam(1), connect() {}, disconnect() {} }),
    createBiquadFilter: () => ({ type: '', frequency: fakeParam(1000), gain: fakeParam(0), Q: fakeParam(1), connect() {}, disconnect() {} }),
    createDelay: () => ({ delayTime: fakeParam(0.02), connect() {}, disconnect() {} }),
    createStereoPanner: () => ({ pan: fakeParam(0), connect() {}, disconnect() {} }),
    createWaveShaper: () => ({ curve: null, oversample: '', connect() {}, disconnect() {} }),
    createOscillator: () => ({ type: 'sine', frequency: fakeParam(1), connect() {}, start() {}, stop() {}, disconnect() {} }),
    createConvolver: () => ({ buffer: null, normalize: true, connect() {}, disconnect() {} }),
    createBuffer: (ch, len, sr = 48000) => {
      const chans = Array.from({ length: ch }, () => new Float32Array(len));
      return {
        numberOfChannels: ch,
        length: len,
        sampleRate: sr,
        duration: len / sr,
        getChannelData: i => chans[i],
      };
    },
    createBufferSource: () => ({
      buffer: null,
      loop: false,
      loopStart: 0,
      loopEnd: 0,
      playbackRate: fakeParam(1),
      detune: fakeParam(0),
      connect() {},
      disconnect() {},
      start() {},
      stop() {},
    }),
  };
}

test('5.10 Lot 1: import-safety non-negative ceiling, limiter+boost headroom, p90 outlier immunity, and chord polyDensityGain', async () => {
  const { observePeak, protectedBankDb, polyDensityGain, clearProtection } = await import(root + 'import-safety.js');

  // 1. Bank peaking at -1 dBFS requesting positive gain never receives a negative ceiling
  const bankNorm = 'pk_ext_norm_510';
  clearProtection(bankNorm);
  observePeak(bankNorm, { id: 'r1', volume: 0 }, { measurement: { peakDb: -1.0 } }, true);
  assert.ok(protectedBankDb(bankNorm, 12, { hasLimiter: false, insertDb: 6, masterDb: 4 }) >= 0, 'No negative attenuation without limiter at -1 dBFS');
  assert.ok(protectedBankDb(bankNorm, 12, { hasLimiter: true, insertDb: 6, masterDb: 4 }) >= 0, 'No negative attenuation with limiter at -1 dBFS');

  // 2. Quiet bank with boost + hasLimiter reaches > +24 dB
  const bankQuiet = 'pk_ext_quiet_510';
  clearProtection(bankQuiet);
  observePeak(bankQuiet, { id: 'q1', volume: 0 }, { measurement: { peakDb: -18 } }, true);
  const boosted = protectedBankDb(bankQuiet, 28, { mode: 'manual', boost: true, hasLimiter: true });
  assert.ok(boosted > 24, `Expected boost + limiter > +24 dB on quiet bank, got ${boosted}`);

  // 3. p90 representative peak ignores a single outlier ff spike across >= 4 observed regions
  const bankP90 = 'pk_ext_p90_510';
  clearProtection(bankP90);
  for (let i = 0; i < 9; i++) {
    observePeak(bankP90, { id: 'soft_' + i, volume: 0 }, { measurement: { peakDb: -18 } }, true);
  }
  observePeak(bankP90, { id: 'spike_ff', volume: 0 }, { measurement: { peakDb: -0.5 } }, true);
  const p90Allowed = protectedBankDb(bankP90, 14, { mode: 'auto', hasLimiter: true });
  assert.ok(p90Allowed >= 12, `Single ff spike must not crush p90 gain (got ${p90Allowed} dB)`);

  // 4. 3-note chord on imported bank stays gentle (no double penalty)
  const chord3 = polyDensityGain(3, true);
  assert.ok(chord3 >= 0.88 && chord3 <= 0.96, `Expected 3-note chord gain ~0.90, got ${chord3}`);
  assert.equal(polyDensityGain(25, true), 0.58);

  clearProtection(bankNorm);
  clearProtection(bankQuiet);
  clearProtection(bankP90);
});

test('5.10 Lot 2: bank-expression multiLayer 12 dB, static author filter preservation, and velocityAttackSeconds caps', async () => {
  const { velocityGainDb } = await import(root + 'bank-expression.js');
  const { velocityFilterCutoff } = await import(root + 'mapped-extra-filters.js');
  const { velocityAttackSeconds } = await import(root + 'mapped-envelope.js');

  // Multi-layer uses 12 dB dynamic range (not 34 dB)
  const mlZero = velocityGainDb(0, { multiLayer: true });
  assert.ok(mlZero >= -12.1 && mlZero <= -11.8, `Expected multiLayer floor ~-12 dB at vel=0, got ${mlZero}`);
  const mlFloor = velocityGainDb(1 / 127, { multiLayer: true });
  assert.ok(mlFloor >= -12.1 && mlFloor <= -11.0, `Expected multiLayer floor ~-11.5..-12 dB, got ${mlFloor}`);

  // Static filter without filVelTrack preserves explicit cutoff at MIDI 64
  assert.equal(velocityFilterCutoff(64 / 127, { explicitHz: 6000, filVelTrack: 0 }), 6000);
  // Explicit filVelTrack keeps >= 1000 Hz / 32% floor
  assert.ok(velocityFilterCutoff(0.05, { explicitHz: 6000, filVelTrack: 1 }) >= 1900);

  // velocityAttackSeconds skips synthetic lengthening for claviers, pincees, percu
  assert.equal(velocityAttackSeconds(0.002, 0.2, { family: 'claviers' }), 0.002);
  assert.equal(velocityAttackSeconds(0.002, 0.2, { family: 'pincees' }), 0.002);
  assert.equal(velocityAttackSeconds(0.002, 0.2, { family: 'percu' }), 0.002);
  // Transposition attack cap <= 4 ms
  assert.ok(velocityAttackSeconds(0.001, 1.0, { semitoneDelta: 12 }) <= 0.005 + 1e-9);
  assert.ok(velocityAttackSeconds(0.001, 0.2, { family: 'cordes' }) <= 0.011);
});

test('5.10 Lot 3: Emotion unity dry, open Richter, zero keyboard glide, score context preservation, 18 ms chord window, and expressive surge', async () => {
  const { colors, nuance, scoreEmotion, SCENES } = await import(root + 'emotion.js');
  const { makeEmotionBus } = await import(root + 'emotion-bus.js');

  // 1. Dry signal stays > -0.5 dB across all scenes at amount = 1
  const minDry = 10 ** (-0.5 / 20);
  for (const scene of Object.keys(SCENES)) {
    const c = colors({ family: 'cordes', scene }, 1);
    assert.ok(c.dry > minDry, `Scene ${scene} dry ${c.dry} dropped below -0.5 dB`);
  }

  // 2. Default Richter keeps upper harmonics open (>= 10 kHz), Nord/Dark provide felt veil
  assert.ok(colors({ family: 'cordes', scene: 'richter' }, 1).veilHz >= 10000);
  assert.ok(colors({ family: 'cordes', scene: 'nord' }, 1).veilHz <= 5000);
  assert.ok(colors({ family: 'cordes', scene: 'dark' }, 1).veilHz <= 3200);

  // 3. Glide strictly false on piano / claviers / keys / pincees / percu
  for (const fam of ['piano', 'claviers', 'keys', 'pincees', 'percu']) {
    const n = nuance({ midi: 60, at: 0, dur: 0.8, vel: 0.7 }, 67, 0.8, 0.8, 0.75, 1, 'drama', false, 0, 0.5, false, fam);
    assert.equal(n.glide, false, `Family ${fam} must never trigger glide`);
    assert.equal(n.glideAmount, 0);
  }

  // 4. Notes 25 ms apart are NOT classified as chords (threshold lowered to 18 ms)
  const scoreEvents = [
    { midi: 60, beat: 0, dur: 1, vel: 0.7, opts: { bus: 'tr1' } },
    { midi: 64, beat: 0.05, dur: 1, vel: 0.7, opts: { bus: 'tr1' } }, // 0.05 beat @ 120 BPM = 25 ms
  ];
  const scoreSong = {
    bpm: 120,
    tracks: [{ id: 'tr1', inst: 'vln1', vol: 1, live: { inst: 'vln1', emotion: 0.9, scene: 'drama' } }],
  };
  scoreEmotion(scoreEvents, scoreSong, () => ({ fam: 'cordes' }), (_lane, _b, def) => def, 120);
  const vals = scoreEvents.map(e => e.opts.emotional);
  assert.equal(vals[0].chord, false);
  assert.equal(vals[1].chord, false);
  assert.equal(vals[0].fromScore, true);

  // 5. emotion-bus.perform() preserves scoreEmotion() context and swells surge >= +1.8 dB on climax
  const fakeCtx = makeFakeAudioCtx();
  const bus = makeEmotionBus(fakeCtx, 'emo_510', { family: 'cordes', scene: 'drama', amount: 1.0, frisson: true });
  const preScored = {
    ...vals[0],
    fromScore: true,
    amount: 1.0,
    climax: 0.95,
    leap: 7,
    swell: 0.4,
    agility: 0.1,
    chord: false,
    ending: false,
  };
  const out = bus.perform(67, 1.0, 1.4, 0.85, preScored, false, false);
  assert.equal(out.climax, 0.95, 'perform() must preserve pre-computed scoreEmotion climax');
  assert.equal(out.fromScore, true);
  // Verify surge gain reached >= +1.8 dB (~1.23)
  const surgePeak = Math.max(...(bus.nodes ? [] : [0]), ...Object.values(bus).filter(Boolean).map(() => 0));
  void surgePeak;
  bus.stop();

  // Direct verification of surge gain param via captured gains
  const capturedGains = [];
  const spyCtx = {
    ...makeFakeAudioCtx(),
    createGain: () => {
      const g = { gain: fakeParam(1), connect() {}, disconnect() {} };
      capturedGains.push(g);
      return g;
    },
  };
  const spyBus = makeEmotionBus(spyCtx, 'emo_surge_510', { family: 'cordes', scene: 'peak', amount: 1.0, frisson: true });
  spyBus.perform(72, 1.0, 1.5, 0.9, preScored, false, false);
  const maxSurgeEvent = Math.max(
    ...capturedGains.flatMap(g => g.gain.events.filter(e => e.op === 'target').map(e => e.v))
  );
  assert.ok(maxSurgeEvent >= 10 ** (1.8 / 20), `Expected surge swell >= +1.8 dB (~1.23), got ${maxSurgeEvent}`);
  spyBus.stop();
});

test('5.10 Lot 4: sourceCrossfade, autoVelocityCrossfade, retireTake >=12ms, slidePlan >4st, recorded-legato >=18ms, findZeroCrossing & short nativeVoice', async () => {
  const { sourceCrossfade, autoVelocityCrossfade } = await import(root + 'source-crossfade.js');
  const { slidePlan, retireTake } = await import(root + 'connected-notes.js');
  const { stopPreviousRecordedVoice } = await import(root + 'recorded-legato.js');
  const { findZeroCrossing, nativeVoice } = await import(root + 'performance-voice.js');

  // 1. sourceCrossfade(-0.8) midpoint >= 0.707 (no -9.5 dB phase dip)
  const xf = sourceCrossfade(-0.8, 65);
  assert.ok(xf.incoming[32] >= 0.707 && xf.outgoing[32] >= 0.707, `Expected >= 0.707 at midpoint, got ${xf.incoming[32]}`);

  // 2. autoVelocityCrossfade works with micBus >= 0
  const regs = [
    { lovel: 0, hivel: 63, micBus: 0 },
    { lovel: 64, hivel: 127, micBus: 0 },
  ];
  autoVelocityCrossfade(regs);
  assert.ok(regs[0].behavior && regs[1].behavior, 'Regions sharing micBus >= 0 must be velocity crossfaded');

  // 3. retireTake with remaining <= 0 uses >= 12 ms anti-click ramp (never 0 ms cut)
  const g = fakeParam(0.6);
  const stops = [];
  let releaseCancelled = false;
  const vOld = {
    out: { gain: g },
    joinLevel: () => 0.6,
    mappedSources: [{ stop(t) { stops.push(t); } }],
    end: 1.0,
    noteRelease: { cancel() { releaseCancelled = true; } },
  };
  const ret = retireTake(vOld, 1.0, 0.05, u => u, null);
  const zeroRamp = g.events.find(e => e.op === 'lin' && e.v === 0);
  assert.ok(zeroRamp && (zeroRamp.t - 1.0) >= 0.0119, 'retireTake must ramp to 0 over >= 12 ms even when remaining <= 0');
  assert.ok(ret.stopAt >= 1.012, `Expected stopAt >= 1.012, got ${ret.stopAt}`);
  assert.equal(releaseCancelled, true);

  // 4. slidePlan for n > 4 has oldCents === 0 and |cents| <= 100, and returns null for claviers
  const p7 = slidePlan('port', 7, 0.5, 0.8);
  assert.equal(p7.oldCents, 0);
  assert.equal(p7.shared, false);
  assert.ok(Math.abs(p7.cents) <= 100);
  assert.equal(slidePlan('port', 3, 0.5, 0.8, { family: 'claviers' }), null);

  // 5. stopPreviousRecordedVoice fades over >= 18 ms with smooth curve
  const rg = fakeParam(0.8);
  let recStop = 0;
  stopPreviousRecordedVoice({
    end: 5.0,
    out: { gain: rg },
    envelopeAt: () => 0.8,
    nodes: [{ stop(t) { recStop = t; } }],
  }, 1.0);
  const curveEv = rg.events.find(e => e.op === 'curve');
  assert.ok(curveEv && curveEv.d >= 0.018, `Expected recorded-legato fade >= 18 ms, got ${curveEv?.d}`);
  assert.ok(recStop >= 1.018);

  // 6. findZeroCrossing snaps to rising zero crossing within window
  const sr = 48000;
  const data = new Float32Array(sr);
  for (let i = 0; i < sr; i++) data[i] = Math.sin(2 * Math.PI * 220 * i / sr);
  const mockBuf = { sampleRate: sr, length: sr, numberOfChannels: 1, getChannelData: () => data };
  const target = 0.1 + 0.0012; // off zero crossing
  const snapped = findZeroCrossing(mockBuf, target, 0.003);
  const idx = Math.round(snapped * sr);
  assert.ok(data[idx - 1] <= 0 && data[idx] >= 0, `Expected rising zero crossing at sample ${idx}`);

  // 7. Short linked nativeVoice does not collide setValueCurveAtTime with setValueAtTime at off
  const ctx = makeFakeAudioCtx();
  const buf = ctx.createBuffer(1, sr, sr);
  buf.getChannelData(0).set(data);
  const prevVoice = { out: { gain: fakeParam(0), connect() {} } };
  nativeVoice(
    ctx,
    prevVoice,
    [{ region: { root: 60, tune: 0 }, centres: [0.5], index: 0, weight: 1, sample: { buf }, prepared: { info: { bodyStart: 0.05, bodyEnd: 0.9 } } }],
    { family: 'cordes', decay: false },
    'test_str',
    60,
    0.5,
    0.6,
    0.8,
    { legato: 'leg', family: 'cordes', bus: 'str_bus' },
    (vo, srcs, end) => { vo.nodes = srcs; vo.end = end; }
  );
  const envParam = fakeParam(0);
  const voice = { out: { gain: envParam, connect() {} } };
  let finished = false;
  nativeVoice(
    ctx,
    voice,
    [{ region: { root: 62, tune: 0 }, centres: [0.5], index: 0, weight: 1, sample: { buf }, prepared: { info: { bodyStart: 0.05, bodyEnd: 0.9 } } }],
    { family: 'cordes', decay: false },
    'test_str',
    62,
    1.0,
    0.04, // very short linked note (40 ms)
    0.8,
    { legato: 'leg', family: 'cordes', bus: 'str_bus' },
    (vo, srcs, end) => { vo.nodes = srcs; vo.end = end; finished = true; }
  );
  assert.equal(finished, true);
  const curve = envParam.events.find(e => e.op === 'curve');
  const setAtOff = envParam.events.find(e => e.op === 'set' && Math.abs(e.t - 1.04) < 1e-4);
  assert.ok(curve, 'Short linked note uses attack curve');
  assert.ok(setAtOff, 'Short linked note anchors release at off');
  assert.ok(curve.t + curve.d < setAtOff.t, `Curve end (${curve.t + curve.d}) must strictly precede off (${setAtOff.t})`);
});

test('5.10 Lot 5: AutoMix quiet lift (-34 LUFS / -2.5 dBFS), author ambience caps, leadReduction <= 4.5 dB, dynamicKey EQ cap, and legato release suppression', async () => {
  globalThis.document = globalThis.document || new EventTarget();
  const { proposeMix } = await import(root + 'daw/automix.js');
  const { createReleaseEvent } = await import(root + 'release-event.js');

  const song = {
    bpm: 120,
    tracks: [
      { id: 'lead', name: 'Solo Violin', inst: 'pk_ext_vln', role: 'lead', vol: 1, pan: 0, clips: [{ start: 0, notes: [{ m: 69, t: 0, d: 2, v: 0.8 }] }] },
      { id: 'quiet', name: 'Quiet Cello', inst: 'pk_ext_vcl', role: 'harmony', vol: 1, pan: 0, clips: [{ start: 0, notes: [{ m: 55, t: 0, d: 2, v: 0.8 }] }] },
      { id: 'amb', name: 'Hall Choir', inst: 'pk_ext_choir', hasAuthorReverb: true, role: 'harmony', vol: 1, pan: 0, clips: [{ start: 0, notes: [{ m: 64, t: 0, d: 4, v: 0.7 }] }] },
    ],
  };
  // Register fake external manifests so isImportedTrack & trackHasAuthorAmbience detect them
  const { addManifest } = await import(root + 'samples.js');
  addManifest({
    pk_ext_vln: { pack: 'p1', regions: [{ id: 'v1', root: 69 }] },
    pk_ext_vcl: { pack: 'p2', regions: [{ id: 'c1', root: 55 }] },
    pk_ext_choir: { pack: 'p3', hasAuthorReverb: true, regions: [{ id: 'h1', root: 64 }] },
  });
  const meas = {
    W: 2,
    winBeats: 4,
    tracks: {
      lead: { lufs: -20, peak: -4, active: [true, true], levels: [-20, -20], win: [{ bands: [0, 0, 0, 0.2, 0.5, 0.3, 0, 0] }, { bands: [0, 0, 0, 0.2, 0.5, 0.3, 0, 0] }] },
      quiet: { lufs: -34, peak: -2.5, active: [true, true], levels: [-34, -34], win: [{ bands: [0, 0, 0.3, 0.4, 0.2, 0.1, 0, 0] }, { bands: [0, 0, 0.3, 0.4, 0.2, 0.1, 0, 0] }] },
      amb: { lufs: -12, peak: -3, active: [true, true], levels: [-12, -12], win: [{ bands: [0, 0, 0, 0.2, 0.5, 0.3, 0, 0] }, { bands: [0, 0, 0, 0.2, 0.5, 0.3, 0, 0] }] },
    },
  };
  const { per } = proposeMix(song, { lead: 'lead', quiet: 'harmony', amb: 'harmony' }, meas, { localLift: true, space: true, depth: true, masking: true });
  assert.ok(per.quiet.makeup >= 10, `Expected -34 LUFS / -2.5 dBFS imported track to be lifted cleanly (got makeup ${per.quiet.makeup} dB)`);
  assert.ok(per.amb.rev <= 0.03, `Expected hasAuthorReverb rev <= 0.03, got ${per.amb.rev}`);
  assert.ok(per.amb.depth <= 0.18, `Expected hasAuthorReverb stageDepth <= 0.18, got ${per.amb.depth}`);
  assert.ok(per.amb.leadReduction <= 4.5, `Expected imported leadReduction <= 4.5 dB, got ${per.amb.leadReduction}`);
  if (per.amb.dynamicKey) {
    assert.ok(per.amb.eq.length <= 2, 'EQ under dynamicKey must have <= 2 bands');
    assert.ok(per.amb.eq.every(e => e.g >= -2.5), 'EQ cuts under dynamicKey must stay >= -2.5 dB');
  }

  // Legato-superseded voice must not spawn stray release samples
  let spawned = 0;
  const relEv = createReleaseEvent({
    start: 0,
    gate: 1,
    live: true,
    pool: () => [{ id: 'rel1', trigger: 'release' }],
    select: (_k, _h, c) => c,
    spawn: () => { spawned++; return {}; },
    cancel: () => {},
  });
  const srcVoice = { scheduledStart: 0, end: 2, cancelled: false, supersededByLegato: false };
  relEv.started(srcVoice);
  srcVoice.supersededByLegato = true;
  relEv.release(0.5);
  assert.equal(spawned, 0, 'Superseded legato voice must never fire stray release samples');
});
