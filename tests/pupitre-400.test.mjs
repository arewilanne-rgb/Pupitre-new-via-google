import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.document??=new EventTarget();
const root='../app/src/main/assets/www/js/';
const {proposeMix,applyMix,guessRoles,BAND_NAMES}=await import(root+'daw/automix.js');
const {autoEvents}=await import(root+'daw/song.js');
const {referenceChain}=await import(root+'daw/automaster.js');
const {routeStrip,unlinkStrip}=await import(root+'studio-bus.js');
const {NativeAudioContext,RecordingTransport}=await import(root+'native-audio.js');
const points=[{b:0,v:.5},{b:2,v:1}];
test('Pitch centré et EQ automatisé',()=>{
 const t={id:'a',auto:{pitch:points,'fx:eq:g1':points},pitchRange:12,fx:[{type:'peq',id:'eq',params:{}}]};
 const ev=autoEvents({tracks:[t]},1,4);
 assert.equal(ev.find(e=>e.param==='pitch').value,600);
 assert.equal(ev.find(e=>e.param==='fxLane').value.params.g1,9);
});
function proposal(names){
 const tracks=names.map(name=>({id:name,name,type:'audio',inst:'flute',vol:1,clips:[{start:0,len:4,notes:[],audio:{}}]}));
 const song={tracks},roles=guessRoles(song);
 const meas={W:1,winBeats:4,tracks:Object.fromEntries(names.map(id=>[id,{lufs:-24,peak:-14,levels:[-24],active:[true],win:[{bands:Array(8).fill(.001)}]}]))};
 const {per}=proposeMix(song,roles,meas);applyMix(song,per);return {per,song};
}
test('AutoMix audio, plafond et protection',()=>{
 assert.equal(BAND_NAMES.length,8);
 const {per,song}=proposal(['Voix']);
 assert.equal(per.Voix.makeup,10);assert.ok(song.tracks[0].mixProtect);
});
test('AutoMix, liens de ducking',()=>{
 const {song}=proposal(['Kick','Basse','Voix']);
 assert.deepEqual(song.reverbKeys,['Voix']);assert.equal(song.reverbDuckDb,2.5);
 assert.deepEqual(song.tracks[1].dynamicKey,{sourceId:'Kick',frequency:70,depth:3});
 assert.deepEqual(song.tracks[1].duck,{sourceId:'Kick',depthDb:3,release:.12,automatic:true});
});
test('AutoMix, voix et boucle accompagnement',()=>{
 const {song}=proposal(['Voix','Cordes']);
 assert.deepEqual(song.tracks[1].dynamicKey,{sourceId:'Voix',frequency:2200,depth:2.5});
});
test('Deux pistes partagent un seul groupe et libèrent les connexions',()=>{
 const c=new NativeAudioContext({},new RecordingTransport()),a={strip:c.createGain()},b={strip:c.createGain()};
 for(const t of [a,b])routeStrip(c,t,c.destination,'g',{glue:true},{},null);
 assert.equal(a.stripRoute.g,b.stripRoute.g);const g=a.stripRoute.g;
 assert.equal(g.refs,2);unlinkStrip(a);assert.equal(g.refs,1);unlinkStrip(b);assert.equal(g.groups.size,0);
});
test('Matching de référence, huit bandes bornées et rejet extrait trop court',async()=>{
 const signal=hz=>{const x=Float32Array.from({length:220500},(_,i)=>.3*Math.sin(2*Math.PI*hz*i/22050));return {numberOfChannels:1,sampleRate:22050,length:x.length,duration:10,getChannelData:()=>x};};
 const {chain}=await referenceChain(signal(220),signal(3500));
 assert.deepEqual(chain.map(f=>f.type),['peq','peq','glue','exciter','studiolimit']);
 for(const f of chain.slice(0,2))for(let i=1;i<=4;i++)assert.ok(Math.abs(f.params['g'+i])<=4.5);
 await assert.rejects(referenceChain(signal(220),{sampleRate:44100,length:100}));
});
test('La partition envoie au séquenceur le numéro de trame, puis annule',()=>{
 const t=new RecordingTransport(48000,'seq'),calls=[];
 t.schedule=(...a)=>{calls.push(a);return true;};t.clearSeq=()=>calls.push('stop');
 const ctx=new NativeAudioContext({},t);ctx.scoreEvent=true;
 const n=ctx.createOscillator();n.start(.125);n.stop(.5);ctx.clearSequence();
 assert.equal(calls[0][0],6000);assert.equal(calls[1],'stop');assert.ok(t.messages.length);
});
test('Les fonctions du pont sont publiées et le JNI est défini',async()=>{
 const fs=await import('node:fs/promises');
 const read=file=>fs.readFile(new URL('../app/src/main/'+file,import.meta.url),'utf8');
 const java=await read('java/fr/pupitre/atelier/NativeEngine.java'),cpp=await read('cpp/pwa_android.cpp');
 const exposed=new Set([...java.matchAll(/@(?:android\.webkit\.)?JavascriptInterface\s+public\s+\w+\s+(\w+)\(/g)].map(m=>m[1]));
 for(const method of 'diskSampleBegin diskSampleAppend diskSampleCommit diskSampleAbort engineLoadCachedSample engineLoadWavBytes engineSpectrum engineClock engineScheduleSeq engineClearSeq engineRenderOfflineWav24 engineStretchPCM'.split(' '))assert.ok(exposed.has(method),method);
 for(const [,name] of java.matchAll(/native [\w\[\]]+ (\w+)\(/g))assert.ok(cpp.includes('Java_fr_pupitre_atelier_NativeEngine_'+name+'('),name);
});
