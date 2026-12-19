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
     super({},new N.RecordingTransport(rate,'voice,meters,sleep'));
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
 A.setEngine('synth');A.setStage(false);A.setFinish(false);
 const c=A.ensureAudio();c.renderLength=48000;
 if(process.env.FEEL)for(let i=0;i<10;i++)A.setEmotionTrack({id:'stress'+i,inst:'vla',live:{inst:'vla',scene:'peak',emotion:1}});
 A.setVoiceLimit(128);
 for(let i=0;i<256;i++){
   A.playNote('vla',48+(i%17),i<128?.01:Number(process.argv[3]||.12),.85,.14,{bus:'stress'+(i%10)});
   if(i===127)console.log('first',A.activeVoices());
 }
 console.log('after',A.activeVoices(),A.audioStats(false).stolen);
 const pcm=(await c.startRendering()).getChannelData(0);
 let min=Infinity,peak=0,silent=0;
 for(let i=2880;i<38400;i+=960){
  let sum=0;for(let k=i;k<i+960;k++){sum+=pcm[k]**2;peak=Math.max(peak,Math.abs(pcm[k]));}
  if(sum===0)silent++;min=Math.min(min,Math.sqrt(sum/960));
 }
 console.log({min,peak,silent});assert.ok(Number.isFinite(peak)&&min>1e-6);
})().finally(()=>fs.rmSync(tmp,{recursive:true,force:true})).then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
