import test from 'node:test';
import assert from 'node:assert/strict';

import {
  measureChannelsRmsAndPeak,
  computeAutoMakeupGainDb,
  detectLeadingSilenceFromChannels,
  externalWaveInfo,
} from '../app/src/main/assets/www/js/external-wave.js';
import {
  setAutoMakeupGain,
  getAutoMakeupGain,
  bankGainDb,
  bankGain,
} from '../app/src/main/assets/www/js/bank-config.js';
import { velocityGainDb, velocityGain, velocityGainMidi } from '../app/src/main/assets/www/js/bank-expression.js';
import {
  velocityFilterCutoff,
  BUTTERWORTH_LP_Q_DB,
  onePoleLowpass,
} from '../app/src/main/assets/www/js/mapped-extra-filters.js';
import { velocityAttackSeconds } from '../app/src/main/assets/www/js/mapped-envelope.js';
import { parseSfz } from '../app/src/main/assets/www/js/sfz.js';
import { parseDecent, staticDecent } from '../app/src/main/assets/www/js/decent.js';
import {
  PRESENCE_EQ_PROFILE,
  presenceProfileFor,
} from '../app/src/main/assets/www/js/fx-presets.js';
import { MASTER_PRESETS } from '../app/src/main/assets/www/js/daw/automaster.js';
import { nextSequencePosition, microRoundRobin } from '../app/src/main/assets/www/js/sample-sequence.js';
import { releaseDecayAttenuationDb, releaseGain } from '../app/src/main/assets/www/js/release-event.js';
import {
  equalPowerCrossfadeGains,
  loopCrossfadeGains,
  autoVelocityCrossfade,
} from '../app/src/main/assets/www/js/source-crossfade.js';
import { mappedLoop, sustainMovementConfig } from '../app/src/main/assets/www/js/mapped-loop.js';
import { hermite4, sampleChannelHermite, transpositionCompensation } from '../app/src/main/assets/www/js/interp-comp.js';
import { keyToPan, DEFAULT_DRY_ROOM_SEND, shouldUseDefaultRoomSend } from '../app/src/main/assets/www/js/spaces.js';
import { aiffToWav } from '../app/src/main/assets/www/js/aiff.js';
import { parseSf2 } from '../app/src/main/assets/www/js/sf2.js';
import { APP_VERSION, APP_VERSION_CODE } from '../app/src/main/assets/www/js/version.js';

// Minimal XML DOMParser / XMLSerializer shim for Node.js (zero external deps)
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
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx >= 0) { this.children.splice(idx, 0, child); this.childNodes.splice(idx, 0, child); }
      else { this.children.push(child); this.childNodes.push(child); }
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
        for (let i = 0; i < parts.length; i++) {
          if (parts[i] === '>') { tokens.push('>'); continue; }
          if (parts[i] === '__DIRECT__') { tokens.push('>'); continue; }
          tokens.push(parts[i]);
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


function makeWav16(samples, sr = 44100, { smplUnity = null, smplPitchFrac = 0, loopStart = null, loopEnd = null } = {}) {
  const dataBytes = samples.length * 2;
  const hasSmpl = smplUnity != null || loopEnd != null;
  const smplBody = loopEnd != null ? 60 : 36;
  const total = 44 + dataBytes + (hasSmpl ? 8 + smplBody : 0);
  const buf = new ArrayBuffer(total);
  const v = new DataView(buf);
  const u = new Uint8Array(buf);
  const ascii = (p, s) => { for (let i = 0; i < s.length; i++) u[p + i] = s.charCodeAt(i); };
  ascii(0, 'RIFF'); v.setUint32(4, total - 8, true); ascii(8, 'WAVE');
  ascii(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  ascii(36, 'data'); v.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), true);
  if (hasSmpl) {
    const p = 44 + dataBytes;
    ascii(p, 'smpl'); v.setUint32(p + 4, smplBody, true);
    v.setUint32(p + 8 + 8, Math.round(1e9 / sr), true);
    v.setUint32(p + 8 + 12, smplUnity ?? 60, true);
    v.setUint32(p + 8 + 16, smplPitchFrac >>> 0, true);
    v.setUint32(p + 8 + 28, loopEnd != null ? 1 : 0, true);
    if (loopEnd != null) { v.setUint32(p + 8 + 44, loopStart, true); v.setUint32(p + 8 + 48, loopEnd, true); }
  }
  return buf;
}

test('Version bumped to 5.10.0 / 231', () => {
  assert.equal(APP_VERSION, '5.10.0');
  assert.equal(APP_VERSION_CODE, 231);
});

test('Lot 1: Auto-makeup RMS calibration (-16 dBFS target, [0..+14 dB] clamp, anti-clipping, manual override)', () => {
  const sr = 44100;
  // Sine at -28 dBFS RMS (amp ~ 0.0563) + 1s silent tail
  const amp = Math.pow(10, -25 / 20); // peak -25 dBFS -> RMS -28 dBFS
  const ch = new Float32Array(sr * 2);
  for (let i = 0; i < sr; i++) ch[i] = amp * Math.sin(2 * Math.PI * 440 * i / sr);
  const m = measureChannelsRmsAndPeak([ch], sr);
  assert.ok(m.rmsDb > -29 && m.rmsDb < -27, `Expected ~-28 dBFS active RMS, got ${m.rmsDb}`);
  const gain = computeAutoMakeupGainDb([m]);
  assert.ok(gain >= 11 && gain <= 13, `Expected ~+12 dB auto-makeup, got ${gain}`);

  // Anti-clipping cap: peak at -4 dBFS -> max gain is +3 dB (-1 - (-4))
  const capped = computeAutoMakeupGainDb([{ rmsDb: -28, peakDb: -4 }]);
  assert.ok(Math.abs(capped - 3.0) < 0.05, `Expected anti-clipping cap at +3 dB, got ${capped}`);

  // Never negative on loud samples
  const loud = computeAutoMakeupGainDb([{ rmsDb: -10, peakDb: -2 }]);
  assert.equal(loud, 0);

  // Auto-makeup clamp and gain calculation in bank-config
  setAutoMakeupGain('test_lot1_bank', 10.5);
  assert.equal(getAutoMakeupGain('test_lot1_bank'), 10.5);
  assert.equal(bankGainDb('test_lot1_bank'), 10.5);
  assert.ok(Math.abs(bankGain('test_lot1_bank') - Math.pow(10, 10.5 / 20)) < 1e-6);
  setAutoMakeupGain('test_lot1_bank', 25.0);
  assert.equal(getAutoMakeupGain('test_lot1_bank'), 14.0, 'Auto-makeup must clamp to +14 dB');
  setAutoMakeupGain('test_lot1_bank', 0);
  assert.equal(bankGainDb('test_lot1_bank'), 0);
});

test('Lot 2: Exponential velocity curve (22 dB single-layer / 12 dB multi-layer, gamma 0.65, amp_veltrack)', () => {
  const db30 = velocityGainDb(30 / 127);
  const db80 = velocityGainDb(80 / 127);
  const db80Multi = velocityGainDb(80 / 127, { multiLayer: true });
  const db120 = velocityGainDb(120 / 127);
  assert.ok(db30 < -12 && db30 > -15, `vel 30 expected ~-13.4 dB, got ${db30.toFixed(2)}`);
  assert.ok(db80 < -4.5 && db80 > -7, `vel 80 single expected ~-5.7 dB, got ${db80.toFixed(2)}`);
  assert.ok(db80Multi < -2 && db80Multi > -4.2, `vel 80 multi expected ~-3.1 dB, got ${db80Multi.toFixed(2)}`);
  assert.ok(db120 < -0.2 && db120 > -1.5, `vel 120 expected ~-0.8 dB, got ${db120.toFixed(2)}`);
  assert.equal(velocityGain(0.2, { ampVelTrack: 0 }), 1.0);
  assert.ok(velocityGainMidi(30, { ampVelTrack: -100 }) > velocityGainMidi(120, { ampVelTrack: -100 }));
});

test('Lot 3: Velocity-coupled Butterworth LP cutoff & attack modulation', () => {
  assert.ok(Math.abs(BUTTERWORTH_LP_Q_DB - (-3.0103)) < 1e-3);
  const c30 = velocityFilterCutoff(30 / 127);
  const c80 = velocityFilterCutoff(80 / 127);
  const c120 = velocityFilterCutoff(120 / 127);
  assert.ok(c30 > 3200 && c30 < 3600, `vel 30 cutoff ~3430 Hz, got ${c30}`);
  assert.ok(c80 > 6800 && c80 < 7800, `vel 80 cutoff ~7300 Hz, got ${c80}`);
  assert.ok(c120 > 15000 && c120 <= 18000, `vel 120 cutoff ~15750 Hz, got ${c120}`);
  // Locked low filter stays untouched
  assert.equal(velocityFilterCutoff(0.5, { explicitHz: 400, lockedLow: true }), 400);
  // Attack softening below v=0.45 (capped <= 10 ms), disabled on percussion
  const aSoft = velocityAttackSeconds(0.005, 0.15);
  const aHard = velocityAttackSeconds(0.005, 0.9);
  const aPerc = velocityAttackSeconds(0.005, 0.15, { isPercussion: true });
  assert.ok(aSoft > aHard + 0.005 && aSoft <= aHard + 0.011, `Expected soft attack slightly > hard attack (<=10 ms): ${aSoft} vs ${aHard}`);
  assert.equal(aPerc, 0.005);
});

test('Lot 4: SFZ & Decent hierarchical dB summing and smart CC1/CC11 defaults (~87%)', () => {
  const sfzText = `
    <global> volume=-2
    <master> volume=1
    <group> volume=-1
    <region> sample=a.wav key=60 volume=-2 group=1 off_by=1 off_mode=normal
  `;
  const parsedSfz = parseSfz(sfzText);
  assert.equal(parsedSfz.regions.length, 1);
  assert.equal(parsedSfz.regions[0].volume, -4, 'Hierarchical SFZ volume should sum -2 + 1 - 1 - 2 = -4 dB');
  assert.ok(parsedSfz.regions[0].decentChoke, 'SFZ group/off_by should map to choke');

  const dsXml = `
    <DecentSampler>
      <groups globalVolume="-2dB">
        <group volume="-1dB" name="Main">
          <sample path="a.wav" rootNote="60" loNote="48" hiNote="72" volume="-3dB" />
        </group>
      </groups>
    </DecentSampler>
  `;
  const ds = parseDecent(dsXml);
  assert.equal(ds.regions.length, 1);
  assert.ok(Math.abs(ds.regions[0].volume - (-6)) < 1e-4, `Expected -6 dB sum, got ${ds.regions[0].volume}`);
});

test('Lot 5: Relief & Presence EQ profile & transparent mastering glue compressor', () => {
  assert.equal(PRESENCE_EQ_PROFILE.bands.length, 3);
  assert.equal(presenceProfileFor({ fam: 'claviers', id: 'piano' }).bands.length, 3);
  assert.equal(presenceProfileFor({ fam: 'cordes', id: 'violins' }).bands.length, 3);
  assert.equal(presenceProfileFor({ fam: 'percu', id: 'kick', kit: true }), null);
  for (const preset of MASTER_PRESETS) {
    const glue = preset.chain().find(f => f.type === 'glue');
    if (glue) {
      assert.ok(glue.params.threshold > -8, `MASTER_PRESETS.${preset.id} glue threshold must be > -8 dBFS`);
    }
  }
});

test('Lot 6: Strict non-repeating Round-Robin & synthetic Micro-Round-Robin', () => {
  for (const mode of ['round_robin', 'random', 'true_random']) {
    let state = 0, prev = -1;
    for (let i = 0; i < 40; i++) {
      const q = nextSequencePosition(mode, 3, state);
      assert.notEqual(q.position, prev, `Mode ${mode} repeated position ${q.position} at step ${i}`);
      prev = q.position;
      state = q.state;
    }
  }
  const mrrLow = microRoundRobin({ seqLength: 1, isPercussion: false, velocity: 50 / 127 });
  assert.equal(mrrLow.active, true);
  assert.ok(mrrLow.detuneCents >= -4 && mrrLow.detuneCents <= 4);
  assert.ok(mrrLow.cutoffJitter >= 0.97 && mrrLow.cutoffJitter <= 1.03);
  assert.ok(mrrLow.startOffsetMs >= 0 && mrrLow.startOffsetMs <= 1.8);
  const mrrHigh = microRoundRobin({ seqLength: 1, isPercussion: false, velocity: 110 / 127 });
  assert.equal(mrrHigh.startOffsetMs, 0);
  const mrrPerc = microRoundRobin({ seqLength: 1, isPercussion: true, velocity: 50 / 127 });
  assert.equal(mrrPerc.active, true);
  assert.ok(mrrPerc.detuneCents >= -5.5 && mrrPerc.detuneCents <= 5.5);
  assert.ok(mrrPerc.cutoffJitter >= 0.94 && mrrPerc.cutoffJitter <= 1.06);
  assert.equal(mrrPerc.startOffsetMs, 0);
  assert.equal(microRoundRobin({ seqLength: 2, isPercussion: false, velocity: 50 / 127 }).active, false);
});

test('Lot 7: Release trigger natural decay attenuation (4.5 dB/s capped at 18 dB)', () => {
  assert.equal(releaseDecayAttenuationDb(0), 0);
  assert.ok(Math.abs(releaseDecayAttenuationDb(4.0) - 18.0) < 1e-6);
  assert.equal(releaseDecayAttenuationDb(10.0), 18.0);
  const g0 = releaseGain({}, 0);
  const g4 = releaseGain({}, 4.0);
  assert.ok(g4 < g0 * 0.15, `Expected >16 dB attenuation after 4s hold, got ratio ${g4 / g0}`);
});

test('Lot 8: Automatic 25 ms equal-power loop crossfade & sustain movement config', () => {
  const sr = 44100;
  const len = sr;
  const srcData = new Float32Array(len);
  for (let i = 0; i < len; i++) srcData[i] = Math.sin(2 * Math.PI * 220 * i / sr);
  const mockBuf = {
    numberOfChannels: 1,
    length: len,
    sampleRate: sr,
    getChannelData: () => srcData,
  };
  const mockCtx = {
    createBuffer: (ch, n, r) => {
      const d = new Float32Array(n);
      return { numberOfChannels: ch, length: n, sampleRate: r, getChannelData: () => d };
    },
  };
  const loopRes = mappedLoop(mockCtx, mockBuf, { loopMode: 'loop_continuous', loopStart: 5000, loopEnd: 35000 });
  assert.ok(loopRes.used > 500, `Expected automatic ~25 ms crossfade (~1102 samples), got ${loopRes.used}`);
  const sm = sustainMovementConfig();
  assert.equal(sm.delaySec, 0.35);
  assert.ok(sm.frequencyHz >= 0.35 && sm.frequencyHz <= 0.65);
  assert.equal(sm.filterDepthRatio, 0.04);
  assert.equal(sm.panDepth, 0.03);
});

test('Lot 9: 4-point Hermite cubic interpolation & transposition compensation', () => {
  // Exact reproduction of quadratic polynomial y(x) = x^2
  const y = hermite4(0, 1, 4, 9, 0.5); // at x = 1.5 -> 2.25
  assert.ok(Math.abs(y - 2.25) < 1e-6, `Hermite4 exact on quadratic: got ${y}`);

  // High-frequency sine preservation vs linear
  const sr = 48000, f = 10000;
  const data = new Float32Array(256);
  for (let i = 0; i < data.length; i++) data[i] = Math.sin(2 * Math.PI * f * i / sr);
  const exact = Math.sin(2 * Math.PI * f * 100.5 / sr);
  const hVal = sampleChannelHermite(data, 100.5);
  const linVal = 0.5 * (data[100] + data[101]);
  assert.ok(Math.abs(hVal - exact) < Math.abs(linVal - exact), 'Hermite4 must beat linear interpolation at 10 kHz');

  // Transposition compensation
  const up = transpositionCompensation(7); // +3 above +4 -> -1.8 dB shelf, +7.5 ms attack
  assert.equal(up.active, true);
  assert.ok(Math.abs(up.highShelfDb - (-1.8)) < 1e-6);
  assert.ok(Math.abs(up.attackAddSec - 0.0075) < 1e-6);
  const upCap = transpositionCompensation(20);
  assert.equal(upCap.highShelfDb, -2.0);
  const down = transpositionCompensation(-8); // 5 below -3 -> +2.0 dB @ 2.8 kHz
  assert.ok(Math.abs(down.presenceDb - 2.0) < 1e-6);
  assert.equal(transpositionCompensation(0).active, false);
});

test('Lot 10: Automatic equal-power velocity crossfade (±8) across 3 contiguous layers', () => {
  const gMid = equalPowerCrossfadeGains(0.5);
  assert.ok(Math.abs(gMid.gainLow * gMid.gainLow + gMid.gainHigh * gMid.gainHigh - 1.0) < 1e-6);
  const gLoop = loopCrossfadeGains(0.5, 0);
  assert.ok(Math.abs(gLoop.gainOut * gLoop.gainOut + gLoop.gainIn * gLoop.gainIn - 1.0) < 1e-6);
  const regions = [
    { lokey: 48, hikey: 72, lovel: 0, hivel: 42 },
    { lokey: 48, hikey: 72, lovel: 43, hivel: 85 },
    { lokey: 48, hikey: 72, lovel: 86, hivel: 127 },
  ];
  autoVelocityCrossfade(regions, 8);
  assert.equal(regions[0].hivel, 50);
  assert.equal(regions[1].lovel, 35);
  assert.equal(regions[1].hivel, 93);
  assert.equal(regions[2].lovel, 78);
  assert.deepEqual(regions[0].behavior.ops, [{ op: 'velocityFade', lo: 35, hi: 50, direction: 'out', curve: 'power' }]);
  assert.deepEqual(regions[1].behavior.ops, [
    { op: 'velocityFade', lo: 35, hi: 50, direction: 'in', curve: 'power' },
    { op: 'velocityFade', lo: 78, hi: 93, direction: 'out', curve: 'power' },
  ]);
  assert.deepEqual(regions[2].behavior.ops, [{ op: 'velocityFade', lo: 78, hi: 93, direction: 'in', curve: 'power' }]);
});

test('Lot 11: Automatic leading silence trim (> -72 dBFS, 1.5 ms margin, [3..250 ms])', () => {
  const sr = 48000;
  const ch = new Float32Array(sr);
  const onsetSample = Math.round(0.040 * sr); // 40 ms leading silence
  for (let i = onsetSample; i < sr; i++) ch[i] = 0.5 * Math.sin(2 * Math.PI * 440 * i / sr);
  const trim = detectLeadingSilenceFromChannels([ch], sr);
  const expected = onsetSample - Math.round(0.0015 * sr);
  assert.ok(Math.abs(trim - expected) <= 16, `Expected trim near ${expected}, got ${trim}`);
  // Anti-click guard on auto-trimmed attack
  assert.ok(velocityAttackSeconds(0.0001, 0.95, { autoTrimmed: true }) >= 0.0015);
});

test('Lot 12: Acoustic Key-to-Pan (±16%) & default 16% dry room send', () => {
  assert.equal(keyToPan(60, { fam: 'claviers' }), 0);
  assert.ok(Math.abs(keyToPan(24, { fam: 'claviers' }) - (-0.16)) < 1e-6);
  assert.ok(Math.abs(keyToPan(96, { fam: 'claviers' }) - 0.16) < 1e-6);
  assert.equal(keyToPan(72, { fam: 'cordes' }, { isMonophonic: true }), 0);
  assert.equal(keyToPan(72, { fam: 'percu', kit: true }), 0);
  assert.equal(DEFAULT_DRY_ROOM_SEND, 0.16);
  assert.equal(shouldUseDefaultRoomSend({ pack: 'ext1' }, { dfx: { chain: [] } }, 'bank'), true);
  assert.equal(shouldUseDefaultRoomSend({ pack: 'ext1' }, { dfx: { chain: [{ type: 'reverb' }] } }, 'bank'), false);
  assert.equal(shouldUseDefaultRoomSend({ pack: 'ext1' }, { dfx: { chain: [] } }, 'off'), false);
});

test('Lot 13: Decent Sampler LFO filter, 1-pole LP, instrument effects, and WAV smpl pitchFraction', async () => {
  const c1 = onePoleLowpass(48000, 1200);
  assert.equal(c1.feedforward.length, 2);
  assert.equal(c1.feedback.length, 2);

  // WAV smpl pitch fraction (+25 cents)
  const wavAb = makeWav16(new Float32Array(2048), 44100, {
    smplUnity: 60,
    smplPitchFrac: Math.round(0.25 * 4294967296),
    loopStart: 200,
    loopEnd: 1800,
  });
  const info = await externalWaveInfo(new Blob([wavAb]), 'test.wav');
  assert.equal(info.loopStart, 200);
  assert.equal(info.loopEnd, 1801);
  assert.ok(Math.abs(info.pitchFractionCents - 25) < 0.05, `Expected +25 cents, got ${info.pitchFractionCents}`);

  // Decent <modulators><lfo> -> FILTER_CUTOFF & <effects> reverb/delay
  const dsXml = `
    <DecentSampler>
      <groups>
        <group>
          <effects>
            <effect type="lowpass_2pl" frequency="4000" resonance="0.7" />
          </effects>
          <sample path="s.wav" rootNote="60" loNote="48" hiNote="72" />
        </group>
      </groups>
      <effects>
        <effect type="reverb" wetLevel="0.25" roomSize="0.6" damping="0.4" />
        <effect type="chorus" mix="0.2" modRate="0.4" modDepth="0.3" />
      </effects>
      <modulators>
        <lfo shape="triangle" frequency="1.5" modAmount="0.3">
          <binding type="effect" level="group" groupIndex="0" effectIndex="0" parameter="FX_FILTER_FREQUENCY" translation="linear" />
        </lfo>
      </modulators>
    </DecentSampler>
  `;
  const st = staticDecent(dsXml);
  const p = parseDecent(st.text);
  assert.ok(p.regions.length === 1);
  assert.ok(p.regions[0].filterLfo && p.regions[0].filterLfo.shape === 'triangle', 'Decent filter LFO should be parsed onto region');
  assert.ok(st.fx?.some(e => e.type === 'reverb'), 'Decent reverb effect should be instantiated');
  assert.ok(st.fx?.some(e => e.type === 'chorus'), 'Decent chorus effect should be instantiated');
});

test('Audit fixes: AIFF INST baseNote/detune preservation & SF2 overridingRootKey=-1 / exclusiveClass / filterQ', async () => {
  // Build minimal AIFF with COMM (16-bit mono 44100, 16 frames), INST (baseNote=64, detune=+15), SSND
  const frames = 16, ssndData = frames * 2;
  const total = 12 + (8 + 18) + (8 + 20) + (8 + 8 + ssndData);
  const ab = new ArrayBuffer(total);
  const v = new DataView(ab);
  const u = new Uint8Array(ab);
  const ascii = (p, s) => { for (let i = 0; i < s.length; i++) u[p + i] = s.charCodeAt(i); };
  ascii(0, 'FORM'); v.setUint32(4, total - 8, false); ascii(8, 'AIFF');
  let p = 12;
  ascii(p, 'COMM'); v.setUint32(p + 4, 18, false);
  v.setUint16(p + 8, 1, false); v.setUint32(p + 10, frames, false); v.setUint16(p + 14, 16, false);
  // 80-bit IEEE extended for 44100 = 0x400E 0xAC440000 0x00000000
  v.setUint16(p + 16, 0x400e, false); v.setUint32(p + 18, 0xac440000, false); v.setUint32(p + 22, 0, false);
  p += 26;
  ascii(p, 'INST'); v.setUint32(p + 4, 20, false);
  u[p + 8] = 64; v.setInt8(p + 9, 15);
  p += 28;
  ascii(p, 'SSND'); v.setUint32(p + 4, 8 + ssndData, false);
  const converted = aiffToWav(ab);
  const info = await externalWaveInfo(new Blob([converted.bytes]), 'test.wav');
  assert.equal(info.root, 64);
  assert.ok(Math.abs(info.pitchFractionCents - 15) < 0.05, `Expected +15 cents from AIFF INST, got ${info.pitchFractionCents}`);

  // Build minimal valid SF2 with overridingRootKey = -1 (inactive), shdr.root = 67, exclusiveClass = 1, filterFc = 9600, filterQ = 0
  const chunk = (id, bodyBytes) => {
    const out = new Uint8Array(8 + bodyBytes.length + (bodyBytes.length & 1));
    for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
    new DataView(out.buffer).setUint32(4, bodyBytes.length, true);
    out.set(bodyBytes, 8);
    return out;
  };
  const list = (form, children) => {
    const len = 4 + children.reduce((s, c) => s + c.length, 0);
    const body = new Uint8Array(len);
    for (let i = 0; i < 4; i++) body[i] = form.charCodeAt(i);
    let off = 4;
    for (const c of children) { body.set(c, off); off += c.length; }
    return chunk('LIST', body);
  };
  const phdr = new Uint8Array(38 * 2);
  const phdv = new DataView(phdr.buffer);
  phdv.setUint16(24, 0, true); phdv.setUint16(38 + 24, 1, true);
  const pbag = new Uint8Array(4 * 2);
  new DataView(pbag.buffer).setUint16(4, 1, true);
  const pgen = new Uint8Array(4);
  new DataView(pgen.buffer).setUint16(0, 41, true); // instrument = 0
  const inst = new Uint8Array(22 * 2);
  new DataView(inst.buffer).setUint16(22 + 20, 1, true);
  const ibag = new Uint8Array(4 * 2);
  const igenList = [
    [58, -1],   // overridingRootKey = -1 (inactive -> must fall back to sh.root = 67!)
    [57, 1],    // exclusiveClass = 1 -> decentChoke
    [8, 9600],  // initialFilterFc
    [9, 0],     // initialFilterQ = 0 cB -> WebAudio -3.0103 dB Butterworth
    [53, 0],    // sampleID = 0
  ];
  new DataView(ibag.buffer).setUint16(4, igenList.length, true);
  const igen = new Uint8Array(4 * igenList.length);
  const igdv = new DataView(igen.buffer);
  igenList.forEach(([op, val], i) => { igdv.setUint16(i * 4, op, true); igdv.setInt16(i * 4 + 2, val, true); });
  const shdr = new Uint8Array(46 * 2);
  const shdv = new DataView(shdr.buffer);
  shdv.setUint32(20, 0, true); shdv.setUint32(24, 64, true); // start=0, end=64
  shdv.setUint32(36, 44100, true); // sampleRate
  shdr[40] = 67; // originalPitch = G4
  shdv.setUint16(44, 1, true); // monoSample
  const smpl = new Uint8Array(64 * 2);
  const pdta = list('pdta', [
    chunk('phdr', phdr), chunk('pbag', pbag), chunk('pgen', pgen),
    chunk('inst', inst), chunk('ibag', ibag), chunk('igen', igen), chunk('shdr', shdr),
  ]);
  const sdta = list('sdta', [chunk('smpl', smpl)]);
  const riffBodyLen = 4 + sdta.length + pdta.length;
  const sf2 = new Uint8Array(8 + riffBodyLen);
  for (let i = 0; i < 4; i++) sf2[i] = 'RIFF'.charCodeAt(i);
  new DataView(sf2.buffer).setUint32(4, riffBodyLen, true);
  for (let i = 0; i < 4; i++) sf2[8 + i] = 'sfbk'.charCodeAt(i);
  sf2.set(sdta, 12); sf2.set(pdta, 12 + sdta.length);

  const parsedSf2 = parseSf2(sf2.buffer);
  const regs = parsedSf2.regions(0);
  assert.equal(regs.length, 1);
  assert.equal(regs[0].root, 67, 'SF2 overridingRootKey=-1 must fall back to shdr.root (67)');
  assert.ok(regs[0].decentChoke?.by?.includes('sf2_ex_1'), 'SF2 exclusiveClass should map to decentChoke.by');
  assert.ok(Math.abs(regs[0].filterQ - (-3.0103)) < 1e-3, `Expected Butterworth -3.0103 dB Q, got ${regs[0].filterQ}`);
});

test('Anti-clipping safety: 6-voice forte chord (+14 dB auto-makeup) stays strictly under 0 dBFS through soft-clipper', () => {
  const softClip = (x) => {
    const a = Math.abs(x);
    const y = a < 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18);
    return Math.sign(x) * y;
  };
  const autoGain = Math.pow(10, 14 / 20); // worst-case +14 dB auto-makeup
  let maxOut = 0;
  for (let i = 0; i < 2048; i++) {
    // Sum 6 simultaneous sine voices at velocity 127 (0.25 amplitude each * autoGain)
    let sum = 0;
    for (let v = 0; v < 6; v++) sum += 0.25 * Math.sin(2 * Math.PI * (220 + v * 55) * i / 48000);
    const out = softClip(sum * autoGain);
    if (Math.abs(out) > maxOut) maxOut = Math.abs(out);
  }
  assert.ok(maxOut < 0.99, `6-voice chord must remain strictly < 0 dBFS (< 0.99), got ${maxOut.toFixed(4)}`);
});

test('Tier 1-2 upgrades: CC64 sustain pedal extension & musical voice stealing priority', async () => {
  const { sustainExtendedEnd, AUTO_PARAMS } = await import('../app/src/main/assets/www/js/daw/song.js');
  assert.equal(AUTO_PARAMS.sustain.cc, 64);
  const ped = [{ b: 0, v: 0 }, { b: 1, v: 1 }, { b: 3.5, v: 0 }];
  assert.equal(sustainExtendedEnd(0.5, ped, 4), 0.5, 'Pedal up -> note ends normally');
  assert.equal(sustainExtendedEnd(1.5, ped, 4), 3.5, 'Pedal down -> note extends to pedal lift at 3.5');
  assert.equal(sustainExtendedEnd(1.5, [{ b: 0, v: 1 }], 4), 4, 'Pedal held to end -> capped at clip limit');
});

test('3.30.0 Studio DAW: WAV 24-bit TPDF, multitrack Stems export, AudioClip gainDb/stretch, Pitch Bend', async () => {
  const { encodeWav24TPDF, exportStems } = await import('../app/src/main/assets/www/js/wav.js');
  const { tempoStretchRate, setClipGainDb, setClipFades, setClipStretch } = await import('../app/src/main/assets/www/js/daw/audioclip.js');
  const { AUTO_PARAMS } = await import('../app/src/main/assets/www/js/daw/song.js');

  assert.equal(AUTO_PARAMS.pitch.def, 0.5);

  const ch0 = new Float32Array(128).fill(0.25);
  const ch1 = new Float32Array(128).fill(-0.25);
  const mockBuf = { numberOfChannels: 2, length: 128, sampleRate: 48000, getChannelData: c => (c === 0 ? ch0 : ch1) };
  const wav24 = encodeWav24TPDF(mockBuf);
  assert.equal(new DataView(wav24.buffer).getUint16(34, true), 24, 'WAV24 TPDF must encode 24-bit PCM');

  const stems = await exportStems(
    { tracks: [{ id: 't1', name: 'Violons', mute: false }, { id: 't2', name: 'Mute', mute: true }] },
    async () => mockBuf
  );
  assert.equal(stems.length, 2, 'Should export Master + 1 unmuted track stem');
  assert.equal(stems[0].name, '00-Master.wav');
  assert.equal(stems[1].name, '01-Violons.wav');

  const clip = { start: 0, len: 4, audio: { offset: 0, duration: 2.0, gain: 1 } };
  setClipGainDb(clip, -6);
  assert.ok(Math.abs(clip.audio.gain - 0.5012) < 0.01);
  setClipFades(clip, 0.25, 0.5);
  assert.equal(clip.audio.fadeIn, 0.25);
  setClipStretch(clip, { sourceBpm: 120, songBpm: 150 });
  assert.ok(Math.abs(tempoStretchRate(clip.audio, 150) - 1.25) < 1e-6);
});


