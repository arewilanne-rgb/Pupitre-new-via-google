// Amplitude automation with a fixed note origin. Editing ADSR retargets the
// current phase; it never restarts the source or jumps back to the attack.
// 3.29.27 : courbes d'enveloppe de Decent (attackCurve, decayCurve, releaseCurve : −100…100, 0 = droite). Attaque :
// négatif = montée rapide puis douce (logarithmique), positif = départ lent (exponentielle). Déclin et relâchement :
// positif = chute rapide au début (exponentielle), négatif = chute lente au début.
export const DECENT_CURVES = Object.freeze([-100, 100, 100]);

export function curveShape(u,c,fastWhenPositive){u=Math.max(0,Math.min(1,u));if(!c)return u;const k=1+3*Math.min(1,Math.abs(c)/100),fast=fastWhenPositive?c>0:c<0;return fast?1-Math.pow(1-u,k):Math.pow(u,k);}
// 3.29.41 (Lot 3 & Lot 11) : modulation d'attaque selon la vélocité (+27 ms max sous v=0.45, franche au-dessus de 0.80,
// désactivée sur percussions) + garde anti-clic de 1,5 ms si le début de l'échantillon a été auto-rogné.
export function velocityAttackSeconds(baseAttackSec,velNorm,{isPercussion=false,isPlucked=false,family='',autoTrimmed=false,semitoneDelta=0}={}){
 const v=Math.max(0,Math.min(1,Number.isFinite(velNorm)?velNorm:0.75));
 let att=Math.max(0.0001,Number.isFinite(baseAttackSec)?baseAttackSec:0.001);
 const noSynthetic=isPercussion||isPlucked||['percu','claviers','pincees'].includes(family);
 if(!noSynthetic&&v<0.45)att+=Math.min(0.010,(0.45-v)*0.022);
 // Lot 2 (5.10.0) : compensation d'attaque lors d'une transposition vers le haut (> +2 demi-tons) plafonnée à +4 ms
 if(!noSynthetic&&Number.isFinite(semitoneDelta)&&semitoneDelta>2)att+=Math.min(0.004,(semitoneDelta-2)*0.0008);
 if(autoTrimmed)att=Math.max(0.0015,att);
 return att;
}
export function heldEnvelopeAt(spec,elapsed){
 if(elapsed<=spec.delay)return 0;const x=elapsed-spec.delay,c=spec.curves||[0,0,0];
 if(x<spec.attack)return curveShape(x/spec.attack,c[0],false);
 if(x<spec.attack+spec.hold)return 1;
 if(spec.decay&&x<spec.attack+spec.hold+spec.decay)return 1+(spec.sustain-1)*curveShape((x-spec.attack-spec.hold)/spec.decay,c[1],true);
 return spec.sustain;
}
export function mappedAmplitude(ctx,param,initial,{start,gate,peak,sourceEnd=Infinity,onEnd=()=>{}}){
 let spec={...initial},off=gate,limit=sourceEnd,anchor=null,releaseAnchor=null,end=0;
 const heldAt=t=>peak*heldEnvelopeAt(spec,t-start);
 const bodyAt=t=>anchor&&t>=anchor.at&&t<anchor.until?anchor.value+(heldAt(anchor.until)-anchor.value)*(t-anchor.at)/(anchor.until-anchor.at):heldAt(t);
 const relCurveOf=()=>spec.curves?.[2]||0;
 const hasRelCurve=()=>!!relCurveOf();
 const useShapedRel=()=>!!(spec.linearRelease||hasRelCurve());
 const makeReleaseAnchor=(at,value)=>({at,value,tau:Math.max(.0006,spec.release/3),linear:useShapedRel(),duration:Math.max(.002,spec.release),curve:relCurveOf()});
 const rawAt=t=>{
  if(t<start)return 0;
  if(Number.isFinite(off)&&t>=off){
   const a=releaseAnchor||{at:off,value:bodyAt(off),tau:Math.max(.0006,spec.release/3),linear:useShapedRel(),duration:Math.max(.002,spec.release),curve:relCurveOf()};
   if(a.linear){
    const u=(t-a.at)/Math.max(.002,a.duration);
    return u>=1?0:a.value*(1-curveShape(u,a.curve,true));
   }
   return a.value*Math.exp(-Math.max(0,t-a.at)/Math.max(.0006,a.tau));
  }
  return bodyAt(t);
 };
 const valueAt=t=>!end||!Number.isFinite(end)?rawAt(t):t>=end?0:t>end-.008?rawAt(end-.008)*(end-t)/.008:rawAt(t);
 function hold(at,value){if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(at);else param.cancelScheduledValues(at);param.setValueAtTime(value,at);}
 function schedule(from,value,initially=false){
  hold(from,value);
  let future=from;
  if(anchor&&from<off){future=anchor.until;param.linearRampToValueAtTime(heldAt(future),future);}
  const boundaries=[start+spec.delay,start+spec.delay+spec.attack,start+spec.delay+spec.attack+spec.hold,start+spec.delay+spec.attack+spec.hold+spec.decay];
  for(let i=0;i<boundaries.length;i++){
   const at=Math.min(boundaries[i],off);if(at<=future)continue;
   if(i===0)param.setValueAtTime(0,at);else if(i===2)param.setValueAtTime(bodyAt(at),at);
   else{const curved=(spec.curves||[])[i===1?0:1];if(curved){const a0=future,N=12;for(let k=1;k<N;k++){const w=a0+(at-a0)*k/N;param.linearRampToValueAtTime(bodyAt(w),w);}}param.linearRampToValueAtTime(bodyAt(at),at);}
   future=at;if(at>=off)break;
  }
  // 5.5 (Lot 0.2.1) : loi de relâchement unifiée entre partition programmée, relâchement clavier et retouche mid-release.
  const relLinear=releaseAnchor?releaseAnchor.linear:useShapedRel();
  const relCurve=releaseAnchor?releaseAnchor.curve:relCurveOf();
  const relDur=releaseAnchor?releaseAnchor.duration:Math.max(.002,spec.release);
  const relTau=releaseAnchor?releaseAnchor.tau:Math.max(.0006,spec.release/3);
  const relOrigin=releaseAnchor?.at??off;
  if(Number.isFinite(off)){
   const relStart=off>=future?off:from;
   const relStartVal=releaseAnchor&&relStart<=releaseAnchor.at+1e-9?releaseAnchor.value:(off>=future?bodyAt(off):rawAt(from));
   const relEnd=Math.max(relStart+.008,relOrigin+relDur);
   if(off>=future)param.setValueAtTime(relStartVal,relStart);
   if(relLinear){
    if(relCurve){
     const N=16;
     for(let k=1;k<N;k++){const w=relStart+(relEnd-relStart)*k/N;param.linearRampToValueAtTime(rawAt(w),w);}
    }
    param.linearRampToValueAtTime(0,relEnd);
   }else param.setTargetAtTime(0,relStart,relTau);
  }
  end=Number.isFinite(off)?Math.min(limit,(relLinear?relOrigin+relDur:relOrigin+relDur*1.8)):limit;
  // A release shortened below its elapsed age still gets an 8 ms fade (guarded against limit < from + 0.008).
  end=Math.min(limit,Math.max(from+.008,end));
  if(Number.isFinite(end)){
   const at=Math.min(end,Math.max(from,end-.008));
   hold(at,valueAt(at));
   if(end>at)param.linearRampToValueAtTime(0,end);else param.setValueAtTime(0,end);
  }
  onEnd(end,initially);
 }
 param.value=0;schedule(Math.min(start,ctx.currentTime),0,true);
 return{valueAt,get end(){return end;},get releaseSeconds(){return spec.release;},get gate(){return off;},
  apply(next,at){
   if(at>=end)return;const changed=Object.keys(spec).some(k=>next[k]!==spec[k]);if(!changed)return;
   const value=valueAt(at),inRelease=at>=off;spec={...next};
   if(inRelease){releaseAnchor=makeReleaseAnchor(at,value);anchor=null;}
   else{anchor={at,value,until:Math.min(at+.02,off)};releaseAnchor=null;}
   schedule(at,value);
  },
  release(at,nextSourceEnd=limit){
   if(at>=off)return false;const value=valueAt(at);off=at;limit=nextSourceEnd;anchor=null;releaseAnchor=makeReleaseAnchor(at,value);schedule(at,value);return true;
  }
 };
}
