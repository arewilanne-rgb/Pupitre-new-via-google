import {colors,nuance,sceneProfile} from './emotion.js';
import {makeIR,prepareRoomIR} from './fx.js';
const pools=new WeakMap();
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

// 5.6 : 100% Pure Acoustic Staging & Phrase-Breathing Emotion Bus.
// • ZERO WaveShaper (pure linear direct acoustic core, zero harmonic buzz or chord IMD).
// • ZERO Doppler delayTime modulation (dual fixed-delay diffused wood-chamber <-> concert-hall
//   early reflections crossfaded by equal-power gain when morphing scenes or sweeping the XY pad).
// • Real acoustic convolution IR hall tail in WebAudio (replacing metallic comb feedback loops)
//   and native studio45 FDN room on Android.
// • Organic human vibrato with gentle rate drift, chord/agility suppression, and smooth handoff.
// • Phrase-scale cantabile breathing (messa di voce) with zero per-note pumping or 6 ms room dips.
export function makeEmotionBus(ctx,id,config,economy=false){
 let pool=pools.get(ctx);if(!pool)pools.set(ctx,pool=new Set());
 const priority=emotionBusPriority(config);
 const higherCount=[...pool].filter(b=>b.priority>priority).length;
 const light=economy||higherCount>=4,full=!light&&higherCount<2;
 const nodes=[],osc=[],tapGates=[],earlyLps=[];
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
  // Ultra-gentle acoustic air-absorption rolloff (Q=0.50, slow phrase-scale breathing — never a synth VCF)
  veil=eq('lowpass',initC.veilHz,.50),
  // Phrase-scale bow/breath air tilt (highshelf @ 3.2 kHz)
  arc=eq('highshelf',3200),
  // Broad sympathetic wood-body bloom (Q=0.80, centered on natural chest/soundboard resonance)
  resonance=eq('peaking',Math.round(initC.bodyHz*1.16),.80),
  dry=gain(1),surge=gain(1),hall=gain(0),bloom=gain(1),width=gain(0),open=gain(1);
 connect(input,body,focus,air,veil,arc,resonance,dry,surge,output);

 // Organic human vibrato: gentle sub-Hz rate wander (+/-4.5%) so pitch vibrato breathes naturally
 // instead of oscillating like a rigid synthesizer sine wave.
 const motion=gain(0),vib=gain(0);
 let seed=17;for(const c of String(id))seed=(seed*31+c.charCodeAt(0))>>>0;
 const vibMain=lfo(initC.vibRate+(seed%9-4)*.03,motion,1);
 if(!light){
  lfo(.27+(seed%5)*.025,vibMain.osc.frequency,.21);
  lfo(initC.vibRate*1.12+(seed%5)*.02,motion,.08);
 }
 motion.connect(vib);

 // Dual Fixed-Delay Diffused Acoustic Early Reflection Stages (ZERO delayTime modulation = ZERO Doppler):
 // Stage A = close warm wooden chamber (11..28 ms); Stage B = grand concert hall (26..62 ms).
 // Cascaded short allpass diffusers scatter sharp slapback transients into natural acoustic wall warmth.
 const sides=eq('highpass',200,.707);
 const diff1=eq('allpass',780,.62),diff2=eq('allpass',1920,.62);
 connect(input,sides,diff1,diff2,width,open);
 const chamberGain=gain(initC.chamberMix),stageGain=gain(initC.hallMix);
 open.connect(chamberGain);open.connect(stageGain);

 const chamberSpecs=[
  [.0113,-.58,.36,1.00, 1],
  [.0179, .62,.34,.90,-1],
  [.0257,-.78,.26,.78, 1],
 ];
 const stageSpecs=[
  [.0263,-.68,.34,.96, 1],
  [.0397, .72,.30,.84,-1],
  [.0569,-.82,.24,.72, 1],
 ];
 const tapsPerStage=light?1:full?3:2;
 const taps=tapsPerStage*2;
 const addEarlyStage=(specs,busIn)=>{
  for(let i=0;i<tapsPerStage;i++){
   const [baseSec,az,baseAmt,lpScale,pol]=specs[i];
   const delay=keep(ctx.createDelay(.10)),pan=keep(ctx.createStereoPanner());
   const jitter=((seed+i*37)%11-5)*.00014;
   // Fixed acoustic geometry: delayTime is NEVER modulated during playback or scene changes
   delay.delayTime.value=clamp(baseSec+jitter,.005,.09);
   pan.pan.value=az;
   const a=gain(baseAmt*pol);
   const tapLp=eq('lowpass',clamp(initC.tapLp*lpScale,1600,12000),.62);
   connect(busIn,delay,tapLp,pan,a,output);
   earlyLps.push({lp:tapLp,lpScale});
   tapGates.push({node:a,base:baseAmt*pol});
  }
 };
 addEarlyStage(chamberSpecs,chamberGain);
 addEarlyStage(stageSpecs,stageGain);

 // Concert Hall / Scoring Stage Reverb Tail:
 // Native studio45 FDN room on Android; real dual-convolver acoustic IR crossfade on WebAudio (ZERO comb loops).
 const roomInput=eq('highpass',185,.707);
 const roomDiff=eq('allpass',1140,.65);
 connect(input,roomInput,roomDiff,bloom,hall);
 const isOfflineCtx=(typeof OfflineAudioContext!=='undefined'&&ctx instanceof OfflineAudioContext)||!!ctx._t?.offline||!!ctx.offline;
 const fdn=!light&&ctx.supports?.('studio45')?keep(ctx.studioProcessor('room')):null;
 let convPair=null,convActive=0,irKey='',irGen=0,irTimer=null,disposed=false;
 if(fdn){
  if(fdn.motion)fdn.motion.value=initC.fdnMotion;
  connect(hall,fdn,gain(.80),output);
 } else if(!light&&!ctx.__native&&ctx.createConvolver&&ctx.createBuffer&&ctx.sampleRate){
  // Use dual crossfading acoustic IR convolvers only on WebAudio. On NativeAudioContext / NativeBounce
  // without studio45, avoid synchronous multi-MB JNI IR uploads per track that stall live playback
  // or overflow the 32 MB offline journal; diffused early reflections still provide acoustic space.
  const makeSlot=()=>{
   const cv=keep(ctx.createConvolver()),g=gain(0),lp=eq('lowpass',clamp(initC.tapLp*1.05,1800,12000),.60);
   cv.normalize=true;
   connect(hall,cv,lp,g,output);
   return {cv,g,lp};
  };
  convPair=[makeSlot(),makeSlot()];
  const initKey=`${initC.irSize.toFixed(2)}:${initC.irTone.toFixed(2)}`;
  irKey=initKey;
  try{
   convPair[0].cv.buffer=makeIR(ctx,initC.irSize,initC.irTone);
   convPair[0].g.gain.value=.58;
  }catch(_){}
 }

 let lastIrSize=initC.irSize,lastIrTone=initC.irTone;
 function updateConvolverIR(c,t,mode){
  if(!convPair||disposed||ctx.state==='closed')return;
  convPair.forEach(s=>{
   const lpHz=clamp(c.tapLp*(.75+.45*(c.fdnHigh??.5)),1600,12000);
   try{s.lp.frequency.setTargetAtTime(lpHz,t,.08);}catch(_){}
  });
  if(mode!=='start'&&Math.abs(c.irSize-lastIrSize)<.08&&Math.abs(c.irTone-lastIrTone)<.08)return;
  const nextKey=`${c.irSize.toFixed(2)}:${c.irTone.toFixed(2)}`;
  if(nextKey===irKey)return;
  irKey=nextKey;
  lastIrSize=c.irSize;lastIrTone=c.irTone;
  const gen=++irGen,nextIdx=1-convActive,prevIdx=convActive;
  const commit=buf=>{
   if(!buf||disposed||gen!==irGen||ctx.state==='closed')return;
   try{
    convPair[nextIdx].cv.buffer=buf;
    const now=Math.max(t,ctx.currentTime||0);
    const tau=mode==='start'?.015:.18;
    convPair[nextIdx].g.gain.setTargetAtTime(.58,now,tau);
    convPair[prevIdx].g.gain.setTargetAtTime(0,now,tau);
    convActive=nextIdx;
   }catch(_){}
  };
  if(irTimer){clearTimeout(irTimer);irTimer=null;}
  if(mode==='start'||isOfflineCtx){
   try{commit(makeIR(ctx,c.irSize,c.irTone));}catch(_){}
  } else {
   irTimer=setTimeout(()=>{
    irTimer=null;
    if(disposed||gen!==irGen||ctx.state==='closed')return;
    prepareRoomIR(ctx,c.irSize,c.irTone).then(commit,()=>{
     if(!disposed&&gen===irGen&&ctx.state!=='closed'){
      try{commit(makeIR(ctx,c.irSize,c.irTone));}catch(_){}
     }
    });
   },90);
  }
 }

 let last=null,lastPulse=-10,pressure=1,activeColors=initC;
 const dynamic=[resonance.gain,motion.gain,arc.gain,surge.gain,bloom.gain,open.gain,veil.frequency];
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
   resonance.gain.cancelScheduledValues(t);target(resonance.gain,0,t,.08);
   surge.gain.cancelScheduledValues(t);target(surge.gain,1,t,.08);
  }
  const put=(p,v,tau=.065)=>{
   if(!p)return;
   if(mode==='ramp')p.linearRampToValueAtTime(v,t);
   else if(mode==='start'){p.cancelScheduledValues(t);p.setValueAtTime(v,t);}
   else{if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(t);else p.cancelScheduledValues(t);target(p,v,t,tau);}
  };
  // Acoustic microphone & body silhouette
  put(body.frequency,c.bodyHz);put(body.Q,c.bodyQ);put(body.gain,c.warmth);
  put(focus.frequency,c.focusHz);put(focus.Q,c.focusQ);put(focus.gain,c.presence);
  put(air.frequency,c.airHz);put(air.gain,c.air);
  put(veil.frequency,c.veilHz,.09);
  put(resonance.frequency,Math.round(clamp(c.bodyHz*1.16,75,540)));
  // Pure acoustic staging: proud dry core, crossfaded fixed-delay early reflections (zero Doppler!), hall send, human vibrato
  put(hall.gain,c.room,.08);put(width.gain,c.width,.08);
  put(chamberGain.gain,c.chamberMix,.09);put(stageGain.gain,c.hallMix,.09);
  put(dry.gain,c.dry,.07);put(vib.gain,c.vibrato,.08);
  // Organic vibrato speed
  put(vibMain.osc.frequency,c.vibRate+(seed%9-4)*.03,.10);
  // Wall absorption damping (no delayTime stretching!)
  earlyLps.forEach(el=>put(el.lp.frequency,clamp(c.tapLp*el.lpScale,1600,12000),.09));
  // Native FDN room or real WebAudio acoustic convolution IR
  if(fdn){
   put(fdn.decay,c.fdnDecay,.12);
   put(fdn.high,c.fdnHigh,.10);
   if(fdn.motion)put(fdn.motion,c.fdnMotion,.12);
  }
  updateConvolverIR(c,t,mode);
 }
 function reset(){
  const time=ctx.currentTime;
  for(const p of dynamic){
   p.cancelScheduledValues(time);
   target(p,p===veil.frequency?activeColors.veilHz:p===resonance.gain||p===motion.gain||p===arc.gain?0:1,time,.06);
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
   // Smoothly quiet bus vibrato when a simultaneous chord note arrives so chords stay pure
   try{motion.gain.cancelScheduledValues(at);target(motion.gain,.04,at,.05);}catch(_){}
   return n;
  }
  const prevCadence=last?.cadence??Math.min(1.2,dur<60?dur:.6);
  const cadence=gap<2.5?prevCadence*.52+Math.min(1.5,gap)*.48:Math.min(1.2,dur<60?dur:.6);
  last={at,midi,end:at+dur,vel:velocity,chord,cadence};lastPulse=at;
  const kick=config.frisson?n.climax*n.amount:0;
  const agility=n.agility||0,lyric=1-agility,cantabile=n.cantabile||0;
  pressure=overload?.55:1;

  // Non-destructive scheduling: cancel future scheduled ramps gently without snapping current audio state
  for(const p of dynamic){if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(at);else p.cancelScheduledValues(at);}

  // 1. Sympathetic wood-body bloom: smooth phrase-scale chest depth on climaxes & sustained cantabile notes
  const bodyBloom=(1.05+P.duckDb*.5)*kick+.42*n.amount*cantabile;
  target(resonance.gain,bodyBloom,at,.18);
  if(bodyBloom>.05&&dur<60&&dur>=.45)target(resonance.gain,0,at+Math.min(.95,dur*.85),.38);

  // 2. Organic human vibrato: smooth handoff on held-to-fast transitions (never a sudden 40 ms cliff!),
  //    suppressed on chords and rapid passages, singing in warmly after vibDelay on lyrical sustains.
  const vibDelay=Number.isFinite(n.vibDelay)?n.vibDelay:P.vibDelay;
  const vibPeak=chord?.04:(Number.isFinite(n.vibPeak)?n.vibPeak:P.vibPeak);
  if(chord||agility>.55){
   // Gently glide vibrato down over 110 ms so an outgoing held note finishes naturally without a cut
   target(motion.gain,chord?.04:Math.min(.14,vibPeak),at,.11);
  } else {
   const rest=n.connected?.48:.06;
   target(motion.gain,rest,at,.08);
   target(motion.gain,vibPeak,at+Math.min(dur*.52,vibDelay),.26);
  }

  // 3. Phrase-scale Acoustic Air Tilt & Messa di Voce (slow 180-420 ms breathing — ZERO synth VCF pumping):
  const targetVeil=clamp(activeColors.veilHz+(n.filterLift||0)+kick*2000+agility*1400,2600,18500);
  target(veil.frequency,targetVeil,at,.20);

  const baseArc=n.shine*.55*lyric+agility*.25*n.amount;
  target(arc.gain,baseArc,at,.14);
  if(cantabile>.25&&dur>=.38){
   // True messa di voce: gentle swell into the heart of a sustained note
   const peakAt=at+Math.min(dur*.45,.52);
   target(arc.gain,baseArc+n.swell*.75,peakAt,.32);
   target(surge.gain,1+.032*n.amount*cantabile+.02*kick,peakAt,.34);
  } else {
   // Direct signal stays 100% continuous (no onset ducking!) during agile/rapid passages
   target(surge.gain,1,at,.09);
  }

  // 4. Acoustic Hall Radiance: continuous early reflections (ZERO 6 ms desk dip!) & smooth climax bloom
  target(bloom.gain,1+.52*kick+(n.ending&&lyric>.35?.36*n.amount:0),.001+at,.22);
  target(open.gain,pressure*(1+.22*kick),at,.16);

  // 5. Phrase-ending natural exhale ONLY on genuine phrase endings or long sustained notes (NEVER between fast notes!)
  if(dur<60&&(n.ending||dur>=.55)&&agility<.45){
   const exhaleAt=at+Math.max(.32,dur*.88);
   target(arc.gain,-.32*n.amount*lyric,exhaleAt,.36);
   target(veil.frequency,activeColors.veilHz,exhaleAt,.40);
   target(surge.gain,1,exhaleAt,.32);
   target(motion.gain,.10,at+dur,.28);
   target(bloom.gain,1,at+dur+.26,.44);
  }
  return n;
 }
 function stop(){
  disposed=true;
  irGen++;
  if(irTimer){clearTimeout(irTimer);irTimer=null;}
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
