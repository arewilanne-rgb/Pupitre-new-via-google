// Retarget the authored filter position without replaying its envelope. Initial
// automation stays with audio.js; only live CC2/resonance and early key-up reschedule it.
import {evalTable} from './ctl-table.js';
export function filterEnvelopeAt(elapsed,gate,e){
 if(!e||elapsed<0)return 0;
 const dly=e.delay||0;
 if(elapsed<dly)return e.start||0;
 const u=elapsed-dly,st=e.start||0,h=e.hold||0;
 const held=x=>{
  if(e.a>0&&x<e.a)return st+(1-st)*(x/e.a);
  if(x<e.a+h)return 1;
  if(e.d>0&&x<e.a+h+e.d)return 1+(e.s-1)*((x-e.a-h)/e.d);
  return e.s;
 };
 if(elapsed<=gate)return held(u);
 const atOff=gate>=dly?held(gate-dly):st;
 return e.r>0?atOff*Math.max(0,1-(elapsed-gate)/e.r):0;
}
function filterTargets(node){
 if(!node)return [];
 if(Array.isArray(node.biquads))return node.biquads;
 return node.frequency?[node]:[];
}
export function mappedFilterLive(ctx,node,table,position,resonance,envelope,start,gate){
 let currentPosition=position,currentResonance=resonance,off=gate,currentEnvelope=envelope;
 const targets=filterTargets(node);
 const hz=when=>Math.max(10,Math.min(ctx.sampleRate*.45,evalTable(table,Math.max(0,Math.min(1.0001,currentPosition+(currentEnvelope?.amt||0)*filterEnvelopeAt(when-start,off-start,currentEnvelope))))));
 function curve(from,to){
  if(!(to>from+0.0005))return;
  const n=Math.max(2,Math.min(128,Math.ceil((to-from)/.03)+1)),values=new Float32Array(n);
  for(let i=0;i<n;i++)values[i]=hz(from+(to-from)*i/(n-1));
  for(const f of targets)try{f.frequency.setValueCurveAtTime(values,from,to-from);}catch(_){}
 }
 function schedule(at,smooth){
  const from=at+(smooth?.0202:.0002);
  for(const f of targets){
   const p=f.frequency;
   if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(at);else p.cancelScheduledValues(at);
   if(smooth)p.linearRampToValueAtTime(hz(from),from);else p.setValueAtTime(hz(at),at);
  }
  const heldEnd=currentEnvelope?Math.min(off,start+(currentEnvelope.delay||0)+currentEnvelope.a+(currentEnvelope.hold||0)+currentEnvelope.d):from;
  if(heldEnd>from)curve(from,heldEnd);
  if(Number.isFinite(off)){
   if(off>=from)for(const f of targets)f.frequency.setValueAtTime(hz(off),off);
   if(currentEnvelope&&currentEnvelope.r>0.001)curve(Math.max(from,off+.0002),off+currentEnvelope.r);
  }
 }
 return{
  apply(nextPosition,nextResonance,at,nextEnvelope=currentEnvelope){
   const changed=!!nextEnvelope!==!!currentEnvelope||!!nextEnvelope&&['a','d','s','r','amt'].some(k=>nextEnvelope[k]!==currentEnvelope[k]);
   const moved=nextPosition!==currentPosition||changed;
   if(nextResonance!==currentResonance){
    currentResonance=nextResonance;
    const qDb=20*Math.log10(Math.max(.001,nextResonance));
    if(typeof node?.setQ==='function')node.setQ(qDb,at,true);
    else for(const f of targets)f.Q.setTargetAtTime(qDb,at,.02);
   }
   if(!moved)return;currentPosition=nextPosition;currentEnvelope=nextEnvelope;schedule(at,true);
  },
  release(at){if(at>=off)return;off=at;if(currentEnvelope)schedule(at,false);}
 };
}
// 3.30.1 : enveloppe de filtre SFZ/Decent en cents (fileg_delay/start/attack/hold/decay/sustain/release/depth + vel2*)
// Pilote biquad.detune : exponentiel exact en fréquence, zéro-safe, compatible 1p/2p/4p/6p.
export function attachFilterEnvelopeCents(ctx,target,eg,{start=ctx.currentTime,gate=Infinity,velNorm=0.75}={},cleanup=null){
 const targets=filterTargets(target);
 if(!eg||!targets.length)return null;
 const v=Math.max(0,Math.min(1,Number.isFinite(velNorm)?velNorm:0.75));
 const depth=(eg.depth||0)+(eg.vel2depth||0)*v;
 if(Math.abs(depth)<1)return null;
 const delay=Math.max(0,(eg.delay||0)+(eg.vel2delay||0)*v);
 const attack=Math.max(0,(eg.attack||0)+(eg.vel2attack||0)*v);
 const hold=Math.max(0,(eg.hold||0)+(eg.vel2hold||0)*v);
 const decay=Math.max(0,(eg.decay||0)+(eg.vel2decay||0)*v);
 const sustain=Math.max(0,Math.min(1,(eg.sustain??0)+(eg.vel2sustain||0)*v));
 const release=Math.max(0.002,(eg.release??0.05)+(eg.vel2release||0)*v);
 const startLvl=Math.max(0,Math.min(1,eg.start||0));
 // ConstantSourceNode -> biquad.detune permet de sommer proprement EG + LFO + CC + veltrack/keytrack!
 const cs=ctx.createConstantSource();
 cs.offset.value=startLvl*depth;
 for(const f of targets)cs.connect(f.detune);
 let off=gate;
 const envValAt=t=>{
  const e={delay,start:startLvl,a:attack,hold,d:decay,s:sustain,r:release};
  return depth*filterEnvelopeAt(t-start,off-start,e);
 };
 const scheduleFrom=(from)=>{
  const p=cs.offset;
  if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(from);else p.cancelScheduledValues(from);
  p.setValueAtTime(envValAt(from),from);
  const t0=start+delay,tA=t0+attack,tH=tA+hold,tD=tH+decay;
  if(t0>from&&t0<=off)p.setValueAtTime(startLvl*depth,t0);
  if(tA>from&&tA<=off)p.linearRampToValueAtTime(depth,tA);
  else if(off>from&&off<tA&&attack>0)p.linearRampToValueAtTime(envValAt(off),off);
  if(tH>from&&tH<=off&&hold>0)p.setValueAtTime(depth,tH);
  if(tD>from&&tD<=off&&decay>0)p.linearRampToValueAtTime(sustain*depth,tD);
  else if(off>tH&&off<tD&&decay>0)p.linearRampToValueAtTime(envValAt(off),off);
  if(Number.isFinite(off)){
   const atOff=Math.max(from,off);
   p.setValueAtTime(envValAt(atOff),atOff);
   p.linearRampToValueAtTime(0,atOff+release);
  }
 };
 scheduleFrom(start);
 cs.start(start);
 if(Number.isFinite(off))cs.stop(off+release+0.02);
 const handle={disconnect(){try{cs.stop();}catch(_){}try{cs.disconnect();}catch(_){}}};
 if(cleanup)cleanup.push(handle);
 return {
  node:cs,
  release(at){
   if(at>=off)return;
   off=at;
   scheduleFrom(at);
   try{cs.stop(at+release+0.02);}catch(_){}
  }
 };
}
// 3.30.1 : LFO de filtre en cents (SFZ fillfo_* / Decent <lfo> exponentiel) via biquad.detune
export function attachFilterLfoCents(ctx,target,{frequency=0.5,depthCents=0,amount=1,shape='sine',delay=0,rise=0.05,start=ctx.currentTime,stopAt=Infinity,phase=null},cleanup){
 const targets=filterTargets(target);
 const span=Math.abs((depthCents||0)*(amount??1));
 if(!targets.length||!(span>=1)||!(frequency>0))return null;
 const lfo=ctx.createOscillator(),depth=ctx.createGain();
 const validShape=['sine','triangle','square','sawtooth'].includes(shape)?shape:(shape==='saw'?'sawtooth':'sine');
 if(validShape==='sine'&&phase!=null&&ctx.createPeriodicWave){
  const ph=phase*Math.PI*2;
  lfo.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0,Math.sin(ph)]),new Float32Array([0,Math.cos(ph)]),{disableNormalization:true}));
 }else lfo.type=validShape;
 lfo.frequency.value=Math.max(0.01,Math.min(50,frequency));
 const at=start+Math.max(0,delay);
 depth.gain.value=0;
 depth.gain.setValueAtTime(0,start);
 if(at>start)depth.gain.setValueAtTime(0,at);
 if(rise>0.002)depth.gain.linearRampToValueAtTime(span,at+rise);
 else depth.gain.setValueAtTime(span,at);
 lfo.connect(depth);
 for(const f of targets)depth.connect(f.detune);
 lfo.start(start);
 if(Number.isFinite(stopAt)&&stopAt>start)lfo.stop(stopAt);
 const stopHandle={disconnect(){try{lfo.stop();}catch(_){}try{lfo.disconnect();}catch(_){}try{depth.disconnect();}catch(_){}}};
 if(cleanup)cleanup.push(stopHandle);
 return{
  lfo,depth,
  setDepth(nextSpan,when=ctx.currentTime){depth.gain.setTargetAtTime(Math.max(0,nextSpan),when,0.02);},
  setFrequency(hz,when=ctx.currentTime){lfo.frequency.setTargetAtTime(Math.max(0.01,Math.min(50,hz)),when,0.02);},
  setStop(when){if(Number.isFinite(when)&&when>start)try{lfo.stop(when);}catch(_){}},
 };
}
// 3.29.41 (Lots 8 & 13) + 3.30.1 : modulation LFO sur fréquence de coupure (honore amount & multi-étages)
export function attachFilterLfo(ctx,filterNode,{frequency=0.5,depthHz=0,depthRatio=0,amount=1,dynamic=false,shape='sine',delay=0,rise=0.25,start=ctx.currentTime,stopAt=Infinity,phase=null},cleanup){
 const targets=filterTargets(filterNode);
 const first=targets[0];
 const baseHz=first?.frequency?.value||10000;
 const amt=Math.max(0,Math.min(1,Number.isFinite(amount)?amount:1));
 const span=(depthHz||Math.abs(baseHz*depthRatio))*amt;
 if(!first||(!dynamic&&!(span>1))||!(frequency>0))return null;
 const lfo=ctx.createOscillator(),depth=ctx.createGain();
 const validShape=['sine','triangle','square','sawtooth'].includes(shape)?shape:(shape==='saw'?'sawtooth':'sine');
 if(validShape==='sine'&&phase!=null&&ctx.createPeriodicWave){
  const ph=phase*Math.PI*2;
  lfo.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0,Math.sin(ph)]),new Float32Array([0,Math.cos(ph)]),{disableNormalization:true}));
 }else lfo.type=validShape;
 lfo.frequency.value=Math.max(0.01,Math.min(50,frequency));
 const at=start+Math.max(0,delay);
 depth.gain.value=0;
 depth.gain.setValueAtTime(0,start);
 if(at>start)depth.gain.setValueAtTime(0,at);
 if(rise>0.002)depth.gain.linearRampToValueAtTime(span,at+rise);
 else depth.gain.setValueAtTime(span,at);
 lfo.connect(depth);
 for(const f of targets)depth.connect(f.frequency);
 lfo.start(start);
 if(Number.isFinite(stopAt)&&stopAt>start)lfo.stop(stopAt);
 const stopHandle={disconnect(){try{lfo.stop();}catch(_){}try{lfo.disconnect();}catch(_){}try{depth.disconnect();}catch(_){}}};
 if(cleanup)cleanup.push(stopHandle);
 return{
  lfo,depth,
  setDepth(nextSpan,when=ctx.currentTime){depth.gain.setTargetAtTime(Math.max(0,nextSpan),when,0.02);},
  setFrequency(hz,when=ctx.currentTime){lfo.frequency.setTargetAtTime(Math.max(0.01,Math.min(50,hz)),when,0.02);},
  setStop(when){if(Number.isFinite(when)&&when>start)try{lfo.stop(when);}catch(_){}},
 };
}
// 3.29.41 (Lot 13) + 3.30.1 : liaison temps réel CC -> fréquence de coupure (multi-étages)
export function applyFilterCcCutoff(ctx,filterNode,ccNorm,{fMin=450,fMax=16500,at=ctx.currentTime,smooth=0.02}={}){
 const targets=filterTargets(filterNode);
 if(!targets.length)return;
 const x=Math.max(0,Math.min(1,Number.isFinite(ccNorm)?ccNorm:1));
 const nyq=(ctx?.sampleRate||48000)*0.45;
 const lo=Math.max(20,Math.min(nyq,fMin)),hi=Math.max(lo,Math.min(nyq,fMax));
 const hz=lo*Math.pow(hi/lo,x);
 const tau=Math.max(0.004,smooth||0.02);
 for(const f of targets){
  try{f.frequency.setTargetAtTime(hz,at,tau);}catch(_){f.frequency.value=hz;}
 }
}
