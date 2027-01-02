// Measure once per decoded buffer. Never normalize individual notes or change PCM.
const maxima=new Map(), regionPeaks=new Map(), measured=new WeakMap(), history=new Map();
const MAX_REGION_PEAKS=64;
function representativePeak(name){
 const max=maxima.get(name);
 if(!max)return null;
 const map=regionPeaks.get(name);
 if(!map||map.size<4)return max;
 const vals=[...map.values()].sort((a,b)=>a-b);
 const p90=vals[Math.min(vals.length-1,Math.floor((vals.length-1)*0.9))];
 // Allow +3 dB above 90th-percentile region peak so one isolated ff sample does not cap the entire bank.
 return Math.min(max,p90*Math.pow(10,3/20));
}
export function observePeak(name,region,buffer,disk){
 if(!buffer||!region||region.art==='__ir')return;
 let peak=measured.get(buffer);
 if(peak===undefined){
  if(disk){
   const peakDb=buffer.measurement?.peakDb;
   // Silent DFD attack heads (e.g. orchestral swells) and unmeasured native-byte descriptors
   // carry no full-file peak: never assume 0 dBFS or maxima gets poisoned with +region.volume.
   if(!Number.isFinite(peakDb))return;
   peak=10**(peakDb/20);
  }else{
   peak=0;
   for(let c=0;c<buffer.numberOfChannels;c++){
    const a=buffer.getChannelData(c);
    for(let i=0;i<a.length;i++)peak=Math.max(peak,Math.abs(a[i]));
   }
  }
  measured.set(buffer,peak);
 }
 const weighted=peak*10**((region.volume||0)/20);
 if(Number.isFinite(weighted)&&weighted>0){
  maxima.set(name,Math.max(maxima.get(name)||0,weighted));
  let map=regionPeaks.get(name);
  if(!map){map=new Map();regionPeaks.set(name,map);}
  const rKey=region.id!=null?String(region.id):'r'+map.size;
  const prevReg=map.get(rKey);
  if(prevReg===undefined||weighted>prevReg){
   if(prevReg===undefined&&map.size>=MAX_REGION_PEAKS)map.delete(map.keys().next().value);
   map.set(rKey,weighted);
  }
 }
}
export function clearProtection(name){
 if(name){maxima.delete(name);regionPeaks.delete(name);for(const [k,v] of history)if(v.name===name)history.delete(k);return;}
 maxima.clear();regionPeaks.clear();history.clear();
}
export function protectedBankDb(name,requested,options={}){
 const rep=representativePeak(name);
 const external=!!(rep||options.external||String(name).startsWith('pk_ext_'));
 if(!external)return requested;
 const {mode='auto',boost=false,track='',insertDb=0,masterDb=0,hasLimiter=false}=options;
 const sourcePeakDb=rep?20*Math.log10(rep):null;
 const effPeakDb=sourcePeakDb??-6;
 // A shared ceiling keeps the dynamic range between velocity layers intact.
 // When a dedicated per-track True-Peak Limiter (and optional boost comp+limiter) protects the bus,
 // do not double-subtract masterDb and allow generous transient crest headroom (coherent with DB_RANGE=36).
 const reserve=hasLimiter
  ?Math.max(0,insertDb)*0.5
  :Math.max(0,insertDb)+Math.max(0,masterDb);
 const crestAllowance=hasLimiter?(boost?21:6):0;
 const peakLimit=-3-effPeakDb+crestAllowance;
 const capDb=boost?30:(mode==='manual'?18:14);
 let limit=Math.min(peakLimit,capDb)-reserve;
 const req=Number.isFinite(requested)?requested:0;
 // Never return a negative ceiling that attenuates a positive gain request when peaks are <= -1 dBFS.
 if(req>0&&effPeakDb<=-0.99)limit=Math.max(0,limit);
 const applied=Math.min(req,limit);
 const key=JSON.stringify([track,name]);
 const previous=history.get(key);
 if(previous?.applied!==applied||previous?.requested!==requested||previous?.sourcePeakDb!==sourcePeakDb||previous?.reserve!==reserve||previous?.mode!==mode)
  history.set(key,{name,track,mode,boost,requested,applied,sourcePeakDb,insertDb,masterDb,reserve,hasLimiter});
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
export function layerTrim(weights,options={}){
 // Preserve quiet, disabled and complementary crossfade layers.
 let sum=0,sumSq=0,largest=0;
 for(const w of weights){const x=Number.isFinite(w)?Math.max(0,w):1;sum+=x;sumSq+=x*x;largest=Math.max(largest,x);}
 if(options?.uncorrelated){
  // Partially uncorrelated multi-mic / stereo-spread layers sum closer to RMS power than coherent amplitude.
  const denom=0.68*Math.sqrt(sumSq)+0.32*sum;
  return denom>1?Math.min(1,Math.max(1,largest)/denom):1;
 }
 return sum>1?Math.max(1,largest)/sum:1;
}
export function polyDensityGain(concurrentVoices,imported=false){
 const n=Number.isFinite(concurrentVoices)?Math.max(1,concurrentVoices):1;
 if(n<=2)return 1;
 const exp=imported?.26:.25,floor=imported?.58:.62;
 return Math.max(floor,Math.pow(2/n,exp));
}
export function pruneNoteLayers(entries,{maxLayers=Infinity,keepSilent=false}={}){
 const list=Array.isArray(entries)?entries:[];
 let silentSkipped=0;
 const audible=[];
 for(const item of list){
  const w=Number.isFinite(item?.weight)?item.weight:1;
  if(!keepSilent&&w<=1e-4&&!item?.hasCurve){silentSkipped++;continue;}
  audible.push(item);
 }
 if(!Number.isFinite(maxLayers)||audible.length<=maxLayers){
  return {kept:audible,silentSkipped,capped:0};
 }
 const limit=Math.max(1,Math.floor(maxLayers));
 const ranked=[...audible].sort((a,b)=>{
  const wa=Number.isFinite(a.weight)?a.weight:1,wb=Number.isFinite(b.weight)?b.weight:1;
  const hi=Math.max(wa,wb,1e-6);
  if(Math.abs(wb-wa)/hi>0.05)return wb-wa;
  if(!!b.ready!==!!a.ready)return b.ready?1:-1;
  return (a.index??0)-(b.index??0);
 });
 const chosen=[],used=new Set(),seenMic=new Set();
 for(const item of ranked){
  if(chosen.length>=limit)break;
  const micKey=item.micBus!=null?'m:'+item.micBus:(Math.abs(item.pan||0)>0.05?'p:'+Math.sign(item.pan):null);
  if(micKey&&!seenMic.has(micKey)){seenMic.add(micKey);chosen.push(item);used.add(item);}
 }
 for(const item of ranked){
  if(chosen.length>=limit)break;
  if(!used.has(item)){chosen.push(item);used.add(item);}
 }
 chosen.sort((a,b)=>(a.index??0)-(b.index??0));
 return {kept:chosen,silentSkipped,capped:audible.length-chosen.length};
}
const budgets=new WeakMap(),missed=new Set();
const repairs=new WeakMap(),badKey='pupitre.missed.samples.452';
try{for(const id of JSON.parse(globalThis.localStorage?.getItem(badKey)||'[]').slice(-64))if(typeof id==='string')missed.add(id);}catch{}
const bankPrefix=id=>{const s=String(id||''),i=s.indexOf('/');return i>0?s.slice(0,i):s;};
export function onDiskRepair(ctx,fn){repairs.set(ctx,{fn,counts:new Map(),state:new Map(),lastAt:new Map(),queue:Promise.resolve()});}
export function noteDiskMiss(id,ctx){
 if(typeof id!=='string')return;
 if(missed.size>=256)missed.delete(missed.values().next().value);
 missed.add(id);
 const job=repairs.get(ctx);if(!job)return;
 const now=Date.now(),prevState=job.state.get(id),lastAt=job.lastAt.get(id)||0;
 const count=(job.counts.get(id)||0)+1;job.counts.set(id,count);
 const canRetry=prevState==='disk'&&now-lastAt>=4000;
 if(count!==1&&!canRetry)return;
 job.lastAt.set(id,now);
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
 const regionCapMB=failed?36:(highRam?14:6);
 if(!(bytes>0)||bytes>regionCapMB*1048576)return false;
 let b=budgets.get(ctx);
 if(!b){b={entries:new Map(),bytes:0};budgets.set(ctx,b);}
 if(b.entries.has(id)){
  const existing=b.entries.get(id);
  b.entries.delete(id);b.entries.set(id,existing);
  return true;
 }
 const baseBudget=Number.isFinite(ctx.residentBudgetBytes)?ctx.residentBudgetBytes:(highRam?220:80)*1048576;
 const limit=failed?Math.max(128*1048576,Math.round(baseBudget*1.45)):baseBudget;
 if(bytes>limit)return false;
 if(b.bytes+bytes>limit){
  if(!failed)return false;
  // Evict oldest resident regions from other banks first (then oldest overall) so one giant
  // instrument cannot permanently strand every other instrument on disk during disk-gap repair.
  const myBank=bankPrefix(id);
  for(const pass of [0,1]){
   for(const [oldId,oldBytes] of [...b.entries]){
    if(b.bytes+bytes<=limit)break;
    if(pass===0&&bankPrefix(oldId)===myBank)continue;
    b.entries.delete(oldId);
    b.bytes=Math.max(0,b.bytes-oldBytes);
   }
   if(b.bytes+bytes<=limit)break;
  }
  if(b.bytes+bytes>limit)return false;
 }
 b.entries.set(id,bytes);b.bytes+=bytes;return true;
}
export function protectionStats(ctx){
 const b=budgets.get(ctx);
 return {repairs:Object.fromEntries(repairs.get(ctx)?.state||[]),banks:[...history.values()].slice(-48),residentBudgetUsed:b?.bytes||0,residentRegions:b?.entries.size||0,diskRegionsWithMisses:missed.size};
}
