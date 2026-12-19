// Host regression. Replays the app's native commands with tools/render.cpp.
// PWA_RENDER points to the host binary. Optional argument: www from the comparison APK.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const www = path.resolve(process.argv[2] || path.join(__dirname,'../app/src/main/assets/www'));
const load = name => import(pathToFileURL(path.join(www,'js',name)));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pupitre-render-'));
global.window = global;
global.document = new EventTarget();
global.location = {href:'http://localhost/',protocol:'http:'};
global.localStorage = {getItem:()=>null,setItem(){}};
global.fetch = async url => {
  const f = path.join(www, new URL(url,location.href).pathname);
  return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null,{status:404});
};
class TestBuffer {
  constructor({numberOfChannels=1,length,sampleRate=48000}){
    Object.assign(this,{numberOfChannels,length,sampleRate,duration:length/sampleRate});
    this.channels=Array.from({length:numberOfChannels},()=>new Float32Array(length));
  }
  getChannelData(i){return this.channels[i];}
  copyToChannel(data,ch){this.channels[ch].set(data);}
}
global.AudioBuffer=TestBuffer;
(async()=>{
 const N=await load('native-audio.js');
 class HostContext extends N.NativeAudioContext {
   constructor(channels=2,length=48000,rate=48000){
     super({},new N.RecordingTransport(rate,'voice,meters,sleep,studio45,tplimiter,transient'));
     this.renderLength=length;this.channels=channels;
   }
   async startRendering(){
     this._flush();
     const log=path.join(tmp,'commands'), out=path.join(tmp,'pcm');
     fs.writeFileSync(log,this._t.log());
     execFileSync(process.env.PWA_RENDER,[log,String(this.renderLength),out,String(this.sampleRate)]);
     const bytes=fs.readFileSync(out), samples=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
     const b=this.createBuffer(2,this.renderLength,this.sampleRate);
     for(let ch=0;ch<2;ch++)b.getChannelData(ch).set(samples.subarray(ch*b.length,(ch+1)*b.length));
     return b;
   }
 }
 global.AudioContext=class extends HostContext {constructor(){super();}};
 global.OfflineAudioContext=HostContext;
 const A=await load('audio.js'), FX=await load('fx.js'), assets=await load('daw/assets.js');
 const {makeEmotionBus}=await load('emotion-bus.js');
 function analyze(b){
  const l=b.getChannelData(0),r=b.getChannelData(1);
  let peak=0,power=0,side=0,tail=0;
  for(let i=0;i<l.length;i++){
   peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));
   power+=l[i]**2+r[i]**2;side+=(l[i]-r[i])**2;
   if(i>2*48000)tail+=l[i]**2;
  }
  assert.ok(Number.isFinite(peak)&&peak<1&&peak>.001);
  return {peak,rms:Math.sqrt(power/(2*l.length)),side:Math.sqrt(side/l.length),tail};
 }
 async function play(amount){
  const c=new HostContext(2,48000*3,48000);
  const g=makeEmotionBus(c,'solo',{amount,scene:'peak',family:'cordes',frisson:true});
  const src=c.createBufferSource(),b=c.createBuffer(1,86400,48000),l=b.getChannelData(0);
  for(let i=0;i<l.length;i++){
   const x=i*Math.PI*440/48000;
   l[i]=.29*(Math.sin(x)+.29*Math.sin(2*x)+.13*Math.sin(3*x))*Math.min(1,i/1200,(l.length-i)/2400);
  }
  src.buffer=b;src.connect(g.input);g.vib.connect(src.detune);g.output.connect(c.destination);
  src.start(.05);
  g.perform(57,.05,.79,.38);g.perform(59,.82,.59,.56);g.perform(60,1.4,.46,.99);
  g.apply(amount,.95,'ramp');
  const a=analyze(await c.startRendering());console.log({amount,...a});g.stop();
  return a;
 }
 const dry=await play(0),wet=await play(1);
 assert.ok(dry.side<1e-6&&wet.side>.001&&wet.tail>1e-7&&wet.rms<1.24*dry.rms);
 A.setEngine('synth');A.setStage(false);A.setFinish(false);
 const c=A.ensureAudio();c.renderLength=144000;
 A.setEmotionTrack({id:'feel',inst:'vla',live:{inst:'vla',emotion:.8,scene:'hero'}});
 for(let i=0;i<4;i++)A.playNote('vla',59+i,.05+i*.46,.5,.5+i*.14,{bus:'feel'});
 console.log('track',analyze(await c.startRendering()));
})().finally(()=>fs.rmSync(tmp,{recursive:true,force:true})).then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
