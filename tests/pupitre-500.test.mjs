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
const {colors,SCENES,emotionConfig,nuance}=await load('emotion.js');
const {songEvents,autoEvents}=await load('daw/song.js');
const {mergeControllerTake}=await load('daw/controller-recording.js');
const part=()=>({id:'s',inst:'vla',vol:1,live:{inst:'vla',emotion:1,scene:'peak'},clips:[{start:0,len:10,notes:[{m:62,t:3,d:.5,v:.3},{m:64,t:4,d:1,v:1}]}]});
test('Neuf ambiances bornées et adaptées à la famille',()=>{
 assert.equal(Object.keys(SCENES).length,9);
 for(const scene of Object.keys(SCENES)){
  const s={family:'cordes',scene},a=colors(s,1);
  assert.ok(a.dry<1&&a.width>0&&a.vibrato>0);
  assert.equal(colors(s,0).dry,1);
  assert.equal(colors({...s,family:'claviers'},1).vibrato,0);
  assert.ok(Object.values(a).every(Number.isFinite));
 }
});
test('Lecture au milieu du morceau et automation au même instant',()=>{
 const t=part(),song={tracks:[t],bars:3};
 t.auto={emotion:[{b:0,v:0},{b:8,v:1}]};
 const e=songEvents(song,{from:4})[0];
 assert.equal(e.opts.emotional.amount,.5);
 assert.equal(autoEvents(song,4,8).find(e=>e.param==='emotion').value,.5);
 t.live.emotionBypass=true;
 assert.equal(songEvents(song)[0].opts.emotional,undefined);
 assert.ok(!autoEvents(song,0,8).some(e=>e.param==='emotion'));
});
test('Frisson, une octave au sommet et aucune doublure forcée après désactivation',()=>{
 const t=part(),song={tracks:[t],bars:3};
 t.clips[0].notes.push({m:67,t:4,d:1,v:1});
 const ev=songEvents(song);
 assert.equal(ev.filter(x=>x.opts.layer?.[0].emotionBass).length,1);
 assert.ok(ev[1].opts.emotional.chord&&!ev[1].opts.emotional.glide);
 t.live.frisson=false;
 assert.ok(!songEvents(song).some(x=>x.opts.layer?.[0].emotionBass));
});
test('Geste enregistré avec ancre, isolation des pistes et reprise après réouverture',()=>{
 const t=part();mergeControllerTake(t,[{trackId:'s',param:'emotion',b:2,v:.8,initial:.22},{trackId:'u',param:'emotion',b:3,v:.1},{trackId:'s',param:'emotion',b:5,v:3}]);
 assert.deepEqual(t.auto.emotion.map(e=>e.v),[.22,.8,1]);
 assert.equal(emotionConfig(JSON.parse(JSON.stringify(t)),'cordes').scene,'peak');
 assert.equal(emotionConfig({...t,type:'audio'}),null);
 assert.equal(emotionConfig({...t,live:undefined,auto:{}}),null);
});
test('Portamento expressif réservé aux petits intervalles suffisamment lents',()=>{
 const p={at:0,end:1,midi:60},glide=(m,gap)=>nuance(p,m,gap,1,.6,1,'drama').glide;
 assert.ok(glide(62,.65)&&!glide(62,.1)&&!glide(67,.65)&&!glide(62,1.3));
});
test('Jeu live, sélection des neuf scènes, curseur, apprentissage MIDI et désactivation',async()=>{
 class NodeStub extends EventTarget{
  constructor(tag){super();this.tag=tag;this.children=[];this.style={};this.classList={toggle(){}};}
  setAttribute(k,v){this[k]=k==='checked'?true:v;}
  append(...c){this.children.push(...c);}
  prepend(...c){this.children.unshift(...c);}
  replaceChildren(...c){this.children=c;}
  insertBefore(el,ref){this.children.splice(this.children.indexOf(ref),0,el);}
  walk(){return [this,...this.children.flatMap(n=>n.walk())];}
 }
 global.addEventListener=()=>{};global.Node=NodeStub;global.cancelAnimationFrame=()=>{};
 document.createElement=t=>new NodeStub(t);document.createTextNode=t=>Object.assign(new NodeStub('#text'),{textContent:String(t)});
 const {livePanel}=await load('daw/live-ui.js'),{inst}=await load('instruments.js');
 const t={id:'a',inst:'vla',live:{inst:'vla'}},moves=[];
 const root=livePanel({track:()=>t,instrument:inst(t.inst),meta:null,write:(k,v)=>t.live[k.slice(1)]=v,gesture:(...m)=>moves.push(m),commit:()=>{},onRecord:()=>{},onArt:()=>{}});
 const byLabel=label=>root.walk().find(n=>n['aria-label']===label);
 const scene=byLabel('Interprétation');
 for(const k of Object.keys(SCENES)){scene.value=k;scene.onchange();assert.equal(t.live.scene,k);}
 const input=byLabel('Live · Émotion');input.value='.87';input.dispatchEvent(new Event('input'));
 assert.deepEqual(moves.at(-1),['$emotion',.87,true]);
 const label=root.walk().find(n=>n.children.includes(input));
 label.children.find(n=>n.tag==='button').dispatchEvent(new Event('click'));
 root.midi({type:'cc',cc:1,val:.87});assert.equal(t.live.routes[1],'$emotion');
 const on=root.walk().find(n=>n.onchange&&n.type==='checkbox');
 on.checked=false;on.onchange();assert.equal(t.live.emotionBypass,true);root.destroy();
});
