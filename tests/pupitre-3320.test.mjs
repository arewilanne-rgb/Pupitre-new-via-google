import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NativeAudioContext,RecordingTransport} from '../app/src/main/assets/www/js/native-audio.js';
import {matchLevels,monoCheck,clarityTargets} from '../app/src/main/assets/www/js/mix-check.js';
import {roomRecorded,phraseGesture,phraseEnvelope,victimScore} from '../app/src/main/assets/www/js/musical-phrasing.js';
import {speakerProfile} from '../app/src/main/assets/www/js/speaker-monitor.js';
import {autoVelocityCrossfade,velocityBehavior,writtenVelocity} from '../app/src/main/assets/www/js/source-crossfade.js';
import {behaviorGain} from '../app/src/main/assets/www/js/bank-behavior.js';
import {detectLeadingSilenceFromChannels} from '../app/src/main/assets/www/js/external-wave.js';
import {inferSustainLoop} from '../app/src/main/assets/www/js/mapped-loop.js';

test('Disque Android · les deux lecteurs acceptent un descripteur local, jamais un objet copié ou étranger', async()=>{
 globalThis.AudioBuffer??=class {};
 const region={frames:96000,channels:2,sampleRate:48000,sha256:'c'.repeat(64)};
 const t=new RecordingTransport(48000,'voice,dfd55,dfdAdaptive');
 const ctx=new NativeAudioContext({},t);
 for(const ms of [55,100,150]){
  t.loadCachedSample=()=>({dfd:true,ok:true,channels:2,length:96000,sampleRate:48000,preloadFrames:48*ms});
  const buf=await ctx.openDiskSample(region,null,null,'cordes/do');
  assert.equal(buf.preloadFrames,ms*48);
  for(const src of [ctx.createBufferSource(),ctx.createPupitreVoice().source]){
   assert.throws(()=>src.buffer={...buf},TypeError);
   src.buffer=buf;src.start(0);assert.equal(src.buffer,buf);
  }
  const other=new NativeAudioContext({},new RecordingTransport());
  assert.throws(()=>other.createBufferSource().buffer=buf,TypeError);
 }
 t.poll=()=>({frames:48000,diskMisses:{1:32}});
 assert.equal(ctx.engineStats().transfers.diskGaps[0].sample,'cordes/do');
 assert.equal(ctx.healthStats().transfers.encodedBytes,0);
});
test('Une résonance audible et un relâchement enregistré récent survivent avant une queue faible',()=>{
 const v={midi:60,scheduledStart:0,noteOff:.5,end:3};
 assert.ok(victimScore({...v,envelopeAt:()=>.01},1)<victimScore({...v,envelopeAt:()=>.3},1,true));
 assert.ok(victimScore({...v,isReleaseSample:true,scheduledStart:.95},1)>victimScore(v,1));
});
test('Phrasé · liaisons, répétitions et pauses respectent les temps écrits',()=>{
 const h=new Map(),note=(at,midi)=>phraseGesture(h,'x',{at,midi,duration:.4,velocity:.65,legato:true,phrase:.8,humanize:.6});
 note(0,60);const close=note(.25,62),wide=note(.5,72),repeated=note(.75,72),reset=note(3,72);
 assert.ok(close.linked&&close.attack<wide.attack);assert.equal(repeated.count,1);assert.equal(reset.count,0);
 assert.equal(reset.attack,1);
 const env={attack:.1,release:.5};
 assert.deepEqual(phraseEnvelope(env,{authorAdsr:9},close),env);
 assert.ok(phraseEnvelope(env,{authorAdsr:0},close).attack<env.attack);
 assert.equal(phraseEnvelope(env,{},close),env);
});
test('La banque sèche et la salle de l’auteur se distinguent sans toucher au fichier',()=>{
 assert.ok(roomRecorded({dfx:{chain:[{type:'conv',mix:.2}]}}));
 assert.ok(!roomRecorded({dfx:{chain:[{type:'conv',mix:0}]}}));
 assert.ok(roomRecorded({source:'piano_far_room'}));
});
test('Des fondus logiciels à puissance constante préservent les plages de vélocité écrites',()=>{
 const a={lovel:0,hivel:63},b={lovel:64,hivel:127};
 autoVelocityCrossfade([a,b]);
 for(let v=56;v<72;v++){
  const g=r=>behaviorGain(velocityBehavior(r,false),60,v/127,{});
  assert.ok(Math.abs(g(a)**2+g(b)**2-1)<1e-8);
  assert.equal(writtenVelocity(a,v/127),v<=63);
  assert.equal(writtenVelocity(b,v/127),v>=64);
 }
 assert.equal(velocityBehavior(a,true),undefined);
});
test('Souffle à −82 dB et frottement avant attaque conservés',()=>{
 const x=new Float32Array(48000);x.fill(10**(-82/20),200,400);x[2000]=.8;
 assert.equal(detectLeadingSilenceFromChannels([x],48000),128);
});
test('Boucles inférées · écarte une extinction rapide et accepte une tenue stable',()=>{
 const x=new Float32Array(48000),b={numberOfChannels:1,sampleRate:48000,length:x.length,getChannelData:()=>x};
 for(let i=0;i<x.length;i++)x[i]=.4*Math.sin(i*Math.PI*880/48000);
 assert.ok(inferSustainLoop(b,{}));
 for(let i=32000;i<x.length;i++)x[i]*=Math.exp(-(i-32000)/2300);
 assert.equal(inferSustainLoop(b,{}),null);
});
test('Détection mono, niveaux A/B, marge de crête et refus du silence',()=>{
 const left=new Float32Array(48000).fill(.5),right=left.slice();
 const b={numberOfChannels:2,sampleRate:48000,getChannelData:c=>c?right:left};
 assert.equal(monoCheck(b).change,0);
 right.fill(-.5,19200,38400);
 assert.equal(monoCheck(b).warning,true);assert.equal(monoCheck(b).at,.4);
 const gains=matchLevels({lufs:-21,truePeak:1},{lufs:-14,truePeak:-1});
 assert.ok(gains.delta<.001&&gains.ga<1&&gains.gb<gains.ga);
 assert.throws(()=>matchLevels({lufs:-Infinity,truePeak:-100},{lufs:-14,truePeak:-2}));
});
test('Démasquage · accompagne un passage dense et se retire après extinction',()=>{
 const voices=[35,60,65,68].map((midi,i)=>({busId:'b'+i,midi,end:i===2?2:1,scheduledStart:0}));
 const mix=clarityTargets(voices,.2);
 assert.ok(mix.has('b1')&&mix.has('b2'));assert.ok(!mix.has('b3')&&!mix.has('b0'));
 assert.equal(clarityTargets(voices,1.3).size,0);
});
test('Écoute sur tablette · neutralité par défaut et intensité bornée',()=>{
 assert.deepEqual(speakerProfile().levels,[0,0,0]);
 assert.deepEqual(speakerProfile({profile:'s8u',amount:3}).levels,[-2.8,1.35,-1]);
});
