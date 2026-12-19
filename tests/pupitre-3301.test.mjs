import test from 'node:test';
import assert from 'node:assert/strict';

import { transportStartLead } from '../app/src/main/assets/www/js/output-buffer.js';
import {
  parseFilterSpec,
  createAuthoredFilter,
  onePoleLowpass,
  onePoleHighpass,
  BUTTERWORTH_LP_Q_DB,
} from '../app/src/main/assets/www/js/mapped-extra-filters.js';
import { expandSfz, parseSfz } from '../app/src/main/assets/www/js/sfz.js';
import { staticDecent, parseDecent } from '../app/src/main/assets/www/js/decent.js';
import { validateDecentMetadata } from '../app/src/main/assets/www/js/decent-metadata.js';
import { effectParams } from '../app/src/main/assets/www/js/dfx-runtime.js';

// Minimal XML DOMParser / XMLSerializer shim for Node.js
if (typeof globalThis.DOMParser === 'undefined') {
  class XmlElement {
    constructor(tagName, ownerDocument) {
      this.nodeName = tagName;
      this.tagName = tagName;
      this.nodeType = 1;
      this.ownerDocument = ownerDocument;
      this.parentNode = null;
      this.children = [];
      this.childNodes = [];
      this._attrs = new Map();
      this._text = '';
    }
    get parentElement() { return this.parentNode; }
    get firstChild() { return this.children[0] || null; }
    get attributes() { return [...this._attrs.entries()].map(([name, value]) => ({ name, value })); }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
    set textContent(v) { this._text = String(v); }
    getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; }
    hasAttribute(k) { return this._attrs.has(k); }
    setAttribute(k, v) { this._attrs.set(k, String(v)); }
    removeAttribute(k) { this._attrs.delete(k); }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      this.childNodes.push(child);
      return child;
    }
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) { this.children.splice(i, 1); this.childNodes.splice(i, 1); child.parentNode = null; }
      return child;
    }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    closest(tag) {
      let cur = this;
      while (cur) { if (cur.nodeName === tag) return cur; cur = cur.parentNode; }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const seen = new Set();
      for (const raw of selector.split(',')) {
        const parts = raw.trim().replace(/^:scope\s*>\s*/, '__DIRECT__ ').replace(/^:scope\s+/, '').split(/\s+/);
        const tokens = [];
        for (const p of parts) {
          if (p === '>' || p === '__DIRECT__') tokens.push('>');
          else tokens.push(p);
        }
        const matchAtom = (el, atom) => {
          const m = /^([A-Za-z0-9_:*.-]*)(?:\[([^\]=]+)(?:="([^"]*)")?\])?$/.exec(atom);
          if (!m) return false;
          if (m[1] && m[1] !== '*' && el.nodeName !== m[1]) return false;
          if (m[2]) {
            if (m[3] !== undefined) return el.getAttribute(m[2]) === m[3];
            return el.hasAttribute(m[2]);
          }
          return true;
        };
        const collectDesc = (root, directOnly) => {
          const list = [];
          const walk = (n) => {
            for (const c of n.children) { list.push(c); if (!directOnly) walk(c); }
          };
          walk(root);
          return list;
        };
        let frontier = [this];
        let direct = false;
        for (const tok of tokens) {
          if (tok === '>') { direct = true; continue; }
          const next = [];
          for (const node of frontier) {
            for (const cand of collectDesc(node, direct)) {
              if (matchAtom(cand, tok) && !next.includes(cand)) next.push(cand);
            }
          }
          frontier = next;
          direct = false;
        }
        for (const el of frontier) if (!seen.has(el)) { seen.add(el); out.push(el); }
      }
      return out;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  }
  class XmlDocument {
    constructor() { this.documentElement = null; this.children = []; }
    createElement(tag) { return new XmlElement(tag, this); }
    querySelectorAll(sel) {
      const out = [];
      if (this.documentElement) {
        if (sel === 'parsererror' && this.documentElement.nodeName === 'parsererror') out.push(this.documentElement);
        out.push(...this.documentElement.querySelectorAll(sel));
      }
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }
  globalThis.DOMParser = class {
    parseFromString(str) {
      const doc = new XmlDocument();
      const cleaned = String(str).replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '');
      const stack = [];
      const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=<>\/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
      let m;
      while ((m = re.exec(cleaned))) {
        const [, closing, tag, attrStr, selfClosing] = m;
        if (closing) { stack.pop(); continue; }
        const el = doc.createElement(tag);
        if (attrStr) {
          attrStr.replace(/([^\s=<>\/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, (_, k, v1, v2) => {
            const val = (v1 ?? v2 ?? '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
            el.setAttribute(k, val);
          });
        }
        if (stack.length) stack[stack.length - 1].appendChild(el);
        else { doc.documentElement = el; doc.children = [el]; }
        if (!selfClosing) stack.push(el);
      }
      return doc;
    }
  };
  globalThis.XMLSerializer = class {
    serializeToString(node) {
      const el = node.documentElement || node;
      const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const ser = (n) => {
        const attrs = [...n._attrs.entries()].map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
        if (!n.children.length && !n._text) return `<${n.nodeName}${attrs}/>`;
        return `<${n.nodeName}${attrs}>${esc(n._text)}${n.children.map(ser).join('')}</${n.nodeName}>`;
      };
      return ser(el);
    }
  };
}

function makeMockParam(v = 0) {
  return {
    value: v,
    setValueAtTime(val) { this.value = val; },
    linearRampToValueAtTime(val) { this.value = val; },
    exponentialRampToValueAtTime(val) { this.value = val; },
    setTargetAtTime(val) { this.value = val; },
    cancelScheduledValues() {},
  };
}

function makeMockCtx(isNative = false) {
  return {
    sampleRate: 48000,
    __native: isNative,
    supports(cap) { return isNative && (cap === 'poles' || cap === 'fft' || cap === 'fastclock'); },
    createBiquadFilter() {
      return {
        type: 'lowpass',
        stages: 1,
        frequency: makeMockParam(350),
        Q: makeMockParam(1),
        gain: makeMockParam(0),
        detune: makeMockParam(0),
        connect(dst) { this._to = dst; return dst; },
        disconnect() {},
      };
    },
    createIIRFilter(ff, fb) {
      return {
        _iir: { ff, fb },
        connect(dst) { this._to = dst; return dst; },
        disconnect() {},
      };
    },
  };
}

test('3.30.1 Play-start lead is 30 ms on NativeAudioContext vs 210+ ms on Android WebAudio', () => {
  assert.equal(transportStartLead(0.1, 0.02, true), 0.03);
  assert.equal(transportStartLead(0.17, 0.1, true), 0.03);
  assert.ok(transportStartLead(0.1, 0.02, false) >= 0.21);
  assert.equal(transportStartLead('interactive', 0.02, false), 0.1);
});

test('3.30.1 parseFilterSpec & createAuthoredFilter support 1p/2p/4p/6p LP/HP/BP/Notch/Peak/LS/HS', () => {
  assert.equal(parseFilterSpec('lpf_1p').baseType, 'lowpass');
  assert.equal(parseFilterSpec('lpf_1p').poles, 1);
  assert.equal(parseFilterSpec('lpf_1p').isOnePole, true);
  assert.equal(parseFilterSpec('lowpass_4pl').baseType, 'lowpass');
  assert.equal(parseFilterSpec('lowpass_4pl').poles, 4);
  assert.equal(parseFilterSpec('lowpass_4pl').stages, 2);
  assert.equal(parseFilterSpec('hpf_6p').baseType, 'highpass');
  assert.equal(parseFilterSpec('hpf_6p').poles, 6);
  assert.equal(parseFilterSpec('hpf_6p').stages, 3);
  assert.equal(parseFilterSpec('brf_2p').baseType, 'notch');
  assert.equal(parseFilterSpec('pkf_2p').baseType, 'peaking');
  assert.equal(parseFilterSpec('ls').baseType, 'lowshelf');
  assert.equal(parseFilterSpec('hs').baseType, 'highshelf');

  // Native single-node multi-pole filter
  const nCtx = makeMockCtx(true);
  const f4Native = createAuthoredFilter(nCtx, { type: 'lowpass_4pl', hz: 1200, qDb: 6 });
  assert.equal(f4Native.nodes.length, 1);
  assert.equal(f4Native.nodes[0].type, 'lowpass');
  assert.equal(f4Native.nodes[0].stages, 2);

  const f1Native = createAuthoredFilter(nCtx, { type: 'hpf_1p', hz: 300 });
  assert.equal(f1Native.nodes.length, 1);
  assert.equal(f1Native.nodes[0].type, 'highpass_1p');

  // WebAudio cascaded multi-pole Butterworth Q stages
  const wCtx = makeMockCtx(false);
  const f6Web = createAuthoredFilter(wCtx, { type: 'lpf_6p', hz: 2000, qDb: 0 });
  assert.equal(f6Web.nodes.length, 3);
  assert.equal(f6Web.input, f6Web.nodes[0]);
  assert.equal(f6Web.output, f6Web.nodes[2]);

  // 1-pole IIR coefficient helpers
  const lp1 = onePoleLowpass(48000, 1000);
  const hp1 = onePoleHighpass(48000, 1000);
  assert.equal(lp1.feedforward.length, 2);
  assert.equal(hp1.feedforward.length, 2);
  assert.ok(Math.abs(hp1.feedforward[0] + hp1.feedforward[1]) < 1e-6);
});

test('3.30.1 SFZ full dual-filter, EG, LFO, CC, veltrack, keytrack & comment stripping', async () => {
  const sfz = `
    // Leading comment with // inline
    #define $CUT 1400 // inline comment after define
    <global>
    fil_type=lpf_4p
    cutoff=$CUT
    resonance=6
    fil_veltrack=2400
    fil_keytrack=50
    fil_keycenter=60
    fileg_attack=0.05
    fileg_decay=0.4
    fileg_sustain=30
    fileg_release=0.25
    fileg_depth=1800
    fillfo_freq=3.5
    fillfo_depth=600
    fillfo_delay=0.1
    cutoff_oncc74=2400
    resonance_oncc71=12
    fil2_type=hpf_2p
    cutoff2=180
    resonance2=3
    amplfo_freq=5
    amplfo_depth=4
    <region> sample=violin_c4.wav key=60
  `;
  const expanded = await expandSfz(sfz, async () => '');
  assert.ok(!expanded.includes('inline comment'));
  assert.ok(expanded.includes('cutoff=1400'));

  const parsed = parseSfz(expanded);
  assert.equal(parsed.regions.length, 1);
  const r = parsed.regions[0];
  assert.ok(Array.isArray(r.sfzFilters) && r.sfzFilters.length === 2);
  const [f1, f2] = r.sfzFilters;
  assert.equal(f1.type, 'lpf_4p');
  assert.equal(parseFilterSpec(f1.type).poles, 4);
  assert.equal(f1.hz, 1400);
  assert.equal(f1.resDb, 6);
  assert.ok(Math.abs(r.filterQ - (6 + BUTTERWORTH_LP_Q_DB)) < 1e-3);
  assert.equal(f1.velTrackCents, 2400);
  assert.equal(f1.keyTrackCents, 50);
  assert.equal(f1.keyCenter, 60);
  assert.equal(f1.eg.attack, 0.05);
  assert.equal(f1.eg.decay, 0.4);
  assert.ok(Math.abs(f1.eg.sustain - 0.3) < 1e-6);
  assert.equal(f1.eg.depth, 1800);
  assert.equal(f1.lfo.freq, 3.5);
  assert.equal(f1.lfo.depthCents, 600);
  assert.ok(f1.cutoffCc.some(x => x.cc === 74 && x.cents === 2400));
  assert.ok(f1.resCc.some(x => x.cc === 71 && x.db === 12));
  assert.equal(f2.type, 'hpf_2p');
  assert.equal(parseFilterSpec(f2.type).baseType, 'highpass');
  assert.equal(f2.hz, 180);
  assert.ok(r.ampLfo && r.ampLfo.frequency === 5 && r.ampLfo.depthDb === 4);
});

test('3.30.1 Decent Sampler 4pl/1pl filters, sample effects, choke triggers, curves, midiVelocity & ampLfo', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <DecentSampler minVersion="1.0.0">
    <ui width="812" height="375">
      <tab name="main">
        <labeled-knob x="10" y="10" width="80" height="80" label="Cutoff" minValue="0" maxValue="1" value="0.5">
          <binding type="effect" level="instrument" position="0" parameter="FX_FILTER_FREQUENCY" translation="exponential" translationOutputMin="200" translationOutputMax="12000" />
          <binding type="effect" level="instrument" position="1" parameter="FX_FILTER_FREQUENCY" translation="linear" translationOutputMin="20" translationOutputMax="800" translationReversed="true" />
        </labeled-knob>
        <labeled-knob x="100" y="10" width="80" height="80" label="Pressure" minValue="0" maxValue="1" value="0.7">
          <binding type="amp" level="instrument" parameter="AMP_VEL_TRACK" translation="linear" translationOutputMin="0" translationOutputMax="1" />
        </labeled-knob>
      </tab>
    </ui>
    <groups globalTuning="0.5" globalPan="-10">
      <group name="OpenHat" tags="ohh" silencedByTags="chh" groupTuning="0.25" groupPan="20">
        <effects>
          <effect type="lowpass_4pl" frequency="4200" resonance="1.4" />
          <effect type="highpass_4pl" frequency="28" resonance="0.707" />
          <effect type="highshelf" frequency="6000" gain="3.5" />
        </effects>
        <sample path="hat_open.wav" rootNote="46" loNote="46" hiNote="46" tuning="0.25" pan="10">
          <effects>
            <effect type="peak" frequency="3000" q="2.0" gain="-4" />
          </effects>
        </sample>
      </group>
      <group name="ClosedHat" tags="chh">
        <sample path="hat_closed.wav" rootNote="42" loNote="42" hiNote="42" />
      </group>
    </groups>
    <effects>
      <effect type="lowpass_4pl" frequency="8000" resonance="1.2" />
      <effect type="highpass_2pl" frequency="100" resonance="0.707" />
      <effect type="lowshelf" frequency="180" gain="2.5" />
    </effects>
    <modulators>
      <midiVelocity modAmount="0.8">
        <binding type="effect" level="group" groupIndex="0" effectIndex="0" parameter="FX_FILTER_FREQUENCY" translationOutputMin="0" translationOutputMax="5000" />
      </midiVelocity>
      <lfo shape="sine" frequency="4.5" delayTime="0.2" modAmount="0.6">
        <binding type="amp" level="group" groupIndex="0" parameter="AMP_VOLUME" translationOutputMin="0.4" translationOutputMax="1.0" />
      </lfo>
    </modulators>
  </DecentSampler>`;

  const st = staticDecent(xml);
  assert.ok(st.fx && st.fx.length === 3);
  assert.equal(st.fx[0].type, 'lp');
  assert.equal(st.fx[0].poles, 4);
  assert.equal(st.fx[1].type, 'hp');
  assert.equal(st.fx[1].poles, 2);
  assert.equal(st.fx[2].type, 'ls');

  // Multi-target knob binding + exponential curve + reversed linear
  const cutoffCtl = st.controls.find(c => c.label === 'Cutoff');
  assert.ok(Array.isArray(cutoffCtl.fx) && cutoffCtl.fx.length === 2);
  assert.ok(st.fx[0].hz > 1400 && st.fx[0].hz < 1700, `Exponential midpoint of 200..12000 should be ~1549 Hz, got ${st.fx[0].hz}`);
  assert.ok(Math.abs(st.fx[1].hz - 410) < 1, `Reversed linear midpoint of 20..800 should be 410 Hz, got ${st.fx[1].hz}`);

  // dfx-runtime effectParams supports multi-target c.fx arrays
  const resolved = effectParams(st.fx, [cutoffCtl], { [cutoffCtl.id]: 1.0 });
  assert.ok(Math.abs(resolved[0].hz - 12000) < 2);
  assert.ok(Math.abs(resolved[1].hz - 20) < 2);

  const parsed = parseDecent(st.text);
  assert.equal(parsed.regions.length, 2);
  const [openHat, closedHat] = parsed.regions;

  // Multi-pole main filter type preserved
  assert.equal(openHat.filterType, 'lowpass_4pl');
  // Group + sample effects merged, highpass_4pl at 28 Hz retained (not dropped at 35 Hz!), highshelf + peak preserved
  assert.equal(openHat.groupFx.length, 3);
  assert.equal(openHat.groupFx[0].type, 'highpass_4pl');
  assert.equal(openHat.groupFx[1].type, 'highshelf');
  assert.equal(openHat.groupFx[2].type, 'peak');

  // Hierarchical tuning (0.5 + 0.25 + 0.25 = 1.0 semitone = 100 cents) & pan ((-10 + 20 + 10)/100 = 0.2)
  assert.ok(Math.abs(openHat.tune - 100) < 1e-6);
  assert.ok(Math.abs(openHat.pan - 0.2) < 1e-6);

  // Choke target fix: ClosedHat has NO silencedByTags, yet gets decentChoke because OpenHat references tag 'chh'
  assert.ok(openHat.decentChoke && openHat.decentChoke.by.includes('chh'));
  assert.ok(closedHat.decentChoke && closedHat.decentChoke.tags.includes('chh'));

  // midiVelocity -> filterVelocity & ampLfo -> tremolo & live AMP_VEL_TRACK -> velocityMode='linear'
  assert.ok(openHat.filterVelocity && openHat.filterVelocity.amount === 0.8 && openHat.filterVelocity.hi === 5000);
  assert.ok(openHat.ampLfo && openHat.ampLfo.frequency === 4.5);
  assert.equal(openHat.velocityMode, 'linear');

  // Pack validator accepts full 3.30.1 metadata without error
  validateDecentMetadata({
    id: 'pk_test',
    manifest: { s1: { dfx: { chain: st.fx }, regions: parsed.regions } },
    instruments: [{ sample: 's1', controls: st.controls }],
  });
});

test('3.30.3 Piano Railsback stretch tuning, register release scaling & chord micro-strum spread', async () => {
  const {
    railsbackStretchCents,
    registerReleaseFactor,
    chordSpreadSeconds,
  } = await import('../app/src/main/assets/www/js/performance.js');

  // Railsback stretch: flat in sub-bass, 0 at C4 (MIDI 60), sharp in top octaves
  assert.ok(railsbackStretchCents(21) < -1.5, `A0 should be stretched flat, got ${railsbackStretchCents(21)}`);
  assert.equal(railsbackStretchCents(60), 0, 'C4 (MIDI 60) must be exact 0 cents');
  assert.ok(railsbackStretchCents(108) > 4.0, `C8 should be stretched sharp, got ${railsbackStretchCents(108)}`);

  // Register-dependent release scaling: longer in low register, shorter in high register
  assert.ok(registerReleaseFactor(36) > 1.1, `Low C2 release factor should be > 1.1, got ${registerReleaseFactor(36)}`);
  assert.ok(Math.abs(registerReleaseFactor(60) - 1.0) < 0.05);
  assert.ok(registerReleaseFactor(84) < 0.85, `High C6 release factor should be < 0.85, got ${registerReleaseFactor(84)}`);

  // Chord micro-strum spread: 0 for root/first note, progressive spread up to 12 ms for chord notes
  assert.equal(chordSpreadSeconds(0, 0.4), 0);
  assert.equal(chordSpreadSeconds(2, 0), 0);
  const s3 = chordSpreadSeconds(3, 0.5);
  assert.ok(s3 > 0.004 && s3 <= 0.012, `Chord index 3 spread should be 4..12 ms, got ${s3}`);
});

test('3.30.3 Coupled vibrato amplitude shimmer reuses single LFO oscillator', async () => {
  const { mappedVibrato } = await import('../app/src/main/assets/www/js/mapped-vibrato.js');
  let oscCount = 0;
  let gainCount = 0;
  const connected = [];
  const mockCtx = {
    createOscillator() {
      oscCount++;
      return {
        type: 'sine',
        frequency: makeMockParam(5),
        connect(dst) { connected.push(dst); return dst; },
        start() {},
        stop() {},
      };
    },
    createGain() {
      gainCount++;
      return {
        gain: makeMockParam(0),
        connect(dst) { connected.push(dst); return dst; },
      };
    },
  };
  const pitchTarget = makeMockParam(0);
  const src = { detune: pitchTarget };
  const ampTarget = { gain: makeMockParam(1) };
  const cleanup = [];
  mappedVibrato(
    mockCtx,
    [src],
    { frequency: 5.2, delay: 0.1, amount: 1.0, cents: 18, shape: 'sine' },
    null,
    0.0,
    2.0,
    cleanup,
    null,
    ampTarget.gain
  );
  assert.equal(oscCount, 1, 'Coupled vibrato must reuse the exact same single LFO oscillator');
  assert.equal(gainCount, 2, 'Coupled vibrato adds only a tiny amp-shimmer gain node');
  assert.ok(connected.includes(pitchTarget), 'Must modulate pitch target');
  assert.ok(connected.includes(ampTarget.gain), 'Must modulate amp target gain');
});

test('3.30.4 mappedLoop returns finite bounds when loopStart/loopEnd are omitted & DFX HP defaults to 20 Hz', async () => {
  const { mappedLoop } = await import('../app/src/main/assets/www/js/mapped-loop.js');
  const buf = {
    numberOfChannels: 1,
    length: 4800,
    sampleRate: 48000,
    getChannelData: () => new Float32Array(4800),
  };
  const res = mappedLoop(makeMockCtx(true), buf, { loopMode: 'loop_continuous' });
  assert.equal(res.start, 0);
  assert.equal(res.end, 4800);
  assert.ok(Number.isFinite(res.start) && Number.isFinite(res.end));

  const { createDecentFx } = await import('../app/src/main/assets/www/js/dfx-runtime.js');
  const createdBiquads = [];
  const baseCtx = makeMockCtx(true);
  const fxCtx = {
    ...baseCtx,
    currentTime: 0,
    createGain() { return { gain: makeMockParam(1), connect(d) { return d; }, disconnect() {} }; },
    createBiquadFilter() { const f = baseCtx.createBiquadFilter(); createdBiquads.push(f); return f; },
  };
  createDecentFx(fxCtx, fxCtx.createGain(), [{ type: 'hp' }], [], [], {}, { reverb: 'bank', buses: [] });
  assert.ok(createdBiquads.length >= 1);
  assert.equal(createdBiquads[0].type, 'highpass');
  assert.equal(createdBiquads[0].frequency.value, 20, 'Highpass with omitted hz must default to 20 Hz, never 16 kHz');
});

test('3.30.4 Faithful unquantized keyboard recording preserves exact played timing & short durations', async () => {
  if (typeof globalThis.document === 'undefined') {
    globalThis.document = { addEventListener() {}, dispatchEvent() {} };
  }
  const { mergeRecorded } = await import('../app/src/main/assets/www/js/daw/engine.js');
  const track = { id: 't1', clips: [] };
  const rawNotes = [
    { t: 0.137, d: 0.082, m: 60, v: 0.72 },
    { t: 0.713, d: 0.341, m: 64, v: 0.85 },
    { t: 1.289, d: 0.045, m: 67, v: 0.61 },
  ];
  const clip = mergeRecorded(track, rawNotes, 0);
  assert.equal(clip.notes.length, 3);
  assert.ok(Math.abs(clip.notes[0].t - 0.137) < 0.012, `Expected ~0.137 (1/48 precision), got ${clip.notes[0].t}`);
  assert.ok(Math.abs(clip.notes[0].d - 0.082) < 0.012, `Expected ~0.082 (1/48 precision), got ${clip.notes[0].d}`);
  assert.ok(Math.abs(clip.notes[1].t - 0.713) < 0.012);
  assert.ok(Math.abs(clip.notes[2].d - 0.045) < 0.012);

  // Explicit grid > 0 still quantizes when requested
  const trackQ = { id: 't2', clips: [] };
  const clipQ = mergeRecorded(trackQ, [{ t: 0.137, d: 0.082, m: 60, v: 0.72 }], 0.5);
  assert.equal(clipQ.notes[0].t, 0);
  assert.equal(clipQ.notes[0].d, 0.5);
});

test('3.31.0 Non-destructive Quantize % (0-100%) + Swing preserves rawT and restores original timing at 0%', async () => {
  const { quantizeNotesNonDestructive, mergeRecorded } = await import('../app/src/main/assets/www/js/daw/engine.js');
  const notes = [
    { t: 0.12, d: 0.25, m: 60, v: 0.8 },
    { t: 0.58, d: 0.25, m: 64, v: 0.8 },
  ];
  // 50% quantize toward 0.25 grid: 0.12 -> halfway to 0.0 = 0.06; 0.58 -> halfway to 0.5 = 0.54
  quantizeNotesNonDestructive(notes, { grid: 0.25, strength: 0.5, swing: 0 });
  assert.equal(notes[0].rawT, 0.12);
  assert.ok(Math.abs(notes[0].t - 0.06) < 0.025, `Expected ~0.06, got ${notes[0].t}`);
  // 100% quantize locks to grid
  quantizeNotesNonDestructive(notes, { grid: 0.25, strength: 1.0, swing: 0 });
  assert.equal(notes[0].t, 0);
  assert.equal(notes[1].t, 0.5);
  // 0% restores exact original human timing from rawT
  quantizeNotesNonDestructive(notes, { grid: 0.25, strength: 0, swing: 0 });
  assert.ok(Math.abs(notes[0].t - 0.12) < 0.02, `Expected restored ~0.12, got ${notes[0].t}`);
  assert.ok(Math.abs(notes[1].t - 0.58) < 0.02, `Expected restored ~0.58, got ${notes[1].t}`);

  // Punch-In/Out replaces only notes inside [start, end)
  const tr = { id: 'tp', clips: [{ id: 'c1', start: 0, len: 8, notes: [{ t: 1, d: 1, m: 60, v: 0.8 }, { t: 4.5, d: 0.5, m: 62, v: 0.8 }, { t: 7, d: 0.5, m: 64, v: 0.8 }] }] };
  mergeRecorded(tr, [{ t: 3, d: 0.5, m: 55, v: 0.7 }, { t: 5, d: 0.5, m: 67, v: 0.9 }], 0, 'c1', { punch: { start: 4, end: 6, replace: true } });
  const mids = tr.clips[0].notes.map(n => n.m);
  assert.ok(mids.includes(60) && mids.includes(64), 'Notes outside punch range preserved');
  assert.ok(!mids.includes(62), 'Old note inside punch range replaced');
  assert.ok(mids.includes(67) && !mids.includes(55), 'Only new notes inside punch range kept');
});

test('3.31.0 Controller recording captures sustain (CC64) and pitch-bend lanes cleanly', async () => {
  const { mergeControllerTake } = await import('../app/src/main/assets/www/js/daw/controller-recording.js');
  const track = { id: 'tcc', auto: {} };
  mergeControllerTake(track, [
    { trackId: 'tcc', param: 'sustain', b: 1.0, v: 1 },
    { trackId: 'tcc', param: 'sustain', b: 2.5, v: 0 },
    { trackId: 'tcc', param: 'pitch', b: 1.25, v: 0.75 },
    { trackId: 'tcc', param: 'pitch', b: 2.0, v: 0.5 },
  ]);
  assert.ok(Array.isArray(track.auto.sustain) && track.auto.sustain.length >= 2);
  assert.ok(Array.isArray(track.auto.pitch) && track.auto.pitch.length >= 2);
  assert.equal(track.auto.sustain.at(-1).v, 0);
  assert.equal(track.auto.pitch.at(-1).v, 0.5);
});

test('3.31.0 ITU-R BS.1770 LUFS measurement & export normalization (-14 LUFS / -1 dBTP ceiling)', async () => {
  const { measureLufs, normalizeBufferLufs } = await import('../app/src/main/assets/www/js/wav.js');
  const sr = 48000, n = sr * 1;
  const L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const s = 0.08 * Math.sin(2 * Math.PI * 1000 * i / sr); // quiet ~-25 LUFS stereo sine
    L[i] = s; R[i] = s;
  }
  const buf = { sampleRate: sr, numberOfChannels: 2, length: n, getChannelData: c => (c === 0 ? L : R) };
  const before = measureLufs(buf);
  assert.ok(before.lufs < -20 && before.lufs > -30, `Expected quiet sine ~-25 LUFS, got ${before.lufs}`);
  const norm = normalizeBufferLufs(buf, { targetLufs: -14, ceilingDb: -1.0 });
  assert.ok(Math.abs(norm.outputLufs - (-14)) < 0.8, `Expected normalized ~-14 LUFS, got ${norm.outputLufs}`);
  assert.ok(norm.peakDb <= -0.95, `Expected peak <= -1 dBTP ceiling, got ${norm.peakDb}`);
});




test('3.32 · Un second filtre de couche et les deux LFO conservent leurs propres commandes MIDI',()=>{
 const xml=`<DecentSampler><ui><tab>
 <labeled-knob label="Ouverture" minValue="0" maxValue="1" value=".4">
 <binding level="group" groupIndex="0" type="effect" parameter="FX_FILTER_FREQUENCY" effectIndex="1" translation="linear" translationOutputMin="200" translationOutputMax="7200"/>
 </labeled-knob>
 </tab></ui>
 <groups><group><effects><effect type="lowpass_2pl" frequency="8000"/><effect type="lowpass_4pl" frequency="1600"/></effects>
 <sample path="x.wav" rootNote="60"/></group></groups>
 <modulators><lfo frequency="3"><binding level="group" groupIndex="0" type="effect" parameter="FX_FILTER_FREQUENCY" translationOutputMin="0" translationOutputMax="2000"/></lfo>
 <lfo frequency="4"><binding type="amp" level="instrument" parameter="AMP_VOLUME" translationOutputMin="0" translationOutputMax="1"/></lfo></modulators>
 <midi><cc number="2"><binding type="modulator" position="0" parameter="FREQUENCY" translation="linear" translationOutputMin="1" translationOutputMax="9"/></cc>
 <cc number="11"><binding type="modulator" position="1" parameter="MOD_AMOUNT" translation="linear" translationOutputMin="0" translationOutputMax="1"/></cc></midi>
 </DecentSampler>`;
 const st=staticDecent(xml),r=parseDecent(st.text).regions[0];
 assert.equal(r.filterHz,8000);assert.equal(r.extraFilters[0].hz,1600);
 assert.deepEqual(r.ctl.map(q=>q.p).sort(),['ALFO_AMOUNT','EXTRA_HZ_0','FLFO_FREQ']);
 assert.deepEqual(st.controls.filter(c=>c.cc!=null).map(c=>c.cc),[2,11]);
});
