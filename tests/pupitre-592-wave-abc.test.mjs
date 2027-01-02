import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.window ??= { AndroidBridge: null, addEventListener() {}, removeEventListener() {} };
globalThis.document ??= { createElement: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, append() {}, addEventListener() {}, setAttribute() {}, querySelector: () => null }), addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };

const { BridgeTransport, NativeAudioContext, NativeBounce } = await import('../app/src/main/assets/www/js/native-audio.js');
const { encodeWav } = await import('../app/src/main/assets/www/js/wav.js');
const { parseSfz } = await import('../app/src/main/assets/www/js/sfz.js');
const { addManifest, removeManifest, regionPool } = await import('../app/src/main/assets/www/js/samples.js');
const { createStudioEffect, prepareStudioReverb } = await import('../app/src/main/assets/www/js/fx-studio.js');
const { activeCeiling } = await import('../app/src/main/assets/www/js/daw/masteringui.js');

function fakeParam(v = 0) {
  return {
    value: v,
    setValueAtTime(x) { this.value = x; },
    linearRampToValueAtTime(x) { this.value = x; },
    exponentialRampToValueAtTime(x) { this.value = x; },
    setTargetAtTime(x) { this.value = x; },
    cancelScheduledValues() {},
    cancelAndHoldAtTime() {},
  };
}

function makeFakeNode(type) {
  return {
    type,
    frequency: fakeParam(1000),
    Q: fakeParam(0.707),
    gain: fakeParam(1),
    delayTime: fakeParam(0),
    threshold: fakeParam(-24),
    knee: fakeParam(6),
    ratio: fakeParam(3),
    attack: fakeParam(0.01),
    release: fakeParam(0.2),
    pan: fakeParam(0),
    buffer: null,
    normalize: false,
    _conns: [],
    connect(d) { this._conns.push(d); return d; },
    disconnect(d) { this._conns = d ? this._conns.filter(x => x !== d) : []; },
    start() {},
    stop() {},
  };
}

function makeNativeStudioCtx(caps = 'voice,meters,sleep,tplimiter,transient,studio45,seq,seqbatch,offline24,offline32') {
  const reductionMap = new Map();
  const created = { pro: [], dynamic: [], tplim: [], conv: [], buffers: [] };
  const attrs = [];
  const transport = {
    offline: true,
    start() { return { ok: true, sampleRate: 48000, burst: 128, buffer: 256, caps }; },
    submit() {},
    poll() { return { frames: 0, ended: [], comp: Object.fromEntries(reductionMap) }; },
    clock() { return null; },
    meters() { return new Float32Array(0); },
    analyser(_, n) { return new Float32Array(n); },
    spectrum(_, b) { return new Float32Array(b).fill(-96); },
    capture() { return new Float32Array(0); },
    now() { return 0; },
    suspend() {},
    close() {},
  };
  const ctx = {
    __native: true,
    __offline: false,
    sampleRate: 48000,
    currentTime: 0,
    state: 'running',
    supports: c => new Set(caps.split(',')).has(c),
    createGain: () => makeFakeNode('gain'),
    createBiquadFilter: () => makeFakeNode('biquad'),
    createDelay: () => makeFakeNode('delay'),
    createOscillator: () => makeFakeNode('osc'),
    createChannelSplitter: () => makeFakeNode('splitter'),
    createChannelMerger: () => makeFakeNode('merger'),
    createConvolver: () => { const c = makeFakeNode('convolver'); created.conv.push(c); return c; },
    createDynamicsCompressor: () => makeFakeNode('comp'),
    createWaveShaper: () => makeFakeNode('shaper'),
    createBuffer(ch, len, sr) {
      const chans = Array.from({ length: ch }, () => new Float32Array(len));
      const b = { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: i => chans[i], copyToChannel: (src, i) => chans[i].set(src) };
      created.buffers.push(b);
      return b;
    },
    studioProcessor(kind) {
      const n = makeFakeNode(kind);
      const id = 100 + created.pro.length + created.dynamic.length;
      n._id = id;
      n.threshold = fakeParam(-16);
      n.ratio = fakeParam(2);
      n.attackMs = fakeParam(25);
      n.releaseMs = fakeParam(110);
      n.hpf = fakeParam(110);
      n.opto = fakeParam(0);
      n.frequency = fakeParam(2200);
      n.q = fakeParam(1);
      n.depth = fakeParam(2.5);
      n.shelf = fakeParam(0);
      n.external = fakeParam(0);
      n._attr = (a, v) => attrs.push({ kind, a, v });
      Object.defineProperty(n, 'reduction', { get: () => reductionMap.get(id) || 0 });
      if (kind === 'pro') created.pro.push(n);
      if (kind === 'dynamic') created.dynamic.push(n);
      return n;
    },
    createTruePeakLimiter() {
      const n = makeFakeNode('tplimiter');
      const id = 200 + created.tplim.length;
      n._id = id;
      n.ceiling = fakeParam(-1);
      n.release = fakeParam(0.08);
      n.makeup = fakeParam(0);
      Object.defineProperty(n, 'reduction', { get: () => reductionMap.get(id) || 0 });
      created.tplim.push(n);
      return n;
    },
    _reductionMap: reductionMap,
    _created: created,
    _attrs: attrs,
    _transport: transport,
  };
  return ctx;
}

test('5.9.2 A1: BridgeTransport accepts full bridge caps (offline32, seqbatch) and MainActivity has MIDI coalescing + audioOutputInfo', () => {
  const fullCaps = 'voice,meters,sleep,neon,dfd,dfd55,dfdAdaptive,studio45,transient,wav,flac,tplimiter,mt,seq,seqbatch,offline24,offline32,poles,fft,fastclock';
  const bridge = {
    engineStart: () => JSON.stringify({ ok: true, sampleRate: 48000, caps: fullCaps }),
    diskSampleBegin() {}, diskSampleAppend() {}, diskSampleCommit() {}, diskSampleAbort() {}, engineLoadCachedSample() {},
    engineScheduleSeq() {}, engineClearSeq() {}, engineSpectrum() {}, engineClock() {},
    engineRenderOfflineWav24() {}, engineRenderOfflineFloat32() {}, engineLoadWavBytes() {},
  };
  const bt = new BridgeTransport(bridge);
  const info = bt.start({});
  assert.deepEqual(bt.missing, []);
  const capSet = new Set(info.caps.split(','));
  assert.ok(capSet.has('offline32'));
  assert.ok(capSet.has('seqbatch'));
  assert.ok(capSet.has('seq'));
  const kt = fs.readFileSync('app/src/main/java/fr/pupitre/atelier/MainActivity.kt', 'utf8');
  assert.match(kt, /fun audioOutputInfo/);
  assert.match(kt, /NativeEngine\(cacheDir\)/);
  assert.match(kt, /midiPending|midiLock|midiQueue/);
  const java = fs.readFileSync('app/src/main/java/fr/pupitre/atelier/NativeEngine.java', 'utf8');
  assert.match(java, /engineRenderOfflineFloat32/);
  assert.match(java, /engineLoadCachedSample/);
  assert.match(java, /engineScheduleSeq/);
});

test('5.9.2 A4: NativeAudioContext.scheduleStart batches opcode 18 without flushing when seqbatch is supported', () => {
  let flushes = 0;
  let lastPacket = null;
  let directSeq = 0;
  const transport = {
    offline: true,
    start: () => ({ ok: true, sampleRate: 48000, burst: 128, buffer: 256, frames: 0, caps: 'seq,seqbatch' }),
    submit: u8 => { flushes++; lastPacket = u8; },
    schedule: () => { directSeq++; return true; },
    poll: () => ({ frames: 0, ended: [] }),
    clock: () => null,
    now: () => 0,
    suspend() {}, close() {},
  };
  const ctx = new NativeAudioContext({}, transport);
  ctx.scoreEvent = true;
  assert.equal(ctx.scheduleStart(42, 0.5, 0.1, 1.25), true);
  assert.equal(directSeq, 0);
  assert.equal(flushes, 0, 'seqbatch must not flush synchronously');
  assert.ok(ctx._enc.n > 0, 'opcode 18 must be buffered in encoder');
  ctx._flush();
  assert.equal(flushes, 1);
  assert.equal(lastPacket[0], 18, 'opcode byte must be 18 (SEQ_START)');
  const dv = new DataView(lastPacket.buffer, lastPacket.byteOffset, lastPacket.byteLength);
  assert.equal(dv.getUint32(1, true), 42);
  assert.equal(Number(dv.getBigInt64(5, true)), 24000);
  assert.equal(dv.getFloat64(13, true), 0.1);
  assert.equal(dv.getFloat64(21, true), 1.25);
});

test('5.9.2 B2: NativeBounce.startRendering uses engineRenderOfflineFloat32 preserving >0 dBFS peaks', async () => {
  const n = 4;
  const interleaved = new Float32Array([1.414, -1.414, 2.0, -0.5, 0.25, 0.75, -1.8, 1.2]);
  const b64 = Buffer.from(interleaved.buffer).toString('base64');
  let f32Called = 0;
  let wav24Called = 0;
  const bridge = {
    engineRenderOfflineFloat32: () => { f32Called++; return b64; },
    engineRenderOfflineWav24: () => { wav24Called++; return ''; },
  };
  const nb = new NativeBounce(n, 48000, bridge);
  const g = nb.createGain();
  g.connect(nb.destination);
  const buf = await nb.startRendering();
  assert.equal(f32Called, 1);
  assert.equal(wav24Called, 0);
  assert.ok(Math.abs(buf.getChannelData(0)[1] - 2.0) < 1e-6);
  assert.ok(Math.abs(buf.getChannelData(1)[0] - (-1.414)) < 1e-6);
  assert.ok(Math.abs(buf.getChannelData(0)[2] - 0.25) < 1e-6);
});

test('5.9.2 B3: fx.js drive dry delay compensation and fxrack.js mbcomp allpass + relative offsets', () => {
  const fxSrc = fs.readFileSync('app/src/main/assets/www/js/fx.js', 'utf8');
  assert.match(fxSrc, /driveDryDelay/);
  assert.match(fxSrc, /128 \/ \(ctx\.sampleRate \|\| 48000\)/);
  const rackSrc = fs.readFileSync('app/src/main/assets/www/js/fxrack.js', 'utf8');
  assert.match(rackSrc, /ap1\.type = ap2\.type = 'allpass'/);
  assert.match(rackSrc, /BAND_OFFSETS = \[0, -2, -8\]/);
  assert.match(rackSrc, /ctx\.createTransientShaper/);
});

test('5.9.2 B5/B10: fx-studio.js routes studiocomp, peq dynamic, and studiolimit to native nodes with reduction metering', () => {
  const ctx = makeNativeStudioCtx();
  const comp = createStudioEffect(ctx, 'studiocomp', { threshold: -18, ratio: 4, knee: 9, detect: 'crête', makeup: 2, mix: 0.8 }, { id: 'sc1' });
  assert.equal(ctx._created.pro.length, 1);
  assert.ok(ctx._attrs.some(x => x.kind === 'pro' && x.a === 19 && x.v === 9));
  assert.ok(ctx._attrs.some(x => x.kind === 'pro' && x.a === 20 && x.v === 1));
  ctx._reductionMap.set(ctx._created.pro[0]._id, -4.5);
  assert.equal(ctx._created.pro[0].reduction, -4.5);
  comp.stop();

  const eq = createStudioEffect(ctx, 'peq', { f1: 200, g1: 0, q1: 1.5, r1: 6, threshold: -20, attack: 10, release: 150 }, { id: 'eq1' });
  assert.equal(ctx._created.dynamic.length, 1);
  assert.equal(ctx._created.dynamic[0].depth.value, 6);
  eq.stop();

  const lim = createStudioEffect(ctx, 'studiolimit', { gain: 3, ceiling: -0.5, release: 120 }, { id: 'lim1' });
  assert.equal(ctx._created.tplim.length, 1);
  assert.equal(ctx._created.tplim[0].ceiling.value, -0.5);
  assert.ok(Math.abs(ctx._created.tplim[0].release.value - 0.12) < 1e-6);
  lim.stop();
});

test('5.9.2 B7: wav.js 16-bit noiseShaping produces valid WAV and differs cleanly from unshaped TPDF', () => {
  const len = 4096;
  const src = new Float32Array(len);
  for (let i = 0; i < len; i++) src[i] = 0.002 * Math.sin(2 * Math.PI * 1000 * i / 48000);
  const buf = { numberOfChannels: 1, length: len, sampleRate: 48000, getChannelData: () => src };
  const wPlain = encodeWav(buf, { bitDepth: 16, dither: true, noiseShaping: false });
  const wShaped = encodeWav(buf, { bitDepth: 16, dither: true, noiseShaping: true });
  assert.equal(wPlain.length, wShaped.length);
  assert.equal(String.fromCharCode(...wShaped.subarray(0, 4)), 'RIFF');
  let diffs = 0;
  for (let i = 44; i < wShaped.length; i++) if (wPlain[i] !== wShaped[i]) diffs++;
  assert.ok(diffs > 100, 'noise shaping must alter quantized LSBs');
  const dawSrc = fs.readFileSync('app/src/main/assets/www/js/daw/daw.js', 'utf8');
  assert.match(dawSrc, /dither\.checked=\+fmt\.value===16/);
});

test('5.9.2 B8: fx-studio.js spaceverb preserves 4-channel True-Stereo IR through prepareStudioReverb', async () => {
  const ctx = makeNativeStudioCtx();
  const ir = await prepareStudioReverb(ctx, { model: 'salle', decay: 0.5, early: 0.4, diffusion: 0.8, lowDecay: 0.9, highDecay: 0.7, trueStereo: true });
  assert.equal(ir.numberOfChannels, 4, 'True-Stereo IR must preserve 4 channels');
  const verb = createStudioEffect(ctx, 'spaceverb', { model: 'salle', decay: 0.5, mix: 0.3 }, { id: 'sv1' });
  await new Promise(r => setTimeout(r, 120));
  const used = ctx._created.conv.find(c => c.buffer);
  assert.ok(used && used.buffer.numberOfChannels === 4, 'spaceverb must load 4ch True-Stereo IR');
  verb.stop();
});

test('5.9.2 B9: masteringui.js activeCeiling reads active mlimit/studiolimit ceiling and audio.js disconnects distDelay', () => {
  assert.equal(activeCeiling({ fx: [] }), -1);
  assert.equal(activeCeiling({ fx: [{ type: 'mlimit', on: true, params: { ceiling: -0.3 } }] }), -0.3);
  assert.equal(activeCeiling({ fx: [{ type: 'studiolimit', on: true, params: { ceiling: -2.0 } }] }), -2.0);
  assert.equal(activeCeiling({ fx: [{ type: 'mlimit', on: false, params: { ceiling: -0.3 } }] }), -1);
  const audioSrc = fs.readFileSync('app/src/main/assets/www/js/audio.js', 'utf8');
  assert.match(audioSrc, /function resetStageZones[\s\S]*const sendSrc = b\.stage\.distDelay \|\| b\.tap/);
});

test('5.9.2 C3: sfz.js parses pedal/pedal_up + keytrack/random/off_time/bend and samples.js filters first/legato/swPrevious', () => {
  const parsed = parseSfz(`
    <region> sample=p_down.wav trigger=pedal key=60
    <region> sample=p_up.wav trigger=pedal_up key=60
    <region> sample=atk.wav trigger=first key=60 amp_keytrack=1.5 amp_keycenter=60 amp_random=2 pitch_random=5 off_time=0.25 bend_up=400 bend_down=-400
    <region> sample=leg_any.wav trigger=legato key=60
    <region> sample=leg_55.wav trigger=legato key=60 sw_previous=55
  `);
  const pDown = parsed.regions.find(r => r.trigger === 'pedal');
  const pUp = parsed.regions.find(r => r.trigger === 'pedal_up');
  const first = parsed.regions.find(r => r.legatoMode === 'first');
  assert.ok(pDown && pDown.loopMode === 'one_shot');
  assert.ok(pUp && pUp.loopMode === 'one_shot');
  assert.equal(first.ampKeytrack, 1.5);
  assert.equal(first.ampKeycenter, 60);
  assert.equal(first.ampRandom, 2);
  assert.equal(first.pitchRandom, 5);
  assert.equal(first.offTime, 0.25);
  assert.equal(first.bendUp, 400);
  assert.equal(first.bendDown, -400);

  const testBank = '__test_592_leg__';
  addManifest({ [testBank]: { mapped: true, regions: parsed.regions } });
  try {
    const p0 = regionPool(testBank, 60, 0.8, { isLegato: false });
    assert.deepEqual(p0.map(r => r.samplePath), ['atk.wav']);
    const pLeg = regionPool(testBank, 60, 0.8, { isLegato: true });
    assert.ok(pLeg.every(r => r.legatoMode === 'legato'));
    const p55 = regionPool(testBank, 60, 0.8, { isLegato: true, fromMidi: 55 });
    assert.deepEqual(p55.map(r => r.samplePath), ['leg_55.wav']);
  } finally {
    removeManifest([testBank]);
  }
});

test('5.9.2 C4: drumkit.js has stereo pan + hi-hat choke and mapped-vibrato.js uses random initial phase PeriodicWave', () => {
  const dkSrc = fs.readFileSync('app/src/main/assets/www/js/drumkit.js', 'utf8');
  assert.match(dkSrc, /KIT_PAN/);
  assert.match(dkSrc, /openHats/);
  const mvSrc = fs.readFileSync('app/src/main/assets/www/js/mapped-vibrato.js', 'utf8');
  assert.match(mvSrc, /createPeriodicWave/);
  assert.match(mvSrc, /spec\.phase\s*!==\s*0/);
});
