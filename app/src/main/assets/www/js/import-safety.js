// Measure once per decoded buffer. Never normalize individual notes or change PCM.
const maxima=new Map(), measured=new WeakMap(), history=new Map();
export function observePeak(name,region,buffer,disk){
 if(!buffer||!region||region.art==='__ir')return;
 let peak=measured.get(buffer);
 if(peak===undefined){
  if(disk)peak=10**((buffer.measurement?.peakDb??0)/20);
  else{
   peak=0;
   for(let c=0;c<buffer.numberOfChannels;c++){
    const a=buffer.getChannelData(c);
    for(let i=0;i<a.length;i++)peak=Math.max(peak,Math.abs(a[i]));
   }
  }
  measured.set(buffer,peak);
 }
 const weighted=peak*10**((region.volume||0)/20);
 if(Number.isFinite(weighted)&&weighted>0)maxima.set(name,Math.max(maxima.get(name)||0,weighted));
}
export function clearProtection(name){maxima.delete(name);for(const [k,v] of history)if(v.name===name)history.delete(k);}
export function protectedBankDb(name,requested,options={}){
 const max=maxima.get(name);
 const external=!!(max||options.external||String(name).startsWith('pk_ext_'));
 if(!external)return requested;
 const {mode='auto',boost=false,track='',insertDb=0,masterDb=0}=options;
 const sourcePeakDb=max?20*Math.log10(max):null;
 // A shared ceiling keeps the dynamic range between velocity layers intact.
 // Reserve only positive boosts downstream. Negative faders never invite extra gain.
 const reserve=Math.max(0,insertDb)+Math.max(0,masterDb)+(boost?2:0);
 const peakLimit=-3-(sourcePeakDb??0);
 const limit=Math.min(peakLimit,mode==='manual'?12:6)-reserve;
 const applied=Math.min(Number.isFinite(requested)?requested:0,limit);
 const key=JSON.stringify([track,name]);
 const previous=history.get(key);
 if(previous?.applied!==applied||previous?.requested!==requested||previous?.sourcePeakDb!==sourcePeakDb||previous?.reserve!==reserve||previous?.mode!==mode)
  history.set(key,{name,track,mode,boost,requested,applied,sourcePeakDb,insertDb,masterDb,reserve});
 if(history.size>96)history.delete(history.keys().next().value);
 return applied;
}
export function downstreamGain(track,master){
 let insertDb=0,masterDb=0;
 for(const f of track||[])if(f.on!==false&&f.type==='peq'&&String(f.id).startsWith('am_'))
  insertDb+=Math.max(0,Number(f.params?.output)||0);
 for(const f of master||[])if(f.on!==false&&['mlimit','studiolimit','glue'].includes(f.type))
  masterDb+=Math.max(0,Number(f.type==='glue'?f.params?.makeup:f.params?.gain)||0);
 return {insertDb:Math.min(18,insertDb),masterDb:Math.min(18,masterDb)};
}
export function layerTrim(weights){
 // Preserve quiet, disabled and complementary crossfade layers.
 let sum=0,largest=0;
 for(const w of weights){const x=Number.isFinite(w)?Math.max(0,w):1;sum+=x;largest=Math.max(largest,x);}
 return sum>1?Math.max(1,largest)/sum:1;
}
export function polyDensityGain(concurrentVoices,imported=false){
 const n=Number.isFinite(concurrentVoices)?Math.max(1,concurrentVoices):1;
 if(n<=2)return 1;
 const exp=imported?.38:.25,floor=imported?.45:.62;
 return Math.max(floor,Math.pow(2/n,exp));
}
const budgets=new WeakMap(),missed=new Set();
const repairs=new WeakMap(),badKey='pupitre.missed.samples.452';
try{for(const id of JSON.parse(globalThis.localStorage?.getItem(badKey)||'[]').slice(-64))if(typeof id==='string')missed.add(id);}catch{}
export function onDiskRepair(ctx,fn){repairs.set(ctx,{fn,counts:new Map(),state:new Map(),queue:Promise.resolve()});}
export function noteDiskMiss(id,ctx){
 if(typeof id!=='string')return;
 if(missed.size>=256)missed.delete(missed.values().next().value);
 missed.add(id);
 const job=repairs.get(ctx);if(!job)return;
 const count=(job.counts.get(id)||0)+1;job.counts.set(id,count);
 if(count!==1)return;
 try{globalThis.localStorage?.setItem(badKey,JSON.stringify([...missed].slice(-64)));}catch{}
 job.state.set(id,'queued');
 job.queue=job.queue.then(async()=>{
  if(ctx.state==='closed'){job.state.set(id,'closed');return;}
  job.state.set(id,'loading');
  try{job.state.set(id,await job.fn(id)?'ready':'disk');}catch{job.state.set(id,'failed');}
 });
}
export function preferResident(ctx,id,r){
 if(!ctx?.supports?.('dfd55')||!r||r.art==='__ir')return false;
 const bytes=r.frames*r.channels*4,failed=missed.has(id);
 const highRam=Number.isFinite(ctx.residentBudgetBytes)?ctx.residentBudgetBytes>=128*1048576:(typeof globalThis.navigator?.deviceMemory==='number'&&globalThis.navigator.deviceMemory>=6);
 const regionCapMB=failed?48:(highRam?14:6);
 if(!(bytes>0)||bytes>regionCapMB*1048576)return false;
 let b=budgets.get(ctx);
 if(!b){b={ids:new Set(),bytes:0};budgets.set(ctx,b);}
 if(b.ids.has(id))return true;
 const baseBudget=Number.isFinite(ctx.residentBudgetBytes)?ctx.residentBudgetBytes:(highRam?180:80)*1048576;
 const limit=failed?Math.max(128*1048576,Math.round(baseBudget*1.45)):baseBudget;
 if(b.bytes+bytes>limit)return false;
 b.ids.add(id);b.bytes+=bytes;return true;
}
export function protectionStats(ctx){
 const b=budgets.get(ctx);
 return {repairs:Object.fromEntries(repairs.get(ctx)?.state||[]),banks:[...history.values()].slice(-48),residentBudgetUsed:b?.bytes||0,residentRegions:b?.ids.size||0,diskRegionsWithMisses:missed.size};
}
