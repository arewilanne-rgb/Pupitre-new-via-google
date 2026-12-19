import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {authoredEnvelopeMask,importedEnvelope,importedVoicing} from '../app/src/main/assets/www/js/import-profile.js';
import {canStreamRegion,diskLoop,getDiskSample,loadDiskSample} from '../app/src/main/assets/www/js/disk-samples.js';
import {BridgeTransport} from '../app/src/main/assets/www/js/native-audio.js';
import {sympatheticChanges} from '../app/src/main/assets/www/js/sympathetic.js';

globalThis.scheduler ??= {yield:()=>setImmediate()};

const region={id:'r0',file:'test.wav',sha256:'a'.repeat(64),frames:120000,sampleRate:48000,channels:2,
  loopMode:'loop_sustain',loopStart:30000,loopEnd:96000,offset:45000};
const pack={pack:'demo',mapped:true,bytes:105*1024*1024,importRole:'sustain'};

test('Un chargement disque ne remplace ni le buffer PCM d’export ni le fondu de boucle',async()=>{
  assert.equal(canStreamRegion({...pack,bytes:15*1024*1024-1},region),false);
  assert.equal(canStreamRegion({...pack,bytes:15*1024*1024},region),true);
  assert.equal(canStreamRegion(pack,{...region,wavPadding:1}),false);
  assert.equal(canStreamRegion(pack,{...region,loopCrossfade:10000}),false);
  assert.deepEqual(diskLoop(region),{start:30000,end:96000,fade:1200,linear:false});
  let opened=0;
  const ctx={supports:cap=>cap==='dfd55',async openDiskSample(row,loop){
    opened++;
    assert.equal(row.offset,45000);
    assert.equal(loop.start,30000);
    return {duration:2.5};
  }};
  const readBlob=()=>assert.fail('No blob read on a disk cache hit');
  const [a,b]=await Promise.all([loadDiskSample(ctx,'demo/r0',pack,region,readBlob,10),
    loadDiskSample(ctx,'demo/r0',pack,region,readBlob,1)]);
  assert.equal(a,b);
  assert.equal(opened,1);
  assert.equal(a.mappedLoop.start,31200);
  assert.equal(getDiskSample(ctx,'demo/r0',{...region}),null);
  assert.equal(getDiskSample({...ctx},'demo/r0',region),null);
});

test('Le transfert de fichier est découpé et le cache existant ne réécrit rien',async()=>{
  const bytes=new Uint8Array(192*1024+16).fill(13), transferred=[];
  let aborted=0,committed=0;
  const bridge=new BridgeTransport({
    diskSampleBegin:()=> 'token',
    diskSampleAppend:(token,base64)=>{assert.equal(token,'token');transferred.push(Buffer.from(base64,'base64'));return true;},
    diskSampleAbort:()=>aborted++,
    diskSampleCommit:()=>{committed++;return true;},
  });
  assert.equal(await bridge.cacheDiskSample(region.sha256,()=>new Blob([bytes]),()=>true),true);
  assert.deepEqual(transferred.map(chunk=>chunk.length),[192*1024,16]);
  assert.deepEqual(Buffer.concat(transferred),Buffer.from(bytes));
  assert.equal(committed,1);
  assert.equal(aborted,1);
  bridge.b.diskSampleBegin=()=> 'ready';
  assert.equal(await bridge.cacheDiskSample(region.sha256,()=>new Blob([bytes]),()=>true),true);
  assert.equal(transferred.length,2);
});

test('Les gabarits complètent seulement les paramètres d’enveloppe absents',()=>{
  const env={attack:.001,hold:0,decay:0,sustain:.7,release:.05,delay:0};
  const mask=authoredEnvelopeMask({attack:.001,sustain:.7},[['attack'],['decay'],['sustain'],['release']]);
  const voice=importedVoicing(pack);
  const result=importedEnvelope(env,{authorAdsr:mask,art:'sus'},voice);
  assert.deepEqual(result,{...env,decay:.26,release:.28});
  assert.equal(importedEnvelope(env,{authorAdsr:0,trigger:'release'},voice),env);
  assert.equal(importedEnvelope(env,{authorAdsr:0,ctl:[{p:'ENV_ATTACK'}]},voice),env);
  assert.equal(importedEnvelope(env,{art:'sus'},voice),env);
});

test('La résonance suit trois hauteurs distinctes et les transitions de pédale',()=>{
  const notes=new Map([
    ['c',{midi:60,start:0,end:3}],['c-second-mic',{midi:60,start:0,end:3}],
    ['e',{midi:64,start:0,end:3}],['g',{midi:67,start:1,end:2}],
  ]);
  assert.deepEqual(sympatheticChanges(notes,[{at:2.5,down:true},{at:3.5,down:false}],0)
    .map(p=>[p.at,p.gain]),[[0,0],[1,.027],[2,0],[2.5,.042],[3.5,0]]);
});
