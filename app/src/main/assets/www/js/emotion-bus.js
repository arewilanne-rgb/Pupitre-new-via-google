import {colors,nuance,sceneProfile} from './emotion.js';
const pools=new WeakMap();
let woodWarmthCurve;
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

// 5.5.5 : Organic Acoustic Staging & Expressive Emotion Bus.
// Replaces the synthetic 6-tap modulated chorus, buzzing x^2-x^3 waveshaper, and resonant fifth-ping
// with: (1) true prime-spaced acoustic early reflections with natural wall damping & microscopic air
// convection only, (2) pure smooth wood-body sympathetic warmth, (3) dynamic air-tilt veil that opens
// with bow/breath intensity, (4) chord-aware human vibrato, and (5) native FDN or silky diffused tail.
export function makeEmotionBus(ctx,id,config,economy=false){
 let pool=pools.get(ctx);if(!pool)pools.set(ctx,pool=new Set());
 const priority=emotionBusPriority(config);
 const higherCount=[...pool].filter(b=>b.priority>priority).length;
 const light=economy||higherCount>=4,full=!light&&higherCount<2;
 const nodes=[],osc=[],desks=[],tapGates=[],earlyTaps=[],earlyLps=[],driftLfos=[],roomTaps=[],roomLps=[],tailFbs=[],tailLps=[];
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
  // Smooth low-Q acoustic air-absorption rolloff (0.52 ≈ gentle 1-pole character, never harsh/plastic)
  veil=eq('lowpass',initC.veilHz,.52),
  arc=eq('highshelf',3400),
  // Broad sympathetic wood-body bloom (Q=0.85, centered on acoustic chest/soundboard, never a synthetic formant ping)
  resonance=eq('peaking',Math.round(initC.bodyHz*1.18),.85),
  dry=gain(1),surge=gain(1),hall=gain(0),bloom=gain(1),width=gain(0),open=gain(1);
 connect(input,body,focus,air,veil,arc,resonance,dry,surge,output);

 // Expressive human-scale vibrato (automatically suppressed on chords and very short notes in perform())
 const motion=gain(0),vib=gain(0);
 let seed=17;for(const c of String(id))seed=(seed*31+c.charCodeAt(0))>>>0;
 const vibMain=lfo(initC.vibRate+(seed%9-4)*.03,motion,1);
 const vibSub=!light?lfo(initC.vibRate*1.11+(seed%5)*.02,motion,.10):null;
 motion.connect(vib);

 // Ultra-clean acoustic wood/tape warmth: gentle odd-symmetric soft saturation strictly band-limited to
 // chest/low-mid wood resonance (130–1900 Hz) so sustained chords stay 100% pure with zero fizz or IMD.
 const tone=gain(0);
 if(!light){
  const pad=gain(.35),sh=keep(ctx.createWaveShaper()),hp=eq('highpass',130,.707),lp=eq('lowpass',1900,.707);
  woodWarmthCurve??=Float32Array.from({length:4097},(_,i)=>{
   const x=(i/2048-1)*3;
   return Math.tanh(x*1.15)-x*.92;
  });
  sh.curve=woodWarmthCurve;sh.oversample='2x';
  connect(input,pad,sh,hp,lp,tone,output);
 }

 // True Acoustic Early Reflection Stage (floor, left/right side walls, ceiling, rear gallery).
 // Prime-spaced acoustic timings scaled by scene roomScale, natural HF wall damping, and microscopic
 // air convection (<= 0.045 ms) — ZERO chorus flanging, ZERO comb-filter metallic wash.
 const earlySpecs=[
  [.0137,-.62,.34,1.00, 1],
  [.0193, .66,.32,.92,-1],
  [.0271,-.82,.26,.82, 1],
  [.0367, .85,.24,.74,-1],
  [.0479,-.52,.18,.64, 1],
  [.0613, .55,.16,.56,-1],
 ];
 const sides=eq('highpass',210,.707);connect(input,sides,width,open);
 const taps=light?2:full?6:4;
 for(let i=0;i<taps;i++){
  const [baseSec,az,baseAmt,lpScale,pol]=earlySpecs[i];
  const delay=keep(ctx.createDelay(.14)),pan=keep(ctx.createStereoPanner());
  const jitter=((seed+i*37)%13-6)*.00018;
  const delaySec=clamp((baseSec+jitter)*(initC.roomScale||1),.006,.125);
  delay.delayTime.value=delaySec;
  pan.pan.value=az;
  const a=gain(baseAmt*pol),entry=gain(1);
  const tapLp=eq('lowpass',clamp(initC.tapLp*lpScale,1400,12000),.65);
  connect(open,delay,tapLp,pan,entry,a,output);
  // Microscopic air-convection drift (0.035 ms) keeps space alive without any audible pitch detune/chorus
  const baseRatio=1+i*.19+(seed%5)*.03;
  const dLfo=lfo(initC.driftHz*baseRatio,delay.delayTime,.000035);
  driftLfos.push({osc:dLfo.osc,ratio:baseRatio});
  earlyTaps.push({delay,baseSec:baseSec+jitter});
  earlyLps.push({lp:tapLp,lpScale});
  desks.push(entry);
  tapGates.push({node:a,base:baseAmt*pol});
 }

 // Concert Hall / Scoring Stage Reverb Send
 const roomInput=eq('highpass',185,.707);
 connect(input,roomInput,bloom,hall);
 for(const [d,p] of [[initC.tapL,-.76],[initC.tapR,.79]]){
  const tap=keep(ctx.createDelay(.14)),pan=keep(ctx.createStereoPanner()),lp=eq('lowpass',initC.tapLp,.65);
  tap.delayTime.value=clamp(d,.006,.13);pan.pan.value=p;
  connect(hall,tap,lp,pan,gain(.34),output);
  roomTaps.push(tap);roomLps.push(lp);
 }
 const fdn=!light&&ctx.supports?.('studio45')?keep(ctx.studioProcessor('room')):null;
 if(fdn){
  if(fdn.motion)fdn.motion.value=initC.fdnMotion;
  connect(hall,fdn,gain(.78),output);
 } else if(!light){
  // Silky diffused 4-line damped acoustic tail for WebAudio / browser playback when native FDN is absent
  const tailSpecs=[[.053,-.72,1],[.071,.74,-1],[.089,-.48,1],[.107,.50,-1]];
  const fbFromDecay=(sec,d)=>clamp(Math.pow(0.001,d/Math.max(.55,sec)),.18,.78);
  for(const [d,p,pol] of tailSpecs){
   const del=keep(ctx.createDelay(.18)),lp=eq('lowpass',clamp(initC.tapLp*.85,1200,9500),.6);
   const fb=gain(fbFromDecay(initC.fdnDecay,d)),pan=keep(ctx.createStereoPanner()),outG=gain(.20*pol);
   del.delayTime.value=d;pan.pan.value=p;
   connect(hall,del,lp,pan,outG,output);
   connect(lp,fb,del);
   tailFbs.push({fb,d});tailLps.push(lp);
  }
 }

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
  // Acoustic microphone & body silhouette
  put(body.frequency,c.bodyHz);put(body.Q,c.bodyQ);put(body.gain,c.warmth);
  put(focus.frequency,c.focusHz);put(focus.Q,c.focusQ);put(focus.gain,c.presence);
  put(air.frequency,c.airHz);put(air.gain,c.air);
  put(veil.frequency,c.veilHz);
  put(resonance.frequency,Math.round(clamp(c.bodyHz*1.18,75,540)));
  // Pure wood warmth, early reflections, hall send, proud dry core, human vibrato
  put(tone.gain,c.harmonics);put(hall.gain,c.room);put(width.gain,c.width);
  put(dry.gain,c.dry);put(vib.gain,c.vibrato);
  // Vibrato & air convection rates
  put(vibMain.osc.frequency,c.vibRate+(seed%9-4)*.03);
  if(vibSub)put(vibSub.osc.frequency,c.vibRate*1.11+(seed%5)*.02);
  driftLfos.forEach(d=>put(d.osc.frequency,c.driftHz*d.ratio));
  // Early reflection room geometry & wall absorption
  const scale=c.roomScale||1;
  earlyTaps.forEach(et=>put(et.delay.delayTime,clamp(et.baseSec*scale,.006,.125)));
  earlyLps.forEach(el=>put(el.lp.frequency,clamp(c.tapLp*el.lpScale,1400,12000)));
  if(roomTaps[0])put(roomTaps[0].delayTime,clamp(c.tapL,.006,.13));
  if(roomTaps[1])put(roomTaps[1].delayTime,clamp(c.tapR,.006,.13));
  roomLps.forEach(lp=>put(lp.frequency,c.tapLp));
  // FDN studio room tail (native) or diffused WebAudio tail
  if(fdn){
   put(fdn.decay,c.fdnDecay);
   put(fdn.high,c.fdnHigh);
   if(fdn.motion)put(fdn.motion,c.fdnMotion);
  }
  tailFbs.forEach(tf=>put(tf.fb.gain,clamp(Math.pow(0.001,tf.d/Math.max(.55,c.fdnDecay)),.18,.78)));
  tailLps.forEach(lp=>put(lp.frequency,clamp(c.tapLp*(.55+.55*(c.fdnHigh??.5)),1100,10500)));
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
  chord=!!(chord||n?.chord||gap<.045);
  n=nuance(last,midi,at,dur,velocity,n?.amount??config.amount,config.scene,chord,n?.ending||false,n?.climax??crest,!!config.detached);
  if(at<lastPulse+.028){
   if(last)last.chord=true;
   // Immediately quiet bus vibrato when a simultaneous chord note arrives so chords stay pure
   try{motion.gain.cancelScheduledValues(at);target(motion.gain,.04,at,.02);}catch(_){}
   return n;
  }
  last={at,midi,end:at+dur,vel:velocity,chord};lastPulse=at;
  const kick=config.frisson?n.climax*n.amount:0;
  pressure=overload?.5:1;
  for(const p of dynamic){if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(at);else p.cancelScheduledValues(at);}
  // Broad sympathetic wood-body bloom on expressive climaxes (warm chest depth, never a resonant formant ping)
  target(resonance.gain,(1.15+P.duckDb*.6)*kick,at,.09);
  if(kick>0)target(resonance.gain,0,at+Math.min(.85,dur),.30);
  // Natural human vibrato: suppressed on chords/short notes, singing in organically after vibDelay on melodic sustains
  const rest=chord?.04:(n.connected?.42:.02);
  target(motion.gain,rest,at,.04);
  const vibDelay=Number.isFinite(n.vibDelay)?n.vibDelay:P.vibDelay;
  const vibPeak=chord?.05:(dur<.24?.14:(Number.isFinite(n.vibPeak)?n.vibPeak:P.vibPeak));
  target(motion.gain,vibPeak,at+Math.min(dur*.55,vibDelay),.22);
  // Dynamic air-absorption veil breathes open naturally with bow speed, velocity, and phrase climaxes
  const openVeil=clamp(activeColors.veilHz+(n.filterLift||0)+kick*2600,2400,18500);
  target(veil.frequency,openVeil,at,n.connected?.07:.09);
  // Expressive bow/breath arc & hall bloom (real rooms respond more vividly when phrases crest!)
  target(arc.gain,n.shine*.75,at,.055);
  target(arc.gain,n.shine*.75+n.swell*.85,at+.20,.30);
  target(surge.gain,1-.06*kick-.025*n.swell,at,.04);
  target(bloom.gain,1+.68*kick+(n.ending?.35*n.amount:0),at,.16);
  target(open.gain,pressure*(1+.30*kick),at,.09);
  desks.forEach((g,i)=>{
   target(g.gain,n.connected?.95:.82,at,.006);
   target(g.gain,1,at+.010+.002*i,.016+i*.008);
  });
  if(dur<60){
   target(arc.gain,-.48*n.amount,at+Math.max(.19,dur),.26);
   target(veil.frequency,activeColors.veilHz,at+Math.max(.20,dur),.30);
   target(motion.gain,.12,at+dur,.22);
   target(bloom.gain,1,at+dur+.22,.38);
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
