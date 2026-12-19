import {NativeAudioContext,RecordingTransport} from '../app/src/main/assets/www/js/native-audio.js';
import {writeFileSync, readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
const tmp=mkdtempSync(tmpdir()+'/accord-');
try{
 for(const guard of [false,true]){
  const t=new RecordingTransport(48000,'studio45,tplimiter'),ctx=new NativeAudioContext({},t);
  const input=ctx.createGain(),n=guard?ctx.createTruePeakLimiter():ctx.createGain();
  if(guard){n.ceiling.value=-4;n.release.value=.095;}
  input.connect(n);n.connect(ctx.destination);
  for(const f of [130.81,196,261.63,329.63,392,523.25]){
   const src=ctx.createOscillator(),v=ctx.createGain();v.gain.value=.65;src.frequency.value=f;
   src.connect(v);v.connect(input);src.start(.02);src.stop(.91);
  }
  ctx._flush();writeFileSync(tmp+'/in',t.log());
  execFileSync(process.env.PWA_RENDER,[tmp+'/in','48000',tmp+'/out','48000']);
  const b=readFileSync(tmp+'/out'),pcm=new Float32Array(b.buffer,b.byteOffset,b.length/4);
  let peak=0;for(const x of pcm)peak=Math.max(peak,Math.abs(x));
  console.log({guard,peak,dBFS:20*Math.log10(peak)});
  assert.ok(guard?(peak>.3&&peak<=.631):peak>1);
 }
}finally{rmSync(tmp,{recursive:true,force:true});}
