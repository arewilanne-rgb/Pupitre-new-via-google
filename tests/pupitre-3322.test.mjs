import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../app/src/main/assets/www/js/audio.js',import.meta.url),'utf8');
const body=(a,b)=>code.slice(code.indexOf(a),code.indexOf(b,code.indexOf(a)));
const defer=Function(body('function deferForVoices','function trackTickGap')+';return deferForVoices')();
test('Réservation des voix : accord intact, fenêtre de fond conservée',()=>{
 assert.ok(defer(2.853,89,128,false,false));
 assert.ok(!defer(.64,80,128,false,false));
 assert.ok(defer(.64,128,128,false,false));
 assert.ok(!defer(.11,128,128,false,false));
 assert.ok(!defer(2.853,89,128,false,true));
 assert.ok(!defer(2.853,89,128,true,false));
 assert.ok(!defer(2.853,12,128,false,false));
});
test('Chœur épique : 12 notes à trois couches restent dans les 24 groupes de piste',()=>{
 const cuts=[],busVoices=new Map();
 const limit=Function('busVoices','recordCut','cutVoice','ctx','pickMusicalVictim','const POLY=24;'+body('function limitPolyphony','function voiceOut')+';return limitPolyphony')(busVoices,v=>cuts.push(v),()=>{},{currentTime:0},list=>list[0]);
 const stack=Function('playNote','instrument','opts','when','dur','vel','midi',body('  if (instrument.stack) {','  const t = Math.max(ctx.currentTime'))((id,m,t,d,v,o)=>{
 const list=limit('nappe',t,o.stackGroup);list.push({end:4,noteGroup:o.stackGroup});return o.legKey;
 },{stack:[{inst:'choeur'},{inst:'choeur',shift:-12},{inst:'choeursyn'}]}, {},0,3,.8,60);
 assert.equal(new Set(stack.group).size,3);
 for(let i=1;i<12;i++){const key=[];for(let k=0;k<3;k++)limit('nappe',0,key).push({end:4,noteGroup:key});}
 assert.equal(cuts.length,0);assert.equal(busVoices.get('nappe').length,36);
 assert.match(code,/opts\.stackGroup\|\|null, \{ midi, vel \}/);
});
globalThis.document??=new EventTarget();
const {proposeMix,applyMix}=await import('../app/src/main/assets/www/js/daw/automix.js');
function proposal(levels,options={}){
 const tracks=levels.map((level,i)=>({name:'Voix '+i,id:String(i),inst:'flute',vol:1,clips:[{start:0,len:4,notes:[{m:62,v:.8,t:0,d:1}]}],fx:[{id:'manual',type:'compressor'}]}));
 const data=levels.map(level=>({lufs:level,levels:[level],peak:level+9,active:[true],win:[{bands:[1,1,1,1,1,1,1]}]}));
 const song={tracks},roles=Object.fromEntries(tracks.map((t,i)=>[t.id,i?'harmony':'lead']));
 const mix=proposeMix(song,roles,{W:1,winBeats:4,tracks:data},{bankOf:()=>({db:0}),...options});
 return {song,...mix};
}
test('AutoMix • marge commune pour huit pistes et crêtes individuelles',()=>{
 const {per}=proposal(Array(8).fill(-14));let energy=0;
 for(const p of Object.values(per)){
  const gain=20*Math.log10(p.vol)+p.makeup;
  assert.ok(-5+gain<=-4+1e-6);
  energy+=10**((-14+gain)/10);
 }
 assert.ok(10*Math.log10(energy)<=-15+1e-6);
});
test('AutoMix • renfort local borné, aucune écriture de banque, effets manuels conservés',()=>{
 const {song,per}=proposal([-45,-50]);
 for(const p of Object.values(per)){assert.equal(p.bank,null);assert.equal(p.makeup,4);}
 for(let i=0;i<3;i++)applyMix(song,per);
 for(const t of song.tracks){assert.equal(t.fx.length,2);assert.equal(t.fx[0].id,'manual');assert.equal(t.fx[1].params.output,4);}
 assert.equal(proposal([-40],{localLift:false}).per[0].makeup,0);
});
test('AutoMix • silence et mesure invalide ne provoquent aucun renfort',()=>{
 assert.equal(Object.keys(proposal([-85,NaN]).per).length,0);
});
test('AutoMix • un accompagnement fort recule quand la mélodie atteint sa limite',()=>{
 const original=proposal([-29,-22]).per;assert.ok(original[1].leadReduction>0);
 const {per}=proposal([-35,-22]);
 const db=p=>p.lufs+20*Math.log10(p.vol)+p.makeup;
 assert.ok(db(per[0])-db(per[1])>=1.99);assert.equal(per[1].leadReduction,9);
 const second=proposal([-26,-22]).per;assert.ok(db(second[0])-db(second[1])>=3.99);
 assert.ok(per[1].leadReduction>0);
});
