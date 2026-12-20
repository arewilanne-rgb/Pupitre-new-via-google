import {colors,nuance,SCENES,sceneProfile} from './emotion.js';
const pools=new WeakMap();
let harmonicCurve;
const connect=(...nodes)=>{for(let i=1;i<nodes.length;i++)nodes[i-1].connect(nodes[i]);};
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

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
// One continuous vibrato phase per desk, sculpted per scene and instrument archetype.
export function makeEmotionBus(ctx,id,config,economy=false){
 let pool=pools.get(ctx);if(!pool)pools.set(ctx,pool=new Set());
 const priority=emotionBusPriority(config);
 const higherCount=[...pool].filter(b=>b.priority>priority).length;
 const light=economy||higherCount>=4,full=!light&&higherCount<2;
 const nodes=[],osc=[],desks=[],tapGates=[],driftLfos=[],roomTaps=[],roomLps=[];
 const keep=n=>(nodes.push(n),n);
 const gain=v=>{const n=keep(ctx.createGain());n.gain.value=v;return n;};
 const eq=(type,hz,q=.76)=>{const n=keep(ctx.createBiquadFilter());n.type=type;n.frequency.value=hz;n.Q.value=q;n.gain.value=0;return n;};
 const lfo=(hz,dest,amp)=>{
  const o=keep(ctx.createOscillator()),depth=gain(amp);
  o.frequency.value=hz;connect(o,depth,dest);o.start();osc.push(o);return {osc:o,depth};
 };
 const initC=colors(config,config.amount);
 const input=gain(1),output=gain(1),
  body=eq('peaking',initC.bodyHz,initC.bodyQ),
  focus=eq('peaking',initC.focusHz,initC.focusQ),
  air=eq('highshelf',initC.airHz),
  veil=eq('lowpass',initC.veilHz,.707),
  arc=eq('highshelf',3600),
  resonance=eq('peaking',220,2.1),
  dry=gain(1),surge=gain(1),hall=gain(0),bloom=gain(1),width=gain(0),open=gain(1);
 connect(input,body,focus,air,veil,arc,resonance,dry,surge,output);
 const motion=gain(0),vib=gain(0);
 let seed=17;for(const c of String(id))seed=(seed*31+c.charCodeAt(0))>>>0;
 const vibMain=lfo(initC.vibRate+(seed%9-4)*.035,motion,1);
 const vibSub=!light?lfo(initC.vibRate*1.14+(seed%5)*.025,motion,.14):null;
 motion.connect(vib);
 const tone=gain(0);
 if(!light){
  // Residual only. Preserve the dry fundamental, reject DC, and band-limit highs so bright strings stay silky.
  const pad=gain(.25),sh=keep(ctx.createWaveShaper()),hp=eq('highpass',140,-3),lp=eq('lowpass',4600,-3);
  harmonicCurve??=Float32Array.from({length:4097},(_,i)=>{
   const x=(i/2048-1)*4;return (.75*x*x-.48*x*x*x)/(1+2*x*x);
  });
  sh.curve=harmonicCurve;sh.oversample='2x';connect(input,pad,sh,hp,lp,tone,output);
 }
 const sides=eq('highpass',155,-3);connect(input,sides,width,open);
 const taps=light?2:full?6:4;
 for(let i=0;i<taps;i++){
  const delay=keep(ctx.createDelay(.09)),pan=keep(ctx.createStereoPanner());
  const d=.010+i*.0044+((seed+i*37)%17)*.00014;
  delay.delayTime.value=d;pan.pan.value=(i%2?1:-1)*(.35+Math.floor(i/2)*.24);
  const baseAmt=i<2?.32:i<4?.25:.18;
  const a=gain(baseAmt),entry=gain(1);
  const tapLp=eq('lowpass',7900-i*645,-3);
  connect(open,delay,tapLp,pan,entry,a,output);
  const baseRatio=1+i*.21+(seed%7)*.03;
  const dLfo=lfo(initC.driftHz*baseRatio,delay.delayTime,.00085+.00008*i);
  driftLfos.push({osc:dLfo.osc,ratio:baseRatio});
  if(!light)lfo(4.64+i*.18,delay.delayTime,.000055);
  desks.push(entry);
  tapGates.push({node:a,base:baseAmt});
 }
 const roomInput=eq('highpass',165,-3);
 connect(input,roomInput,bloom,hall);
 for(const [d,p]of [[initC.tapL,-.78],[initC.tapR,.81]]){
  const tap=keep(ctx.createDelay(.12)),pan=keep(ctx.createStereoPanner()),lp=eq('lowpass',initC.tapLp,-3);
  tap.delayTime.value=d;pan.pan.value=p;connect(hall,tap,lp,pan,gain(.46),output);
  roomTaps.push(tap);roomLps.push(lp);
 }
 const fdn=!light&&ctx.supports?.('studio45')?keep(ctx.studioProcessor('room')):null;
 if(fdn){fdn.motion.value=initC.fdnMotion;connect(hall,fdn,gain(.80),output);}
 let last=null,lastPulse=-10,pressure=1,activeColors=initC;
 const dynamic=[resonance.gain,motion.gain,arc.gain,surge.gain,bloom.gain,open.gain,veil.frequency,...desks.map(n=>n.gain)];
 const target=(p,v,t,tau)=>p.setTargetAtTime(v,t,tau);
 function setActiveTaps(count,t=ctx.currentTime){
  tapGates.forEach((g,i)=>{
   const val=i<count?g.base:0;
   try{target(g.node.gain,val,t,.06);}catch(_){}
  });
 }
 function apply(value,t=ctx.currentTime,mode='live'){
  const c=colors(config,value);
  activeColors=c;
  if(mode==='live'&&(!config.frisson||value===0)){
   resonance.gain.cancelScheduledValues(t);target(resonance.gain,0,t,.045);
   surge.gain.cancelScheduledValues(t);target(surge.gain,1,t,.045);
  }
  const put=(p,v)=>{
   if(!p)return;
   if(mode==='ramp')p.linearRampToValueAtTime(v,t);
   else if(mode==='start'){p.cancelScheduledValues(t);p.setValueAtTime(v,t);}
   else{if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(t);else p.cancelScheduledValues(t);target(p,v,t,.055);}
  };
  // Sculpt EQ silhouette & felt veil specifically for this (scene, instrumentArchetype) pair
  put(body.frequency,c.bodyHz);put(body.Q,c.bodyQ);put(body.gain,c.warmth);
  put(focus.frequency,c.focusHz);put(focus.Q,c.focusQ);put(focus.gain,c.presence);
  put(air.frequency,c.airHz);put(air.gain,c.air);
  put(veil.frequency,c.veilHz);
  // Harmonic sheen, stereo halo, room send, peak-safe dry compensation, vibrato depth
  put(tone.gain,c.harmonics);put(hall.gain,c.room);put(width.gain,c.width);
  put(dry.gain,c.dry);put(vib.gain,c.vibrato);
  // Scene-tailored vibrato & chorus drift speeds
  put(vibMain.osc.frequency,c.vibRate+(seed%9-4)*.035);
  if(vibSub)put(vibSub.osc.frequency,c.vibRate*1.14+(seed%5)*.025);
  driftLfos.forEach(d=>put(d.osc.frequency,c.driftHz*d.ratio));
  // Scene-tailored early reflection geometry and tone
  if(roomTaps[0])put(roomTaps[0].delayTime,c.tapL);
  if(roomTaps[1])put(roomTaps[1].delayTime,c.tapR);
  roomLps.forEach(lp=>put(lp.frequency,c.tapLp));
  // FDN studio room tail and shimmer
  if(fdn){
   put(fdn.decay,c.fdnDecay);
   put(fdn.high,c.fdnHigh);
   if(fdn.motion)put(fdn.motion,c.fdnMotion);
  }
 }
 function reset(){
  const time=ctx.currentTime;
  for(const p of dynamic){
   p.cancelScheduledValues(time);
   target(p,p===veil.frequency?activeColors.veilHz:p===resonance.gain||p===motion.gain||p===arc.gain?0:1,time,.04);
  }
  last=null;lastPulse=-10;apply(config.amount,time);
 }
 function perform(midi,at,dur,velocity,n,overload,chord){
  const P=sceneProfile(config.scene);
  const gap=last?at-last.at:10;
  const leap=last&&midi-last.midi>=5&&velocity>.66?.58:0;
  const crest=config.frisson&&last&&gap>.035&&gap<1.8?Math.min(1,Math.max(velocity>.74?Math.max(0,velocity-last.vel)*3.8:0,leap)):0;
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
  target(resonance.gain,(1.7+P.duckDb*.7)*kick,at,.08);
  if(kick>0)target(resonance.gain,0,at+Math.min(.72,dur),.26);
  // Scene-tailored vibrato onset delay (e.g. Richter/Fragile sigh in late; Drama/Peak bloom immediately)
  const rest=n.connected?.52:.02;
  target(motion.gain,rest,at,.04);
  const vibDelay=Number.isFinite(n.vibDelay)?n.vibDelay:P.vibDelay;
  const vibPeak=Number.isFinite(n.vibPeak)?n.vibPeak:P.vibPeak;
  target(motion.gain,dur<.2?.12:vibPeak,at+Math.min(dur*.55,vibDelay),.20);
  // Dynamic felt veil filter breathes open with phrase intensity, velocity, and Frisson climax
  const openVeil=clamp(activeColors.veilHz+(n.filterLift||0)+kick*2200,1950,18500);
  target(veil.frequency,openVeil,at,n.connected?.07:.09);
  // Expressive arc & swell
  target(arc.gain,n.shine,at,.05);
  target(arc.gain,n.shine+n.swell*.96,at+.18,.28);
  target(surge.gain,1-(.12+P.duckDb*.08)*kick-.04*n.swell,at,.032);
  target(bloom.gain,1+.85*kick+(n.ending?.40*n.amount:0),at,.15);
  target(open.gain,pressure*(1+.44*kick),at,.09);
  desks.forEach((g,i)=>{
   target(g.gain,n.connected?.94:.72,at,.006);
   target(g.gain,1,at+.012+.002*i,.018+i*.009);
  });
  if(dur<60){
   target(arc.gain,-.72*n.amount,at+Math.max(.19,dur),.24);
   target(veil.frequency,activeColors.veilHz,at+Math.max(.20,dur),.28);
   target(motion.gain,.18,at+dur,.20);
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
