// 5.5 (Lot 0.2.2 & 0.2.3) : portamento continu selon l'intervalle (sans rupture 4→5 demi-tons)
// et coordination stricte du chevauchement réellement disponible entre prise sortante et entrante.
export function slidePlan(mode,delta,gap,dur,opts={}){
 if(mode!=='port'||!delta||gap<.16||dur<.09||opts.authoredGlide||opts.recordedInterval)return null;
 const n=Math.abs(delta),sign=Math.sign(delta);
 const velFactor=Number.isFinite(opts.vel)?(1.12-.24*Math.max(0,Math.min(1,opts.vel))):1;
 const regFactor=Number.isFinite(opts.midi)?(opts.midi<52?1.08:opts.midi>78?.92:1):1;
 const baseSec=.058+.014*Math.min(6,n);
 const seconds=Math.min(.13,baseSec*velFactor*regFactor,gap*.4,dur*.45);
 if(n<=4){
  const c=100*delta;
  return {seconds,shared:true,share:1,cents:c,oldCents:c,newCents:c};
 }
 // Progression continue au-delà de 4 demi-tons : décroissance douce pour éviter toute marche brutale
 // tout en bornant la transposition pour préserver le timbre acoustique sur les grands sauts.
 const excess=n-4;
 const oldShare=Math.exp(-excess*.28);
 const newShare=Math.exp(-excess*.20);
 const oldCents=sign*Math.round(400*oldShare);
 const newCents=sign*Math.round(400*newShare);
 return {seconds,shared:Math.abs(oldCents)>=10,share:newShare,cents:newCents,oldCents,newCents};
}
export function slideSource(src,plan,start,old=false){
 if(!plan)return;
 const span=old?(plan.oldCents??(plan.shared?plan.cents:0)):(plan.newCents??plan.cents);
 if(!span||Math.abs(span)<1)return;
 const p=src.detune;
 for(let i=0;i<=16;i++){
  const u=i/16, cents=span*(u*u*(3-2*u)-(old?0:1))||0;
  if(i)p.linearRampToValueAtTime(cents,start+plan.seconds*u);
  else p.setValueAtTime(cents,start);
 }
}
export function joinDuration(gap,dur){
 return Math.max(.008,Math.min(.062,.025+.075*gap,.42*gap,.42*dur));
}
// Calcule le chevauchement réellement utilisable avant la fin physique ou programmée de la prise sortante.
export function usableOverlap(v,at,requestedSeconds){
 const requested=Math.max(.004,Number.isFinite(requestedSeconds)?requestedSeconds:.02);
 const endLimit=Number.isFinite(v?.end)?v.end:Infinity;
 const remaining=Number.isFinite(endLimit)?Math.max(0,endLimit-at):requested;
 const seconds=remaining<=0?0:Math.min(requested,remaining);
 const constrained=seconds<requested-1e-6;
 const stopAt=Number.isFinite(endLimit)?Math.min(at+seconds+.005,endLimit):at+seconds+.005;
 return {usable:seconds,seconds,requested,remaining,stopAt,constrained};
}
// Match the actual attack of the next mapped voice, including Decent's
// nonlinear attack. Never reset a released voice to its nominal peak, and never
// outrun the remaining audible tail of the outgoing take.
export function retireTake(v,at,seconds,incoming,slide){
 const ov=usableOverlap(v,at,seconds);
 const fadeSec=ov.seconds;
 const p=v.out.gain,level=v.joinLevel(at);
 if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(at);else p.cancelScheduledValues(at);
 p.setValueAtTime(level,at);
 if(fadeSec>0){
  for(let i=1;i<=16;i++){
   const u=i/16,x=Math.min(1,Math.max(0,incoming(u)));
   p.linearRampToValueAtTime(i===16?0:level*Math.sqrt(1-x*x),at+fadeSec*u);
  }
 }else{
  p.setValueAtTime(0,at);
 }
 for(const src of v.mappedSources){
  slideSource(src,slide,at,true);
  try{src.stop(Math.min(ov.stopAt,src===v.mappedSources[0]?v.joinMainEnd??Infinity:Infinity));}catch(_){}
 }
 v.supersededByLegato=true;
 v.endCause='legato_handoff';
 v.end=Math.min(v.end,ov.stopAt);
 return {...ov,level};
}
