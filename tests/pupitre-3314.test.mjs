import test from 'node:test';
import assert from 'node:assert/strict';
import { mappedStartOffset } from '../app/src/main/assets/www/js/mapped-loop.js';
import { autoVelocityCrossfade, sourceCrossfade } from '../app/src/main/assets/www/js/source-crossfade.js';
import { detectLeadingSilenceFromChannels } from '../app/src/main/assets/www/js/external-wave.js';


test('Bowed Effigy conserve le départ de 120000 trames après le début de boucle', () => {
  // La quatrième prise Mid du preset démarre à 120000 dans [28644,139282].
  assert.equal(mappedStartOffset(120000, 0, 48000, 3, 28644 / 48000, .01), 2.5);
  assert.equal(mappedStartOffset(120000, 28644, 48000, 3, .025, .01), (120000 - 28644) / 48000);
  assert.equal(mappedStartOffset(0, 0, 48000, 3, .03, .08), .03 - .005);
});

test('Le gain du fondu reste continu au passage par zéro de la corrélation', () => {
  const a = sourceCrossfade(-.0001, 65), b = sourceCrossfade(0, 65);
  assert.ok(Math.abs(a.incoming[32] - b.incoming[32]) < .0001);
  assert.ok(Math.abs(sourceCrossfade(-1, 65).incoming[32] - Math.SQRT1_2) < 1e-4);
  assert.ok(Math.abs(sourceCrossfade(null, 65).outgoing[32] - Math.SQRT1_2) < 1e-4);
  assert.equal(sourceCrossfade(1, 65).incoming[64], 1);
});

test('Le fondu automatique préserve micros distincts, couches étroites et courbes écrites', () => {
  for (const pair of [
    [{lovel:0,hivel:63,micBus:0},{lovel:64,hivel:127,micBus:1}],
    [{lovel:0,hivel:110},{lovel:111,hivel:127}],
    [{lovel:0,hivel:63,behavior:{version:1,ops:[{op:'velocityFade',lo:58,hi:63}]}},{lovel:64,hivel:127}],
    [{lovel:0,hivel:63,behavior:{version:1,ops:Array.from({length:32},()=>({op:'gain'}))}},{lovel:64,hivel:127}],
  ]) {
    const expected = structuredClone(pair);
    autoVelocityCrossfade(pair);
    assert.deepEqual(pair,expected);
  }
  const sameMic = [{lovel:0,hivel:63,micBus:0},{lovel:64,hivel:127,micBus:0}];
  autoVelocityCrossfade(sameMic);
  assert.ok(sameMic[0].behavior && sameMic[1].behavior, 'Deux couches du même micBus reçoivent un fondu de vélocité');
});

test('Une attaque faible à −63 dBFS est conservée, le silence réel est détecté', () => {
  const rate = 48000, samples = new Float32Array(rate);
  samples.fill(.0007, 500, 5000);
  samples.fill(.1, 5000);
  assert.equal(detectLeadingSilenceFromChannels([samples],rate), 500-72);
  samples.fill(0, 0, 5000);
  assert.equal(detectLeadingSilenceFromChannels([samples],rate), 5000-72);
});

test('AutoMix conserve une piste en opposition de phase dans la bonne mesure', async () => {
  globalThis.document = new EventTarget();
  const { bandEnergies } = await import('../app/src/main/assets/www/js/daw/automix.js');
  const rate=22050, left=new Float32Array(rate*2), right=new Float32Array(rate*2);
  // Première mesure 0,5 s, deuxième mesure 1,25 s.
  for(let i=rate*.5;i<rate*1.75;i++){
    left[i]=.2*Math.sin(i*2*Math.PI*500/rate);
    right[i]=-left[i];
  }
  const buffer={sampleRate:rate,length:left.length,numberOfChannels:2,getChannelData:c=>c?right:left};
  const windows=bandEnergies(buffer,[0,.5,1.75]);
  assert.equal(windows[0][3],0);
  assert.ok(windows[1][3]>.015);
});

test('Le rattrapage de prise couvre sept demi-tons et respecte les limites explicites', async () => {
  const { addManifest, loadManifest, regionPool } = await import('../app/src/main/assets/www/js/samples.js');
  const region={id:'r0',root:60,art:'sus',lovel:0,hivel:127,seq:1};
  await loadManifest();
  addManifest({
    test_gap:{regions:[region],keys:[60]},
    test_gap_limit:{regions:[{...region}],keys:[60],maxTranspose:4},
  });
  assert.deepEqual(regionPool('test_gap',67,.6),[region]);
  assert.deepEqual(regionPool('test_gap',68,.6),[]);
  assert.deepEqual(regionPool('test_gap_limit',65,.6),[]);
});
