// 3.29.41 (Lot 6) : alternance stricte sans répétition consécutive dès que seqLength >= 2
// (round_robin, random, true_random) + Micro-Round-Robin synthétique pour les banques mono-prise.
export function nextSequencePosition(mode,length,state=0,random=Math.random){
 const n=Math.max(1,Math.floor(Number(length)||1));
 if(n<=1)return{position:1,state:1};
 if(mode!=='random'&&mode!=='true_random'){
  const position=(state%n)+1;
  return{position,state:state+1};
 }
 const exclude=state>=1&&state<=n;
 let position=1+Math.floor(random()*(n-(exclude?1:0)));
 if(exclude&&position>=state)position++;
 if(position>n)position=1;
 return{position,state:position};
}
const randomRange=(lo,hi,random=Math.random)=>lo+random()*(hi-lo);
export function microRoundRobin({seqLength=1,isPercussion=false,velocity=0.75,random=Math.random}={}){
 if(seqLength!==1){
  return{active:false,detuneCents:0,cutoffJitter:1.0,startOffsetMs:0};
 }
 const midiVel=velocity>1?velocity:velocity*127;
 // Transient-safe mode: percussion gets subtle pitch/tone micro-variation without blurring onset timing.
 if(isPercussion){
  return{
   active:true,
   detuneCents:randomRange(-5.5,5.5,random),
   cutoffJitter:randomRange(0.94,1.06,random),
   startOffsetMs:0,
  };
 }
 return{
  active:true,
  detuneCents:randomRange(-4.0,4.0,random),
  cutoffJitter:randomRange(0.97,1.03,random),
  startOffsetMs:midiVel<85?randomRange(0.0,1.8,random):0,
 };
}
