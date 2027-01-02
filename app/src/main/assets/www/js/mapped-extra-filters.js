// Additional authored per-voice filters, in their original order. In particular,
// Strands' velocity filter is one pole, not a second resonant biquad.
import {evalTable} from './ctl-table.js';
export const BUTTERWORTH_LP_Q_DB = -3.010299956639812; // 20*log10(SQRT1_2) : passe-bas 12 dB/oct sans pic de résonance
// 3.29.41 (Lot 3) : couplage vélocité -> fréquence de coupure passe-bas 12 dB/oct
// cutoffHz = fMin * (fMax / fMin) ^ (v ^ 1.2)
export function velocityFilterCutoff(velNorm,opts={}){
 const {explicitHz=null,fMin=2400,fMax=18000,lockedLow=false,filVelTrack=1}=opts;
 if(lockedLow||filVelTrack===0)return explicitHz;
 const v=Math.max(0,Math.min(1,Number.isFinite(velNorm)?velNorm:0.75));
 let lo=fMin,hi=fMax;
 if(Number.isFinite(explicitHz)&&explicitHz>0){
  hi=explicitHz;
  lo=opts.fMin!==undefined?Math.min(explicitHz,Math.max(20,fMin)):Math.max(1000,explicitHz*0.32);
  if(hi<=lo)return hi;
 }
 const track=Math.max(0,Math.min(1,Number.isFinite(filVelTrack)?filVelTrack:1));
 const shaped=lo*Math.pow(hi/lo,Math.pow(v,1.2));
 return track>=1?shaped:hi-(hi-shaped)*track;
}
export function onePoleLowpass(sampleRate,hz){
 if(!Number.isFinite(sampleRate)||sampleRate<=0||!Number.isFinite(hz)||hz<0)throw new RangeError('Filtre un pôle invalide');
 const cutoff=Math.min(hz,sampleRate*.499999),k=Math.tan(Math.PI*cutoff/sampleRate),b=k/(1+k);
 return {feedforward:[b,b],feedback:[1,(k-1)/(k+1)]};
}
export function onePoleHighpass(sampleRate,hz){
 if(!Number.isFinite(sampleRate)||sampleRate<=0||!Number.isFinite(hz)||hz<0)throw new RangeError('Filtre un pôle invalide');
 const cutoff=Math.min(hz,sampleRate*.499999),k=Math.tan(Math.PI*cutoff/sampleRate),inv=1/(1+k);
 return {feedforward:[inv,-inv],feedback:[1,(k-1)*inv]};
}

// 3.30.1 : normalisation universelle des types de filtres SFZ & Decent Sampler (1p/2p/4p/6p)
export function parseFilterSpec(rawType='lowpass',explicitPoles=null){
 const t=String(rawType||'lowpass').toLowerCase().trim();
 let baseType='lowpass',poles=2;
 if(t==='lp'||t==='lowpass'||t==='lowpass_2p'||t==='lowpass_2pl'||t==='lpf_2p'||t==='lpf_2p_sv'){baseType='lowpass';poles=2;}
 else if(t==='lowpass_1p'||t==='lowpass_1pl'||t==='lpf_1p'){baseType='lowpass';poles=1;}
 else if(t==='lowpass_4p'||t==='lowpass_4pl'||t==='lpf_4p'){baseType='lowpass';poles=4;}
 else if(t==='lowpass_6p'||t==='lpf_6p'){baseType='lowpass';poles=6;}
 else if(t==='hp'||t==='highpass'||t==='highpass_2p'||t==='highpass_2pl'||t==='hpf_2p'||t==='hpf_2p_sv'){baseType='highpass';poles=2;}
 else if(t==='highpass_1p'||t==='highpass_1pl'||t==='hpf_1p'){baseType='highpass';poles=1;}
 else if(t==='highpass_4p'||t==='highpass_4pl'||t==='hpf_4p'){baseType='highpass';poles=4;}
 else if(t==='highpass_6p'||t==='hpf_6p'){baseType='highpass';poles=6;}
 else if(t==='bp'||t==='bandpass'||t==='bpf_2p'||t==='bpf_2p_sv'||t==='bpf_1p'){baseType='bandpass';poles=2;}
 else if(t==='bpf_4p'||t==='bandpass_4p'){baseType='bandpass';poles=4;}
 else if(t==='bpf_6p'||t==='bandpass_6p'){baseType='bandpass';poles=6;}
 else if(t==='notch'||t==='brf_2p'||t==='brf_2p_sv'||t==='brf_1p'){baseType='notch';poles=2;}
 else if(t==='brf_4p'){baseType='notch';poles=4;}
 else if(t==='peak'||t==='peaking'||t==='pkf_2p'||t==='peq'){baseType='peaking';poles=2;}
 else if(t==='ls'||t==='lowshelf'||t==='lsh'){baseType='lowshelf';poles=2;}
 else if(t==='hs'||t==='highshelf'||t==='hsh'){baseType='highshelf';poles=2;}
 else if(t==='ap'||t==='allpass'||t==='apf_1p'){baseType='allpass';poles=2;}
 if(Number.isInteger(explicitPoles)&&[1,2,4,6].includes(explicitPoles))poles=explicitPoles;
 const isOnePole=poles===1&&(baseType==='lowpass'||baseType==='highpass');
 const stages=isOnePole?1:Math.max(1,Math.min(3,Math.round(poles/2)));
 const usesDbQ=baseType==='lowpass'||baseType==='highpass';
 const usesGain=baseType==='peaking'||baseType==='lowshelf'||baseType==='highshelf';
 return {baseType,poles,stages,isOnePole,usesDbQ,usesGain};
}

// Distribution de Q Butterworth/résonant en cascade WebAudio (identique à stageQDb en C++)
function stageQDbWebAudio(stages,stageIdx,totalQDb){
 if(stages<=1)return totalQDb;
 const resDb=totalQDb-BUTTERWORTH_LP_Q_DB;
 if(stages===2)return (stageIdx===0?-5.332930074:2.322630117)+0.5*resDb;
 return (stageIdx===0?-5.719546251:stageIdx===1?BUTTERWORTH_LP_Q_DB:5.719546251)+resDb/3;
}

// 3.30.1 : fabrique un filtre fidèle 1p/2p/4p/6p (natif C++ multi-étages ou cascade WebAudio)
export function createAuthoredFilter(ctx,{type='lowpass',poles=null,hz=16000,qDb=null,res=null,q=null,gainDb=0,detune=0,staticOnly=false}={},cleanup=null){
 const spec=parseFilterSpec(type,poles);
 const nyq=(ctx.sampleRate||48000)*0.49;
 const clampHz=v=>Math.max(10,Math.min(nyq,Number.isFinite(+v)?+v:16000));
 const initialHz=clampHz(hz);
 const resolveQ=()=>{
  if(spec.usesDbQ){
   if(Number.isFinite(qDb))return Math.max(-24,Math.min(40,qDb));
   if(Number.isFinite(res))return Math.max(-24,Math.min(40,20*Math.log10(Math.max(0.001,res))));
   if(Number.isFinite(q))return Math.max(-24,Math.min(40,20*Math.log10(Math.max(0.001,q))));
   return BUTTERWORTH_LP_Q_DB;
  }
  const lin=Number.isFinite(q)?q:Number.isFinite(res)?res:Number.isFinite(qDb)?Math.pow(10,qDb/20):0.7071;
  return Math.max(0.0001,Math.min(40,lin));
 };
 const initialQ=resolveQ();
 const initialGain=Math.max(-48,Math.min(48,Number.isFinite(gainDb)?gainDb:0));
 const nativePoles=!!(ctx.__native&&typeof ctx.supports==='function'&&ctx.supports('poles'));
 const nodes=[];
 if(spec.isOnePole){
  if(nativePoles){
   const f=ctx.createBiquadFilter();
   f.type=spec.baseType==='highpass'?'highpass_1p':'lowpass_1p';
   f.frequency.value=initialHz;
   if(detune)f.detune.value=detune;
   nodes.push(f);
  }else if(staticOnly&&typeof ctx.createIIRFilter==='function'){
   const c=spec.baseType==='highpass'?onePoleHighpass(ctx.sampleRate,initialHz):onePoleLowpass(ctx.sampleRate,initialHz);
   nodes.push(ctx.createIIRFilter(c.feedforward,c.feedback));
  }else{
   const f=ctx.createBiquadFilter();
   f.type=spec.baseType;
   f.frequency.value=initialHz;
   f.Q.value=-6.0206; // approximation douce modulable si WebAudio
   if(detune)f.detune.value=detune;
   nodes.push(f);
  }
 }else if(nativePoles){
  const f=ctx.createBiquadFilter();
  f.type=spec.baseType;
  if(spec.stages>1)f.stages=spec.stages;
  f.frequency.value=initialHz;
  f.Q.value=initialQ;
  if(spec.usesGain)f.gain.value=initialGain;
  if(detune)f.detune.value=detune;
  nodes.push(f);
 }else{
  for(let s=0;s<spec.stages;s++){
   const f=ctx.createBiquadFilter();
   f.type=spec.baseType;
   f.frequency.value=initialHz;
   f.Q.value=spec.usesDbQ?stageQDbWebAudio(spec.stages,s,initialQ):initialQ;
   if(spec.usesGain)f.gain.value=initialGain/spec.stages;
   if(detune)f.detune.value=detune;
   if(nodes.length)nodes[nodes.length-1].connect(f);
   nodes.push(f);
  }
 }
 if(cleanup)for(const n of nodes)cleanup.push(n);
 const biquads=nodes.filter(n=>n&&n.frequency);
 const applyParam=(param,val,at,smooth)=>{
  if(!param)return;
  if(smooth&&at!=null){try{param.setTargetAtTime(val,at,0.02);return;}catch(_){}}
  if(at!=null&&!smooth){try{param.setValueAtTime(val,at);return;}catch(_){}}
  param.value=val;
 };
 return {
  input:nodes[0],
  output:nodes[nodes.length-1],
  primary:biquads[0]||nodes[0],
  nodes,
  biquads,
  spec,
  setFrequency(v,at=null,smooth=false){
   const f=clampHz(v);
   for(const n of biquads)applyParam(n.frequency,f,at,smooth);
  },
  setQ(v,at=null,smooth=false){
   if(spec.isOnePole)return;
   for(let s=0;s<biquads.length;s++){
    const qv=(!nativePoles&&spec.usesDbQ&&biquads.length>1)?stageQDbWebAudio(biquads.length,s,v):v;
    applyParam(biquads[s].Q,qv,at,smooth);
   }
  },
  setGain(v,at=null,smooth=false){
   if(!spec.usesGain)return;
   const g=Math.max(-48,Math.min(48,Number.isFinite(+v)?+v:0));
   const div=(!nativePoles&&biquads.length>1)?biquads.length:1;
   for(const n of biquads)applyParam(n.gain,g/div,at,smooth);
  },
  setDetune(cents,at=null,smooth=false){
   const d=Math.max(-153600,Math.min(153600,Number.isFinite(+cents)?+cents:0));
   for(const n of biquads)applyParam(n.detune,d,at,smooth);
  },
  connectModFrequency(src){for(const n of biquads)src.connect(n.frequency);},
  connectModDetune(src){for(const n of biquads)src.connect(n.detune);},
 };
}

export function extraVoiceFilters(ctx,region,velocityAmount,output,cleanup,controls={},onChange=null){
 for(let i=region.extraFilters.length-1;i>=0;i--){
  const e=region.extraFilters[i];
  const fk='EXTRA_HZ_'+i,qk='EXTRA_Q_'+i;
  const dynamic=controls?.[fk]!=null||controls?.[qk]!=null;
  const hz=e.velocity&&region.vf?evalTable(region.vf.tab,Math.max(0,region.vf.x0-velocityAmount)):e.hz;
  if(hz<=0){const z=ctx.createGain();z.gain.value=0;z.connect(output);cleanup.push(z);output=z;continue;}
  const h=createAuthoredFilter(ctx,{type:e.type,hz:controls?.[fk]??hz,res:controls?.[qk]??e.res,q:e.q,gainDb:e.gain,staticOnly:!dynamic},cleanup);
  if(dynamic&&onChange)onChange((values,when)=>{
   if(values[fk]!=null)h.setFrequency(values[fk],when,true);
   if(values[qk]!=null){
    const q=Math.max(.001,Math.min(24,values[qk]));
    h.setQ(h.spec.usesDbQ?20*Math.log10(q):q,when,true);
   }
  });
  h.output.connect(output);
  output=h.input;
 }
 return output;
}
// 3.29.27 + 3.30.1 : effets de couche de l'auteur (Decent <group><effects>) joués voix par voix, dans leur ordre exact :
// filtres 1p/2p/4p/6p (lowpass, highpass, peak, notch, bandpass, lowshelf, highshelf), tone, gain, chorus.
export function groupVoiceEffects(ctx,list,controls,output,cleanup,start,stopAt){
 const live=[];
 for(const q of [...list].reverse()){
  if(q.type==='chorus'){
   const mix=Math.max(0,Math.min(1,controls?.chorusMix??q.mix)),inp=ctx.createGain(),dry=ctx.createGain(),wet=ctx.createGain(),d=ctx.createDelay(.05),lfo=ctx.createOscillator(),depth=ctx.createGain();
   d.delayTime.value=.007;lfo.frequency.value=Math.max(.01,q.rate||.2);depth.gain.value=.005*Math.max(0,Math.min(1,q.depth??.2));
   lfo.connect(depth);depth.connect(d.delayTime);inp.connect(dry);inp.connect(d);d.connect(wet);dry.connect(output);wet.connect(output);
   dry.gain.value=1-mix;wet.gain.value=mix;lfo.start(start);if(Number.isFinite(stopAt))lfo.stop(stopAt);
   cleanup.push(inp,dry,wet,d,depth,{disconnect(){try{lfo.stop();}catch(_){}try{lfo.disconnect();}catch(_){}}});
   live.push((c,at)=>{const m=Math.max(0,Math.min(1,c?.chorusMix??q.mix));dry.gain.setTargetAtTime(1-m,at,.02);wet.gain.setTargetAtTime(m,at,.02);});
   output=inp;continue;
  }
  if(q.type==='gain'){
   const g=ctx.createGain();g.gain.value=Math.pow(10,Math.max(-48,Math.min(24,q.level||0))/20);
   g.connect(output);cleanup.push(g);output=g;continue;
  }
  if(q.type==='tone'){
   const h=createAuthoredFilter(ctx,{type:'highshelf',hz:2200,gainDb:Math.max(-1,Math.min(1,q.tone||0))*9},cleanup);
   h.output.connect(output);output=h.input;continue;
  }
  const isHp=String(q.type||'').startsWith('highpass');
  const hzOf=c=>Math.max(10,Math.min(ctx.sampleRate*.45,isHp?(c?.hpHz??q.hz):q.hz));
  const h=createAuthoredFilter(ctx,{type:q.type,poles:q.poles,hz:hzOf(controls),res:q.res,q:q.q,gainDb:q.gain||0,staticOnly:!isHp},cleanup);
  h.output.connect(output);output=h.input;
  if(isHp)live.push((c,at)=>{h.setFrequency(hzOf(c),at,true);});
 }
 return {output,update:(c,at)=>live.forEach(fn=>fn(c,at))};
}
