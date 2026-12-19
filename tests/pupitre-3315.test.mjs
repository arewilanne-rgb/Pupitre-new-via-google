import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeBuffer, proposeChain } from '../app/src/main/assets/www/js/daw/automaster.js';

import { autoEvents } from '../app/src/main/assets/www/js/daw/song.js';
import { melodyMaskPoints } from '../app/src/main/assets/www/js/daw/melody-focus.js';
import { computeAutoMakeupGainDb, measureChannelsRmsAndPeak } from '../app/src/main/assets/www/js/external-wave.js';
import { classifyImportedBank, mappedVelocityLayers } from '../app/src/main/assets/www/js/import-profile.js';
import { inferSustainLoop } from '../app/src/main/assets/www/js/mapped-loop.js';
import { pedalAnchor } from '../app/src/main/assets/www/js/samples.js';
import { parseSfz } from '../app/src/main/assets/www/js/sfz.js';

globalThis.document ??= new EventTarget();
const {applyMix,proposeMix}=await import('../app/src/main/assets/www/js/daw/automix.js');
const rate = 22050;
const sine = (seconds, hz, gain) => Float32Array.from({length:Math.round(seconds*rate)}, (_,i) => gain*Math.sin(2*Math.PI*hz*i/rate));
function buffer(channels) {
  return {length:channels[0].length,sampleRate:rate,numberOfChannels:channels.length,getChannelData:i=>channels[i]};
}

test('RMS calibré à −15 dBFS, protection des attaques isolées et gain plafonné', () => {
  const pcm=sine(4,440,.08);
  pcm[1030]=.99;
  const m=measureChannelsRmsAndPeak([pcm], rate);
  assert.ok(m.peakDb>-.2 && m.peak98Db < -21);
  assert.equal(computeAutoMakeupGainDb([m]),0);
  assert.equal(computeAutoMakeupGainDb([{rmsDb:-50,peakDb:-30}]),12);
  assert.equal(computeAutoMakeupGainDb([{rmsDb:-6,peakDb:-1}],-15,true),-9);
});

test('La profondeur, les cibles de sonie et le coupe-bas suivent le rôle', () => {
  const note={t:0,d:1,m:60,v:.7};
  const guitar={id:'g',inst:'guitf',name:'Guitare',clips:[{len:4,start:0,notes:[note]}],fx:[]};
  const bass={id:'b',inst:'cbjazz',name:'Basse',clips:guitar.clips,fx:[]};
  const lead={id:'l',inst:'flute',name:'Flûte',clips:guitar.clips,fx:[{id:'user',type:'peq',on:true,params:{lowcut:65}}]};
  const song={tracks:[guitar,bass,lead]};
  const track={lufs:-22,peak:-9,win:[],active:[]};
  const {per}=proposeMix(song,{g:'harmony',b:'bass',l:'lead'},
    {tracks:{g:track,b:track,l:track},W:0,winBeats:4},{follow:false,masking:false});
  assert.deepEqual([per.l.target,per.b.target,per.g.target],[-14,-16,-18]);
  assert.deepEqual([per.l.depth,per.b.depth,per.g.depth],[.1,.1,.45]);
  assert.deepEqual([per.l.lowcut,per.b.lowcut,per.g.lowcut],[0,0,90]);
  applyMix(song,per);
  assert.equal(guitar.fx[0].params.lowcut,90);
  assert.equal(lead.fx.find(f=>f.id==='user').params.lowcut,65);
});

test('Le creux de 2,2 kHz est programmé pendant le thème et respecte un départ en cours de mesure', () => {
  const lead={clips:[{start:0,len:4,notes:[{t:1,d:1},{t:1.6,d:1},{t:3,d:1}]}]};
  const points=melodyMaskPoints(lead);
  assert.deepEqual(points,[{b:1,v:-2.2},{b:2.6,v:0},{b:3,v:-2.2},{b:4,v:0}]);
  const ev=autoEvents({tracks:[{id:'g',type:'audio',mixMelodyCut:points}]},1.5,4)
    .filter(e=>e.param==='mixCut');
  assert.deepEqual(ev.map(e=>[e.beat,e.value]),[[0,-2.2],[1.1,0],[1.5,-2.2]]);
});

test('Analyse court terme K et nouvelles valeurs du compresseur de mastering', () => {
  const pcm=sine(6,1000,.1);
  for(let i=pcm.length/2;i<pcm.length;i++)pcm[i]*=.25;
  const result=analyzeBuffer(buffer([pcm]),[0,3,6]);
  assert.ok(Math.abs((result.shortTerm[0]-result.shortTerm[1])-12.041)<.1);
  assert.ok(result.crest>5);
  const fx=proposeChain(result,-14);
  const {threshold,ratio,attack,release}=fx.find(f=>f.type==='glue').params;
  assert.deepEqual([threshold,ratio,attack,release],[-14,'1,8:1','28 ms','0,12 s']);
  assert.equal(fx.at(-1).params.ceiling,-1);
});

test('Classification et couches distinguent une prise et deux nuances sur une même note', () => {
  const rows=[{art:'sus',root:60,lovel:0,hivel:63},{art:'sus',root:60,lovel:64,hivel:127},{art:'sus',root:65,lovel:0,hivel:127}];
  const meta={regions:rows};
  assert.equal(classifyImportedBank('Bowed Effigie',rows),'sustain');
  assert.equal(classifyImportedBank('Sans titre',[{root:38}],[{spectralHz:140}]),'bass');
  assert.equal(mappedVelocityLayers(meta,rows[0]),2);
  assert.equal(mappedVelocityLayers(meta,rows[2]),1);
});

test('Une tenue stable reçoit une boucle de 35 ms dans son dernier tiers', () => {
  const pcm=sine(1.8,220,.1);
  const r=inferSustainLoop(buffer([pcm]),{loopMode:'no_loop',offset:0});
  assert.ok(r.loopStart>=pcm.length*2/3 && r.loopEnd<=pcm.length);
  assert.equal(r.loopCrossfade,Math.round(.035*rate));
  assert.equal(inferSustainLoop(buffer([new Float32Array(rate)]),{loopMode:'no_loop'}),null);
});

test('Un son de pédale SFZ reste hors des zones de note et joue en one-shot', () => {
  const {regions}=parseSfz('<region> sample=note.wav key=60\n<region> sample=pedal.wav key=36 trigger=pedal');
  assert.equal(regions[0].trigger,undefined);
  assert.equal(regions[1].loopMode,'one_shot');
  assert.equal(pedalAnchor({mapped:true,regions},'pedal').midi,36);
});
