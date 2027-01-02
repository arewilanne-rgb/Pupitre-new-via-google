// 5.10.0 (Lot 4.2) : portamento sans dissonance au-delà de 4 demi-tons (approche entrante douce <= 100 cents),
// activation lissée autour de gap=0,16 s, garde de famille, et fondu anti-clic >= 12 ms dans retireTake().
const NO_SLIDE_FAMILIES=new Set(['claviers','piano','keys','organ','pincees','harp','plucked','percu','drum']);
const smoothstep=(e0,e1,x)=>{const t=Math.max(0,Math.min(1,(x-e0)/(e1-e0||1e-6)));return t*t*(3-2*t);};

export function slidePlan(mode,delta,gap,dur,opts={}){
 if(mode!=='port'||!delta||gap<.12||dur<.09||opts.authoredGlide||opts.recordedInterval)return null;
 if(opts.family&&NO_SLIDE_FAMILIES.has(String(opts.family).toLowerCase()))return null;
 const gapWeight=smoothstep(.12,.20,gap);
 if(gapWeight<=1e-3)return null;
 const n=Math.abs(delta),sign=Math.sign(delta);
 const velFactor=Number.isFinite(opts.vel)?(1.12-.24*Math.max(0,Math.min(1,opts.vel))):1;
 const regFactor=Number.isFinite(opts.midi)?(opts.midi<52?1.08:opts.midi>78?.92:1):1;
 const baseSec=.058+.014*Math.min(6,n);
 const seconds=Math.min(.13,baseSec*velFactor*regFactor,gap*.4,dur*.45);
 if(n<=4){
  const c=Math.round(100*delta*gapWeight);
  return {seconds,shared:true,share:gapWeight,cents:c,oldCents:c,newCents:c};
 }
 // Au-delà de 4 demi-tons : aucun croisement dissonant entre la note sortante et la note entrante.
 // Approche courte et subtile de la note entrante uniquement (<= 100 cents, 35-55 ms), note sortante stable.
 const excess=n-4;
 const approach=Math.round(Math.max(20,Math.min(100,95*Math.exp(-excess*.16)))*gapWeight);
 const approachSec=Math.min(Math.max(.035,Math.min(.055,.035+.004*Math.min(5,excess))),gap*.4,dur*.45);
 const newCents=sign*approach;
 return {seconds:approachSec,shared:false,share:approach/(n*100),cents:newCents,oldCents:0,newCents};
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
// drop to 0 in 0 ms (always apply >= 12 ms anti-click floor fade when remaining <= 0).
export function retireTake(v,at,seconds,incoming,slide){
 const ov=usableOverlap(v,at,seconds);
 const fadeSec=ov.seconds;
 const p=v.out.gain,level=v.joinLevel(at);
 if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(at);else p.cancelScheduledValues(at);
 p.setValueAtTime(level,at);
 let stopAt=ov.stopAt;
 if(fadeSec>.002){
  for(let i=1;i<=16;i++){
   const u=i/16,x=Math.min(1,Math.max(0,incoming(u)));
   p.linearRampToValueAtTime(i===16?0:level*Math.sqrt(1-x*x),at+fadeSec*u);
  }
 }else{
  const antiClick=0.012;
  p.linearRampToValueAtTime(0,at+antiClick);
  stopAt=Math.max(stopAt,at+antiClick+.002);
 }
 for(const src of v.mappedSources){
  slideSource(src,slide,at,true);
  try{src.stop(Math.min(stopAt,src===v.mappedSources[0]?v.joinMainEnd??Infinity:Infinity));}catch(_){}
 }
 v.supersededByLegato=true;
 v.endCause='legato_handoff';
 v.noteRelease?.cancel?.();
 v.end=Math.min(Number.isFinite(v.end)?Math.max(v.end,stopAt):stopAt,stopAt);
 return {...ov,stopAt,level};
}
