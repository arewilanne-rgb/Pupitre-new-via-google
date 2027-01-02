import test from 'node:test';
import assert from 'node:assert/strict';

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

const root = '../app/src/main/assets/www/js/';
const { mappedAmplitude, DECENT_CURVES } = await import(root + 'mapped-envelope.js');
const { usableOverlap, retireTake, slidePlan } = await import(root + 'connected-notes.js');
const { validateRecordedTransition, stopPreviousRecordedVoice } = await import(root + 'recorded-legato.js');
const {
  NOTE_END_CAUSES, nextNoteId, groupIdOf, recordNoteEnd, noteEndHistory,
  markCutoffReport, cutoffReports, clearNoteHistory
} = await import(root + 'note-lifecycle.js');
const { scoreEmotion } = await import(root + 'emotion.js');
const { emotionBusPriority } = await import(root + 'emotion-bus.js');
const { trackAnalysisEvents, findAttackMasking, proposeMix, isAutoMixFx } = await import(root + 'daw/automix.js');
const { verifyFullMaster } = await import(root + 'daw/automaster.js');
const { resolveChord, chordVoicings, voiceLeadingCost, HARMONIC_COLORS, applyHarmonicColor } = await import(root + 'daw/harmony.js');
const {
  EXPRESSION_GESTURES, supportsLinkedMod, gestureTargetRange, applyGestureToCurve,
  simplifyFreehandPoints, mergeFreehandStroke, autoOrchestrateArticulations,
} = await import(root + 'daw/expression-gestures.js');
const { ART_INFO, artsOf } = await import(root + 'instruments.js');
const { EXPR_ARTS, AUTO_PARAMS } = await import(root + 'daw/song.js');
const {
  THEMATIC_FORMS, thematicDevelopmentPlan, counterMelodyPlan,
  EVOLVING_SECTIONS, evolvingOrchestrationPlan, harmonicColorPlan, expressivePhrasePlan
} = await import(root + 'daw/composition.js');
const { PHRASE_STYLES, expressivePhrase, restoreOriginalPhrase } = await import(root + 'daw/phrasing.js');
const { detectShortenedNotes, fixShortenedNotes } = await import(root + 'daw/pianoroll.js');
const { summarizeNoteEnds } = await import(root + 'diagnostics.js');
const { APP_VERSION, APP_VERSION_CODE } = await import(root + 'version.js');

function fakeParam() {
  const ops = [];
  return {
    ops,
    value: 0,
    setValueAtTime(v, t) { ops.push({ k: 'set', v, t }); },
    linearRampToValueAtTime(v, t) { ops.push({ k: 'lin', v, t }); },
    exponentialRampToValueAtTime(v, t) { ops.push({ k: 'exp', v, t }); },
    setTargetAtTime(v, t, tau) { ops.push({ k: 'target', v, t, tau }); },
    setValueCurveAtTime(a, t, d) { ops.push({ k: 'curve', a: Array.from(a), t, d }); },
    cancelScheduledValues(t) { ops.push({ k: 'cancel', t }); },
    cancelAndHoldAtTime(t) { ops.push({ k: 'hold', t }); },
  };
}

function evalParam(ops, t) {
  let active = [];
  for (const op of ops) {
    if (op.k === 'cancel') active = active.filter(x => x.t < op.t);
    else if (op.k === 'hold') {
      const v = evalEvents(active, op.t);
      active = active.filter(x => x.t < op.t);
      active.push({ k: 'set', v, t: op.t });
    } else active.push(op);
  }
  return evalEvents(active, t);
}

function evalEvents(ev, t) {
  let curV = 0, curT = 0;
  for (const op of ev) {
    if (op.k === 'curve') {
      if (t >= op.t && t <= op.t + op.d) {
        const u = op.d > 0 ? (t - op.t) / op.d : 1;
        const pos = u * (op.a.length - 1);
        const i = Math.min(op.a.length - 2, Math.floor(pos));
        return op.a[i] + (op.a[i + 1] - op.a[i]) * (pos - i);
      }
      if (op.t + op.d <= t) { curV = op.a[op.a.length - 1]; curT = op.t + op.d; }
      continue;
    }
    if (op.t > t) {
      const u = op.t > curT ? (t - curT) / (op.t - curT) : 1;
      if (op.k === 'lin') return curV + (op.v - curV) * u;
      if (op.k === 'exp') return curV * Math.pow(op.v / Math.max(1e-7, curV), u);
      return curV;
    }
    if (op.k === 'target') {
      curV = op.v + (curV - op.v) * Math.exp(-(t - op.t) / Math.max(1e-6, op.tau));
      curT = t;
      continue;
    }
    curV = op.v; curT = op.t;
  }
  return curV;
}

// ---------- LOT 0 ----------
test('5.5 Lot 0.1: mappedAmplitude release matches live release (0.00 dB diff) including mid-attack & mid-release retarget', () => {
  const ctx = { currentTime: 0 };
  const spec = { delay: 0, attack: 0.08, hold: 0, decay: 0, sustain: 1, release: 0.8, curves: DECENT_CURVES };

  // 1. Standard held note: partition vs clavier
  const scoreParam = fakeParam();
  const scoreEnv = mappedAmplitude(ctx, scoreParam, spec, { start: 0, gate: 1.0, peak: 1 });
  const liveParam = fakeParam();
  const liveEnv = mappedAmplitude(ctx, liveParam, spec, { start: 0, gate: Infinity, peak: 1 });
  liveEnv.release(1.0);
  for (const probeT of [1.05, 1.2, 1.4, 1.6]) {
    const a = evalParam(scoreParam.ops, probeT);
    const b = evalParam(liveParam.ops, probeT);
    const diffDb = Math.abs(20 * Math.log10(Math.max(1e-7, a) / Math.max(1e-7, b)));
    assert.ok(diffDb < 0.05, `Discrepancy at t=${probeT}s: ${diffDb.toFixed(4)} dB`);
    assert.ok(Math.abs(scoreEnv.valueAt(probeT) - liveEnv.valueAt(probeT)) < 1e-6);
  }

  // 2. Mid-attack release (at t = 0.04s during 0.08s attack)
  const midScore = fakeParam();
  mappedAmplitude(ctx, midScore, spec, { start: 0, gate: 0.04, peak: 1 });
  const midLive = fakeParam();
  const midCtrl = mappedAmplitude(ctx, midLive, spec, { start: 0, gate: Infinity, peak: 1 });
  midCtrl.release(0.04);
  const aMid = evalParam(midScore.ops, 0.24);
  const bMid = evalParam(midLive.ops, 0.24);
  const diffMidDb = Math.abs(20 * Math.log10(Math.max(1e-7, aMid) / Math.max(1e-7, bMid)));
  assert.ok(diffMidDb < 0.1, `Mid-attack release mismatch: ${diffMidDb.toFixed(4)} dB`);

  // 3. Mid-release retarget via apply() starts smoothly from current level without jump
  const retargetParam = fakeParam();
  const rCtrl = mappedAmplitude(ctx, retargetParam, spec, { start: 0, gate: Infinity, peak: 1 });
  rCtrl.release(1.0);
  const levelBefore = evalParam(retargetParam.ops, 1.2);
  rCtrl.apply({ ...spec, release: 0.25 }, 1.2);
  const levelAt = evalParam(retargetParam.ops, 1.2);
  assert.ok(Math.abs(levelAt - levelBefore) < 0.01, `Jump on mid-release retarget: ${levelBefore} -> ${levelAt}`);
});

test('5.5 Lot 0.2: usableOverlap & retireTake coordinate overlap without energy hole', () => {
  const g = fakeParam();
  const stops = [];
  const v = {
    end: 1.02,
    out: { gain: g },
    joinLevel: () => 0.8,
    mappedSources: [{ detune: fakeParam(), stop(t) { stops.push(t); } }],
  };
  const ov = usableOverlap(v, 1.0, 0.12);
  assert.equal(ov.constrained, true);
  assert.ok(Math.abs(ov.seconds - 0.02) < 1e-6);

  // Coordinate incoming attack with usable overlap -> 0.00 dB hole at handoff
  const res = retireTake(v, 1.0, ov.seconds, u => u, null);
  assert.ok(res.stopAt <= 1.02 + 1e-6);
  assert.equal(stops[0], res.stopAt);

  // Incoming attack shortened to ov.seconds reaches 1.0 at 1.02s => 0.00 dB dip
  const incomingGainAtStop = Math.min(1, (res.stopAt - 1.0) / ov.seconds);
  const holeDb = 20 * Math.log10(incomingGainAtStop);
  assert.ok(Math.abs(holeDb) < 0.01, `Expected ~0 dB at handoff, got ${holeDb.toFixed(2)} dB`);
});

test('5.5 Lot 0.3: slidePlan keeps shared glide <=4st and incoming-only approach >4st (no opposing dissonance)', () => {
  const p4 = slidePlan('port', 4, 0.6, 0.8, { vel: 0.7 });
  const p5 = slidePlan('port', 5, 0.6, 0.8, { vel: 0.7 });
  const p7 = slidePlan('port', 7, 0.6, 0.8, { vel: 0.7 });
  const p12 = slidePlan('port', 12, 0.6, 0.8, { vel: 0.7 });
  assert.equal(p4.cents, 400);
  assert.equal(p4.shared, true);
  assert.equal(p5.oldCents, 0);
  assert.equal(p5.shared, false);
  assert.ok(p5.cents > 0 && p5.cents <= 100, `Expected subtle incoming 5-semitone approach, got ${p5.cents}`);
  assert.ok(p7.cents <= p5.cents && p12.cents <= p7.cents);
  // Recorded legato or explicit authored glide must not double-slide
  assert.equal(slidePlan('port', 3, 0.6, 0.8, { recordedInterval: true }), null);
  assert.equal(slidePlan('port', 3, 0.6, 0.8, { authoredGlide: true }), null);
  assert.equal(slidePlan('leg', 3, 0.6, 0.8), null);
});

test('5.5 Lot 0.4: validateRecordedTransition refuses invalid samples before previous voice is cut', () => {
  const okSample = { buf: { duration: 0.5, sampleRate: 44100 }, region: { root: 64, tune: 0 } };
  const badSample = { buf: { duration: 0, sampleRate: 44100 } };
  const region = { recordedInterval: true, root: 64, tune: 0, tailId: 'tail_64' };
  const bad = validateRecordedTransition({ legatoTranspose: 3 }, region, badSample, okSample, 64, 0.6);
  assert.equal(bad.ok, false);
  const missingTail = validateRecordedTransition({ legatoTranspose: 3 }, region, okSample, null, 64, 0.6);
  assert.equal(missingTail.ok, false);
  const valid = validateRecordedTransition({ legatoTranspose: 3 }, region, okSample, okSample, 64, 0.6);
  assert.equal(valid.ok, true);

  // stopPreviousRecordedVoice clamps stopAt to remaining voice end
  let stoppedAt = null;
  const g = fakeParam();
  stopPreviousRecordedVoice({
    end: 2.01,
    out: { gain: g },
    envelopeAt: () => 0.7,
    nodes: [{ stop(t) { stoppedAt = t; } }],
  }, 2.0);
  assert.ok(stoppedAt <= 2.01 + 1e-6);
});

test('5.5 Lot 0.6: note-lifecycle tracks all 9 end causes in bounded circular buffer and cutoff reports', () => {
  clearNoteHistory();
  assert.equal(NOTE_END_CAUSES.length, 9);
  for (let i = 0; i < 300; i++) {
    const v = { midi: 60 + (i % 12), instId: 'vln', scheduledStart: i * 0.1, end: i * 0.1 + 0.5, art: 'leg' };
    assert.ok(nextNoteId(v) > 0);
    assert.ok(groupIdOf(v) > 0);
    recordNoteEnd(v, NOTE_END_CAUSES[i % NOTE_END_CAUSES.length], { at: i * 0.1 + 0.25 });
  }
  const hist = noteEndHistory(300);
  assert.equal(hist.length, 256); // bounded circular ring buffer
  const rep = markCutoffReport(29.8, 5, 'test cutoff');
  assert.ok(rep.events.length > 0);
  assert.equal(cutoffReports().length, 1);
  clearNoteHistory();
});

// ---------- LOT 1 ----------
test('5.5 Lot 1.1: scoreEmotion Frisson 2.0 is track-order independent and respects detached tracks', () => {
  const makeRun = (reverseOrder) => {
    const tracks = [
      { id: 't_acc', inst: 'vln2', role: 'harmony', art: 'sus', vol: 0.8, live: { inst: 'vln2', emotion: 0.9, scene: 'peak', frisson: true, frissonBass: true } },
      { id: 't_lead', inst: 'vln1', role: 'melody', art: 'leg', vol: 0.85, live: { inst: 'vln1', emotion: 0.9, scene: 'peak', frisson: true, frissonBass: true } },
      { id: 't_stac', inst: 'vln1', role: 'melody', art: 'stac', vol: 0.8, live: { inst: 'vln1', emotion: 0.9, scene: 'peak', frisson: true } },
    ];
    const song = { bpm: 90, tracks: reverseOrder ? [...tracks].reverse() : tracks };
    const events = [
      { beat: 0, midi: 60, dur: 1, vel: 0.4, opts: { bus: 't_acc' } },
      { beat: 0, midi: 69, dur: 1, vel: 0.4, opts: { bus: 't_lead' } },
      { beat: 1, midi: 62, dur: 1, vel: 0.92, opts: { bus: 't_acc' } },
      { beat: 1, midi: 72, dur: 1, vel: 0.92, opts: { bus: 't_lead' } },
      { beat: 1, midi: 74, dur: 0.5, vel: 0.8, opts: { bus: 't_stac', stac: true } },
    ];
    if (reverseOrder) events.reverse();
    const resolve = id => ({ id, fam: 'cordes' });
    const valueAt = (_pts, _b, def) => def;
    scoreEmotion(events, song, resolve, valueAt);
    return {
      leadLayer: events.find(e => e.opts.bus === 't_lead' && e.beat === 1)?.opts.layer || null,
      accLayer: events.find(e => e.opts.bus === 't_acc' && e.beat === 1)?.opts.layer || null,
      stacNuance: events.find(e => e.opts.bus === 't_stac')?.opts.emotional || null,
    };
  };
  const a = makeRun(false);
  const b = makeRun(true);
  assert.deepEqual(a.leadLayer, b.leadLayer, 'Lead frisson layer must be identical regardless of track order');
  assert.deepEqual(a.accLayer, b.accLayer, 'Accompaniment frisson layer must be identical regardless of track order');
  assert.ok(a.leadLayer && !a.accLayer, 'Melodic lead should win frisson selection over harmony regardless of track order');
  assert.equal(a.stacNuance.glide, false, 'Detached staccato track must not receive forced glide');
});

test('5.5 Lot 1.2: emotionBusPriority ranks soloist/lead above backing regardless of creation order', () => {
  const lead = emotionBusPriority({ role: 'lead', solo: true, emotion: 0.8 });
  const pad = emotionBusPriority({ role: 'pad', emotion: 0.8 });
  const bass = emotionBusPriority({ role: 'bass', emotion: 0.8 });
  assert.ok(lead > pad && lead > bass, `Expected lead (${lead}) > pad (${pad}) and bass (${bass})`);
});

// ---------- LOT 2 ----------
test('5.5 Lot 2.1 & 2.2: automix trackAnalysisEvents replays artistic automation, strips old AutoMix FX, respects locked tracks, caps attack masking', () => {
  const t1 = {
    id: 't1', name: 'Violon', inst: 'vln', vol: 0.8, pan: 0, mute: false,
    fx: [{ id: 'am_eq', type: 'eq' }, { id: 'user_sat', type: 'drive' }],
    auto: {
      vol: [{ b: 0, v: 0.7 }, { b: 4, v: 0.9 }],
      mixRide: [{ b: 0, v: 0.4 }],
    },
    clips: [{ id: 'c1', start: 0, len: 8, notes: [{ t: 0, d: 4, m: 69, v: 0.8 }] }],
  };
  const t2 = {
    id: 't2', name: 'Cordes', inst: 'strings', vol: 0.75, pan: 0.2, mute: false,
    fx: [], auto: {},
    clips: [{ id: 'c2', start: 0, len: 8, notes: [{ t: 0, d: 4, m: 62, v: 0.7 }] }],
  };
  assert.equal(isAutoMixFx(t1.fx[0]), true);
  assert.equal(isAutoMixFx(t1.fx[1]), false);

  const song = { bpm: 120, tracks: [t1, t2] };
  const evs = trackAnalysisEvents(song, t1, 120, 8);
  assert.ok(evs.some(e => e.param === 'vol'), 'Artistic vol automation should be preserved');
  assert.ok(!evs.some(e => e.param === 'mixRide'), 'Old AutoMix mixRide must be excluded');

  // Attack masking capped at [1.5, 3] dB
  const roles = { t1: 'lead', t2: 'harm' };
  const bandEnergy = [1e-4, 2e-4, 1e-3, 5e-3, 8e-3, 3e-3, 1e-3, 2e-4];
  const meas = {
    tracks: {
      t1: { rms: 0.1, lufs: -18, peak: 0.4, attackBands: [bandEnergy, bandEnergy], bands: bandEnergy, win: [-18], winBands: [bandEnergy], seg: { rms: 0.1, peak: 0.4, lufs: -18 } },
      t2: { rms: 0.1, lufs: -18, peak: 0.4, attackBands: [bandEnergy, bandEnergy], bands: bandEnergy, win: [-18], winBands: [bandEnergy], seg: { rms: 0.1, peak: 0.4, lufs: -18 } },
    },
  };
  const atkCuts = findAttackMasking(roles, meas, { t1: 0, t2: 0 });
  assert.ok(atkCuts.length >= 1, 'Should detect transient attack masking');
  for (const c of atkCuts) {
    assert.ok(c.depthDb >= 1.5 && c.depthDb <= 3.0, `Attack masking cut out of range: ${c.depthDb}`);
  }

  // Locked track must be omitted from proposeMix.per so applyMix leaves it completely untouched
  const { per } = proposeMix(song, roles, meas, { locked: new Set(['t1']) });
  assert.equal(per.t1, undefined);
  assert.ok(per.t2, 'Unlocked track should still receive a mix proposal');
});

test('5.5 Lot 2.3: verifyFullMaster measures full-song blocks, ISP exceedances with timestamps, and contrast', () => {
  const sr = 48000, seconds = 12, N = sr * seconds;
  const L = new Float32Array(N), R = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const t = i / sr;
    const amp = t < 4 ? 0.06 : t < 8 ? 0.2 : 0.35;
    const s = Math.sin(2 * Math.PI * 220 * t) * amp;
    L[i] = s; R[i] = s;
  }
  for (let i = Math.floor(9.5 * sr); i < Math.floor(9.55 * sr); i++) {
    L[i] = 0.98 * Math.sin(2 * Math.PI * 1000 * i / sr);
    R[i] = L[i];
  }
  const fakeBuf = {
    sampleRate: sr,
    length: N,
    numberOfChannels: 2,
    duration: seconds,
    getChannelData: ch => (ch === 0 ? L : R),
  };
  const rep = verifyFullMaster(fakeBuf, { target: -14, ceiling: -1, blockSeconds: 4 });
  assert.equal(rep.blocks.length, 3);
  assert.ok(rep.exceedances.length >= 1, 'Should report ISP exceedance');
  assert.ok(rep.exceedances[0].at >= 9.4 && rep.exceedances[0].at <= 9.6, `Unexpected exceedance timestamp: ${rep.exceedances[0].at}`);
  assert.equal(rep.passed, false);
  assert.ok(rep.contrastDb > 6, `Expected strong macro contrast, got ${rep.contrastDb}`);
});

// ---------- LOT 3 ----------
test('5.5 Lot 3.1: chordVoicings achieves exact 7-semitone optimal voice leading on Dm -> Bb -> F -> C and 8 HARMONIC_COLORS', () => {
  // Dm (D-F-A), Bb (Bb-D-F), F (F-A-C), C (C-E-G)
  const prog = [
    { rootPc: 2, bassPc: 2, pcs: [2, 5, 9] },
    { rootPc: 10, bassPc: 10, pcs: [10, 2, 5] },
    { rootPc: 5, bassPc: 5, pcs: [5, 9, 0] },
    { rootPc: 0, bassPc: 0, pcs: [0, 4, 7] },
  ];
  const voicings = chordVoicings(prog, { style: 'smooth', center: 65 });
  const cost = voiceLeadingCost(voicings);
  assert.equal(cost, 7, `Expected 7 semitones total movement on Dm->Bb->F->C, got ${cost} (${JSON.stringify(voicings)})`);

  const dramatic = chordVoicings(prog, { style: 'dramatic', center: 65 });
  assert.equal(dramatic.length, 4);
  assert.equal(HARMONIC_COLORS.length, 8);
  const resolved = resolveChord({ id: 'i', ext: '' }, 'd_min');
  assert.ok(resolved && resolved.pcs.length >= 3);
  const colored = applyHarmonicColor(
    [{ bar: 0, id: 'i', ext: '' }, { bar: 1, id: 'VI', ext: '' }],
    'tragique',
    'd_min'
  );
  assert.equal(colored.chords.length, 2);
  assert.equal(colored.voicings.length, 2);
});

test('5.5 Lot 3.2: composition thematicDevelopmentPlan, counterMelodyPlan & 32-bar evolvingOrchestrationPlan', () => {
  const song = {
    bpm: 96,
    meter: '4/4',
    chords: [
      { bar: 0, id: 'i', ext: '' },
      { bar: 1, id: 'VI', ext: '' },
      { bar: 2, id: 'III', ext: '' },
      { bar: 3, id: 'VII', ext: '' },
    ],
    tracks: [
      {
        id: 't_mel', name: 'Mélodie', inst: 'vln1', role: 'melody',
        clips: [{
          id: 'c_mel', start: 0, len: 16,
          notes: [
            { t: 0, d: 2, m: 69, v: 0.78 },
            { t: 2, d: 2, m: 72, v: 0.80 },
            { t: 4, d: 2, m: 70, v: 0.76 },
            { t: 6, d: 2, m: 69, v: 0.74 },
            { t: 8, d: 2, m: 65, v: 0.78 },
            { t: 10, d: 2, m: 67, v: 0.76 },
            { t: 12, d: 4, m: 69, v: 0.82 },
          ],
        }],
      },
    ],
  };
  assert.equal(THEMATIC_FORMS.length, 7);
  const dev = thematicDevelopmentPlan({ ...song, bars: 4 }, 'd_min', 'c_mel', 't_mel', 'climax');
  assert.ok(dev && dev.song);
  assert.ok(dev.song.tracks.length >= 2 && dev.added.length === 1, 'Thematic development should add a new section track');
  assert.ok(dev.song.tracks[1].clips[0].notes[0].m >= 79, 'Climax section should lift theme to upper register');

  const cm = counterMelodyPlan({ ...song, bars: 4 }, 'd_min', 'c_mel', 't_mel', { instId: 'ca', relay: true });
  assert.ok(cm && cm.song);
  assert.ok(cm.song.tracks.length >= 2, 'Countermelody should add a contrasting track');
  const cmNotes = cm.song.tracks[1].clips[0].notes;
  assert.ok(cmNotes.length >= 4, 'Countermelody should contain musical notes');

  assert.equal(EVOLVING_SECTIONS.length, 8);
  const evo = evolvingOrchestrationPlan({ ...song, bars: 4 }, 'd_min', 'c_mel', 't_mel');
  assert.ok(evo && evo.song);
  assert.ok(evo.song.tracks.length >= 5, 'Evolving 32-bar orchestration should create multiple sections');
  const maxEnd = Math.max(...evo.song.tracks.flatMap(t => t.clips.map(c => c.start + c.len)));
  assert.ok(maxEnd >= 128, `Expected 32 bars (128 beats), got ${maxEnd} beats`);
});

// ---------- LOT 4 ----------
test('5.5 Lot 4: detectShortenedNotes flags clipped, choked, and brief melodic notes while ignoring drums/staccato', () => {
  const nNormal = { t: 0, d: 1, m: 64, v: 0.8 };
  const nClipped = { t: 3.75, d: 1, m: 67, v: 0.8 };
  const nChoked = { t: 1, d: 1, m: 69, v: 0.8 };
  const nRehit = { t: 1.08, d: 0.9, m: 69, v: 0.8 };
  const nTiny = { t: 2, d: 0.04, m: 72, v: 0.8 };
  const map = detectShortenedNotes([nNormal, nClipped, nChoked, nRehit, nTiny], 4, { inst: 'vln', role: 'melody', art: 'leg' });
  assert.equal(map.has(nNormal), false);
  assert.equal(map.has(nClipped), true);
  assert.equal(map.has(nChoked), true);
  assert.equal(map.has(nTiny), true);

  // Drums and staccato tracks are not flagged
  assert.equal(detectShortenedNotes([nTiny], 4, { inst: 'drums', role: 'perc' }).size, 0);
  assert.equal(detectShortenedNotes([nTiny], 4, { inst: 'vln', art: 'stac' }).size, 0);

  // Version bump check
  assert.equal(APP_VERSION, '5.10.0');
  assert.equal(APP_VERSION_CODE, 231);
});

test('5.5 Phrasing & Realism: expressivePhrase shapes melodic arches, breaths, CC11/CC1 swells, and restores cleanly', () => {
  assert.equal(PHRASE_STYLES.length, 5);
  const raw = [
    { t: 0, d: 1.5, m: 62, v: 0.72 },
    { t: 1.5, d: 1.5, m: 69, v: 0.72 }, // +7 semitone leap -> triggers breath + apex swell
    { t: 3.0, d: 1.0, m: 67, v: 0.72 },
    { t: 4.0, d: 2.0, m: 65, v: 0.72 },
  ];
  const res = expressivePhrase(raw, { style: 'lyrique', clipStart: 4, clipLen: 8, instId: 'vln1', amount: 0.85, withCurves: true });
  assert.equal(res.notes.length, 4);
  assert.ok(res.stats.breaths >= 1, 'Upward 7-semitone leap should add subtle phrasing breath');
  assert.ok(res.stats.swells >= 2, 'Held violin notes should generate CC11/CC1 swell curves');
  assert.ok(res.exprPoints.length >= 6 && res.modPoints.length >= 6);
  // Apex note (MIDI 69) should be louder than the resolving phrase tail
  assert.ok(res.notes[1].v > res.notes[3].v, `Expected apex (${res.notes[1].v}) > tail (${res.notes[3].v})`);
  // Lossless restoration
  const restored = restoreOriginalPhrase(res.notes);
  for (let i = 0; i < raw.length; i++) {
    assert.equal(restored[i].t, raw[i].t);
    assert.equal(restored[i].v, raw[i].v);
    assert.equal(restored[i].d, raw[i].d);
  }
});

test('5.5 Composer UI Plans: harmonicColorPlan & expressivePhrasePlan produce valid auditionable plans', () => {
  const song = {
    bpm: 96, bars: 4, meter: '4/4',
    chords: [
      { bar: 0, id: 'i', ext: '' },
      { bar: 1, id: 'VI', ext: '' },
      { bar: 2, id: 'III', ext: '' },
      { bar: 3, id: 'VII', ext: '' },
    ],
    tracks: [{
      id: 't_mel', name: 'Violons I', inst: 'vln1', role: 'melody',
      clips: [{
        id: 'c_mel', start: 0, len: 16,
        notes: [
          { t: 0, d: 2, m: 69, v: 0.74 },
          { t: 2, d: 2, m: 74, v: 0.74 },
          { t: 4, d: 4, m: 72, v: 0.74 },
        ],
      }],
    }],
  };
  const hc = harmonicColorPlan(song, 'd_min', 'c_mel', 't_mel', 'tragique', { style: 'smooth' });
  assert.ok(hc.song.tracks.length >= 3, 'Harmonic color plan should add chords + bass parts');
  assert.ok(Number.isFinite(hc.voiceLeadingCost) && hc.voiceLeadingCost >= 0);

  const ep = expressivePhrasePlan(song, 'c_mel', 't_mel', 'lyrique', { withCurves: true });
  assert.ok(ep.song.tracks[0].auto?.expr?.length >= 3, 'Expressive phrase plan should write CC11 automation');
});

test('5.5 One-click cutoff repair & diagnostics summary: fixShortenedNotes clears all flags and summarizeNoteEnds highlights alerts', () => {
  const notes = [
    { t: 0, d: 1, m: 64, v: 0.8 },
    { t: 3.5, d: 1.5, m: 67, v: 0.8 }, // clipped by clip end (4)
    { t: 1, d: 1, m: 69, v: 0.8 },     // choked by next same-pitch note
    { t: 1.08, d: 0.9, m: 69, v: 0.8 },
    { t: 2, d: 0.04, m: 72, v: 0.8 },  // abnormally brief
  ];
  const track = { inst: 'vln1', role: 'melody', art: 'leg' };
  const before = detectShortenedNotes(notes, 4, track);
  assert.equal(before.size, 3);
  const repaired = fixShortenedNotes(notes, 4, track);
  assert.equal(repaired.fixedCount, 3);
  const after = detectShortenedNotes(notes, repaired.clipLen, track);
  assert.equal(after.size, 0, 'All shortened notes should be resolved after one-click repair');

  clearNoteHistory();
  recordNoteEnd({ midi: 64, instId: 'vln1', scheduledStart: 1, end: 1.5 }, 'voice_steal', { at: 1.5 });
  recordNoteEnd({ midi: 67, instId: 'vln1', scheduledStart: 2, end: 2.8 }, 'natural_end', { at: 2.8 });
  markCutoffReport(3.0, 5, 'coupure test');
  const sum = summarizeNoteEnds(32);
  assert.equal(sum.total, 2);
  assert.equal(sum.counts.voice_steal, 1);
  assert.equal(sum.alerts.length, 1);
  assert.equal(sum.reports.length, 1);
  clearNoteHistory();
});

test('5.6 Orchestral expression gestures: cresc, swell, sfz, arch, breathe & smooth preserve outside points', () => {
  assert.equal(EXPRESSION_GESTURES.length, 8);
  const track = {
    id: 't_vln', inst: 'vln1',
    clips: [{
      id: 'c1', start: 4, len: 8, name: 'Thème',
      notes: [
        { t: 0, d: 1, m: 64, v: 0.7 },
        { t: 1, d: 1, m: 67, v: 0.75 },
        { t: 2, d: 2, m: 74, v: 0.85 },
        { t: 5, d: 1, m: 69, v: 0.72 },
        { t: 6, d: 2, m: 72, v: 0.78 },
      ],
    }],
  };
  assert.equal(supportsLinkedMod(track), true);
  assert.equal(supportsLinkedMod({ inst: 'piano' }), false);

  const range = gestureTargetRange({ bars: 16, loop: { on: false } }, track, { selClipId: 'c1' });
  assert.deepEqual({ from: range.from, to: range.to }, { from: 4, to: 12 });

  const outside = [{ b: 0, v: 0.6 }, { b: 14, v: 0.5 }];
  const cresc = applyGestureToCurve(outside, 'cresc', { from: 4, to: 12, param: 'expr', meta: AUTO_PARAMS.expr, track });
  assert.equal(cresc[0].b, 0);
  assert.equal(cresc[cresc.length - 1].b, 14);
  const inCresc = cresc.filter(p => p.b >= 4 && p.b <= 12);
  assert.ok(inCresc[inCresc.length - 1].v > inCresc[0].v + 0.4, 'Crescendo should rise substantially');

  const swell = applyGestureToCurve([], 'swell', { from: 0, to: 8, param: 'expr', meta: AUTO_PARAMS.expr, track });
  const mid = swell.reduce((a, b) => (b.v > a.v ? b : a));
  assert.ok(mid.b > 2 && mid.b < 6.5 && mid.v > swell[0].v + 0.3 && mid.v > swell[swell.length - 1].v + 0.3);

  const sfz = applyGestureToCurve([], 'sfz', { from: 0, to: 4, param: 'expr', meta: AUTO_PARAMS.expr, track });
  assert.ok(sfz[0].v > 0.9 && sfz[1].v < 0.5 && sfz[sfz.length - 1].v > 0.85);

  const arch = applyGestureToCurve([], 'arch', { from: 4, to: 12, param: 'expr', meta: AUTO_PARAMS.expr, track });
  assert.ok(arch.length >= 5, 'Phrase arch should generate sculpted points over track phrases');

  const breathed = applyGestureToCurve([{ b: 4, v: 0.8 }, { b: 12, v: 0.8 }], 'breathe', { from: 4, to: 12, param: 'expr', meta: AUTO_PARAMS.expr, track });
  assert.ok(breathed.some(p => p.v < 0.72), 'Breath gesture should carve subtle dips before phrase / leap');
});

test('5.6 Freehand curve sculpting simplifies noisy strokes and merges cleanly', () => {
  const raw = [];
  for (let i = 0; i <= 64; i++) {
    const b = 2 + (i / 64) * 4;
    const v = 0.3 + 0.55 * Math.sin((i / 64) * Math.PI) + ((i % 2) ? 0.004 : -0.004);
    raw.push({ b, v });
  }
  const simple = simplifyFreehandPoints(raw, { min: 0, max: 1, step: 0.125 });
  assert.ok(simple.length >= 4 && simple.length < raw.length / 2, `Expected compact simplified curve, got ${simple.length} pts`);
  const merged = mergeFreehandStroke([{ b: 0, v: 0.5 }, { b: 3, v: 0.9 }, { b: 8, v: 0.4 }], raw, { min: 0, max: 1, step: 0.125 });
  assert.equal(merged[0].b, 0);
  assert.equal(merged[merged.length - 1].b, 8);
  assert.ok(merged.every(p => p.v >= 0 && p.v <= 1));
});

test('5.6 Advanced orchestral articulations & auto-orchestration cover ten, portato, flaut, cuivre', () => {
  for (const a of ['ten', 'portato', 'flaut', 'cuivre']) {
    assert.ok(ART_INFO[a], `Missing ART_INFO.${a}`);
    assert.ok(EXPR_ARTS.includes(a), `Missing ${a} in EXPR_ARTS`);
  }
  const vlnArts = artsOf('vln1');
  assert.ok(vlnArts.includes('ten') && vlnArts.includes('portato') && vlnArts.includes('flaut'));
  const hornArts = artsOf('cor');
  assert.ok(hornArts.includes('cuivre') && hornArts.includes('ten'));

  const notes = [
    { t: 0, d: 3.5, m: 69, v: 0.8 },
    { t: 4, d: 0.5, m: 71, v: 0.76 },
    { t: 4.5, d: 0.5, m: 72, v: 0.78 },
    { t: 5.5, d: 0.25, m: 74, v: 0.75 },
    { t: 6, d: 1.5, m: 76, v: 0.86 },
  ];
  const lyr = autoOrchestrateArticulations(notes, { instId: 'vln1', availableArts: vlnArts, style: 'lyrique' });
  assert.equal(lyr.notes[0].art, 'swell');
  assert.equal(lyr.notes[1].art, 'leg');
  assert.equal(lyr.notes[3].art, 'spic');
  assert.equal(lyr.notes[4].art, 'vib');

  const epBrass = autoOrchestrateArticulations([{ t: 0, d: 2.5, m: 60, v: 0.9 }], { instId: 'cor', availableArts: hornArts, style: 'epique' });
  assert.equal(epBrass.notes[0].art, 'cuivre');
});

test('5.5.1 Diagnostic fixes: liveHeld voice protection, noteOff >= scheduledStart clamp, AutoMix PEQ dedup, idle track DSP bypass', async () => {
  const { victimScore } = await import(root + 'musical-phrasing.js');
  const { recordNoteEnd, clearNoteHistory } = await import(root + 'note-lifecycle.js');
  const { applyMix } = await import(root + 'daw/automix.js');
  const { isTrackDspIdle } = await import(root + 'daw/engine.js');

  // 1) liveHeld voice must outscore score voices so live tablet keys are never stolen by backing tracks
  const scoreVoice = { scheduledStart: 1.0, noteOff: 3.0, end: 4.0, midi: 60, vel: 0.8 };
  const liveVoice = { scheduledStart: 1.0, noteOff: 3.0, end: 4.0, midi: 60, vel: 0.8, liveHeld: true };
  assert.ok(victimScore(liveVoice, 1.5) > victimScore(scoreVoice, 1.5) + 1.5);

  // 2) recordNoteEnd never emits noteOff < scheduledStart
  clearNoteHistory();
  const entry = recordNoteEnd({ busId: 't1', instId: 'vc', midi: 48, scheduledStart: 94.73, noteOff: 94.72, end: 95.1 }, 'release', { at: 94.72 });
  assert.ok(entry && entry.noteOff >= entry.scheduledStart, `Expected noteOff >= scheduledStart, got ${entry?.noteOff} < ${entry?.scheduledStart}`);

  // 3) AutoMix folds automatic ip_relief PEQ into a single am_ PEQ instead of stacking ["peq", "peq"]
  const song = {
    tracks: [
      {
        id: 't_vln', name: 'Violon', inst: 'vln1', vol: 0.8, pan: 0, clips: [{ id: 'c1', start: 0, len: 4, notes: [{ t: 0, d: 2, m: 69, v: 0.8 }] }],
        fx: [{ id: 'ip_relief', type: 'peq', on: true, params: { f1: 220, g1: 1.5, q1: 0.9, f2: 480, g2: -1.2, q2: 1.4, f3: 3500, g3: 2.2, q3: 1.1 } }],
      },
      {
        id: 't_empty', name: 'Piano (copie)', inst: 'piano', vol: 0.8, pan: 0, clips: [],
        fx: [{ id: 'f1', type: 'spaceverb', on: true, params: {} }],
      },
      {
        id: 't_mute', name: 'Muted', inst: 'vc', vol: 0.8, pan: 0, mute: true,
        clips: [{ id: 'c2', start: 0, len: 4, notes: [{ t: 0, d: 2, m: 48, v: 0.8 }] }],
      },
    ],
  };
  applyMix(song, { t_vln: { vol: 0.75, pan: -0.2, rev: 0.16, makeup: 1.5, lowcut: 90, eq: [{ f: 500, g: -3, q: 1.1 }] } });
  const peqs = song.tracks[0].fx.filter(f => f.type === 'peq');
  assert.equal(peqs.length, 1, `Expected 1 merged PEQ instead of duplicate PEQs, got ${peqs.length}`);
  assert.equal(peqs[0].params.f1, 220);
  assert.equal(peqs[0].params.f4, 500);
  assert.equal(peqs[0].params.output, 1.5);

  // 4) Idle/empty non-selected tracks and muted tracks are flagged DSP-idle; selected empty track stays active
  assert.equal(isTrackDspIdle(song, song.tracks[0], 't_vln'), false);
  assert.equal(isTrackDspIdle(song, song.tracks[1], 't_vln'), true);
  assert.equal(isTrackDspIdle(song, song.tracks[1], 't_empty'), false);
  assert.equal(isTrackDspIdle(song, song.tracks[2], 't_vln'), true);
});

test('5.5.1 Tablet Live Play console: 3-zone deck layout, layout switch, settings drawer, and fader/MIDI interaction', async () => {
  class StubEl extends EventTarget {
    constructor(tag) {
      super();
      this.tag = tag;
      this.children = [];
      this.style = {};
      this.dataset = {};
      this.hidden = false;
      this.attrs = {};
      this._classes = new Set();
      this.classList = {
        add: (...c) => c.forEach(x => this._classes.add(x)),
        remove: (...c) => c.forEach(x => this._classes.delete(x)),
        toggle: (x, force) => (force === undefined ? (this._classes.has(x) ? this._classes.delete(x) : this._classes.add(x)) : (force ? this._classes.add(x) : this._classes.delete(x))),
        contains: x => this._classes.has(x),
      };
    }
    get className() { return [...this._classes].join(' '); }
    set className(v) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      this[k] = (k === 'checked' || k === 'hidden') ? true : v;
      if (k === 'class') this.className = v;
      if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v);
    }
    getAttribute(k) { return this.attrs[k] ?? null; }
    append(...c) { for (const x of c) if (x) this.children.push(x); }
    prepend(...c) { for (const x of c.reverse()) if (x) this.children.unshift(x); }
    replaceChildren(...c) { this.children = c.filter(Boolean); }
    querySelector(sel) {
      const m = sel.match(/\[aria-label="(.+)"\]/);
      if (m) return this.walk().find(n => n['aria-label'] === m[1]) || null;
      return null;
    }
    walk() { return [this, ...this.children.flatMap(n => (typeof n.walk === 'function' ? n.walk() : []))]; }
  }
  const prevDoc = global.document;
  const prevNode = global.Node;
  const prevCaf = global.cancelAnimationFrame;
  global.Node = StubEl;
  global.cancelAnimationFrame = () => {};
  global.document = {
    createElement: tag => new StubEl(tag),
    createTextNode: text => Object.assign(new StubEl('#text'), { textContent: String(text) }),
    addEventListener: () => {},
  };
  try {
    const { livePanel } = await import(root + 'daw/live-ui.js');
    const { inst } = await import(root + 'instruments.js');
    const t = { id: 'tr1', inst: 'vln1', art: 'leg', live: { inst: 'vln1' } };
    const moves = [];
    let layoutCalls = 0;
    const panel = livePanel({
      track: () => t,
      instrument: inst(t.inst),
      meta: null,
      write: (k, v) => { t.live[k.slice(1)] = v; },
      gesture: (...m) => moves.push(m),
      commit: () => {},
      onArt: a => { t.art = a; },
      onRecord: () => {},
      layout: 'deck',
      onLayout: () => { layoutCalls++; },
    });
    const all = panel.walk();
    assert.equal(panel.getAttribute('data-layout'), 'deck');
    assert.ok(all.some(n => n.classList?.contains('live-zone-xy')));
    assert.ok(all.some(n => n.classList?.contains('live-zone-faders')));
    assert.ok(all.some(n => n.classList?.contains('live-zone-stage')));
    // Settings drawer hidden by default so playing deck stays uncluttered
    const drawer = all.find(n => n.classList?.contains('live-settings'));
    assert.equal(drawer.hidden, true);
    const settingsBtn = all.find(n => n['aria-label'] === 'Réglages du jeu live');
    settingsBtn.dispatchEvent(new Event('click'));
    assert.equal(drawer.hidden, false);
    // Expression range input still wired & synced
    const exprInput = all.find(n => n['aria-label'] === 'Live · Expression');
    assert.ok(exprInput);
    exprInput.value = '0.72';
    exprInput.dispatchEvent(new Event('input'));
    assert.equal(t.live.gain, 0.72);
    assert.equal(moves.at(-1)[1], 0.72);
    // Layout toggle works
    const layoutBtn = all.find(n => n['aria-label'] === 'Changer la disposition du jeu live');
    layoutBtn.dispatchEvent(new Event('click'));
    assert.equal(layoutCalls, 1);
    panel.setLayout('side');
    assert.equal(panel.getAttribute('data-layout'), 'side');
    // MIDI CC11 routes cleanly to expression (soft pickup prevents jump until crossing 0.72)
    assert.equal(panel.midi({ type: 'cc', cc: 11, val: 0.64 }), true);
    assert.equal(t.live.gain, 0.72);
    assert.equal(panel.midi({ type: 'cc', cc: 11, val: 0.74 }), true);
    assert.equal(t.live.gain, 0.74);
    assert.equal(panel.midi({ type: 'cc', cc: 11, val: 0.64 }), true);
    assert.equal(t.live.gain, 0.64);
    panel.destroy();
  } finally {
    global.document = prevDoc;
    global.Node = prevNode;
    global.cancelAnimationFrame = prevCaf;
  }
});

test('5.5.2 Anti-saturation: polyDensityGain, first-miss disk repair, high-RAM resident budget, and console comp auto-makeup trim', async () => {
  const { polyDensityGain, preferResident, noteDiskMiss, onDiskRepair, protectionStats } = await import(root + 'import-safety.js');
  const { createChain } = await import(root + 'fx.js');
  // Solo and legato transitions stay at full unity; dense polyphonic stacks on imported banks scale smoothly
  assert.equal(polyDensityGain(1, true), 1);
  assert.equal(polyDensityGain(2, true), 1);
  assert.ok(polyDensityGain(8, true) < 0.75 && polyDensityGain(8, true) > 0.65);
  assert.equal(polyDensityGain(19, true), 0.58);
  assert.ok(polyDensityGain(8, false) >= polyDensityGain(8, true));

  // High-RAM tablet context keeps 10 MB Slinky Violin stereo regions resident without disk gaps
  const highCtx = { state: 'running', residentBudgetBytes: 180 * 1048576, supports: () => true };
  assert.equal(preferResident(highCtx, 'slinky/r10', { frames: 1250000, channels: 2 }), true);
  // First disk miss immediately queues a single repair (instead of waiting for a 2nd audible crackle)
  let repairCalls = 0;
  onDiskRepair(highCtx, async () => { repairCalls++; return true; });
  noteDiskMiss('slinky/r53', highCtx);
  await new Promise(r => setTimeout(r, 1));
  assert.equal(repairCalls, 1);
  assert.equal(protectionStats(highCtx).repairs['slinky/r53'], 'ready');

  // Console compressor cancels hidden Chromium/native auto-makeup gain at default comp=0.22
  const param = v => ({ value: v, cancelScheduledValues() {}, setTargetAtTime(x) { this.value = x; } });
  const gains = [];
  const fakeCtx = {
    currentTime: 0, sampleRate: 48000,
    createGain() { const g = { gain: param(1), connect() {}, disconnect() {} }; gains.push(g); return g; },
    createBiquadFilter() { return { type: '', frequency: param(1000), gain: param(0), Q: param(1), connect() {}, disconnect() {} }; },
    createWaveShaper() { return { curve: null, oversample: '', connect() {}, disconnect() {} }; },
    createDelay() { return { delayTime: param(0), connect() {}, disconnect() {} }; },
    createOscillator() { return { type: '', frequency: param(1), connect() {}, start() {} }; },
    createConvolver() { return { buffer: null, connect() {}, disconnect() {} }; },
    createDynamicsCompressor() { return { threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0), connect() {}, disconnect() {} }; },
    createChannelMerger() { return { connect() {}, disconnect() {} }; },
    createChannelSplitter() { return { connect() {}, disconnect() {} }; },
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; },
  };
  const chain = createChain(fakeCtx);
  chain.apply({ comp: { on: true, amount: 0.22 }, reverb: { on: false }, eq: { on: false }, filter: { on: false }, drive: { on: false }, chorus: { on: false }, delay: { on: false } }, { immediate: true });
  const makeupNode = gains.find(g => g.gain.value > 0.4 && g.gain.value < 0.85);
  assert.ok(makeupNode, `Expected auto-makeup attenuation gain (<0.85), got ${gains.map(g => g.gain.value).join(', ')}`);
});

test('5.5.2 Live Play Emotion Pad: 1-tap return from Settings/Stage/Tabs and peak-safe spectacular emotion colors', async () => {
  const { colors, SCENES } = await import(root + 'emotion.js');
  for (const scene of Object.keys(SCENES)) {
    const c = colors({ family: 'cordes', scene }, 1);
    assert.ok(c.dry >= 0.955 && c.dry <= 1, `Scene ${scene} must preserve loudness without dry drop`);
    assert.ok(c.harmonics <= 0.18, `Scene ${scene} harmonics stay silky`);
  }
  class StubEl extends EventTarget {
    constructor(tag) {
      super(); this.tag = tag; this.children = []; this.style = {}; this.dataset = {}; this.hidden = false; this.attrs = {};
      this._classes = new Set();
      this.classList = {
        add: (...c) => c.forEach(x => this._classes.add(x)),
        remove: (...c) => c.forEach(x => this._classes.delete(x)),
        toggle: (x, force) => (force === undefined ? (this._classes.has(x) ? this._classes.delete(x) : this._classes.add(x)) : (force ? this._classes.add(x) : this._classes.delete(x))),
        contains: x => this._classes.has(x),
      };
    }
    get className() { return [...this._classes].join(' '); }
    set className(v) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    setAttribute(k, v) { this.attrs[k] = String(v); this[k] = (k === 'checked' || k === 'hidden') ? true : v; if (k === 'class') this.className = v; if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    append(...c) { for (const x of c) if (x) this.children.push(x); }
    replaceChildren(...c) { this.children = c.filter(Boolean); }
    walk() { return [this, ...this.children.flatMap(n => (typeof n.walk === 'function' ? n.walk() : []))]; }
  }
  const prevDoc = global.document, prevNode = global.Node, prevCaf = global.cancelAnimationFrame;
  global.Node = StubEl; global.cancelAnimationFrame = () => {};
  global.document = { createElement: t => new StubEl(t), createTextNode: s => Object.assign(new StubEl('#text'), { textContent: String(s) }), addEventListener: () => {} };
  try {
    const { livePanel } = await import(root + 'daw/live-ui.js');
    const { inst } = await import(root + 'instruments.js');
    const t = { id: 'tr_vln', inst: 'vln1', live: { inst: 'vln1', emotionBypass: true } };
    const panel = livePanel({ track: () => t, instrument: inst(t.inst), meta: null, write: (k, v) => { t.live[k.slice(1)] = v; }, gesture: () => {}, commit: () => {}, onArt: () => {}, onRecord: () => {}, layout: 'side' });
    const all = panel.walk();
    const deck = all.find(n => n.classList.contains('live-deck'));
    const drawer = all.find(n => n.classList.contains('live-settings'));
    const settingsBtn = all.find(n => n['aria-label'] === 'Réglages du jeu live');
    const emoPadBtn = all.find(n => n['aria-label'] === 'Pad Émotion');
    // Navigate away to pane 2 (Artic./Pos.) and open Settings drawer
    panel.selectPane(2);
    assert.equal(panel.getAttribute('data-pane'), '2');
    settingsBtn.dispatchEvent(new Event('click'));
    assert.equal(drawer.hidden, false);
    assert.equal(deck.classList.contains('dimmed'), true);
    // 1-tap Pad Émotion closes drawer, clears dimmed, enables emotion, sets Y=$emotion, and returns to pane 0 (Pad XY)
    emoPadBtn.dispatchEvent(new Event('click'));
    assert.equal(drawer.hidden, true);
    assert.equal(deck.classList.contains('dimmed'), false);
    assert.equal(panel.getAttribute('data-pane'), '0');
    assert.equal(t.live.emotionBypass, false);
    assert.equal(t.live.axes.y, '$emotion');
    panel.destroy();
  } finally {
    global.document = prevDoc; global.Node = prevNode; global.cancelAnimationFrame = prevCaf;
  }
});

test('5.5.3 Emotion scenes acoustic DNA: distinct signatures, natural instrument archetype adaptation, and live bus morphing', async () => {
  const { colors, SCENES, SCENE_PROFILES, instrumentArchetype, nuance } = await import(root + 'emotion.js');
  const { makeEmotionBus } = await import(root + 'emotion-bus.js');

  // Imported banks map accurately to idiomatic acoustic archetypes
  assert.equal(instrumentArchetype({ inst: 'pk_user_50cb', name: 'Slinky_Violin_SFZ-1.0.2 · Slinky Violin', family: 'cordes' }), 'violin');
  assert.equal(instrumentArchetype({ inst: 'pk_ext_c223', name: 'DK Solo Cello Spurs', family: 'cordes' }), 'cello');
  assert.equal(instrumentArchetype({ inst: 'cor', name: 'Cors', family: 'cuivres' }), 'horn');
  assert.equal(instrumentArchetype({ inst: 'piano', name: 'Piano', family: 'claviers' }), 'piano');
  assert.equal(instrumentArchetype({ inst: 'orgue', name: 'Orgue', family: 'claviers' }), 'organ');
  assert.equal(instrumentArchetype({ inst: 'timp', name: 'Timbales', family: 'percu' }), 'drum');

  // Violin and Cello get distinct frequency centers, veil ceilings, and vibrato speeds in the same scene
  const vlnRichter = colors({ inst: 'pk_user_50cb', name: 'Slinky Violin', family: 'cordes', scene: 'richter' }, 1);
  const vclRichter = colors({ inst: 'pk_ext_c223', name: 'DK Solo Cello Spurs', family: 'cordes', scene: 'richter' }, 1);
  assert.ok(vlnRichter.bodyHz > vclRichter.bodyHz + 50, 'Violin body center must sit higher than Cello');
  assert.ok(vlnRichter.focusHz > vclRichter.focusHz + 700, 'Violin focus must sit higher than Cello');
  assert.ok(vlnRichter.vibRate > vclRichter.vibRate, 'Violin vibrato breathes faster than Cello');
  assert.ok(vlnRichter.air >= 0 && vlnRichter.veilHz >= 10000, 'Richter default must keep natural upper harmonics open');
  const vlnNord = colors({ inst: 'pk_user_50cb', name: 'Slinky Violin', family: 'cordes', scene: 'nord' }, 1);
  assert.ok(vlnNord.air < 0 && vlnNord.veilHz < 6500, 'Nord scene provides genuine felt damping');

  // Every pair of scenes has a clearly distinct acoustic signature
  const signatures = new Set();
  for (const key of Object.keys(SCENES)) {
    assert.ok(SCENE_PROFILES[key], `Missing profile for ${key}`);
    const c = colors({ inst: 'vln1', name: 'Violons I', family: 'cordes', scene: key }, 1);
    signatures.add([c.veilHz, c.vibRate, c.vibDelay, c.fdnDecay, c.tapLp].join('|'));
    assert.equal(colors({ inst: 'piano', family: 'claviers', scene: key }, 1).vibrato, 0);
    assert.equal(colors({ inst: 'vln1', family: 'cordes', scene: key }, 0).dry, 1);
    assert.equal(colors({ inst: 'vln1', family: 'cordes', scene: key }, 0).veilHz, 18500);
  }
  assert.equal(signatures.size, 9, 'All 9 scenes must produce unique acoustic DNA signatures');

  // Dramatic contrast: Richter delays vibrato & warms felt veil; Drama vibrates immediately; Dark cuts highs; Cathedral blooms long
  const nRichter = nuance(null, 67, 0, 1.5, 0.7, 1, 'richter');
  const nDrama = nuance(null, 67, 0, 1.5, 0.7, 1, 'drama');
  assert.ok(nRichter.vibDelay > 0.30 && nDrama.vibDelay < 0.12);
  assert.ok(colors({ family: 'cordes', scene: 'dark' }, 1).veilHz < 3200);
  assert.ok(colors({ family: 'cordes', scene: 'wonder' }, 1).air > 2.5);
  assert.ok(colors({ family: 'cordes', scene: 'cathedral' }, 1).fdnDecay > 4.5);
  assert.ok(colors({ family: 'cordes', scene: 'fragile' }, 1).width < colors({ family: 'cordes', scene: 'peak' }, 1).width * 0.25);

  // makeEmotionBus live configures and performs across scenes cleanly
  const param = v => ({ value: v, cancelScheduledValues() {}, cancelAndHoldAtTime() {}, setValueAtTime(x) { this.value = x; }, setTargetAtTime(x) { this.value = x; }, linearRampToValueAtTime(x) { this.value = x; } });
  const fakeCtx = {
    currentTime: 0, supports: () => false,
    createGain: () => ({ gain: param(1), connect() {}, disconnect() {} }),
    createBiquadFilter: () => ({ type: '', frequency: param(1000), gain: param(0), Q: param(1), connect() {}, disconnect() {} }),
    createDelay: () => ({ delayTime: param(0.02), connect() {}, disconnect() {} }),
    createStereoPanner: () => ({ pan: param(0), connect() {}, disconnect() {} }),
    createWaveShaper: () => ({ curve: null, oversample: '', connect() {}, disconnect() {} }),
    createOscillator: () => ({ frequency: param(1), connect() {}, start() {}, stop() {}, disconnect() {} }),
  };
  const bus = makeEmotionBus(fakeCtx, 'slinky_t1', { inst: 'pk_user_50cb', name: 'Slinky Violin', family: 'cordes', scene: 'richter', amount: 0.9, frisson: true });
  bus.perform(69, 0.1, 1.4, 0.78, null, false, false);
  bus.configure({ inst: 'pk_user_50cb', name: 'Slinky Violin', family: 'cordes', scene: 'peak', amount: 1, frisson: true }, 'live');
  const peakRes = bus.perform(76, 0.9, 1.8, 0.94, null, false, false);
  assert.ok(peakRes.climax > 0, 'Ascending energetic leap in peak scene should spark a musical climax');
  bus.stop();
});

test('5.5.4 Bank triage & batch deletion: flags low-quality/broken/duplicate unused banks, protects used banks, and batches removals cleanly', async () => {
  const { triagePacks } = await import(root + 'bank-triage.js');
  const { removePacks } = await import(root + 'packs.js');

  const mkRegion = (id, rootMidi, { lovel = 0, hivel = 127, sr = 48000, ch = 2, frames = 192000, lokey = rootMidi - 1, hikey = rootMidi + 1, loopMode = 'no_loop', rrLength = 1 } = {}) => ({
    id, root: rootMidi, lokey, hikey, lovel, hivel, sampleRate: sr, channels: ch, frames, offset: 0,
    attack: 0.02, decay: 0.2, sustain: 1, release: 0.3, hold: 0, delay: 0, tune: 0, volume: 0, pan: 0,
    loopMode, rrLength, seq: 1, file: `pk_test/${id}.wav`,
  });

  // 1. Rich high-quality violin (12 roots, 2 velocity layers, 48kHz stereo, 4s sustain)
  const goodRegions = [];
  for (let i = 0; i < 12; i++) {
    const r = 55 + i * 2;
    goodRegions.push(mkRegion(`r${i}a`, r, { lovel: 0, hivel: 64, lokey: r - 1, hikey: r + 1, rrLength: 2 }));
    goodRegions.push(mkRegion(`r${i}b`, r, { lovel: 65, hivel: 127, lokey: r - 1, hikey: r + 1, rrLength: 2 }));
  }
  const goodPack = {
    id: 'pk_good_vln',
    nom: 'Slinky Violin',
    bytes: 42 * 1048576,
    logicalBytes: 42 * 1048576,
    sourceHash: 'hash_vln_1',
    installedAt: 2000,
    instruments: [{ id: 'pk_good_vln_i0', nom: 'Slinky Violin', fam: 'cordes', sample: 'pk_good_vln_s0', comfort: [55, 79], range: [55, 79] }],
    manifest: { pk_good_vln_s0: { mapped: true, keys: [55, 57, 59, 61, 63, 65, 67, 69, 71, 73, 75, 77], regions: goodRegions } },
  };

  // 2. Duplicate copy of the same violin (older, unused -> should be recommended for deletion)
  const dupPack = {
    ...goodPack,
    id: 'pk_dup_vln',
    installedAt: 1000,
    instruments: [{ id: 'pk_dup_vln_i0', nom: 'Slinky Violin', fam: 'cordes', sample: 'pk_dup_vln_s0', comfort: [55, 79], range: [55, 79] }],
    manifest: { pk_dup_vln_s0: { mapped: true, keys: goodPack.manifest.pk_good_vln_s0.keys, regions: goodRegions } },
  };

  // 3. Low-quality single-sample stretched unused bank (22kHz mono, 0.6s unlooped, 1 sample across 3 octaves)
  const poorPack = {
    id: 'pk_poor_strings',
    nom: 'Cheap Strings Rip',
    bytes: 180 * 1024,
    logicalBytes: 180 * 1024,
    installedAt: 1500,
    instruments: [{ id: 'pk_poor_i0', nom: 'Cheap Strings', fam: 'cordes', sample: 'pk_poor_s0', comfort: [48, 84], range: [48, 84] }],
    manifest: { pk_poor_s0: { mapped: true, keys: [60], regions: [mkRegion('r0', 60, { lokey: 48, hikey: 84, sr: 22050, ch: 1, frames: 13230 })] } },
  };

  // 4. Same poor quality, EXCEPT used in a saved carnet project -> must NEVER be preselected!
  const poorUsedPack = {
    id: 'pk_poor_used',
    nom: 'Old Flute Used',
    bytes: 160 * 1024,
    logicalBytes: 160 * 1024,
    installedAt: 1200,
    instruments: [{ id: 'pk_poor_used_i0', nom: 'Old Flute', fam: 'bois', sample: 'pk_poor_used_s0', comfort: [60, 92], range: [60, 92] }],
    manifest: { pk_poor_used_s0: { mapped: true, keys: [72], regions: [mkRegion('r0', 72, { lokey: 60, hikey: 92, sr: 22050, ch: 1, frames: 12000 })] } },
  };

  // 5. Broken empty bank
  const brokenPack = {
    id: 'pk_broken',
    nom: 'Broken Bank',
    bytes: 4096,
    instruments: [],
    manifest: {},
  };

  const tri = triagePacks([goodPack, dupPack, poorPack, poorUsedPack, brokenPack], {
    project: { song: { tracks: [{ id: 't1', inst: 'pk_good_vln_i0' }] } },
    carnet: [{ name: 'Nocturne', song: { tracks: [{ id: 'tc1', inst: 'pk_poor_used_i0' }] } }],
  });

  const byId = new Map(tri.items.map(x => [x.id, x]));
  assert.equal(byId.get('pk_good_vln').tier, 'keep');
  assert.equal(byId.get('pk_good_vln').preselected, false);
  assert.equal(byId.get('pk_dup_vln').tier, 'recommended');
  assert.equal(byId.get('pk_dup_vln').preselected, true);
  assert.equal(byId.get('pk_poor_strings').tier, 'recommended');
  assert.equal(byId.get('pk_poor_strings').preselected, true);
  assert.equal(byId.get('pk_broken').tier, 'recommended');
  assert.equal(byId.get('pk_broken').preselected, true);
  // Critical safety check: used bank is placed in review and never preselected
  assert.equal(byId.get('pk_poor_used').tier, 'review');
  assert.equal(byId.get('pk_poor_used').preselected, false);
  assert.equal(byId.get('pk_poor_used').usage.inUse, true);
  assert.ok(byId.get('pk_poor_used').reasons.some(r => r.includes('Nocturne')));

  // Batch deletion helper deduplicates IDs, reports progress, and isolates single errors
  const progress = [];
  const res = await removePacks(['a', 'b', 'a', 'bad', 'c'], (done, total, id) => progress.push([done, total, id]), async id => {
    if (id === 'bad') throw new Error('disk locked');
  });
  assert.deepEqual(res.removed, ['a', 'b', 'c']);
  assert.equal(res.failed.length, 1);
  assert.equal(res.failed[0].id, 'bad');
  assert.equal(progress.length, 4);
  assert.deepEqual(progress.at(-1), [4, 4, 'c']);
});

test('5.5.5 Diagnostic fixes: silent-head disk swells never poison gain, 20-layer notes are pruned, and preferResident evicts across banks on disk gaps', async () => {
  const { observePeak, protectedBankDb, clearProtection, pruneNoteLayers, preferResident, noteDiskMiss, protectionStats } = await import(root + 'import-safety.js');

  // 1. Silent-head DFD swell (measurement: null) + region.volume +6 dB must NOT poison maxima to +6 dBFS (-9 dB clamp)
  const bank = 'pk_ext_swell_test';
  clearProtection(bank);
  observePeak(bank, { volume: 6 }, { length: 480000, numberOfChannels: 2, measurement: null }, true);
  observePeak(bank, { volume: 6 }, { length: 480000, numberOfChannels: 2 }, true);
  // Real full PCM decode with quiet swell peak (-20 dBFS) + 6 dB region volume -> -14 dBFS real sourcePeakDb -> +11 dB limit
  const quietPcm = new Float32Array([0, 0.1, -0.1, 0]);
  observePeak(bank, { volume: 6 }, { numberOfChannels: 1, getChannelData: () => quietPcm }, false);
  const manualDb = protectedBankDb(bank, 12, { mode: 'manual', track: 'celli' });
  assert.ok(manualDb > 8, `Expected healthy gain (>8 dB) after quiet PCM decode, got ${manualDb}`);
  clearProtection(bank);

  // 2. 20-layer bank: silent layers skipped before voice/disk allocation, active layers capped with micBus diversity
  const twentyLayers = [];
  for (let i = 0; i < 20; i++) {
    twentyLayers.push({
      r: { id: 'r' + i },
      index: i,
      weight: i < 12 ? 0 : 1, // 12 muted layers + 8 active layers across 4 mic buses
      hasCurve: false,
      ready: i % 2 === 0,
      micBus: i % 4,
      pan: 0,
    });
  }
  const pruned = pruneNoteLayers(twentyLayers, { maxLayers: 6, keepSilent: false });
  assert.equal(pruned.silentSkipped, 12);
  assert.equal(pruned.capped, 2);
  assert.equal(pruned.kept.length, 6);
  const distinctMics = new Set(pruned.kept.map(x => x.micBus));
  assert.equal(distinctMics.size, 4, 'Must preserve all 4 distinct mic buses when capping');

  // Modest 2-layer bank with keepSilent: true preserves silent switchable layer
  const twoLayers = [
    { r: { id: 'r0' }, index: 0, weight: 1, hasCurve: false, ready: true, micBus: null, pan: 0 },
    { r: { id: 'r1' }, index: 1, weight: 0, hasCurve: false, ready: true, micBus: null, pan: 0 },
  ];
  const keptTwo = pruneNoteLayers(twoLayers, { maxLayers: 6, keepSilent: true });
  assert.equal(keptTwo.kept.length, 2);
  assert.equal(keptTwo.silentSkipped, 0);

  // 3. Cross-bank LRU eviction in preferResident: Bank A filling budget must NOT strand Bank B after a disk miss
  const ctx = { state: 'running', residentBudgetBytes: 128 * 1048576, supports: () => true };
  const bigRegion = { frames: 1800000, channels: 2 }; // ~13.73 MB (< 14 MB high-RAM cap)
  let loadedA = 0;
  for (let i = 0; i < 15; i++) {
    if (preferResident(ctx, 'bankA/r' + i, bigRegion)) loadedA++;
  }
  assert.ok(loadedA >= 9, `Expected Bank A to fill resident budget (${loadedA})`);
  // Also fill emergency repair margin with Bank A misses up to 1.45x (185.6 MB)
  for (let i = 15; i < 25; i++) {
    noteDiskMiss('bankA/r' + i);
    preferResident(ctx, 'bankA/r' + i, bigRegion);
  }
  // Now Bank B suffers a real disk miss and MUST reclaim space via cross-bank LRU eviction
  noteDiskMiss('bankB/r0');
  assert.equal(preferResident(ctx, 'bankB/r0', bigRegion), true, 'Bank B failing region must evict older Bank A entries');
  assert.ok(protectionStats(ctx).residentBudgetUsed <= Math.round(128 * 1048576 * 1.45));
});

test('5.5.6 Imported loudness/presence & organic acoustic Emotion engine: limiter-aware makeup, uncorrelated multi-mic trim, imported presence EQ, and zero synthetic chorus/IMD', async () => {
  const { observePeak, protectedBankDb, layerTrim, clearProtection } = await import(root + 'import-safety.js');
  const { presenceProfileFor } = await import(root + 'fx-presets.js');
  const { colors, nuance, SCENES } = await import(root + 'emotion.js');
  const { makeEmotionBus } = await import(root + 'emotion-bus.js');

  // 1. Quiet high-crest imported bank (-4 dBFS peak, +12 dB requested) with True-Peak Limiter + Renfort reaches orchestra loudness cleanly
  const bank = 'pk_ext_quiet_strings_556';
  clearProtection(bank);
  observePeak(bank, { volume: 0 }, { measurement: { peakDb: -4 } }, true);
  const withLimiterAndBoost = protectedBankDb(bank, 12, { mode: 'manual', boost: true, hasLimiter: true, masterDb: 3, track: 'vln' });
  assert.ok(withLimiterAndBoost >= 6.5, `Expected healthy boost gain (>=6.5 dB) under True-Peak Limiter, got ${withLimiterAndBoost}`);
  const autoQuietBank = 'pk_ext_auto_quiet_556';
  observePeak(autoQuietBank, { volume: 0 }, { measurement: { peakDb: -15 } }, true);
  const autoDb = protectedBankDb(autoQuietBank, 11, { mode: 'auto', hasLimiter: true, track: 'vcl' });
  assert.ok(autoDb >= 10, `Expected auto makeup to stop capping at 6 dB (got ${autoDb})`);
  clearProtection(bank);
  clearProtection(autoQuietBank);

  // 2. Uncorrelated multi-mic summing preserves acoustic energy while default coherent layerTrim stays strict
  assert.equal(layerTrim([1, 1, 1, 1]), 0.25);
  const multiMicTrim = layerTrim([1, 1, 1, 1], { uncorrelated: true });
  assert.ok(multiMicTrim > 0.35 && multiMicTrim < 0.45, `Expected power-blended multi-mic trim ~0.38, got ${multiMicTrim}`);

  // 3. Imported acoustic instruments receive tailored Relief & Presence EQ (including unclassified 'rares' violins/cellos), while drums/synths stay clean
  const impViolin = presenceProfileFor({ id: 'pk_ext_vln', nom: 'NFO Alternative Chamber Strings', fam: 'rares', pack: 'p1' });
  assert.ok(impViolin && impViolin.bands.length >= 3, 'Imported chamber strings must get acoustic presence relief');
  const impChoir = presenceProfileFor({ id: 'pk_ext_vox', nom: 'Spellsinger Choir', fam: 'voix', pack: 'p2' });
  assert.ok(impChoir && impChoir.id === 'imported-choir');
  assert.equal(presenceProfileFor({ id: 'pk_ext_kick', nom: 'Taiko Drum Hit', fam: 'rares', pack: 'p3' }), null);
  assert.equal(presenceProfileFor({ id: 'pk_ext_vln_off', nom: 'Slinky Violin', fam: 'cordes', pack: 'p4', presenceEq: false }), null);

  // 4. Organic Emotion Engine: proud direct dry core, zero synthetic chorus wash, zero harsh waveshaper IMD, human-scale vibrato, and chord vibrato suppression
  for (const scene of Object.keys(SCENES)) {
    const c = colors({ inst: 'pk_user_50cb', name: 'Slinky Violin', family: 'cordes', scene }, 1);
    assert.ok(c.dry >= 0.955 && c.dry <= 1, `Scene ${scene} must preserve proud dry signal (>=0.955), got ${c.dry}`);
    assert.ok(c.width <= 0.36, `Scene ${scene} early-reflection width must stay acoustic (<=0.36, never chorus wash), got ${c.width}`);
    assert.ok(c.harmonics <= 0.036, `Scene ${scene} wood warmth must stay subtle (<=0.036, zero IMD buzz), got ${c.harmonics}`);
    assert.ok(c.vibrato <= 6.0, `Scene ${scene} vibrato must stay human-scale (<=6 cents), got ${c.vibrato}`);
  }
  const soloNuance = nuance(null, 69, 0, 1.5, 0.8, 1, 'drama', false);
  const chordNuance = nuance(null, 69, 0, 1.5, 0.8, 1, 'drama', true);
  assert.ok(chordNuance.vibPeak < soloNuance.vibPeak * 0.15, `Chord vibrato must be strongly suppressed (${chordNuance.vibPeak} vs ${soloNuance.vibPeak})`);

  // 5. Emotion bus constructs WebAudio diffused tail cleanly and suppresses vibrato on chords
  const param = v => ({ value: v, cancelScheduledValues() {}, cancelAndHoldAtTime() {}, setValueAtTime(x) { this.value = x; }, setTargetAtTime(x) { this.value = x; }, linearRampToValueAtTime(x) { this.value = x; } });
  const fakeCtx = {
    currentTime: 0, supports: () => false,
    createGain: () => ({ gain: param(1), connect() {}, disconnect() {} }),
    createBiquadFilter: () => ({ type: '', frequency: param(1000), gain: param(0), Q: param(1), connect() {}, disconnect() {} }),
    createDelay: () => ({ delayTime: param(0.02), connect() {}, disconnect() {} }),
    createStereoPanner: () => ({ pan: param(0), connect() {}, disconnect() {} }),
    createWaveShaper: () => ({ curve: null, oversample: '', connect() {}, disconnect() {} }),
    createOscillator: () => ({ frequency: param(1), connect() {}, start() {}, stop() {}, disconnect() {} }),
  };
  const bus = makeEmotionBus(fakeCtx, 'organic_t1', { inst: 'pk_user_50cb', name: 'Slinky Violin', family: 'cordes', scene: 'cathedral', amount: 0.9, frisson: true });
  const chordRes = bus.perform(64, 0.5, 1.2, 0.75, null, false, true);
  assert.equal(chordRes.chord, true);
  assert.ok(chordRes.vibPeak < 0.1, 'Chord performance must suppress bus vibrato peak');
  bus.stop();
});

test('5.6.1 Pure Acoustic Emotion & Seamless Held-to-Fast Transitions: zero WaveShaper, zero Doppler, real IR convolver, overlap continuity >1.38s, speed-adaptive join, and context-aware vibrato/reverb', async () => {
  const { colors, nuance, joinShape, emotionConfig, SCENES } = await import(root + 'emotion.js');
  const { makeEmotionBus } = await import(root + 'emotion-bus.js');

  // 1. Zero WaveShaper harmonics & dual equal-power chamber/hall weights across all 9 scenes
  for (const scene of Object.keys(SCENES)) {
    const c = colors({ inst: 'vln1', name: 'Violons I', family: 'cordes', scene }, 1);
    assert.equal(c.harmonics, 0, `Scene ${scene} must have zero WaveShaper harmonics`);
    assert.ok(Math.abs(c.chamberMix ** 2 + c.hallMix ** 2 - 1) < 0.01, `Scene ${scene} chamber/hall blend must be equal-power`);
  }

  // 2. Context-aware anti-double-reverb & pre-vibrated bank awareness
  const cleanCfg = emotionConfig({ id: 't1', inst: 'vln1', name: 'Violons I', live: { inst: 'vln1', emotion: 1, scene: 'cathedral' } }, 'cordes');
  const ambCfg = emotionConfig({ id: 't2', inst: 'vln1', name: 'Violons I', ambiance: 'sty_neoclassique', live: { inst: 'vln1', emotion: 1, scene: 'cathedral' } }, 'cordes', { hasAuthorVibrato: true });
  assert.equal(cleanCfg.hasRoom, false);
  assert.equal(ambCfg.hasRoom, true);
  assert.equal(ambCfg.hasAuthorVibrato, true);
  const cClean = colors(cleanCfg, 1), cAmb = colors(ambCfg, 1);
  assert.ok(cAmb.room < cClean.room * 0.55, `Existing ambiance/reverb must scale back Emotion hall send (${cAmb.room} vs ${cClean.room})`);
  assert.ok(cAmb.vibrato < cClean.vibrato * 0.3, `Author-vibrated bank must suppress extra bus vibrato (${cAmb.vibrato} vs ${cClean.vibrato})`);

  // 3. Held note (2.5 s) -> Fast note (0.14 s) keeps continuity, engages agile mode, blocks portamento, and uses crisp joinShape
  const prevHeld = { midi: 64, at: 0, end: 2.52, chord: false, cadence: 1.0 };
  const heldToFast = nuance(prevHeld, 66, 2.50, 0.14, 0.78, 1, 'richter', false, false, 0, false);
  assert.equal(heldToFast.connected, true, '2.5 s held note overlapping into fast note must stay connected');
  assert.ok(heldToFast.agility > 0.85, `Expected high agility on 0.14 s incoming note, got ${heldToFast.agility}`);
  assert.equal(heldToFast.glide, false, 'Fast incoming note after held note must NOT force portamento');
  assert.ok(heldToFast.attack < 1.0, `Fast incoming note must tighten attack (<1.0), got ${heldToFast.attack}`);
  const fastJoin = joinShape(heldToFast, 2.50, 0.14, 2);
  assert.ok(fastJoin >= 0.010 && fastJoin <= 0.028, `Held-to-fast join window must be crisp (10..28 ms), got ${(fastJoin * 1000).toFixed(1)} ms`);

  // 4. Live play held note (3.0 s) -> live fast note (provisional dur = 120 s) stays responsive (<= 34 ms, never 98 ms!)
  const prevLiveHeld = { midi: 67, at: 0, end: 3.05, chord: false, cadence: 1.2 };
  const liveHeldToFast = nuance(prevLiveHeld, 69, 3.00, 120, 0.75, 1, 'richter', false, false, 0, false);
  assert.equal(liveHeldToFast.connected, true);
  assert.equal(liveHeldToFast.heldToFast, true);
  const liveJoin = joinShape(liveHeldToFast, 3.00, 120, 2);
  assert.ok(liveJoin <= 0.034, `Live held-to-fast join window must cap <= 34 ms, got ${(liveJoin * 1000).toFixed(1)} ms`);

  // 5. Cantabile slow sustain vs fast passage contrast (phrase breathing)
  const slowNote = nuance(null, 69, 0, 1.8, 0.75, 1, 'richter', false, true, 0, false);
  assert.ok(slowNote.cantabile > 0.8 && slowNote.swell > 0.5, 'Sustained lyrical note must breathe with cantabile swell');
  assert.ok(heldToFast.cantabile < 0.1 && heldToFast.swell < 0.1, 'Fast note must stay agile without sluggish swell');

  // 6. makeEmotionBus: ZERO WaveShaper nodes, ZERO live delayTime modulation (zero Doppler), and real dual convolver IR on WebAudio
  let waveShapers = 0, convolvers = 0, delayParamMutations = 0;
  const makeParam = (v, isDelay = false) => ({
    value: v,
    cancelScheduledValues() {},
    cancelAndHoldAtTime() {},
    setValueAtTime(x) { this.value = x; if (isDelay) delayParamMutations++; },
    setTargetAtTime(x) { this.value = x; if (isDelay) delayParamMutations++; },
    linearRampToValueAtTime(x) { this.value = x; if (isDelay) delayParamMutations++; },
  });
  const trackedCtx = {
    currentTime: 0, sampleRate: 48000, supports: () => false,
    createGain: () => ({ gain: makeParam(1), connect() {}, disconnect() {} }),
    createBiquadFilter: () => ({ type: '', frequency: makeParam(1000), gain: makeParam(0), Q: makeParam(1), connect() {}, disconnect() {} }),
    createDelay: () => ({ delayTime: makeParam(0.02, true), connect() {}, disconnect() {} }),
    createStereoPanner: () => ({ pan: makeParam(0), connect() {}, disconnect() {} }),
    createWaveShaper: () => { waveShapers++; return { curve: null, oversample: '', connect() {}, disconnect() {} }; },
    createConvolver: () => { convolvers++; return { buffer: null, normalize: true, connect() {}, disconnect() {} }; },
    createBuffer: (ch, len) => {
      const chans = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, getChannelData: i => chans[i], copyToChannel: (src, i) => chans[i].set(src) };
    },
    createOscillator: () => ({ frequency: makeParam(1), connect() {}, start() {}, stop() {}, disconnect() {} }),
  };
  const bus = makeEmotionBus(trackedCtx, 'pure_acoustic_1', { inst: 'vln1', name: 'Violons I', family: 'cordes', scene: 'richter', amount: 0.9, frisson: true });
  assert.equal(waveShapers, 0, 'Pure acoustic Emotion bus must NEVER instantiate a WaveShaperNode');
  assert.equal(convolvers, 2, 'WebAudio Emotion bus must use dual crossfading acoustic ConvolverNodes');
  // Rapid scene switching & held-to-fast note performance must NEVER bend delayTime (zero Doppler!)
  bus.perform(64, 0.1, 2.5, 0.72, null, false, false);
  bus.configure({ inst: 'vln1', name: 'Violons I', family: 'cordes', scene: 'cathedral', amount: 1.0, frisson: true }, 'live');
  bus.configure({ inst: 'vln1', name: 'Violons I', family: 'cordes', scene: 'fragile', amount: 0.6, frisson: true }, 'live');
  const fastAfterHeld = bus.perform(67, 2.58, 0.14, 0.80, null, false, false);
  assert.equal(fastAfterHeld.connected, true);
  assert.ok(fastAfterHeld.agility > 0.8);
  assert.equal(delayParamMutations, 0, 'Scene morphing and live performance must NEVER modulate delayTime (zero Doppler)');
  bus.stop();
});

test('5.6.2 Native Fallback Loop Prevention: Emotion skips multi-MB convolvers on native without studio45, cancels pending IR on stop, and NativeAudioContext tolerates UI-thread stalls', async () => {
  const { makeEmotionBus } = await import(root + 'emotion-bus.js');
  const { NativeAudioContext } = await import(root + 'native-audio.js');

  const makeParam = v => ({
    value: v,
    cancelScheduledValues() {},
    cancelAndHoldAtTime() {},
    setValueAtTime(x) { this.value = x; },
    setTargetAtTime(x) { this.value = x; },
    linearRampToValueAtTime(x) { this.value = x; },
  });

  // 1. NativeAudioContext / NativeBounce without studio45 must NOT create ConvolverNodes or allocate IR AudioBuffers
  let convolvers = 0, buffersCreated = 0;
  const nativeMockCtx = {
    __native: true,
    _t: { offline: true },
    state: 'running',
    currentTime: 0,
    sampleRate: 48000,
    supports: () => false,
    createGain: () => ({ gain: makeParam(1), connect() {}, disconnect() {} }),
    createBiquadFilter: () => ({ type: '', frequency: makeParam(1000), gain: makeParam(0), Q: makeParam(1), connect() {}, disconnect() {} }),
    createDelay: () => ({ delayTime: makeParam(0.02), connect() {}, disconnect() {} }),
    createStereoPanner: () => ({ pan: makeParam(0), connect() {}, disconnect() {} }),
    createConvolver: () => { convolvers++; return { buffer: null, normalize: true, connect() {}, disconnect() {} }; },
    createBuffer: () => { buffersCreated++; throw new Error('Should not allocate IR buffer on native without studio45'); },
    createOscillator: () => ({ frequency: makeParam(1), connect() {}, start() {}, stop() {}, disconnect() {} }),
  };
  const nativeBus = makeEmotionBus(nativeMockCtx, 'native_safe_1', { inst: 'vln1', name: 'Violons I', family: 'cordes', scene: 'cathedral', amount: 0.9, frisson: true });
  nativeBus.configure({ inst: 'vln1', name: 'Violons I', family: 'cordes', scene: 'fragile', amount: 0.5, frisson: true }, 'live');
  assert.equal(convolvers, 0, 'Native without studio45 must not instantiate heavy ConvolverNodes per Emotion bus');
  assert.equal(buffersCreated, 0, 'Native without studio45 must not synchronously build/upload IR buffers');
  nativeBus.stop();

  // 2. WebAudio stop() must cancel debounced IR updates without throwing or mutating closed convolvers
  let bufferAssignments = 0;
  const webMockCtx = {
    state: 'running',
    currentTime: 0,
    sampleRate: 48000,
    supports: () => false,
    createGain: () => ({ gain: makeParam(1), connect() {}, disconnect() {} }),
    createBiquadFilter: () => ({ type: '', frequency: makeParam(1000), gain: makeParam(0), Q: makeParam(1), connect() {}, disconnect() {} }),
    createDelay: () => ({ delayTime: makeParam(0.02), connect() {}, disconnect() {} }),
    createStereoPanner: () => ({ pan: makeParam(0), connect() {}, disconnect() {} }),
    createConvolver: () => {
      let buf = null;
      return { get buffer() { return buf; }, set buffer(v) { bufferAssignments++; buf = v; }, normalize: true, connect() {}, disconnect() {} };
    },
    createBuffer: (ch, len) => {
      const chans = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, getChannelData: i => chans[i], copyToChannel: (src, i) => chans[i].set(src) };
    },
    createOscillator: () => ({ frequency: makeParam(1), connect() {}, start() {}, stop() {}, disconnect() {} }),
  };
  const webBus = makeEmotionBus(webMockCtx, 'web_cancel_1', { inst: 'vln1', name: 'Violons I', family: 'cordes', scene: 'fragile', amount: 0.7, frisson: true });
  const initialAssignments = bufferAssignments;
  webBus.configure({ inst: 'vln1', name: 'Violons I', family: 'cordes', scene: 'cathedral', amount: 1.0, frisson: true }, 'live');
  webBus.stop();
  await new Promise(r => setTimeout(r, 140));
  assert.equal(bufferAssignments, initialAssignments, 'Debounced IR update must not commit after stop()');

  // 3. NativeAudioContext._poll() must NOT falsely report stopped clock after a single >1.5 s UI-thread gap
  let frames = 1000, failedEvent = null;
  const fakeTransport = {
    start: () => ({ ok: true, sampleRate: 48000, frames, buffer: 256, caps: '' }),
    poll: () => ({ frames, failed: false, xruns: 0 }),
    submit() {},
    suspend() {},
    close() {},
  };
  const nc = new NativeAudioContext({}, fakeTransport);
  nc.addEventListener('enginefailure', e => { failedEvent = e.detail; });
  const now = performance.now();
  nc._lastPollAt = now - 3000;
  nc._lastFrameProgress = now - 3000;
  nc._poll(true);
  assert.equal(failedEvent, null, 'Single >1.5 s UI poll gap must rebase watchdog instead of killing healthy native stream');
  nc.close();
});

test('5.6.3 Aligned RT60 Hall, Shared Emotion Convolver Bus, and AutoMix Imported Realism', async () => {
  const { SCENE_PROFILES } = await import(root + 'emotion.js');
  const { makeEmotionBus } = await import(root + 'emotion-bus.js');
  const { proposeMix, applyMix, BANDS } = await import(root + 'daw/automix.js');

  // 1. irSize aligned to real RT60 seconds matching fdnDecay scale & ordering
  assert.ok(SCENE_PROFILES.cathedral.irSize >= 3.0, `Expected cathedral irSize >= 3.0 s, got ${SCENE_PROFILES.cathedral.irSize}`);
  assert.ok(SCENE_PROFILES.fragile.irSize < SCENE_PROFILES.richter.irSize && SCENE_PROFILES.richter.irSize < SCENE_PROFILES.nord.irSize && SCENE_PROFILES.nord.irSize < SCENE_PROFILES.cathedral.irSize, 'RT60 irSize ordering must match room sizes');

  // 2. Three WebAudio Emotion buses sharing one ctx instantiate ONLY 2 ConvolverNodes total
  let convolvers = 0, disconnected = 0;
  const makeParam = v => ({
    value: v,
    cancelScheduledValues() {},
    cancelAndHoldAtTime() {},
    setValueAtTime(x) { this.value = x; },
    setTargetAtTime(x) { this.value = x; },
    linearRampToValueAtTime(x) { this.value = x; },
  });
  const sharedCtx = {
    state: 'running', currentTime: 0, sampleRate: 48000, supports: () => false,
    destination: { connect() {}, disconnect() {} },
    createGain: () => ({ gain: makeParam(1), connect() {}, disconnect() { disconnected++; } }),
    createBiquadFilter: () => ({ type: '', frequency: makeParam(1000), gain: makeParam(0), Q: makeParam(1), connect() {}, disconnect() {} }),
    createDelay: () => ({ delayTime: makeParam(0.02), connect() {}, disconnect() {} }),
    createStereoPanner: () => ({ pan: makeParam(0), connect() {}, disconnect() {} }),
    createConvolver: () => { convolvers++; return { buffer: null, normalize: true, connect() {}, disconnect() { disconnected++; } }; },
    createBuffer: (ch, len) => {
      const chans = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, getChannelData: i => chans[i], copyToChannel: (src, i) => chans[i].set(src) };
    },
    createOscillator: () => ({ frequency: makeParam(1), connect() {}, start() {}, stop() {}, disconnect() {} }),
  };
  const b1 = makeEmotionBus(sharedCtx, 't1', { inst: 'vln1', name: 'Violons I', family: 'cordes', role: 'lead', scene: 'nord', amount: 0.8 }, false);
  const b2 = makeEmotionBus(sharedCtx, 't2', { inst: 'vc', name: 'Violoncelles', family: 'cordes', role: 'counter', scene: 'richter', amount: 0.7 }, false);
  const b3 = makeEmotionBus(sharedCtx, 't3', { inst: 'cor', name: 'Cors', family: 'cuivres', role: 'harmony', scene: 'hero', amount: 0.6 }, false);
  assert.equal(convolvers, 2, `Expected 2 shared ConvolverNodes across 3 Emotion buses, got ${convolvers}`);
  const discBefore = disconnected;
  b1.stop(); b2.stop();
  const discAfterTwo = disconnected;
  b3.stop();
  assert.ok(disconnected > discAfterTwo && disconnected > discBefore, 'Last bus stop() must disconnect and release shared hall');

  // 3. AutoMix: imported track gets fair lift (>6 dB) and headroom (-1.5 dB instead of -4 dB)
  const quietWin = () => ({ bands: BANDS.map((_, k) => k === 2 ? 1e-3 : 1e-6), loud: -26 });
  const songImp = {
    tracks: [
      { id: 't_imp', name: 'Violon importé', inst: 'pk_ext_vln', vol: 1, pan: 0, clips: [{ id: 'c1', start: 0, len: 8, notes: [{ t: 0, d: 4, m: 69, v: 0.8 }] }] },
      { id: 't_harm', name: 'Nappe', inst: 'vln2', vol: 1, pan: 0, clips: [{ id: 'c2', start: 0, len: 8, notes: [{ t: 0, d: 4, m: 55, v: 0.7 }] }] },
    ],
  };
  const measImp = {
    winBeats: 4, W: 2,
    tracks: {
      t_imp: { lufs: -25, levels: [-25, -25], peak: -13, win: [quietWin(), quietWin()], active: [true, true] },
      t_harm: {
        lufs: -21, levels: [-21, -21], peak: -10,
        win: [
          { bands: BANDS.map((_, k) => k === 0 ? 1e-2 : 1e-8), loud: -21 },
          { bands: BANDS.map((_, k) => k === 0 ? 1e-2 : 1e-8), loud: -21 },
        ],
        active: [true, true],
      },
    },
  };
  const propImp = proposeMix(songImp, { t_imp: 'lead', t_harm: 'harmony' }, measImp, { follow: false });
  assert.ok(propImp.per.t_imp.makeup > 8, `Imported lead track should receive fair lift (>8 dB, not capped at 6 dB), got ${propImp.per.t_imp.makeup}`);
  assert.equal(propImp.per.t_harm.dynamicKey, undefined, 'Non-masking harmony track must NOT receive unconditional lead dynamicKey');

  // 4. applyMix preserves ip_relief strongest presence band in slot 4 even when 2-3 masking bands are applied
  const songRelief = {
    tracks: [{
      id: 't_r', name: 'Alto importé', inst: 'pk_ext_vla', vol: 0.8, pan: 0,
      clips: [{ id: 'c1', start: 0, len: 4, notes: [{ t: 0, d: 2, m: 60, v: 0.8 }] }],
      fx: [{ id: 'ip_relief', type: 'peq', on: true, params: { f1: 200, g1: 1.4, q1: 0.9, f2: 450, g2: -1.5, q2: 1.2, f3: 3200, g3: 2.8, q3: 1.0 } }],
    }],
  };
  applyMix(songRelief, {
    t_r: { vol: 0.8, pan: 0, rev: 0.16, makeup: 2, lowcut: 90, eq: [{ f: 250, g: -3, q: 1.1 }, { f: 500, g: -3, q: 1.1 }] },
  });
  const peq = songRelief.tracks[0].fx.find(f => f.type === 'peq');
  assert.ok(peq, 'Expected merged am_ PEQ');
  assert.equal(peq.params.f1, 250);
  assert.equal(peq.params.f2, 500);
  assert.equal(peq.params.f4, 3200, 'Expected ip_relief presence band (3200 Hz) to be preserved in slot 4');
  assert.equal(peq.params.g4, 2.8);
});

test('5.9 Roadmap fixes: offline ctx flag, tempo-mapped audioEvents, cross-clip sustain, mappedVibrato tremolo, Poly-Aftertouch & full-rate loudness', async () => {
  const { isOfflineCtx } = await import(root + 'fx-studio.js');
  const { audioEvents } = await import(root + 'daw/audioclip.js');
  const { songEvents } = await import(root + 'daw/song.js');
  const { mappedVibrato } = await import(root + 'mapped-vibrato.js');
  const { startMidiInput, onMidi } = await import(root + 'daw/midiin.js');
  const { loudnessOf } = await import(root + 'audio.js');

  // 1. isOfflineCtx recognizes NativeBounce __offline flag
  assert.equal(isOfflineCtx({ __offline: true }), true);
  assert.equal(isOfflineCtx({ __native: true }), false);

  // 2. audioEvents respects variable tempo map (bar 0..1 @ 120 BPM = 2s, bar 1..2 @ 60 BPM = 4s)
  const tempoSong = {
    bars: 4, meter: '4/4', tempo: [{ bar: 1, bpm: 60, ramp: false }],
    tracks: [{
      id: 'ta', type: 'audio',
      clips: [{ id: 'ca', start: 2, len: 4, audio: { id: 'a1', offset: 0.5, duration: 5.0 } }],
    }],
  };
  const aev = audioEvents(tempoSong, 120, { from: 4, to: 6 });
  assert.equal(aev.length, 1);
  // Clip starts at beat 2 (120 BPM -> 1.0s). Onset is beat 4 (2.0s) -> elapsed = 1.0s. End is beat 6 (60 BPM -> 4.0s) -> duration = 2.0s!
  assert.ok(Math.abs(aev[0].audio.elapsed - 1.0) < 1e-6, `Expected elapsed 1.0s, got ${aev[0].audio.elapsed}`);
  assert.ok(Math.abs(aev[0].audio.offset - 1.5) < 1e-6, `Expected offset 1.5s, got ${aev[0].audio.offset}`);
  assert.ok(Math.abs(aev[0].audio.duration - 2.0) < 1e-6, `Expected duration 2.0s at 60 BPM, got ${aev[0].audio.duration}`);

  // 3. songEvents extends sustained note past clip border when CC64 sustain stays down
  const susSong = {
    bars: 4, meter: '4/4',
    tracks: [{
      id: 'tp', inst: 'piano', vol: 0.8, pan: 0,
      auto: { sustain: [{ b: 0, v: 1 }, { b: 6, v: 0 }] },
      clips: [{ id: 'cp', start: 0, len: 4, notes: [{ t: 3, d: 1, m: 60, v: 0.8 }] }],
    }],
  };
  const sev = songEvents(susSong, { from: 0, to: 8 });
  assert.equal(sev.length, 1);
  assert.equal(sev[0].beat + sev[0].dur, 6, 'Sustained note should extend across clip border to pedal lift at beat 6');

  // 4. mappedVibrato honors spec.rise and drives optional ampParam tremolo + cleans up
  const connections = [];
  let disconnected = 0;
  const mockCtx = {
    currentTime: 0,
    createOscillator: () => ({
      type: '', frequency: fakeParam(),
      connect(d) { connections.push(d); }, start() {}, stop() {}, disconnect() { disconnected++; },
    }),
    createGain: () => ({
      gain: fakeParam(),
      connect(d) { connections.push(d); }, disconnect() { disconnected++; },
    }),
  };
  const src = { detune: fakeParam() }, amp = fakeParam(), cleanup = [];
  mappedVibrato(mockCtx, [src], { frequency: 5.2, cents: 25, delay: 0.1, rise: 0.5, amount: 1 }, null, 0, 2, cleanup, null, amp);
  assert.ok(connections.includes(src.detune), 'Pitch detune must be connected');
  assert.ok(connections.includes(amp), 'Optional ampParam tremolo must be connected');
  cleanup.forEach(c => c.disconnect());
  assert.equal(disconnected, 3, 'Oscillator, pitch depth, and amp depth must all disconnect');

  // 5. midiin parses 0xa0 Poly-Aftertouch with note number and normalized val
  startMidiInput();
  let polyMsg = null;
  const off = onMidi(m => { if (m.type === 'polypressure') polyMsg = m; });
  globalThis.window.pupitreMidi(0xa2, 64, 100);
  off();
  assert.ok(polyMsg, 'Expected polypressure event');
  assert.equal(polyMsg.note, 64);
  assert.equal(polyMsg.channel, 2);
  assert.ok(Math.abs(polyMsg.val - 100 / 127) < 1e-6);

  // 6. Full-rate loudnessOf (D=1) measures 1 kHz sine accurately without decimation aliasing
  const sr = 48000, n = sr;
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) s[i] = 0.5 * Math.sin(2 * Math.PI * 1000 * i / sr);
  const lufs = loudnessOf({ sampleRate: sr, length: n, numberOfChannels: 2, getChannelData: () => s });
  // 0.5 amplitude stereo 1 kHz sine -> ~ -6.7 LUFS (K-weighted +0 dB @ 1kHz, stereo sum +3 dB, -0.691 offset -> -6.71 LUFS)
  assert.ok(lufs > -7.5 && lufs < -5.8, `Expected ~-6.7 LUFS for 0.5 stereo 1 kHz sine, got ${lufs}`);
});
