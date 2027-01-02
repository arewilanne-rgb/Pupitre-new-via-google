import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal XML DOMParser / XMLSerializer shim for Node.js (matches pupitre-32941.test.mjs pattern)
if (typeof globalThis.DOMParser === 'undefined') {
  class XmlElement {
    constructor(tagName, ownerDocument) {
      this.nodeName = tagName;
      this.tagName = tagName;
      this.ownerDocument = ownerDocument;
      this._attrs = new Map();
      this.children = [];
      this.parentElement = null;
      this.textContent = '';
    }
    get attributes() {
      return [...this._attrs.entries()].map(([name, value]) => ({ name, value }));
    }
    hasAttribute(k) { return this._attrs.has(k); }
    getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; }
    setAttribute(k, v) { this._attrs.set(k, String(v)); }
    removeAttribute(k) { this._attrs.delete(k); }
    appendChild(child) { child.parentElement = this; this.children.push(child); return child; }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    closest(tag) {
      let cur = this;
      while (cur) { if (cur.nodeName === tag) return cur; cur = cur.parentElement; }
      return null;
    }
    _descendants() {
      const out = [];
      const walk = n => { for (const c of n.children) { out.push(c); walk(c); } };
      walk(this);
      return out;
    }
    _matchesPart(el, part) {
      const m = /^(\*|[A-Za-z][\w:-]*)?((?:\[[^\]]+\])*)$/.exec(part.trim());
      if (!m) return false;
      const [, tag, conds] = m;
      if (tag && tag !== '*' && el.nodeName !== tag) return false;
      if (conds) {
        for (const cm of conds.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)) {
          const [, k, v] = cm;
          if (v === undefined) { if (!el.hasAttribute(k)) return false; }
          else if (el.getAttribute(k) !== v) return false;
        }
      }
      return true;
    }
    querySelectorAll(sel) {
      const parts = sel.split(',').map(s => s.trim()).filter(Boolean);
      const res = new Set();
      for (const s of parts) {
        if (s.startsWith(':scope > ')) {
          const segs = s.slice(9).split(/\s*>\s*/);
          let cur = [this];
          for (const seg of segs) {
            cur = cur.flatMap(n => n.children.filter(c => this._matchesPart(c, seg)));
          }
          cur.forEach(x => res.add(x));
        } else if (s.startsWith(':scope ')) {
          const rest = s.slice(7).trim();
          const segs = rest.split(/\s+/);
          let cur = this._descendants().filter(c => this._matchesPart(c, segs[0]));
          for (let i = 1; i < segs.length; i++) {
            const seg = segs[i];
            cur = cur.flatMap(n => n._descendants().filter(c => this._matchesPart(c, seg)));
          }
          cur.forEach(x => res.add(x));
        } else {
          const segs = s.split(/\s+/);
          let cur = this._descendants().filter(c => this._matchesPart(c, segs[0]));
          for (let i = 1; i < segs.length; i++) {
            const seg = segs[i];
            cur = cur.flatMap(n => n._descendants().filter(c => this._matchesPart(c, seg)));
          }
          cur.forEach(x => res.add(x));
        }
      }
      return [...res];
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }
  const parseXml = str => {
    const doc = { documentElement: null, querySelector: s => doc.documentElement?.querySelector(s) || null, querySelectorAll: s => doc.documentElement?.querySelectorAll(s) || [], getElementsByTagName: t => doc.documentElement ? doc.documentElement._descendants().filter(e => t === '*' || e.nodeName === t) : [] };
    const clean = str.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '');
    const stack = [];
    const re = /<\/([A-Za-z][\w:-]*)\s*>|<([A-Za-z][\w:-]*)((?:\s+[^\s=<>\/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
    let m;
    while ((m = re.exec(clean))) {
      if (m[1]) { stack.pop(); continue; }
      const el = new XmlElement(m[2], doc);
      const attrs = m[3] || '';
      for (const am of attrs.matchAll(/([^\s=<>\/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        el.setAttribute(am[1], am[2] ?? am[3] ?? '');
      }
      if (!stack.length) doc.documentElement = el;
      else stack[stack.length - 1].appendChild(el);
      if (!m[4]) stack.push(el);
    }
    return doc;
  };
  const serXml = el => {
    if (!el) return '';
    const attrs = [...el._attrs.entries()].map(([k, v]) => ` ${k}="${String(v).replace(/"/g, '&quot;')}"`).join('');
    if (!el.children.length) return `<${el.nodeName}${attrs}/>`;
    return `<${el.nodeName}${attrs}>${el.children.map(serXml).join('')}</${el.nodeName}>`;
  };
  globalThis.DOMParser = class { parseFromString(text) { return parseXml(text); } };
  globalThis.XMLSerializer = class { serializeToString(doc) { return serXml(doc.documentElement || doc); } };
}

import { observePeak, protectedBankDb, clearProtection } from '../app/src/main/assets/www/js/import-safety.js';
import { computeAutoMakeupGainDb } from '../app/src/main/assets/www/js/external-wave.js';
import { velocityFilterCutoff } from '../app/src/main/assets/www/js/mapped-extra-filters.js';
import { velocityGainDb, velocityCurveGain } from '../app/src/main/assets/www/js/bank-expression.js';
import { velocityAttackSeconds } from '../app/src/main/assets/www/js/mapped-envelope.js';
import { staticDecent, parseDecent } from '../app/src/main/assets/www/js/decent.js';
import { createDecentFx } from '../app/src/main/assets/www/js/dfx-runtime.js';
import { stageDepthFor, hasAuthorReverb, shouldUseDefaultRoomSend } from '../app/src/main/assets/www/js/spaces.js';
import { configurePlaybackFidelity } from '../app/src/main/assets/www/js/playback-fidelity.js';
import { proposeMix } from '../app/src/main/assets/www/js/daw/automix.js';

function makeMockParam(initial = 0) {
  return {
    value: initial,
    setValueAtTime(v) { this.value = v; },
    setTargetAtTime(v) { this.value = v; },
    linearRampToValueAtTime(v) { this.value = v; },
    cancelScheduledValues() {},
    cancelAndHoldAtTime() {},
  };
}

function makeMockAudioCtx(sr = 48000) {
  const created = { gains: [], biquads: [], delays: [], oscs: [], convs: [] };
  const node = extra => ({ connect(d) { return d; }, disconnect() {}, ...extra });
  return {
    sampleRate: sr,
    currentTime: 0,
    created,
    createGain() { const n = node({ gain: makeMockParam(1) }); created.gains.push(n); return n; },
    createBiquadFilter() { const n = node({ type: 'lowpass', frequency: makeMockParam(1000), Q: makeMockParam(0.707), gain: makeMockParam(0), detune: makeMockParam(0) }); created.biquads.push(n); return n; },
    createDelay() { const n = node({ delayTime: makeMockParam(0.007) }); created.delays.push(n); return n; },
    createOscillator() { const n = node({ frequency: makeMockParam(1), started: false, stopped: false, start() { this.started = true; }, stop() { this.stopped = true; } }); created.oscs.push(n); return n; },
    createConvolver() { const n = node({ normalize: false, buffer: null }); created.convs.push(n); return n; },
    createBuffer(ch, len, rate) { const data = Array.from({ length: ch }, () => new Float32Array(len)); return { numberOfChannels: ch, length: len, sampleRate: rate, duration: len / rate, getChannelData: i => data[i] }; },
  };
}

test('5.9.1 Lot 1: effective peak weighting, boost:true headroom up to +26 dB, and p90 makeup', () => {
  const bankA = 'pk_ext_lot1_eff';
  clearProtection(bankA);
  // Raw WAV peak = -0.5 dBFS with <group volume="-12dB"> => effective peakDb = -12.5 dBFS
  observePeak(bankA, { volume: -12 }, { measurement: { peakDb: -0.5 } }, true);
  const autoApplied = protectedBankDb(bankA, 8, { mode: 'auto', track: 't1' });
  assert.ok(autoApplied >= 8, `Expected effective peak (-12.5 dBFS) to allow +8 dB cleanly, got ${autoApplied}`);
  clearProtection(bankA);

  // Very quiet bank under boost:true allows +26 dB (no longer capped at +16 dB)
  const bankB = 'pk_ext_lot1_boost';
  clearProtection(bankB);
  observePeak(bankB, { volume: 0 }, { measurement: { peakDb: -19 } }, true);
  const boosted = protectedBankDb(bankB, 26, { mode: 'manual', boost: true, hasLimiter: true, track: 't2' });
  assert.ok(boosted >= 25.9, `Expected boost:true to allow +26 dB at -19 dBFS peak, got ${boosted}`);
  clearProtection(bankB);

  // 9 quiet regions (-28 dBFS RMS / -20 dBFS peak) + 1 isolated ff peak (-1 dBFS)
  const regs = Array.from({ length: 9 }, () => ({ rmsDb: -28, peakDb: -20 }));
  regs.push({ rmsDb: -22, peakDb: -1 });
  const makeup = computeAutoMakeupGainDb(regs, -15, false);
  assert.ok(makeup > 8, `Expected 90th-percentile peak ceiling to allow makeup > 8 dB, got ${makeup}`);

  // Single hot region still capped at 0 dB
  assert.equal(computeAutoMakeupGainDb([{ rmsDb: -28, peakDb: -1 }], -15, false), 0);
});

test('5.9.1 Lot 2: velocityFilterCutoff respects fMin and raises explicitHz floor', () => {
  assert.equal(velocityFilterCutoff(64 / 127, { explicitHz: 6000, filVelTrack: 0 }), 6000);
  const withDefaultFloor = velocityFilterCutoff(64 / 127, { explicitHz: 6000, filVelTrack: 1 });
  assert.ok(withDefaultFloor > 2600, `Expected default explicitHz floor >= 30% (~3100 Hz at MIDI 64), got ${withDefaultFloor}`);
  const withCustomFmin = velocityFilterCutoff(0, { explicitHz: 6000, fMin: 3000, filVelTrack: 1 });
  assert.ok(Math.abs(withCustomFmin - 3000) < 1e-6, `Expected custom fMin=3000 respected at v=0, got ${withCustomFmin}`);
});

test('5.9.1 Lot 3: recalibrated velocity curve & capped synthetic attack lengthening', () => {
  const db80Multi = velocityGainDb(80 / 127, { multiLayer: true });
  const db80Single = velocityGainDb(80 / 127, { multiLayer: false });
  assert.ok(db80Multi > -4.0 && db80Multi < -2.2, `Expected multi-layer MIDI 80 ~ -3.1 dB, got ${db80Multi}`);
  assert.ok(db80Single > -6.8 && db80Single < -4.8, `Expected single-layer MIDI 80 ~ -5.7 dB, got ${db80Single}`);
  assert.ok(velocityCurveGain(80 / 127, { multiLayer: true }) > velocityCurveGain(80 / 127, { multiLayer: false }));

  const aSoft = velocityAttackSeconds(0.005, 0.0);
  assert.ok(aSoft - 0.005 <= 0.0101, `Expected velocity attack increase <= 10 ms, got ${(aSoft - 0.005) * 1000} ms`);
  const aTrans = velocityAttackSeconds(0.005, 0.9, { semitoneDelta: 24 });
  assert.ok(aTrans - 0.005 <= 0.0051, `Expected transposition attack increase <= 5 ms, got ${(aTrans - 0.005) * 1000} ms`);
});

test('5.9.1 Lot 4: Decent chain effects (gain/lp4/hp2/bp/notch/chorus), AMP_VOLUME anti-double-attenuation, and constant-power conv', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<DecentSampler minVersion="1.7.0" name="Lot4 Test">
  <ui width="812" height="375">
    <tab name="main">
      <labeled-knob label="Vol" minValue="0" maxValue="1" value="0.5">
        <binding type="amp" level="group" groupIndex="0" parameter="AMP_VOLUME" translation="linear" translationOutputMin="0" translationOutputMax="1"/>
      </labeled-knob>
    </tab>
  </ui>
  <groups>
    <group name="Main" volume="-6dB">
      <sample path="Samples/C4.wav" rootNote="60" loNote="48" hiNote="72" loVel="0" hiVel="127"/>
    </group>
  </groups>
  <effects>
    <effect type="gain" level="3"/>
    <effect type="lowpass_4pl" frequency="4500" resonance="0.8"/>
    <effect type="highpass_2pl" frequency="90" resonance="0.7"/>
    <effect type="bandpass" frequency="1200" q="1.5"/>
    <effect type="notch" frequency="800" q="2.0"/>
    <effect type="chorus" mix="0.4" modDepth="0.3" modRate="0.8"/>
    <effect type="convolution" irFile="IR/Hall.wav" mix="0.5"/>
  </effects>
</DecentSampler>`;
  const st = staticDecent(xml);
  assert.equal(st.fx.length, 7);
  assert.deepEqual(st.fx.map(e => e.type), ['gain', 'lp', 'hp', 'bp', 'notch', 'chorus', 'conv']);
  assert.equal(st.fx[0].db, 3);
  assert.equal(st.fx[1].poles, 4);
  assert.equal(st.fx[2].poles, 2);

  // Saved <group volume="-6dB"> is reset to 1 when live AMP_VOLUME binds to the group (no double attenuation)
  const parsedLive = parseDecent(st.text);
  assert.ok(Math.abs(parsedLive.regions[0].volume - 0) < 1e-4, `Expected live AMP_VOLUME to reset group volume to 0 dB, got ${parsedLive.regions[0].volume}`);

  // Static AMP_VOLUME replaces saved group volume instead of multiplying it
  const xmlStatic = `<?xml version="1.0" encoding="UTF-8"?>
<DecentSampler minVersion="1.7.0" name="Lot4 Static">
  <ui><tab><control value="0.5"><binding type="amp" level="group" groupIndex="0" parameter="AMP_VOLUME" translation="linear" translationOutputMin="0.5" translationOutputMax="0.5"/></control></tab></ui>
  <groups><group name="G" volume="-6dB"><sample path="s.wav" rootNote="60"/></group></groups>
</DecentSampler>`;
  const parsedStatic = parseDecent(staticDecent(xmlStatic).text);
  assert.ok(Math.abs(parsedStatic.regions[0].volume - 20 * Math.log10(0.5)) < 1e-3, `Expected static AMP_VOLUME to replace (-6 dB), got ${parsedStatic.regions[0].volume}`);

  // Runtime renders gain, 4-pole LP (2 biquads in WebAudio), HP, BP, notch, chorus, and constant-power conv at mix=0.5
  const ctx = makeMockAudioCtx(48000);
  const irs = [];
  irs[6] = ctx.createBuffer(2, 128, 48000);
  const fx = createDecentFx(ctx, ctx.createGain(), st.fx, irs, [], {}, { reverb: 'bank' });
  assert.ok(ctx.created.biquads.length >= 5, `Expected multi-pole biquads created, got ${ctx.created.biquads.length}`);
  assert.ok(ctx.created.oscs.length === 1 && ctx.created.oscs[0].started, 'Expected chorus LFO started');
  // Find conv stage dry/wet gains (last stage: out, dry, wet)
  const convWet = ctx.created.gains.find(g => Math.abs(g.gain.value - Math.SQRT1_2) < 1e-3);
  const convDry = ctx.created.gains.filter(g => Math.abs(g.gain.value - Math.SQRT1_2) < 1e-3);
  assert.ok(convWet && convDry.length >= 2, `Expected cos/sin constant-power (~0.7071) dry & wet gains for conv mix=0.5`);
  fx.dispose();
  assert.ok(ctx.created.oscs[0].stopped, 'Expected chorus LFO stopped on dispose');
});

test('5.9.1 Lot 5: AutoMix quiet lift, peak-cap relief, anti-double-reverb, leadReduction cap, and faithful stageDepthFor', () => {
  const song = {
    bpm: 120,
    tracks: [
      { id: 'lead', name: 'Lead', inst: 'pk_lead', vol: 1, pan: 0, clips: [{ start: 0, notes: [{ t: 0, d: 4, m: 72, v: 0.8 }] }], fx: [] },
      { id: 'quiet', name: 'Quiet Pad', inst: 'pk_pad', vol: 1, pan: 0, hasAuthorReverb: true, clips: [{ start: 0, notes: [{ t: 0, d: 4, m: 60, v: 0.7 }] }], fx: [] },
      { id: 'spiky', name: 'Spiky Harp', inst: 'pk_harp', vol: 1, pan: 0, clips: [{ start: 0, notes: [{ t: 0, d: 4, m: 64, v: 0.7 }] }], fx: [] },
      { id: 'loudImp', name: 'Loud Strings', inst: 'pk_str', vol: 1, pan: 0, clips: [{ start: 0, notes: [{ t: 0, d: 4, m: 67, v: 0.9 }] }], fx: [] },
    ],
  };
  const roles = { lead: 'lead', quiet: 'harmony', spiky: 'rhythm', loudImp: 'harmony' };
  const meas = {
    W: 2,
    winBeats: 4,
    tracks: {
      lead: { lufs: -18, peak: -4, levels: [-18, -18], active: [true, true], win: [{ bands: [0, 0, 0, 1, 0, 0, 0, 0] }, { bands: [0, 0, 0, 1, 0, 0, 0, 0] }] },
      quiet: { lufs: -42, peak: -24, levels: [-42, -42], active: [true, true], win: [{ bands: [0, 0, 0, 0.2, 0, 0, 0, 0] }, { bands: [0, 0, 0, 0.2, 0, 0, 0, 0] }] },
      spiky: { lufs: -32, peak: -2.5, levels: [-32, -32], active: [true, true], win: [{ bands: [0, 0, 0.5, 0, 0, 0, 0, 0] }, { bands: [0, 0, 0.5, 0, 0, 0, 0, 0] }] },
      loudImp: { lufs: -10, peak: -2, levels: [-10, -10], active: [true, true], win: [{ bands: [0, 0, 0, 0.8, 0, 0, 0, 0] }, { bands: [0, 0, 0, 0.8, 0, 0, 0, 0] }] },
    },
  };
  const { per } = proposeMix(song, roles, meas, { follow: false, masking: true });
  assert.ok(per.quiet.makeup > 10, `Expected -42 LUFS imported track lifted > +10 dB (not +4 dB), got ${per.quiet.makeup}`);
  assert.ok(per.quiet.rev <= 0.05 && per.quiet.depth <= 0.25, `Expected author-reverb track capped at rev<=0.05 & depth<=0.25, got rev=${per.quiet.rev} depth=${per.quiet.depth}`);
  assert.ok(per.spiky.makeup > 8, `Expected -32 LUFS / -2.5 dBFS peak imported track lifted > +8 dB, got ${per.spiky.makeup}`);
  assert.equal(per.spiky.protect, true, 'Expected protect=true on boosted spiky imported track');
  assert.ok(per.loudImp.leadReduction <= 5, `Expected imported leadReduction <= 5 dB, got ${per.loudImp.leadReduction}`);
  if (per.loudImp.dynamicKey) {
    assert.ok(per.loudImp.eq.length <= 2 && per.loudImp.eq.every(e => e.g >= -2.5));
  }

  // hasAuthorReverb & faithful stageDepthFor
  assert.equal(hasAuthorReverb({ dfx: { chain: [{ type: 'conv' }] } }), true);
  assert.equal(hasAuthorReverb({ dfx: { chain: [{ type: 'gain', db: 2 }] } }), false);
  assert.equal(shouldUseDefaultRoomSend({ pack: 'p1' }, { dfx: { chain: [{ type: 'reverb' }] } }), false);
  configurePlaybackFidelity(true);
  assert.equal(stageDepthFor({ pack: 'p1', fam: 'cordes' }), 0);
});
