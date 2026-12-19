import {colors,nuance,SCENES} from './emotion.js';
const pools=new WeakMap();
let harmonicCurve;
const connect=(...nodes)=>{for(let i=1;i<nodes.length;i++)nodes[i-1].connect(nodes[i]);};
// 5.5 (Lot 1 item 5) : priorité musicale pour l'allocation des ressources (soliste/mélodie d'abord,
// indépendamment de l'ordre de création des bus).
export function emotionBusPriority(config={}){
 let p=1;
 if(config.role==='lead')p+=4;
 else if(config.role==='counter')p+=2;
 if(config.solo)p+=3;
 if(['cordes','voix','bois'].includes(config.family))p+=1;
 if(Number.isFinite(config.priority))p+=config.priority;
 p+=Math.max(0,Math.min(1,Number(config.amount)||0));
 return p;
}
// Rééquilibre doucement la charge des bus du contexte selon leur priorité musicale (sans saut brutal).
export function rebalanceEmotionPool(ctx){
 const pool=pools.get(ctx);
 if(!pool||!pool.size)return;
 const ranked=[...pool].sort((a,b)=>b.priority-a.priority||String(a.id).localeCompare(String(b.id)));
 const now=ctx.currentTime||0;
 ranked.forEach((bus,rank)=>{
  const activeTaps=rank<2?bus.taps:rank<4?Math.min(4,bus.taps):Math.min(2,bus.taps);
  bus.setActiveTaps?.(activeTaps,now);
 });
}
// One continuous vibrato phase per desk, even across a bow change.
export function makeEmotionBus(ctx,id,config,economy=false){
 let pool=pools.get(ctx);if(!pool)pools.set(ctx,pool=new Set());
 const priority=emotionBusPriority(config);
 const higherCount=[...pool].filter(b=>b.priority>priority).length;
 const light=economy||higherCount>=4,full=!light&&higherCount<2;
 const nodes=[],osc=[],desks=[],tapGates=[];
 const keep=n=>(nodes.push(n),n);
 const gain=v=>{const n=keep(ctx.createGain());n.gain.value=v;return n;};
 const eq=(type,hz,q=.76)=>{const n=keep(ctx.createBiquadFilter());n.type=type;n.frequency.value=hz;n.Q.value=q;n.gain.value=0;return n;};
 const lfo=(hz,dest,amp)=>{
  const o=keep(ctx.createOscillator()),depth=gain(amp);
  o.frequency.value=hz;connect(o,depth,dest);o.start();osc.push(o);return depth;
 };
 const input=gain(1),output=gain(1),body=eq('peaking',config.family==='cuivres'?310:config.family==='claviers'?215:165),
  focus=eq('peaking',config.family==='cordes'?2450:3150),air=eq('highshelf',9200),arc=eq('highshelf',3600),resonance=eq('peaking',220,2.1),
  dry=gain(1),surge=gain(1),hall=gain(0),bloom=gain(1),width=gain(0),open=gain(1);
 connect(input,body,focus,air,arc,resonance,dry,surge,output);
 const motion=gain(0),vib=gain(0);
 let seed=17;for(const c of String(id))seed=(seed*31+c.charCodeAt(0))>>>0;
 lfo(4.86+seed%11*.045,motion,1);if(!light)lfo(5.52+seed%7*.027,motion,.15);
 motion.connect(vib);
 const tone=gain(0);
 if(!light){
  // Residual only. Preserve the dry fundamental and reject DC below the partials.
  const pad=gain(.25),sh=keep(ctx.createWaveShaper()),hp=eq('highpass',140,-3);
  harmonicCurve??=Float32Array.from({length:4097},(_,i)=>{
   const x=(i/2048-1)*4;return (.75*x*x-.48*x*x*x)/(1+2*x*x);
  });
  sh.curve=harmonicCurve;sh.oversample='2x';connect(input,pad,sh,hp,tone,output);
 }
 const sides=eq('highpass',155,-3);connect(input,sides,width,open);
 const taps=light?2:full?6:4;
 for(let i=0;i<taps;i++){
  const delay=keep(ctx.createDelay(.085)),pan=keep(ctx.createStereoPanner());
  const d=.011+i*.0042+((seed+i*37)%17)*.00014;
  delay.delayTime.value=d;pan.pan.value=(i%2?1:-1)*(.35+Math.floor(i/2)*.24);
  const baseAmt=i<2?.34:i<4?.27:.2;
  const a=gain(baseAmt),entry=gain(1);
  connect(open,delay,eq('lowpass',7900-i*645,-3),pan,entry,a,output);
  const hz=.21+i*.046+seed%9*.01;
  lfo(hz,delay.delayTime,.00095+.00007*i);
  if(!light)lfo(4.64+i*.18,delay.delayTime,.000065);
  desks.push(entry);
  tapGates.push({node:a,base:baseAmt});
 }
 const roomInput=eq('highpass',170,-3);
 connect(input,roomInput,bloom,hall);
 for(const [d,p]of [[.024,-.78],[.039,.81]]){
  const tap=keep(ctx.createDelay(.1)),pan=keep(ctx.createStereoPanner());
  tap.delayTime.value=d;pan.pan.value=p;connect(hall,tap,eq('lowpass',5500,-3),pan,gain(.49),output);
 }
 const fdn=!light&&ctx.supports?.('studio45')?keep(ctx.studioProcessor('room')):null;
 if(fdn){fdn.motion.value=.55;connect(hall,fdn,gain(.78),output);}
 let last=null,lastPulse=-10,pressure=1;
 const dynamic=[resonance.gain,motion.gain,arc.gain,surge.gain,bloom.gain,open.gain,...desks.map(n=>n.gain)];
 const target=(p,v,t,tau)=>p.setTargetAtTime(v,t,tau);
 function setActiveTaps(count,t=ctx.currentTime){
  tapGates.forEach((g,i)=>{
   const val=i<count?g.base:0;
   try{target(g.node.gain,val,t,.06);}catch(_){}
  });
 }
 function apply(value,t=ctx.currentTime,mode='live'){
  const c=colors(config,value);
  if(mode==='live'&&(!config.frisson||value===0)){
   resonance.gain.cancelScheduledValues(t);target(resonance.gain,0,t,.045);
   surge.gain.cancelScheduledValues(t);target(surge.gain,1,t,.045);
  }
  const put=(p,v)=>{
   if(mode==='ramp')p.linearRampToValueAtTime(v,t);
   else if(mode==='start'){p.cancelScheduledValues(t);p.setValueAtTime(v,t);}
   else{if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(t);else p.cancelScheduledValues(t);target(p,v,t,.045);}
  };
  put(body.gain,c.warmth);put(focus.gain,c.presence);put(air.gain,c.air);
  put(tone.gain,c.harmonics);put(hall.gain,c.room);put(width.gain,c.width);
  put(dry.gain,c.dry);put(vib.gain,c.vibrato);
  if(fdn){
   put(fdn.decay,config.scene==='cathedral'?4.2:1.13+1.62*SCENES[config.scene][4]);
   put(fdn.high,config.scene==='dark'?.3:.56);
  }
 }
 function reset(){
  const time=ctx.currentTime;
  for(const p of dynamic){p.cancelScheduledValues(time);target(p,p===resonance.gain||p===motion.gain||p===arc.gain?0:1,time,.035);}
  last=null;lastPulse=-10;apply(config.amount,time);
 }
 function perform(midi,at,dur,velocity,n,overload,chord){
  const gap=last?at-last.at:10;
  const crest=config.frisson&&last&&gap>.035&&gap<1.6&&velocity>.81?Math.min(1,Math.max(0,velocity-last.vel)*3.6):0;
  // Re-evaluate articulation in seconds after the tempo map has been applied.
  chord=!!(chord||n?.chord||gap<.035);
  n=nuance(last,midi,at,dur,velocity,n?.amount??config.amount,config.scene,chord,n?.ending||false,n?.climax??crest,!!config.detached);
  if(at<lastPulse+.028){if(last)last.chord=true;return n;}
  last={at,midi,end:at+dur,vel:velocity,chord};lastPulse=at;
  const kick=config.frisson?n.climax*n.amount:0;
  pressure=overload?.45:1;
  for(const p of dynamic){if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(at);else p.cancelScheduledValues(at);}
  if(kick>0){
   resonance.frequency.cancelScheduledValues(at);
   target(resonance.frequency,Math.max(80,Math.min(1250,440*2**((midi-69)/12)*1.4983)),at,.045);
  }
  target(resonance.gain,1.9*kick,at,.08);
  if(kick>0)target(resonance.gain,0,at+Math.min(.62,dur),.24);
  const rest=n.connected?.58:.04;
  target(motion.gain,rest,at,.04);
  target(motion.gain,dur<.2?.1:.95,at+(n.connected?.045:.14),.21);
  target(arc.gain,n.shine,at,.052);
  target(arc.gain,n.shine+n.swell*.82,at+.18,.29);
  target(surge.gain,1-.10*kick-.03*n.swell,at,.032);
  target(bloom.gain,1+.65*kick+(n.ending?.3*n.amount:0),at,.16);
  target(open.gain,pressure*(1+.32*kick),at,.1);
  desks.forEach((g,i)=>{
   target(g.gain,n.connected?.94:.72,at,.006);
   target(g.gain,1,at+.012+.002*i,.018+i*.009);
  });
  if(dur<60){
   target(arc.gain,-.72*n.amount,at+Math.max(.19,dur),.24);
   target(motion.gain,.2,at+dur,.19);
   target(bloom.gain,1,at+dur+.2,.36);
  }
  return n;
 }
 function stop(){
  for(const o of osc)try{o.stop();}catch{}
  for(const n of nodes)try{n.disconnect();}catch{}
  pool.delete(api);
  rebalanceEmotionPool(ctx);
 }
 const api={id,input,output,vib,perform,reset,apply,stop,taps,priority,setActiveTaps,configure(c,mode){
  config=c;api.priority=emotionBusPriority(c);apply(c.amount,ctx.currentTime,mode);rebalanceEmotionPool(ctx);
 }};
 pool.add(api);rebalanceEmotionPool(ctx);apply(config.amount,ctx.currentTime,'start');return api;
}
