import assert from 'node:assert/strict';
import {test} from 'node:test';
const load=n=>import('../app/src/main/assets/www/js/'+n);
// The Android app keeps timers alive while its WebView is open.
const timer=global.setInterval;
global.setInterval=(...args)=>timer(...args).unref();
global.window=global;global.document=new EventTarget();
global.location={href:'http://localhost/',protocol:'http:'};
global.localStorage={getItem:()=>null,setItem(){}};
global.fetch=async()=>new Response('{}');
global.AudioBuffer=class {
 constructor({numberOfChannels=1,length,sampleRate=48000}){
  Object.assign(this,{numberOfChannels,length,sampleRate,duration:length/sampleRate});
  this.channels=Array.from({length:numberOfChannels},()=>new Float32Array(length));
 }
 getChannelData(i){return this.channels[i];}
 copyToChannel(data,ch){this.channels[ch].set(data);}
};
test('Lecture de trois pistes à deux couches avec filtre, LFO et boutons actifs',async()=>{
 const N=await load('native-audio.js'),t=new N.RecordingTransport(48000,'voice,meters,sleep,dfd55,dfdAdaptive');
 t.loadCachedSample=()=>({dfd:true,ok:true,channels:2,length:192000,sampleRate:48000,preloadFrames:7200});
 global.AudioContext=class extends N.NativeAudioContext{constructor(){super({},t)}};
 const A=await load('audio.js'),S=await load('samples.js'),I=await load('instruments.js');
 A.setEngine('hd');A.setPlaybackFidelity(false);A.setStage(false);A.setFinish(false);A.setAutoClarity(true);
 const c=A.ensureAudio(); await S.loadManifest();
 const key='pk_test',name='demo';
 I.registerInstrument({...I.inst('vln1'),id:key,pack:'x',sample:name,preset:'strings'});
 const r={id:'r0',file:'do.wav',sha256:'b'.repeat(64),frames:192000,sampleRate:48000,channels:2,root:60,lokey:36,hikey:84,art:'sus',lovel:0,hivel:127,seq:1,
  loopMode:'loop_sustain',loopStart:30000,loopEnd:156000,offset:0,authorAdsr:0,trigger:'attack',ampEnvelope:true,attack:.01,release:.25};
 const ctl=(p,i)=>({c:'c'+i,p,d:.5,lo:0,hi:p==='EXTRA_HZ_0'?12000:1});
 const r2={...r,id:'r1',file:'do2.wav',sha256:'a'.repeat(64),filterHz:8200,filterType:'lowpass_2pl',extraFilters:[{type:'lowpass_2pl',hz:6000,res:.7}],
 ctl:['EXTRA_HZ_0','ALFO_AMOUNT','FLFO_AMOUNT','LAYER_ON'].map(ctl),ampLfo:{frequency:2,depthLin:.02,span:.1},filterLfo:{frequency:3,depthHz:200,amount:0}};
 const meta={pack:'demo',mapped:true,bytes:105*1024*1024,importRole:'sustain',regions:[r,r2],keys:[60]};
 S.addManifest({demo:meta});
 for(const row of meta.regions)assert.ok((await S.loadPlaybackSample(c,name,row.id))?.nativeDisk);
 for(let n=0;n<3;n++){
  const bus='b'+n;
  A.setTrackControls(bus,{c0:.2,c1:0,c2:0,c3:0});
  const v=A.playNote(key,58+n*3,.05,.6,.8,{bus});
  assert.equal(v.group?.length,2);
  assert.ok(v.group.every(u=>u.mappedSources?.length===2));
  A.setTrackControls(bus,{c0:.8,c1:.8,c2:.8,c3:1});
 }
 const held=A.playNote(key,63,.01,120,.5,{bus:'solo',liveHeld:true});
 assert.equal(typeof held.group[0].pressureTimbre,'function');
 assert.equal(held.group[1].pressureTimbre,undefined);
 A.setBusPressure('solo',.45);
 for(const v of held.group)v.liveRelease(.35);
 assert.ok(held.group.every(v=>v.end<1.6));
 A.silence();
});
