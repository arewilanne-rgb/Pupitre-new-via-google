import test from 'node:test';
import assert from 'node:assert/strict';
import {observePeak,protectedBankDb,downstreamGain,protectionStats,noteDiskMiss,onDiskRepair,preferResident} from '../app/src/main/assets/www/js/import-safety.js';
import {recordWindow} from '../app/src/main/assets/www/js/peak-watch.js';
test('Renfort manuel, AutoMix et mastering partagent la marge sans atténuation négative',()=>{
 const name='pk_ext_solo';
 const opt={mode:'manual',boost:true,track:'cello',...downstreamGain([{id:'am_old',type:'peq',params:{output:6}},{type:'peq',params:{output:9}}],[{type:'mlimit',params:{gain:4}},{type:'glue',on:false,params:{makeup:9}}])};
 assert.equal(opt.insertDb,6);assert.equal(opt.masterDb,4);
 // Banque non mesurée (défaut -6 dBFS <= -1 dBFS) : jamais de plafond négatif sur une demande positive
 assert.equal(protectedBankDb(name,18,opt),0);
 observePeak(name,{volume:0},{measurement:{peakDb:-12}},true);
 const g=protectedBankDb(name,18,opt);
 assert.equal(g,0);assert.equal(protectedBankDb(name,-20,opt),-20);
 const entry=protectionStats({}).banks.find(b=>b.track==='cello');
 assert.equal(entry.mode,'manual');assert.equal(entry.requested,-20);
 assert.equal(protectedBankDb('vla',4,opt),4);
});
test('29 alertes r41 déclenchent un seul transfert et conservent le plafond mémoire',async()=>{
 const ctx={state:'running',supports:()=>true};let calls=0;
 onDiskRepair(ctx,async id=>{calls++;return preferResident(ctx,id,{frames:3900000,channels:2});});
 for(let i=0;i<29;i++)noteDiskMiss('test/r41',ctx);
 await new Promise(resolve=>setTimeout(resolve,1));
 assert.equal(calls,1);assert.equal(protectionStats(ctx).repairs['test/r41'],'ready');
 assert.ok(protectionStats(ctx).residentBudgetUsed<=128*1048576);
});
test('Les crêtes des deux canaux ne se compensent pas',()=>{
 const p={peak:0,windows:0,overWindows:0};
 recordWindow(p,.1,1.21,3);recordWindow(p,.5,.5,4);
 assert.equal(p.peakAt,3);assert.equal(p.overWindows,1);assert.equal(p.peak,1.21);
});
