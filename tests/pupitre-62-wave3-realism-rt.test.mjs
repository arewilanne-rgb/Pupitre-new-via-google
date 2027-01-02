import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Ensure state.js autosave timers never hold the Node test process open.
const origSetInterval = globalThis.setInterval;
globalThis.setInterval = (...args) => { const t = origSetInterval(...args); if (t?.unref) t.unref(); return t; };
const origSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (...args) => { const t = origSetTimeout(...args); if (t?.unref) t.unref(); return t; };

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Minimal browser globals for importing midiin.js / audio.js / bank-import.js in Node.
if (!globalThis.window) globalThis.window = { addEventListener() {}, removeEventListener() {} };
if (!globalThis.document) {
  globalThis.document = {
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
}
if (!globalThis.navigator) globalThis.navigator = {};
if (!globalThis.CustomEvent) {
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  };
}

test('6.2 samples.js sets region.loopMode on WAV smpl fallback', () => {
  const src = fs.readFileSync(path.join(repoRoot, 'app/src/main/assets/www/js/samples.js'), 'utf8');
  assert.match(src, /buf\.wavSmpl\.loopEnd>buf\.wavSmpl\.loopStart[\s\S]{0,240}region\.loopMode='loop_continuous'/,
    'WAV smpl fallback must set region.loopMode (not region.loop)');
  assert.doesNotMatch(src, /if\(!region\.loop\)region\.loop='loop_continuous'/,
    'legacy region.loop bug must be removed');
});

test('6.2 bank-import.js infers acoustic families from names and GM program ranges', async () => {
  const { inferImportedBankFamily } = await import('../app/src/main/assets/www/js/bank-import.js');
  assert.equal(inferImportedBankFamily('Chamber Violins Legato'), 'cordes');
  assert.equal(inferImportedBankFamily('Felt Upright Piano'), 'claviers');
  assert.equal(inferImportedBankFamily('Epic Choir Sustains'), 'voix');
  assert.equal(inferImportedBankFamily('Taiko Drum Ensemble'), 'percu');
  assert.equal(inferImportedBankFamily('French Horn Forte'), 'cuivres');
  assert.equal(inferImportedBankFamily('Solo Flute Staccato'), 'bois');
  assert.equal(inferImportedBankFamily('Concert Harp'), 'pincees');
  assert.equal(inferImportedBankFamily('Unknown Abstract Patch'), 'rares');
  // GM SF2 fallback when name is generic
  assert.equal(inferImportedBankFamily('Preset 40', 40, true), 'cordes');
  assert.equal(inferImportedBankFamily('Preset 0', 0, true), 'claviers');
  assert.equal(inferImportedBankFamily('Preset 56', 56, true), 'cuivres');
  assert.equal(inferImportedBankFamily('Preset 73', 73, true), 'bois');
  assert.equal(inferImportedBankFamily('Preset 52', 52, true), 'voix');
  assert.equal(inferImportedBankFamily('Preset 46', 46, true), 'pincees');
  assert.equal(inferImportedBankFamily('Preset 11', 11, true), 'percu');
  assert.equal(inferImportedBankFamily('Preset 81', 81, true), 'synthe');
});

test('6.2 midiin.js decodes Pitch Bend (0xE0), Poly Aftertouch (0xA0) and Program Change (0xC0)', async () => {
  const { startMidiInput, onMidi } = await import('../app/src/main/assets/www/js/daw/midiin.js');
  startMidiInput();
  const seen = [];
  const off = onMidi(m => seen.push(m));
  try {
    globalThis.window.pupitreMidi(0xe0, 0x00, 0x00); // min
    globalThis.window.pupitreMidi(0xe0, 0x00, 0x40); // center 8192
    globalThis.window.pupitreMidi(0xe0, 0x7f, 0x7f); // max 16383
    globalThis.window.pupitreMidi(0xa2, 60, 64);     // poly AT ch 2
    globalThis.window.pupitreMidi(0xc3, 42, 0);      // program change ch 3
  } finally {
    off();
  }
  assert.equal(seen.length, 5);
  assert.equal(seen[0].type, 'pitch');
  assert.equal(seen[0].val, 0);
  assert.equal(seen[1].type, 'pitch');
  assert.equal(seen[1].val, 0.5);
  assert.equal(seen[2].type, 'pitch');
  assert.equal(seen[2].val, 1);
  assert.deepEqual(seen[3], { type: 'polypressure', note: 60, val: 64 / 127, channel: 2 });
  assert.deepEqual(seen[4], { type: 'program', program: 42, channel: 3 });
});

test('6.2 audio.js exports setBusPitch and propagates noteGroup/liveHeld to multi-layer children', () => {
  const src = fs.readFileSync(path.join(repoRoot, 'app/src/main/assets/www/js/audio.js'), 'utf8');
  assert.match(src, /export function setBusPitch\s*\(id,\s*value,\s*rangeSemitones\s*=\s*2\)/);
  assert.match(src, /child\.joinParent=v;child\.noteGroup=group;child\.liveHeld=!!opts\.liveHeld;/);
  const dawSrc = fs.readFileSync(path.join(repoRoot, 'app/src/main/assets/www/js/daw/daw.js'), 'utf8');
  assert.match(dawSrc, /function pitchWheel\(/);
  assert.match(dawSrc, /if\(msg\.type==='pitch'\)\{pitchWheel\(msg\.val\);return;\}/);
  assert.match(dawSrc, /param:\s*'sustain'/);
});

test('6.2 NativeEngine.java splits locks (engineLock/streamLock) while keeping 20 native methods', () => {
  const java = fs.readFileSync(path.join(repoRoot, 'app/src/main/java/fr/pupitre/atelier/NativeEngine.java'), 'utf8');
  assert.match(java, /private final Object engineLock = new Object\(\);/);
  assert.match(java, /private final Object streamLock = new Object\(\);/);
  assert.doesNotMatch(java, /synchronized\s*\(\s*this\s*\)/, 'no coarse synchronized(this) monitors should remain');

  const nativeMethods = [...java.matchAll(/\bnative\s+[\w\[\]]+\s+(\w+)\s*\(/g)].map(m => m[1]);
  assert.equal(nativeMethods.length, 20);

  // Stateless offline rendering & diskSampleAppend must not acquire engineLock.
  const bodyOf = name => {
    const idx = java.indexOf(`public `);
    const m = java.match(new RegExp(`@JavascriptInterface\\s+public\\s+[\\w<>\\[\\]]+\\s+${name}\\s*\\([^)]*\\)\\s*\\{([\\s\\S]*?)\\n    \\}`));
    assert.ok(m, `${name} body not found`);
    return m[1];
  };
  assert.doesNotMatch(bodyOf('engineRenderOfflineWav24'), /engineLock|streamLock/);
  assert.doesNotMatch(bodyOf('engineRenderOfflineFloat32'), /engineLock|streamLock/);
  assert.doesNotMatch(bodyOf('engineStretchPCM'), /engineLock|streamLock/);
  assert.doesNotMatch(bodyOf('diskSampleAppend'), /engineLock|streamLock/);
  assert.doesNotMatch(bodyOf('diskSampleBegin'), /engineLock|streamLock/);
  assert.doesNotMatch(bodyOf('diskSampleCommit'), /engineLock|streamLock/);
  assert.match(bodyOf('engineStreamPush'), /streamLock/);
  assert.match(bodyOf('engineSubmit'), /engineLock/);
});

test('6.2 AndroidManifest.xml configChanges & index.html cleanup', () => {
  const manifest = fs.readFileSync(path.join(repoRoot, 'app/src/main/AndroidManifest.xml'), 'utf8');
  const cc = manifest.match(/android:configChanges="([^"]+)"/)?.[1] || '';
  for (const token of ['smallestScreenSize', 'keyboard', 'keyboardHidden', 'navigation', 'orientation', 'screenSize']) {
    assert.ok(cc.split('|').includes(token), `configChanges missing ${token}: ${cc}`);
  }

  const html = fs.readFileSync(path.join(repoRoot, 'app/src/main/assets/www/index.html'), 'utf8');
  assert.match(html, /<div id="app"><\/div>/, '#app must not carry aria-live');
  assert.doesNotMatch(html, /compat\.js/, 'dead compat.js script tag must be removed');
});
