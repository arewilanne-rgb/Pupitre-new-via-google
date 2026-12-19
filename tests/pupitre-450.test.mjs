import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.document??=new EventTarget();
globalThis.scheduler??={yield:()=>Promise.resolve()};
const root='../app/src/main/assets/www/js/';
const {NativeBounce}=await import(root+'native-audio.js');
const {createEffect}=await import(root+'fxrack.js');
const {routeStrip,unlinkStrip}=await import(root+'studio-bus.js');
const {sympatheticChanges}=await import(root+'sympathetic.js');
test('Accords de Do, Fa dièse et Ré bémol sous pédale',()=>{
 const notes=new Map([60,66,61].flatMap((base,i)=>[0,4,7].map(n=>[i+":"+n,{start:i,end:i+1,midi:base+n}])));
 assert.deepEqual(sympatheticChanges(notes,[{at:0,down:true}],0).map(e=>e.root),[60,66,61]);
});
test('Nouveaux processeurs et envois natifs',()=>{
 const c=new NativeBounce(48000,48000,{engineStreamBegin:true});
 const source=c.createGain(),b={strip:c.createGain()};
 routeStrip(c,b,c.destination,'cordes',{room:.2,roomModel:2,glue:true,opto:1,drive:.05},{dynamicKey:{sourceId:'a'},zdfHz:8900},null,()=>source);
 assert.equal(b.stripRoute.g.room.decay.value,1);
 unlinkStrip(b);
 for(const type of ['glue','dynstudio','fdn','mlimit','spaceverb','abyss']){
  const e=createEffect(c,type,{},{});if(type==='mlimit'){e.set({micro:'Doux −1,5 dB'});e.set({micro:'Transparent'});}
  e.stop();
 }
 c._flush();assert.ok(c._t.messages.length);
});
test('WAV par blocs, dernier bloc incomplet et crédits',async()=>{
 const length=98201,parts=[];let offset=0,i=0;
 const c=new NativeBounce(length,48000,{engineStreamBegin:()=>true,engineStreamPush:()=>true,engineStreamRender:()=>true,engineStreamRead:()=>Buffer.alloc(Math.min(32768,length-32768*i++)*6).toString('base64')});
 globalThis.AndroidBridge={beginExport:()=> 'ok',appendExport:(_,data,o)=>{assert.equal(offset,o);const part=Buffer.from(data,'base64');parts.push(part);offset+=part.length;return true;},finishExport:()=> 'ok',abortExport:()=>{}};
 try{
 c.beginStream({name:'Test.wav',progress:()=>{},credits:'Crédits'});
 c.createGain().connect(c.destination);
 const result=await c.startRendering(),file=Buffer.concat(parts);
 assert.equal(file.length,result.size);assert.equal(file.readUInt32LE(4),result.size-8);
 assert.equal(file.readUInt16LE(34),24);assert.equal(file.readUInt32LE(40),length*6);
 assert.equal(file.subarray(44+length*6,48+length*6).toString(),'LIST');
 }finally{delete globalThis.AndroidBridge;}
});
