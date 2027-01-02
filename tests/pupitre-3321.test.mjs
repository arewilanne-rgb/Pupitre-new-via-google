import test from 'node:test';
import assert from 'node:assert/strict';
import {slidePlan,slideSource,joinDuration,retireTake} from '../app/src/main/assets/www/js/connected-notes.js';
import {heldEnvelopeAt} from '../app/src/main/assets/www/js/mapped-envelope.js';
const param=()=>({events:[],setValueAtTime(x,t){this.events.push([x,t])},linearRampToValueAtTime(x,t){this.events.push([x,t])},cancelAndHoldAtTime(){}});
test('Lié et notes rapides sans courbure',()=>{
 for(const delta of [-12,-3,0,2,7]){
 assert.equal(slidePlan('leg',delta,.5,1),null);
 assert.equal(slidePlan('port',delta,.1,1),null);
 assert.equal(slidePlan('port',delta,.5,.05),null);
 }
 assert.ok(joinDuration(.1,.06)<.03);
});
test('Portamento montant et descendant : unisson sur toute la transition',()=>{
 for(const delta of [-4,-2,-1,1,2,4]){
 const p=slidePlan('port',delta,.5,.5), a={detune:param()},b={detune:param()};
 slideSource(a,p,1,true);slideSource(b,p,1);
 for(let i=0;i<17;i++)assert.equal(a.detune.events[i][0],b.detune.events[i][0]+delta*100);
 assert.equal(b.detune.events.at(-1)[0],0);
 assert.ok(p.seconds<=.13);
 }
});
test('Grands sauts : approche subtile sur la note entrante sans glissando croisé dissonant',()=>{
 const p4=slidePlan('port',4,.6,.7),p5=slidePlan('port',5,.6,.7),p7=slidePlan('port',7,.6,.7),p12=slidePlan('port',12,.6,.7),p19=slidePlan('port',-19,.6,.7);
 assert.equal(p4.shared,true);
 assert.ok(Math.abs(p4.cents)>Math.abs(p5.cents)&&Math.abs(p5.cents)>=Math.abs(p7.cents)&&Math.abs(p7.cents)>=Math.abs(p12.cents));
 for(const p of [p5,p7,p12,p19]){
  assert.equal(p.oldCents,0,'La note sortante ne glisse plus en sens inverse sur les grands sauts');
  assert.equal(p.shared,false);
  assert.ok(Math.abs(p.cents)<=100,'Approche entrante bornée <= 1 demi-ton');
  const src={detune:param()};
  slideSource(src,p,1);assert.equal(src.detune.events.at(-1)[0],0);
 }
});
test('Raccord de niveaux et sortie de boucle, ADSR linéaire et Decent',()=>{
 for(const curve of [0,-100,100]){
 const g=param(),stops=[],src=()=>({stop(t){stops.push(t)}}),v={out:{gain:g},joinLevel:()=>.4,mappedSources:[src(),src()],joinMainEnd:1.02,end:3};
 const attack=u=>heldEnvelopeAt({delay:0,attack:.05,hold:.1,curves:[curve,0,0]},u*.05);
 retireTake(v,1,.05,attack,null);
 g.events.forEach(([x],i)=>assert.ok(Math.abs((x/.4)**2+attack(i/16)**2-1)<1e-8));
 assert.equal(stops[0],1.02);assert.ok(v.supersededByLegato);
 }
});
