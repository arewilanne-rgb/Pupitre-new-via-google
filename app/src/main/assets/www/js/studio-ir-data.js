// Velvet Noise decorrelated procedural studio IR (zero periodic comb ringing),
// with optional 4-channel True-Stereo (LL, LR, RL, RR) output when p.trueStereo is true.
export function generateStudioIR(sr,p){
 const seconds=Math.min(14,p.decay*Math.max(p.lowDecay,p.highDecay,1)+.12),n=Math.ceil(sr*seconds),out=[],models={pièce:[.012,.003,1],salle:[.075,.015,1],plaque:[.006,.004,0],chambre:[.035,.008,1],ambiante:[.16,.02,.5]},[rise,spread,taps]=models[p.model];
 const chCount=p.trueStereo?4:2;
 const kL=Math.exp(-6.91/(p.decay*p.lowDecay*sr)),kM=Math.exp(-6.91/(p.decay*sr)),kH=Math.exp(-6.91/(p.decay*p.highDecay*sr)),aL=1-Math.exp(-2*Math.PI*250/sr),aM=1-Math.exp(-2*Math.PI*2800/sr);
 // Velvet noise cell size shrinks with higher diffusion (sparse organic reflections -> silky dense tail).
 const grid=Math.max(2,Math.round((1-p.diffusion)*22+4));
 const earlyGain=p.early*taps;
 for(let c=0;c<chCount;c++){
  const d=new Float32Array(n);out.push(d);
  let seed=(57193+Math.imul(c+1,1103515245))|1;
  const rnd=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
  // Place one randomly jittered bipolar impulse per grid cell (true Velvet Noise — flat spectrum, zero ringing).
  for(let base=0;base<n;base+=grid){
   const pos=base+Math.min(grid-1,Math.floor(rnd()*grid));
   if(pos<n)d[pos]=rnd()<.5?1:-1;
  }
  // Smooth multiband decay shaping on the velvet impulse train.
  let lo=0,mid=0,eL=1,eM=1,eH=1,energy=0;
  for(let i=0;i<n;i++){
   const x=d[i];
   lo+=(x-lo)*aL;mid+=(x-mid)*aM;
   const onset=1-Math.exp(-i/(sr*rise));
   d[i]=(lo*eL+(mid-lo)*eM+(x-mid)*eH)*onset;
   eL*=kL;eM*=kM;eH*=kH;
  }
  // Decorrelated early reflections per channel (cross-paths attenuated slightly in True-Stereo mode).
  const isCross=chCount===4&&(c===1||c===2);
  const erScale=isCross?.72:1;
  [0.011,.019,.031,.047,.067,.089].forEach((t,j)=>{
   const jitter=(rnd()-.5)*.0024;
   const i=Math.round((t+jitter+(c&1)*spread*(j%2?.6:1))*sr);
   if(i>=0&&i<n)d[i]+=earlyGain*erScale*(.9-j*.09)*(j%2?-1:1);
  });
  for(let i=0;i<n;i++){d[i]*=Math.min(1,(n-i)/(sr*.08));energy+=d[i]*d[i];}
  const gain=(chCount===4?.56:.8)/Math.sqrt(Math.max(1e-12,energy));
  for(let i=0;i<n;i++)d[i]*=gain;
 }
 return out;
}


