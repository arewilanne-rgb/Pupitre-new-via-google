// Read-only, bounded comparison of already decoded PCM. No phase shift, sample
// copy, decoding or scan of the recording at note onset (512 points across two channels).
export function sourceCorrelation(left,right,at,seconds=.045){
 if(!left?.length||!right?.length)return null;
 const point=(sources,t,ch)=>{let sum=0;for(const s of sources){if(t<s.start)continue;let p=s.offset+(t-s.start)*s.rate;
  if(s.loopEnd>s.loopStart&&p>=s.loopEnd)p=s.loopStart+(p-s.loopStart)%(s.loopEnd-s.loopStart);
  const frame=p*s.buffer.sampleRate,i=Math.floor(frame),d=s.buffer.getChannelData(Math.min(ch,s.buffer.numberOfChannels-1));if(i<0||i>=d.length)continue;
  const x=d[i]+((d[i+1]??d[i])-d[i])*(frame-i);sum+=x*(typeof s.weight==='function'?s.weight(t):s.weight??1);
 }return sum;};
 let xy=0,xx=0,yy=0;const n=256;
 for(let ch=0;ch<2;ch++)for(let i=0;i<n;i++){const t=at+(i+.5)/n*seconds,a=point(left,t,ch),b=point(right,t,ch);xy+=a*b;xx+=a*a;yy+=b*b;}
 return xx*yy>1e-20?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):null;
}
export function sourceCrossfade(correlation,points=64){
 // Use energy compensation for correlated sources. Progressively withdraw
 // compensation in antiphase, where boosting both sources cannot undo cancellation.
 const known = Number.isFinite(correlation);
 const rho = known ? Math.max(-1, Math.min(1, correlation)) : 0;
 const blend = known ? 1 + Math.min(0, rho) : 0;
 const incoming = new Float32Array(points), outgoing = new Float32Array(points);
 for(let i=0;i<points;i++){
  const x=i/(points-1), a=1-x, b=x;
  const powerNorm=Math.sqrt(a*a+b*b+2*Math.max(0,rho)*a*b);
  const normal=1+(powerNorm-1)*blend;
  incoming[i]=b/normal;
  outgoing[i]=a/normal;
 }
 return{incoming,outgoing,correlation,phaseAdjusted:false};
}
// 3.29.41 (Lot 10) : gains de mélange à puissance constante sur zone de recouvrement [0..1]
export function equalPowerCrossfadeGains(t){
 const x=Math.max(0,Math.min(1,Number.isFinite(t)?t:0));
 return{gainLow:Math.cos(x*Math.PI*0.5),gainHigh:Math.sin(x*Math.PI*0.5)};
}
// 3.29.41 (Lot 8) : gains de fondu de boucle égal-puissance (avec compensation douce de corrélation si connue)
export function loopCrossfadeGains(t,correlation=null){
 const {gainLow,gainHigh}=equalPowerCrossfadeGains(t);
 if(correlation===null||!Number.isFinite(correlation)||correlation<=0)return{gainOut:gainLow,gainIn:gainHigh};
 const rho=Math.max(0,Math.min(1,correlation));
 const norm=Math.sqrt(gainLow*gainLow+gainHigh*gainHigh+2*rho*gainLow*gainHigh);
 return{gainOut:gainLow/norm,gainIn:gainHigh/norm};
}
// 3.29.41 (Lot 10) : création automatique d'une zone de fondu croisé ±8 unités de vélocité
// entre couches de vélocité adjacentes sans transition explicite (xfin_lovel/xfin_hivel ou loVelCrossfade).
const originals=new WeakMap(),softwareFades=new WeakSet();
export function writtenVelocity(r,velocity){
 const range=originals.get(r),v=Math.round(velocity*127);
 return !range||(v>=range.lo&&v<=range.hi);
}
export function velocityBehavior(r,faithful){
 return faithful&&originals.has(r)?originals.get(r).behavior:r.behavior;
}
export function smoothVelocity(op,v){
 if(!softwareFades.has(op)||op.hi<=op.lo)return Math.round(v);
 const u=Math.max(0,Math.min(1,(v-op.lo)/(op.hi-op.lo)));
 return op.lo+(op.hi-op.lo)*u*u*(3-2*u);
}
export function autoVelocityCrossfade(regions,halfWidth=8){
 if(!Array.isArray(regions)||regions.length<2||!(halfWidth>0)||regions.some(r=>r?.micBus!=null&&r.micBus>=0))return regions;
 const groups=new Map();
 for(const r of regions){
  if(!r||r.art==='__ir'||(r.trigger&&r.trigger!=='attack'))continue;
  if(r.autoVelCrossfadeApplied)continue;
  const key=[r.lokey??0,r.hikey??127,r.art||'sus',r.seq??1,r.micBus??-1,r.layerName||''].join(':');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 const hasExplicitVelFade=r=>!!r.behavior?.ops?.some(o=>o.op==='velocityFade');
 for(const list of groups.values()){
  if(list.length<2)continue;
  list.sort((a,b)=>(a.lovel??0)-(b.lovel??0)||(a.hivel??127)-(b.hivel??127));
  const orig=list.map(r=>({lo:r.lovel??0,hi:r.hivel??127,explicit:hasExplicitVelFade(r)}));
  for(let i=0;i<list.length-1;i++){
   const A=list[i],B=list[i+1],oA=orig[i],oB=orig[i+1];
   // Only contiguous non-overlapping layers without explicit velocityFade
   if(oA.hi+1!==oB.lo)continue;
   if(oA.explicit||oB.explicit)continue;
   if((A.behavior?.ops.length??0)>=32||(B.behavior?.ops.length??0)>=32)continue;
   const spanA=oA.hi-oA.lo,spanB=oB.hi-oB.lo;
   if(spanA<20||spanB<20)continue;
   const w=Math.min(halfWidth,Math.max(1,Math.floor(spanA*0.5)),Math.max(1,Math.floor(spanB*0.5)));
   if(w<1)continue;
   const mid=(oA.hi+oB.lo)*0.5; // e.g. (64+65)/2 = 64.5 -> lo=57, hi=72
   const lo=Math.max(oA.lo,Math.ceil(mid-w));
   const hi=Math.min(oB.hi,Math.floor(mid+w));
   if(!(hi>lo))continue;
   for(const r of [A,B])if(!originals.has(r)){
    originals.set(r,{lo:r.lovel??0,hi:r.hivel??127,behavior:r.behavior});
    if(r.behavior)r.behavior={...r.behavior,ops:r.behavior.ops.slice()};
   }
   A.hivel=Math.max(A.hivel??oA.hi,hi);
   B.lovel=Math.min(B.lovel??oB.lo,lo);
   A.behavior??={version:1,ops:[]};
   B.behavior??={version:1,ops:[]};
   A.behavior.ops.push({op:'velocityFade',lo,hi,direction:'out',curve:'power'});
   B.behavior.ops.push({op:'velocityFade',lo,hi,direction:'in',curve:'power'});
   softwareFades.add(A.behavior.ops.at(-1));softwareFades.add(B.behavior.ops.at(-1));
   A.autoVelCrossfadeApplied=true;
   B.autoVelCrossfadeApplied=true;
  }
 }
 return regions;
}
