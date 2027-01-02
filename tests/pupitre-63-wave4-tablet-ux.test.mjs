import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

test('6.3 mixer.js retains scrollLeft, adds peak-hold & clip LED, activeVoices metering, and dblclick unity resets', () => {
  const src = read('app/src/main/assets/www/js/daw/mixer.js');
  assert.match(src, /activeVoices/);
  assert.match(src, /const prevScroll = el\.scrollLeft;/);
  assert.match(src, /el\.scrollLeft = prevScroll;/);
  assert.match(src, /class:\s*'mx-peak'/);
  assert.match(src, /class:\s*'mx-clip'/);
  assert.match(src, /transport\.playing\s*\|\|\s*activeVoices\(\)\s*>\s*0/);
  assert.match(src, /track\.addEventListener\('dblclick'/);
  assert.match(src, /ondblclick:/);
  assert.match(src, /m\.clipped\s*=\s*true/);
});

test('6.3 pianoroll.js adds audible MIDI step-input, left/right resize, zoomY, 60 fps playhead, and CC smooth button', () => {
  const src = read('app/src/main/assets/www/js/daw/pianoroll.js');
  assert.match(src, /const n = \{ t, d, m: Math\.max\(LO, Math\.min\(HI, msg\.note\)\),[\s\S]{0,80}\};\s*preview\(n\.m, n\.v\);/);
  assert.match(src, /edge === 'right'/);
  assert.match(src, /edge === 'left'/);
  assert.match(src, /function zoomY\(delta\)/);
  assert.match(src, /zoomY\(-3\)/);
  assert.match(src, /zoomY\(3\)/);
  assert.match(src, /if \(transport\.playing\) raf = requestAnimationFrame\(loop\);/);
  assert.doesNotMatch(src, /setTimeout\(\(\) => \{ raf = requestAnimationFrame\(loop\); \}, 70\)/);
  assert.match(src, /laneSmoothBtn/);
  assert.match(src, /0\.25 \* inside\[i - 1\]\.v \+ 0\.5 \* p\.v \+ 0\.25 \* inside\[i \+ 1\]\.v/);
});

test('6.3 keyboardui.js and daw.js wire spring-return Pitch Bend wheel', () => {
  const kb = read('app/src/main/assets/www/js/daw/keyboardui.js');
  assert.match(kb, /onPitch=null,\s*pitchRange=2/);
  assert.match(kb, /kbw kbw-pitch/);
  assert.match(kb, /setPitchV\(0\.5\)/);
  assert.match(kb, /root\.setPitch=/);

  const daw = read('app/src/main/assets/www/js/daw/daw.js');
  assert.match(daw, /onPitch:v=>pitchWheel\(v\)/);
  assert.match(daw, /keyboardEl\?\.setPitch\?\.\(v\);/);
});

test('6.3 composerui.js syncs meter on open & apply, app.css styles peak/clip, pitch wheel & tablet chips', () => {
  const comp = read('app/src/main/assets/www/js/daw/composerui.js');
  assert.match(comp, /syncMeter\(base\);/);
  assert.match(comp, /syncMeter\(plan\.song\);/);

  const css = read('app/src/main/assets/www/css/app.css');
  assert.match(css, /\.mx-meter \.mx-peak/);
  assert.match(css, /\.mx-meter \.mx-clip\.on/);
  assert.match(css, /\.kbw-pitch \.kbw-fill/);
  assert.match(css, /\.live-chip,\s*\.live-emo-frisson\s*\{\s*min-height:\s*36px;/);
});
