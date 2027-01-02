import {slidePlan,slideSource,joinDuration,usableOverlap} from './connected-notes.js';
import {bankProgram,blendWeights} from './bank-program.js';
import {bankGain} from './bank-config.js';
import {velocityGain} from './bank-expression.js';
import {BUTTERWORTH_LP_Q_DB} from './mapped-extra-filters.js';
import {sourceCorrelation,sourceCrossfade} from './source-crossfade.js';
import {faithfulPlayback} from './playback-fidelity.js';
import {strength,stableNoise,bounded,dynamicAt,layerWeights,focusedLayerWeights,nativeGesture,railsbackStretchCents,registerReleaseFactor} from './performance.js';
import {sustainAnalysis,sustainedBuffer,canLinkNative} from './performance-buffer.js';
const lines=new WeakMap();
export const performanceMetrics={voices:0,layered:0,links:0,vibrato:0,resonance:0,roundRobin:0,portamento:0};
export function clearPerformanceVoices(ctx){lines.delete(ctx);}
// 3.26.6 : lecture légère (écoute en direct seulement, jamais l'export ni Préparer) : pas de résonances sympathiques
// du piano, vibrato gardé pour les instruments solistes seulement (sur un pupitre il valait ≈ 0,7 centième au plus).
// 3.26.28 : et une seule couche de nuance par note (la plus présente, au niveau de la somme en puissance des couches) :
// chaque couche est un son stéréo lu à une autre hauteur (mesuré : violoncelle 0,91 → 0,49 % d'un cœur par note).
let lightLive=false;
export function setLightPerformance(on){lightLive=!!on;}
function lane(ctx,key){let m=lines.get(ctx);if(!m){m=new Map();lines.set(ctx,m);}return [m,m.get(key)];}
function ramp(param,value,time,tau=.012){param.setTargetAtTime(value,time,tau);}
// Snap a legato bodyStart offset onto the nearest rising zero-crossing (ch 0) within ±windowSec.
export function findZeroCrossing(buffer,targetSec,windowSec=0.003){
 if(!buffer||typeof buffer.getChannelData!=='function'||!buffer.sampleRate||!buffer.length)return Math.max(0,Number(targetSec)||0);
 const sr=buffer.sampleRate,len=buffer.length,dur=len/sr;
 const target=Math.max(0,Math.min(dur,Number(targetSec)||0));
 const d=buffer.getChannelData(0);
 if(!d||d.length<2)return target;
 const center=Math.max(1,Math.min(d.length-1,Math.round(target*sr)));
 const radius=Math.max(1,Math.round(Math.max(0,windowSec)*sr));
 const lo=Math.max(1,center-radius),hi=Math.min(d.length-1,center+radius);
 let bestIdx=-1,bestDist=Infinity;
 for(let i=lo;i<=hi;i++){
  if(d[i-1]<=0&&d[i]>=0&&(d[i-1]<0||d[i]>0)){
   const dist=Math.abs(i-center);
   if(dist<bestDist){bestDist=dist;bestIdx=i;}
  }
 }
 return bestIdx>=0?bestIdx/sr:target;
}
export function nativeVoice(ctx,v,choices,meta,name,midi,t,dur,vel,opts,finish){
  const reader=bankProgram(meta);
  const kind=reader.profile?.kind||'strings',art=choices[0].region.art;
  const held=!reader.decay&&!['pizz','stac'].includes(art),piano=kind==='piano',short=['pizz','stac'].includes(art);
  // Realtime callers prepare PCM in the worker; offline/compatibility callers share the same math.
  const prepared=choices.map(c=>{const info=held?(c.prepared?.info||sustainAnalysis(c.sample.buf)):null,rate=reader.fixed?1:2**((midi-c.region.root)/12+(c.region.tune||0)/1200);return {...c,info,loop:held&&(dur*rate+(info?.bodyStart||0)>info.bodyEnd)?(c.prepared?.loop||sustainedBuffer(ctx,c.sample.buf)):{buffer:c.sample.buf}};});
  // 3.26.5 : note jouée en direct (clavier) : toutes les couches restent prêtes pour la roue de modulation
  const isOffline=(typeof OfflineAudioContext!=='undefined'&&ctx instanceof OfflineAudioContext)||!!ctx?.__offline||!!ctx?._t?.offline||!!ctx?.offline;
  const live=!isOffline&&(opts.liveHeld||opts.liveDynamics||dur>=119||t-ctx.currentTime<.06);
  if(!isOffline)t=Math.max(t,ctx.currentTime+.006);
  const key=(opts.polyKey||opts.bus||'live')+':'+(opts.legKey||'')+':'+name, [map,previous]=lane(ctx,key);
  const same=previous&&Math.abs(previous.t-t)<.004;
  const linked=!!(held&&!opts.perfChord&&(opts.legato||opts.art==='leg')&&!same&&previous&&t-previous.t>.025&&canLinkNative(previous,t)&&previous.off>previous.t+.03);
  map.set(key,{v,t,off:t+dur,midi,ambiguous:!!same});
  const faithful=faithfulPlayback();
  const seed=opts.perfSeed||key+':'+midi+':'+Math.round(t*10000),human=faithful?0:strength('humanize');
  const detune=(held?stableNoise(seed,1)*human*(meta.solo?1.2:2):0)+(piano&&!faithful?railsbackStretchCents(midi):0);
  const delay=!faithful&&opts.bus&&opts.perfOnset?Math.max(0,opts.perfOnset):0;
  const start=t+(linked?0:delay),attack=(linked?(faithfulPlayback()?.045:.025):short?.002:piano?.002:Math.min(.12,.012+(1-vel)*.065))*(opts.shape?.att||1);
  const rel=(short?.09:piano?.18+(faithful?0:strength('resonance'))*.35:Math.min(.5,(meta.profile?.rel||.16)*.7+(opts.taper?.14:0)))*(opts.shape?.rel||1)*(faithful?1:registerReleaseFactor(midi));
  const sources=[],cleanup=[],sourceEnds=new Map(),envelope=v.out.gain;
  const weights=(centres,value)=>blendWeights(meta,centres,value);
  let destination=v.out;
  if(kind==='strings'&&!faithful){const hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=Math.max(18,Math.min(70,440*2**((midi-69)/12)*.23));hp.Q.value=BUTTERWORTH_LP_Q_DB;hp.connect(v.out);destination=hp;cleanup.push(hp);}
  let peak=reader.level*velocityGain(vel,{dynamicRangeDb:/kawai|kick|grosse[ _-]?caisse/i.test(name)?26:22,gamma:.64})*(opts.bankLevel??bankGain(name))*(opts.shape?.gain||1)*10**(stableNoise(seed,2)*human*.45/20);
  if(!faithful&&(short||kind==='drum'))peak*=1+strength('impacts')*.12;
  const attackTime=Math.min(attack,dur*.4);
  const swell=!faithful&&held&&!linked&&dur>.5&&/strings|wind|brass|choir|voice/.test(kind);
  const swellTime=.15+.20*(1-vel), onsetLevel=swell?1-.1*(1-vel):1;
  envelope.value=0;
  envelope.setValueAtTime(0,start);
  envelope.linearRampToValueAtTime(peak*onsetLevel,start+attackTime);
  if(swell){
    envelope.linearRampToValueAtTime(peak,start+attackTime+swellTime);
    const tone=ctx.createBiquadFilter();tone.type='highshelf';tone.frequency.value=3500;
    tone.gain.setValueAtTime(-1.2*(1-vel),start);
    tone.gain.linearRampToValueAtTime(0,start+attackTime+swellTime);
    tone.connect(destination);destination=tone;cleanup.push(tone);
  }
  const oneShot=kind==='drum';
  const off=oneShot?start+Math.max(...choices.map(c=>c.sample.buf.duration)):start+dur;
  if(oneShot)v.ignoreNoteOff=true;
  const nonLinkedLevelAt=when=>{
    if(when<=start)return 0;
    if(when<start+attackTime)return peak*onsetLevel*((when-start)/Math.max(1e-6,attackTime));
    if(swell&&when<start+attackTime+swellTime)return peak*(onsetLevel+(1-onsetLevel)*((when-start-attackTime)/Math.max(1e-6,swellTime)));
    return peak;
  };
  const levelAtOff=nonLinkedLevelAt(off);
  envelope.setValueAtTime(levelAtOff,off);envelope.setTargetAtTime(0,off,rel/3);
  let crossfade=null;
  const rawLink=linked?Math.max(0.012,joinDuration(start-previous.t,dur)):.045;
  const linkOv=linked?usableOverlap(previous.v,start,rawLink):null;
  const baseLink=linked&&linkOv.seconds>.004?linkOv.seconds:rawLink;
  const linkSeconds=Math.min(baseLink,Math.max(0.012,dur*0.65));
  const famForSlide=piano?'piano':kind==='drum'?'drum':kind;
  const slide=linked?slidePlan(opts.legato,midi-previous.midi,start-previous.t,dur,{vel,midi,family:famForSlide}):null;
  v.slideSources=[];
  const tailFactor = held ? 2.4 : 2;
  const last = off + rel * tailFactor;
  function fadeTail(releaseAt, level, end) {
    const fadeAt = Math.max(releaseAt, end - .01);
    envelope.setValueAtTime(level * Math.exp(-(fadeAt - releaseAt) / (rel / 3)), fadeAt);
    envelope.linearRampToValueAtTime(0, end);
  }
  if(held&&!oneShot)fadeTail(off, levelAtOff, last);
  // 3.26.5 : courbes calculées d'abord. Une couche de nuance dont le poids reste exactement nul pendant toute la note
  // ne s'entend pas (0 × son) : elle n'est pas créée. Le vibrato (mêmes réglages pour toutes les couches d'une note)
  // et les résonances (filtres linéaires : Σ filtre(couche) = filtre(Σ couches)) sont partagés par la note.
  // Même résultat, moins de nœuds par note.
  const steps=held?Math.min(4096,Math.max(8,Math.ceil(dur*16))):2;
  const curves=prepared.map(({region:r,centres,index,weight})=>{
    const curve=new Float32Array(steps),expressionCurve=new Float32Array(steps);
    for(let i=0;i<steps;i++){
      const x=i/(steps-1),seconds=x*dur,dynamic=dynamicAt(vel,opts,x);
      const breath=r.singer?1-.12*human*Math.pow(.5+.5*Math.sin(seconds/(2.8+Math.abs(stableNoise(r.singer)))*2*Math.PI+stableNoise(r.singer,7)*Math.PI),8):1;
      const expression=held?bounded(.65+.35*dynamic/Math.max(.15,vel),.4,1.5)*nativeGesture(opts.art,seconds,dur):1;
      curve[i]=centres.length>1?weights(centres,dynamic)[index]:weight;
      expressionCurve[i]=breath*expression*10**((r.volume||0)/20);
    }
    return {curve,expressionCurve,silent:!live&&centres.length>1&&curve.every(x=>x===0)};
  });
  if(curves.every(c=>c.silent))curves.forEach(c=>{c.silent=false;});
  const light=lightLive&&!faithful&&!(ctx instanceof OfflineAudioContext);
  if(light&&!live){
    const open=curves.map((c,i)=>c.silent?-1:i).filter(i=>i>=0);
    if(open.length>1){
      const mean=c=>c.reduce((a,x)=>a+x,0)/c.length,keep=open.reduce((a,i)=>mean(curves[i].curve)>mean(curves[a].curve)?i:a,open[0]);
      const merged=new Float32Array(steps);for(let k=0;k<steps;k++){let e=0;for(const i of open)e+=curves[i].curve[k]**2;merged[k]=Math.sqrt(e);}
      open.forEach(i=>{if(i===keep)curves[i].curve=merged;else curves[i].silent=true;});
      performanceMetrics.lightLayers=(performanceMetrics.lightLayers||0)+open.length-1;
    }
  }
  const vibAmount=strength('vibrato')*(meta.solo?1:.12),wantVib=(!faithful||opts.art==='vib')&&held&&opts.expr!==false&&vibAmount>0&&dur>.45&&!(light&&!meta.solo);
  let sharedVib=null,skipped=0;
  v.linkSources=[];
  prepared.forEach(({region:r,sample,centres,index,weight,info,loop:lp},layer)=>{
    const {curve,expressionCurve,silent}=curves[layer];
    if(silent){skipped++;return;}
    const src=ctx.createBufferSource(),buf=sample.buf;
    let rate=reader.fixed?1:2**((midi-r.root)/12+(detune+(r.tune||0))/1200);
    const rawSkip=info?(linked?info.bodyStart:info.offset):0;
    const skip=linked&&rawSkip>0?findZeroCrossing(lp.buffer||buf,rawSkip,0.003):rawSkip;
    src.buffer=lp.buffer;src.playbackRate.value=rate;
    v.slideSources.push(src);
    slideSource(src,slide,start);
    if(lp.start!==undefined){src.loop=true;src.loopStart=lp.start;src.loopEnd=lp.end;}
    const sourceEnd=src.loop?last:Math.min(last,start+(buf.duration-skip)/rate);
    // 3.26.5 : un gain qui vaut 1 du début à la fin (couche unique, expression neutre) ne change rien : il n'est pas créé.
    // L'ordre des multiplications restantes est inchangé (fin douce → poids de couche → expression).
    const unity=a=>a.every(x=>x===1),needGain=centres.length>1||!unity(curve),needExpr=!unity(expressionCurve);
    const gain=needGain?ctx.createGain():null;
    const expressionGain=needExpr?ctx.createGain():null;
    if(gain){gain.gain.value=curve[0];gain.gain.setValueAtTime(curve[0],start);if(held&&dur>.04)gain.gain.setValueCurveAtTime(curve,start+.0001,Math.max(.001,dur-.0001));cleanup.push(gain);}
    if(expressionGain){expressionGain.gain.value=expressionCurve[0];expressionGain.gain.setValueAtTime(expressionCurve[0],start);if(held&&dur>.04)expressionGain.gain.setValueCurveAtTime(expressionCurve,start+.0001,Math.max(.001,dur-.0001));cleanup.push(expressionGain);}
    // Fonction exposée au CC1 : une nouvelle cible remplace la suite programmée proprement.
    let controlledWeight=null;
    const control=value=>{if(!gain)return;controlledWeight=weights(centres,bounded(value))[index];const now=ctx.currentTime;if(gain.gain.cancelAndHoldAtTime)gain.gain.cancelAndHoldAtTime(now);else gain.gain.cancelScheduledValues(now);ramp(gain.gain,weights(centres,bounded(value))[index],now,.035);};
    if(centres.length>1)(v.perfControls||(v.perfControls=[])).push(control);
    // Queue naturelle avec extinction douce : pas de coupure franche au dernier échantillon.
    let node=src;
    if(!src.loop){const endGain=ctx.createGain();endGain.gain.setValueAtTime(1,start);endGain.gain.setValueAtTime(1,Math.max(start,sourceEnd-.015));endGain.gain.linearRampToValueAtTime(0,sourceEnd);node.connect(endGain);node=endGain;cleanup.push(endGain);}
    if(gain){node.connect(gain);node=gain;}
    if(expressionGain){node.connect(expressionGain);node=expressionGain;}
    if(r.pan){const pan=ctx.createStereoPanner();pan.pan.value=r.pan;node.connect(pan);pan.connect(destination);cleanup.push(pan);}else node.connect(destination);
    if(wantVib){
      if(!sharedVib){
        const osc=ctx.createOscillator(),depth=ctx.createGain();osc.frequency.setValueAtTime(4.7+stableNoise(seed,4)*.35,start);osc.frequency.linearRampToValueAtTime(5.15+stableNoise(seed,5)*.3,Math.min(off,start+2.5));
        const max=(meta.recordedVibrato?2.5:11)*vibAmount;
        depth.gain.setValueAtTime(0,start);depth.gain.linearRampToValueAtTime(0,Math.min(off,start+.25));depth.gain.linearRampToValueAtTime(max,Math.min(off,start+.9));depth.gain.setTargetAtTime(max*.55,Math.max(start+.9,off-.25),.12);
        osc.connect(depth);
        // 3.30.3 : vibrato couplé hauteur + micro-trémolo d'amplitude (±3 %) réutilisant le même oscillateur
        if(!faithful&&meta.solo){
          const ampDep=ctx.createGain();const aMax=Math.min(0.035,peak*0.035*vibAmount);
          ampDep.gain.setValueAtTime(0,start);ampDep.gain.linearRampToValueAtTime(0,Math.min(off,start+.25));ampDep.gain.linearRampToValueAtTime(aMax,Math.min(off,start+.9));ampDep.gain.setTargetAtTime(aMax*.55,Math.max(start+.9,off-.25),.12);
          osc.connect(ampDep);ampDep.connect(envelope);cleanup.push(ampDep);
        }
        osc.start(start);sources.push(osc);cleanup.push(depth);sharedVib=depth;
      }
      sharedVib.connect(src.detune);performanceMetrics.vibrato++;
    }
    v.linkSources.push({buffer:lp.buffer,start,offset:skip,rate,loopStart:lp.start??0,loopEnd:lp.end??0,weight:when=>{const x=Math.max(0,Math.min(1,(when-start)/dur)),at=Math.min(curve.length-1,Math.floor(x*(curve.length-1)));return (controlledWeight===null?curve[at]:controlledWeight)*expressionCurve[at];}});
    src.start(start,skip);sourceEnds.set(src,sourceEnd+.002);sources.push(src);
  });
  if(linked){
   if(slide){
    for(const src of previous.v.slideSources||[])slideSource(src,slide,start,true);
    performanceMetrics.portamento++;
   }
   // Guarantee incoming curve always finishes strictly before off so setValueCurveAtTime & setValueAtTime never collide.
   const availForCurve=Math.max(0,(off-start)-0.0012);
   const effectiveLink=Math.min(linkSeconds,availForCurve>0.0015?availForCurve:linkSeconds);
   crossfade=sourceCrossfade(sourceCorrelation(previous.v.linkSources,v.linkSources,start,effectiveLink));const g=previous.v.out.gain,oldPeak=previous.v.envelopeAt?.(start)??previous.v.perfPeak??peak;
    if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(start);else g.cancelScheduledValues(start);g.setValueAtTime(oldPeak,start);
    const outDur=Math.max(0.012,linkSeconds);
    g.setValueCurveAtTime(Float32Array.from(crossfade.outgoing,x=>x*oldPeak),start+.0001,outDur-.0001);
    // Replace the initial attack only; keep release synchronized with exact envelope value at off.
    envelope.cancelScheduledValues(start);envelope.setValueAtTime(0,start);
    let releaseLevel=peak;
    if(availForCurve>=0.0015){
     const curveDur=Math.min(linkSeconds-.0001,availForCurve);
     envelope.setValueCurveAtTime(Float32Array.from(crossfade.incoming,x=>x*peak),start+.0001,curveDur);
     releaseLevel=peak*crossfade.incoming[crossfade.incoming.length-1];
    }else{
     const rampEnd=Math.max(start+.0005,off-.0005);
     envelope.linearRampToValueAtTime(peak,rampEnd);
    }
    envelope.setValueAtTime(releaseLevel,off);envelope.setTargetAtTime(0,off,rel/3);fadeTail(off, releaseLevel, last);
    const prevStop=Math.min(Number.isFinite(previous.v.end)?previous.v.end:Infinity,start+outDur+.01);
    for(const n of previous.v.nodes||[])try{n.stop(prevStop);}catch(_){}previous.v.end=prevStop;previous.v.supersededByLegato=true;previous.v.endCause='legato_handoff';
    previous.v.noteRelease?.cancel?.();
    performanceMetrics.sourceCrossfades=(performanceMetrics.sourceCrossfades||0)+1;performanceMetrics.lastCorrelation=crossfade.correlation;

   performanceMetrics.links++;
  }
  v.sampleStarted=true;v.perfPeak=peak;v.cleanup=cleanup;v.perfBus=opts.bus;v.envelopeAt=when=>when<start?0:peak*(crossfade?crossfade.incoming[Math.min(63,Math.max(0,Math.round((when-start)/linkSeconds*63)))]:Math.min(1,(when-start)/attackTime)*onsetLevel+(swell?(1-onsetLevel)*Math.max(0,Math.min(1,(when-start-attackTime)/swellTime)):0))*(when>off?Math.exp(-(when-off)/(rel/3)):1);
  v.liveRelease=now=>{
    if(oneShot||now>=off||now>=v.end||v.supersededByLegato||v.performanceReleasedAt!=null)return;
    const level=v.envelopeAt(now), end=Math.min(last,now+rel*tailFactor);
    v.performanceReleasedAt=now;v.envelopeAt=when=>level*Math.exp(-Math.max(0,when-now)/(rel/3));
    if(envelope.cancelAndHoldAtTime)envelope.cancelAndHoldAtTime(now);else envelope.cancelScheduledValues(now);
    envelope.setValueAtTime(level,now);
    envelope.setTargetAtTime(0,now,rel/3);
    if(held)fadeTail(now,level,end);
    let latest=now;
    for(const [source,sourceEnd] of sourceEnds){
      const stop=Math.min(end+.002,sourceEnd);
      try{source.stop(stop);}catch(_){}
      latest=Math.max(latest,stop);
    }
    v.end=latest;
  };
  performanceMetrics.voices++;performanceMetrics.skippedLayers=(performanceMetrics.skippedLayers||0)+skipped;if(choices.length>1)performanceMetrics.layered++;if(choices.some(c=>c.region.seq>1))performanceMetrics.roundRobin++;
  finish(v,sources,last+.01);
  // finish() enregistre les handlers ; rétablir ensuite les fins des échantillons courts.
  for(const [source,end]of sourceEnds)try{source.stop(end);}catch(_){}
}
