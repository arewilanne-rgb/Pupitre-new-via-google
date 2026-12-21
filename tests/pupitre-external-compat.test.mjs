import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { FREE_CATEGORIES, FREE_INSTRUMENTS, FREE_DISCOVERIES } from '../app/src/main/assets/www/js/free-instruments.js';
import { EXTERNAL_INSTRUMENTS, externalInstrument } from '../app/src/main/assets/www/js/external-catalog.js';
import { parseStaticExternalDecent, analyseExternalPreset } from '../app/src/main/assets/www/js/external-import.js';
import { staticDecent, parseDecent } from '../app/src/main/assets/www/js/decent.js';
import { inspectDecentPreset } from '../app/src/main/assets/www/js/decent-staged.js';
import { validateDecentMetadata } from '../app/src/main/assets/www/js/decent-metadata.js';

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
    insertBefore(child, ref) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      const i = ref ? this.children.indexOf(ref) : -1;
      if (i >= 0) { this.children.splice(i, 0, child); this.childNodes.splice(i, 0, child); }
      else { this.children.push(child); this.childNodes.push(child); }
      return child;
    }
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) { this.children.splice(i, 1); this.childNodes.splice(i, 1); child.parentNode = null; }
      return child;
    }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    replaceWith(node) {
      const p = this.parentNode;
      if (!p) return;
      const i = p.children.indexOf(this);
      if (node.parentNode) node.parentNode.removeChild(node);
      node.parentNode = p;
      p.children.splice(i, 1, node);
      p.childNodes.splice(i, 1, node);
      this.parentNode = null;
    }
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
        const tokens = parts.map(p => (p === '>' || p === '__DIRECT__') ? '>' : p);
        const matchAtom = (el, atom) => {
          const m = /^([A-Za-z0-9_:*.-]*)(?:\[([^\]=^]+)(\^)?(?:="([^"]*)")?\])?(?::not\(\[([^\]=]+)\]\))?$/.exec(atom);
          if (!m) return false;
          if (m[1] && m[1] !== '*' && el.nodeName !== m[1]) return false;
          if (m[2]) {
            if (m[3] === '^' && m[4] !== undefined) {
              const v = el.getAttribute(m[2]);
              if (v == null || !v.startsWith(m[4])) return false;
            } else if (m[4] !== undefined) {
              if (el.getAttribute(m[2]) !== m[4]) return false;
            } else if (!el.hasAttribute(m[2])) return false;
          }
          if (m[5] && el.hasAttribute(m[5])) return false;
          return true;
        };
        const collectDesc = (root, directOnly) => {
          const list = [];
          const walk = n => { for (const c of n.children) { list.push(c); if (!directOnly) walk(c); } };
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
      const ser = el => {
        if (!el) return '';
        const attrs = el.attributes.map(a => ` ${a.name}="${String(a.value).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`).join('');
        if (!el.children.length) return `<${el.nodeName}${attrs}/>`;
        return `<${el.nodeName}${attrs}>${el.children.map(ser).join('')}</${el.nodeName}>`;
      };
      return ser(node.documentElement || node);
    }
  };
}

test('External catalog includes curated free cinematic Decent Sampler / SFZ instruments with valid metadata', () => {
  const validCats = new Set(FREE_CATEGORIES.map(c => c.id));
  const ids = new Set();
  assert.ok(FREE_INSTRUMENTS.length >= 20, `Expected >=20 free curated instruments, got ${FREE_INSTRUMENTS.length}`);
  for (const p of FREE_INSTRUMENTS) {
    assert.ok(!ids.has(p.id), `Duplicate id: ${p.id}`);
    ids.add(p.id);
    assert.equal(p.price, 'free');
    assert.equal(p.route, 'preset');
    assert.ok(validCats.has(p.category), `Invalid category ${p.category} for ${p.id}`);
    assert.ok(/^https:\/\//.test(p.url), `Expected https URL for ${p.id}, got ${p.url}`);
    assert.ok(Array.isArray(p.formats) && p.formats.length > 0);
    assert.ok(p.formats.every(f => f === 'Decent Sampler' || f === 'SFZ'), `Unsupported format in ${p.id}: ${p.formats}`);
    assert.equal(externalInstrument(p.id).id, p.id);
  }
  // Key cinema & historical references are all present
  for (const requiredId of [
    'solo-cello-spurs', 'soft-string-spurs', 'cello-ensemble', 'nfo-orchestral-swells',
    'the-spellsinger', 'winter-voices', 'the-quiet-choir', 'felt-and-fog',
    'winter-piano', 'piano-in-162', 'distant-brass', 'hunters-percussion-world',
    'slinky-violin', 'violin-experiments', 'marxophone', 'box-violin-harmonics'
  ]) {
    assert.ok(EXTERNAL_INSTRUMENTS.some(x => x.id === requiredId), `Missing expected instrument ${requiredId}`);
  }
  assert.ok(FREE_DISCOVERIES.length > FREE_INSTRUMENTS.length);
});

test('External Decent Sampler import preserves author controls, CC1/CC11, convolution FX_WET_LEVEL, IR paths, UI, and fidelity', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<DecentSampler minVersion="1.7.0" name="Cinema Cello Test">
  <ui width="812" height="375" bgImage="Images/bg.png">
    <tab name="main">
      <labeled-knob x="40" y="60" width="80" height="80" label="Dynamics" parameterName="Dynamics" minValue="0" maxValue="1" defaultValue="0.8">
        <binding type="amp" level="group" position="0" parameter="AMP_VOLUME" translation="linear" translationOutputMin="0" translationOutputMax="1"/>
      </labeled-knob>
      <labeled-knob x="140" y="60" width="80" height="80" label="Tone" parameterName="Tone" minValue="0" maxValue="1" defaultValue="0.6">
        <binding type="effect" level="instrument" position="0" parameter="FX_FILTER_FREQUENCY" translation="linear" translationOutputMin="200" translationOutputMax="18000"/>
      </labeled-knob>
      <labeled-knob x="240" y="60" width="80" height="80" label="Church" parameterName="Reverb" minValue="0" maxValue="1" defaultValue="0.45">
        <binding type="effect" level="instrument" position="1" parameter="FX_WET_LEVEL" translation="linear" translationOutputMin="0" translationOutputMax="1"/>
      </labeled-knob>
      <labeled-knob x="340" y="60" width="80" height="80" label="Release" parameterName="Release" minValue="0.05" maxValue="4" value="0.6">
        <binding type="amp" level="instrument" parameter="ENV_RELEASE" translation="linear" translationOutputMin="0.05" translationOutputMax="4"/>
      </labeled-knob>
    </tab>
  </ui>
  <groups>
    <group name="Cello">
      <sample path="Samples/C3.wav" rootNote="48" loNote="36" hiNote="72" loVel="0" hiVel="127"/>
    </group>
  </groups>
  <effects>
    <effect type="lowpass_4pl" frequency="12000" resonance="0.7"/>
    <effect type="convolution" irFile="IR\\Church.wav" mix="0.3"/>
  </effects>
  <midi>
    <cc number="1"><binding type="control" level="ui" position="0" parameter="value"/></cc>
    <cc number="11"><binding type="control" level="ui" position="1" parameter="VALUE"/></cc>
  </midi>
</DecentSampler>`;

  // 1. Direct parseStaticExternalDecent preserves controls, fx, ui, fidelity
  const parsed = parseStaticExternalDecent(xml);
  assert.equal(parsed.format, 'decent');
  assert.equal(parsed.removed.length, 0);
  assert.equal(parsed.controls.length, 4, `Expected 4 preserved author controls, got ${parsed.controls?.length}`);
  const dyn = parsed.controls.find(c => /Dynamics/i.test(c.label));
  const tone = parsed.controls.find(c => c.fx?.k === 'hz');
  const church = parsed.controls.find(c => c.fx?.k === 'mix');
  const rel = parsed.controls.find(c => /Release/i.test(c.label));
  assert.ok(dyn && dyn.cc === 1, 'CC1 lowercase parameter="value" should bind to Dynamics');
  assert.ok(tone && tone.cc === 11, 'CC11 should bind to instrument-level lowpass FX control');
  assert.ok(church && Math.abs(church.d - 0.45) < 1e-4, 'FX_WET_LEVEL with defaultValue should bind to convolution mix');
  assert.ok(rel && rel.unit === 's');
  assert.equal(parsed.fx.length, 2);
  assert.equal(parsed.fx[1].type, 'conv');
  assert.equal(parsed.fx[1].ir, 'IR/Church.wav', 'Windows backslash in irFile should be normalized');
  assert.ok(Math.abs(parsed.fx[1].mix - 0.45) < 1e-4);
  assert.ok(parsed.ui && parsed.ui.controls.length === 4 && parsed.ui.bgImage === 'Images/bg.png');
  assert.ok(parsed.fidelity && parsed.fidelity.reproduced.length >= 2);

  // 2. analyseExternalPreset supports Windows-1252 encoded .dspreset and accounts for IR size
  const win1252Xml = xml.replace('Cinema Cello Test', 'Violoncelle Cin\xe9ma');
  const win1252Bytes = Uint8Array.from([...win1252Xml].map(ch => ch.charCodeAt(0)));
  const fakeFiles = new Map([
    ['Preset/Cinema.dspreset', win1252Bytes],
    ['Preset/Samples/C3.wav', new Uint8Array(1024)],
    ['Preset/IR/Church.wav', new Uint8Array(2048)],
  ]);
  const source = {
    label: 'test.dslibrary',
    entries: [...fakeFiles.entries()].map(([name, bytes]) => ({ name, size: bytes.byteLength })),
    read: async e => ({ arrayBuffer: async () => fakeFiles.get(e.name).buffer }),
  };
  const analysed = await analyseExternalPreset(source, source.entries[0]);
  assert.equal(analysed.name, 'Violoncelle Cinéma');
  assert.equal(analysed.controls.length, 4);
  assert.equal(analysed.samples, 2, 'Should count both sample WAV and convolution IR WAV');
  assert.equal(analysed.bytes, 3072);
  assert.equal(analysed.fxBase, 'Preset');
});

test('External SFZ analysis preserves author CC controls, release triggers, and fidelity summary', async () => {
  const sfz = `
<control>
label_cc1=Dynamics
set_cc1=64
label_cc11=Expression
set_cc11=100
<group>
ampeg_attack=0.04
ampeg_release=0.45
volume_oncc11=6
<region>
sample=samples/c4.wav
key=60
xfin_locc1=0
xfin_hicc1=127
<region>
sample=samples/c4_rel.wav
key=60
trigger=release
rt_decay=2.5
`;
  const fakeFiles = new Map([
    ['piano.sfz', new TextEncoder().encode(sfz)],
    ['samples/c4.wav', new Uint8Array(4096)],
    ['samples/c4_rel.wav', new Uint8Array(1024)],
  ]);
  const source = {
    label: 'piano.zip',
    entries: [...fakeFiles.entries()].map(([name, bytes]) => ({ name, size: bytes.byteLength })),
    read: async e => ({ arrayBuffer: async () => fakeFiles.get(e.name).buffer }),
  };
  const analysed = await analyseExternalPreset(source, source.entries[0]);
  assert.equal(analysed.format, 'sfz');
  assert.equal(analysed.regions.length, 2);
  assert.ok(analysed.regions.some(r => r.trigger === 'release'));
  assert.equal(analysed.controls.length, 2);
  assert.ok(analysed.controls.some(c => c.cc === 1 && c.label === 'Dynamics'));
  assert.ok(analysed.controls.some(c => c.cc === 11 && c.label === 'Expression'));
  assert.ok(analysed.fidelity.reproduced.some(s => /commande/i.test(s)));
});

test('Decent mic buses with gain, chorus, and reverb effects pass validateDecentMetadata', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<DecentSampler minVersion="1.8.0" name="Multi-Mic Cinema">
  <ui width="812" height="375">
    <tab name="main">
      <labeled-knob x="20" y="20" width="70" height="70" label="Close" minValue="0" maxValue="1" value="0.9">
        <binding type="amp" level="bus" busIndex="0" parameter="BUS_VOLUME" translation="linear" translationOutputMin="0" translationOutputMax="1"/>
      </labeled-knob>
    </tab>
  </ui>
  <buses>
    <bus busVolume="1" output1Target="MAIN_OUTPUT" output1Volume="1">
      <effects>
        <effect type="lowpass" frequency="14000" resonance="0.7"/>
        <effect type="gain" gain="1.2"/>
        <effect type="chorus" mix="0.25" rate="0.4" depth="0.2"/>
        <effect type="reverb" wetLevel="0.3" roomSize="0.75" damping="0.35"/>
      </effects>
    </bus>
  </buses>
  <groups>
    <group name="CloseMic" output1Target="BUS_1" output1Volume="1">
      <sample path="Samples/C4.wav" rootNote="60" loNote="48" hiNote="72"/>
    </group>
  </groups>
</DecentSampler>`;
  const st = staticDecent(xml);
  const parsed = parseDecent(st.text);
  assert.equal(st.buses.length, 1);
  assert.deepEqual(st.buses[0].effects.map(e => e.type), ['lowpass', 'gain', 'chorus', 'reverb']);
  const meta = {
    id: 'pk_ext_test',
    instruments: [{ id: 'pk_ext_test_i0', sample: 'pk_ext_test_i0', controls: st.controls }],
    manifest: {
      pk_ext_test_i0: {
        dfx: { version: 1, chain: [], buses: st.buses },
        regions: parsed.regions.map((r, i) => ({ ...r, id: 'r' + i, file: 'pk_ext_test_i0/r' + i + '.wav' }))
      }
    }
  };
  assert.doesNotThrow(() => validateDecentMetadata(meta));
});

test('Decent Sampler round-robin handles omitted seqLength, sparse/incomplete takes, mixed seqLength, 0-based seqPosition, and CC1 without parameter=VALUE', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<DecentSampler pluginVersion="1">
  <ui width="812" height="375">
    <tab name="main">
      <label x="10" y="10" width="60" height="20" text="Cutoff"/>
      <control x="10" y="40" label="Cutoff" width="80" height="80" type="float" minValue="60" maxValue="22000" value="22000">
        <binding type="effect" level="instrument" position="0" parameter="FX_FILTER_FREQUENCY"/>
      </control>
      <control x="100" y="40" label="Resonance" width="80" height="80" type="float" minValue="0" maxValue="1" value="0">
        <binding type="effect" level="instrument" position="0" parameter="FX_FILTER_RESONANCE"/>
      </control>
    </tab>
  </ui>
  <effects>
    <effect type="lowpass_4pl" frequency="22000"/>
  </effects>
  <midi>
    <cc number="1">
      <binding level="ui" type="control" position="1" translation="linear" translationOutputMin="60" translationOutputMax="22000"/>
    </cc>
  </midi>
  <groups seqMode="round_robin">
    <group name="Gap RR1" seqLength="3" seqPosition="1">
      <sample path="Samples/C4_RR1.wav" rootNote="60" loNote="60" hiNote="60"/>
    </group>
    <group name="Gap RR3" seqPosition="3"ampVelTrack="1">
      <sample path="Samples/C4_RR3.wav" rootNote="60" loNote="60" hiNote="60"/>
    </group>
    <group name="Lone RR2" seqPosition="2">
      <sample path="Samples/C5_RR2.wav" rootNote="72" loNote="72" hiNote="72"/>
    </group>
    <group name="Zero0" seqPosition="0">
      <sample path="Samples/C3_RR0.wav" rootNote="48" loNote="48" hiNote="48"/>
    </group>
    <group name="Zero1" seqPosition="1">
      <sample path="Samples/C3_RR1.wav" rootNote="48" loNote="48" hiNote="48"/>
    </group>
  </groups>
</DecentSampler>`;
  const st = staticDecent(xml);
  const parsed = parseDecent(st.text);

  // CC1 without explicit parameter="VALUE" must bind to Cutoff control
  const cutoff = st.controls.find(c => c.label === 'Cutoff');
  assert.ok(cutoff, 'Cutoff control should be present');
  assert.equal(cutoff.cc, 1, 'CC1 should bind to Cutoff even when parameter="VALUE" is omitted');

  // Zero resonance default must be clamped > 0 so pack validation succeeds
  assert.ok(st.fx[0].res >= 0.01, 'Filter resonance should be clamped >= 0.01');

  // Gap RR1/RR3 (with mixed seqLength=3 and omitted seqLength + missing attribute space) compacts cleanly to 1..2
  const c4 = parsed.regions.filter(r => r.root === 60);
  assert.equal(c4.length, 2);
  assert.deepEqual(c4.map(r => r.seq).sort(), [1, 2]);
  assert.ok(c4.every(r => r.rrLength === 2 && r.rrGroup === c4[0].rrGroup));

  // Lone RR2 degrades to single playable take without rrGroup/rrMode
  const c5 = parsed.regions.filter(r => r.root === 72);
  assert.equal(c5.length, 1);
  assert.equal(c5[0].seq, 1);
  assert.equal(c5[0].rrLength, 1);
  assert.equal(c5[0].rrGroup, undefined);

  // 0-based RR0/RR1 shifts cleanly to 1..2
  const c3 = parsed.regions.filter(r => r.root === 48);
  assert.equal(c3.length, 2);
  assert.deepEqual(c3.map(r => r.seq).sort(), [1, 2]);
  assert.ok(c3.every(r => r.rrLength === 2 && r.rrGroup === c3[0].rrGroup));

  // Transparent notice emitted for compacted round-robin sequences
  assert.ok(parsed.notices.some(n => /round-robin/i.test(n.name)));

  // Passes validateDecentMetadata cleanly
  const meta = {
    id: 'pk_ext_rr',
    instruments: [{ id: 'pk_ext_rr_i0', sample: 'pk_ext_rr_i0', controls: st.controls }],
    manifest: {
      pk_ext_rr_i0: {
        dfx: { version: 1, chain: st.fx },
        regions: parsed.regions.map((r, i) => ({ ...r, id: 'r' + i, file: 'pk_ext_rr_i0/r' + i + '.wav' }))
      }
    }
  };
  assert.doesNotThrow(() => validateDecentMetadata(meta));
});

test('NFO Alternative Chamber Strings presets (Longs, Low Drone, Lower Drone) inspect cleanly with CC1 Cutoff and 2x round-robin', async () => {
  const diagPath = 'public/assets/aistudio/Pupitre-import-diagnostic__2__4c20b0ea.json';
  if (!fs.existsSync(diagPath)) return;
  const diag = JSON.parse(fs.readFileSync(diagPath, 'utf8'));
  assert.equal(diag.texts.length, 3);
  for (const entry of diag.texts) {
    const list = await inspectDecentPreset(entry.text, entry.name);
    assert.equal(list.length, 1, `${entry.name} should yield 1 program`);
    const parsed = list[0].parsed;
    assert.equal(parsed.regions.length, 96, `${entry.name} should have all 96 regions`);
    assert.ok(parsed.regions.every(r => r.rrLength === 2 && (r.seq === 1 || r.seq === 2)), `${entry.name} should preserve 2-take RR`);
    const cutoff = parsed.controls?.find(c => c.label === 'Cutoff');
    assert.ok(cutoff && cutoff.cc === 1, `${entry.name} should bind CC1 to Cutoff`);
    if (/Longs\.dspreset$/i.test(entry.name)) {
      assert.equal(parsed.controls.length, 13, 'Longs should expose all 4 mics + ADSR + Filter + Reverb controls');
    }
    if (/Lower Drone\.dspreset$/i.test(entry.name)) {
      assert.equal(parsed.regions[0].tune, -3600, 'Lower Drone should preserve -36 semitone groupTuning');
    }
  }
});

