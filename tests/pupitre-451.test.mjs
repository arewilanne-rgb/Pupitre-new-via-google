import test from 'node:test';
import assert from 'node:assert/strict';
import {observePeak,protectedBankDb,layerTrim,clearProtection,preferResident,noteDiskMiss,protectionStats} from '../app/src/main/assets/www/js/import-safety.js';
import {computeAutoMakeupGainDb} from '../app/src/main/assets/www/js/external-wave.js';
test('Un fort transitoire réel borne le gain malgré une crête statistique faible',()=>{
 assert.equal(computeAutoMakeupGainDb([{peakDb:-.1,peak98Db:-27,rmsDb:-34}]),0);
});
test('Banque installée, canal droit et gain auteur inclus, sans toucher au PCM',()=>{
 const ch=[new Float32Array([0,.04]),new Float32Array([0,-.99])];
 observePeak('test',{volume:6},{numberOfChannels:2,getChannelData:i=>ch[i]},false);
 const g=protectedBankDb('test',12);
 assert.ok(Math.abs(.99*10**((6+g)/20)-10**(-3/20))<.00001);
 assert.equal(protectedBankDb('test',-20),-20);
 assert.equal(ch[1][1],Math.fround(-.99));clearProtection('test');
 assert.equal(protectedBankDb('test',12),12);
});
test('Couches corrélées, fondus et couches muettes',()=>{
 assert.equal(layerTrim([1,1,1,1]),.25);
 assert.equal(layerTrim([.25,.75]),1);
 assert.equal(layerTrim([1,0,0]),1);
 assert.equal(layerTrim([0,0]),1);
 assert.equal(layerTrim([2,2]),.5);
});
test('Réserve disque bornée et promotion après incident',()=>{
 const c={supports:()=>true},r={frames:524288,channels:2};
 for(let i=0;i<20;i++)assert.ok(preferResident(c,'s'+i,r));
 assert.ok(!preferResident(c,'other',r));
 noteDiskMiss('other');assert.ok(preferResident(c,'other',r));
 assert.ok(preferResident(c,'other',r));assert.equal(protectionStats(c).residentBudgetUsed,84*1048576);
 assert.ok(!preferResident(c,'big',{frames:10000000,channels:2}));
});
