// Energy of (L+R)/2 relative to the average channel. Exclude silent tails from warnings.
export function monoCheck(buffer){
 const left=buffer.getChannelData(0),right=buffer.numberOfChannels>1?buffer.getChannelData(1):left;
 const size=Math.max(1,Math.round(.4*buffer.sampleRate));
 let total=0,mono=0,peak=0,worst=0,at=0;
 const windows=[];
 for(let from=0;from<left.length;from+=size){
  const to=Math.min(left.length,from+size);
  let e=0,m=0;
  for(let i=from;i<to;i++){
   const l=left[i],r=right[i];
   e+=(l*l+r*r)*.5;m+=(l+r)**2*.25;
  }
  total+=e;mono+=m;peak=Math.max(peak,e);
  if(to-from>=size/2)windows.push({from,e,m});
 }
 const db=(m,e)=>e>1e-12?10*Math.log10(Math.max(1e-12,m/e)):0;
 for(const w of windows)if(w.e>peak*.001&&db(w.m,w.e)<worst){
  worst=db(w.m,w.e);at=w.from/buffer.sampleRate;
 }
 const change=db(mono,total);
 return {change,worst,at,warning:change< -4.5||worst< -6};
}

export function matchLevels(a,b){
 if(![a.lufs,b.lufs,a.truePeak,b.truePeak].every(Number.isFinite)||Math.min(a.lufs,b.lufs)<-70)
  throw Error('Rendu silencieux ou invalide. Vérifie la piste.');
 const target=Math.min(a.lufs,b.lufs);
 const trim=Math.max(0,1+a.truePeak+target-a.lufs,1+b.truePeak+target-b.lufs);
 const ga=10**((target-trim-a.lufs)/20),gb=10**((target-trim-b.lufs)/20);
 return {ga,gb,trim,target:target-trim,delta:Math.abs(a.lufs+20*Math.log10(ga)-b.lufs-20*Math.log10(gb))};
}

export function clarityTargets(voices,at){
 const tracks=new Map(),targets=new Map();
 for(const v of voices){
  if(v.cancelled||v.isReleaseSample||v.scheduledStart>at+.001||v.end<=at||!v.busId||!Number.isFinite(v.midi))continue;
  const old=tracks.get(v.busId);
  if(!old||v.midi>old)tracks.set(v.busId,v.midi);
 }
 if(tracks.size<3)return targets;
 const melody=Math.max(...tracks.values());
 for(const [id,midi] of tracks){
  if(midi<43||midi===melody)continue;
  let neighbors=0;
  for(const [other,pitch] of tracks)if(id!==other&&Math.abs(midi-pitch)<=12)neighbors++;
  if(neighbors)targets.set(id,-Math.min(2.2,.8+.45*neighbors));
 }
 return targets;
}
