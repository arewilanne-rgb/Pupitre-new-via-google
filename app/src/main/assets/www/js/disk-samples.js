import {PriorityTaskQueue} from './audio-jobs.js';

const minimumBankBytes=15*1024*1024;
const cacheByContext=new WeakMap();
const queue=new PriorityTaskQueue(6,'nativeDiskSamples');

export function diskLoop(region) {
  if(!region.loopMode?.startsWith('loop_'))return null;
  const {loopStart:start,loopEnd:end}=region;
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>region.frames)return null;
  const requested=region.loopCrossfade||Math.round(.025*region.sampleRate);
  const fade=Math.min(requested,Math.floor((end-start)/2));
  if(fade<2||fade>region.sampleRate/8)return null;
  return {start,end,fade,linear:region.loopCrossfadeMode==='linear'};
}

export function canStreamRegion(meta, region) {
  return !!(meta?.pack&&meta.mapped&&meta.bytes>=minimumBankBytes&&!meta.recordedLegato&&
    region&&region.art!=='__ir'&&/\.(wav|flac)$/i.test(region.file||'')&&
    /^[a-f0-9]{64}$/i.test(region.sha256||'')&&
    region.frames>region.sampleRate*.12&&!region.wavPadding&&
    (!region.loopMode?.startsWith('loop_')||diskLoop(region)!==null)&&
    !(region.frames/region.sampleRate<2.5&&/\.wav$/i.test(region.file)&&['sustain','organ'].includes(meta.importRole)));
}
function contextCache(ctx) {
  let cache=cacheByContext.get(ctx);
  if(!cache){cache=new Map();cacheByContext.set(ctx,cache);}
  return cache;
}
export function getDiskSample(ctx,id,region) {
  const cache=ctx&&cacheByContext.get(ctx);
  const entry=cache?.get(id);
  const value=entry?.get||null;
  if(!value||value.region!==region)return null;
  cache.delete(id);cache.set(id,entry);
  return value;
}
export async function loadDiskSample(ctx,id,meta,region,readBlob,priority,levels=false) {
  if(!ctx?.openDiskSample||!meta?.pack||!meta.mapped||!region||meta.recordedLegato)return null;
  const stream=ctx.supports?.('dfd55')&&canStreamRegion(meta,region);
  const bytes=!stream&&ctx.openNativeBytes&&!region.loopMode?.startsWith('loop_')&&!region.wavPadding&&
    region.art!=='__ir'&&/\.(wav|flac)$/i.test(region.file||'')&&region.frames*region.channels*4<=8*1024*1024&&
    region.frames>2.5*region.sampleRate&&!levels;
  if(!stream&&!bytes)return null;
  const ready=getDiskSample(ctx,id,region);
  if(ready)return ready;
  const isCached=!!(stream&&region.sha256&&ctx.isDiskCached?.(region.sha256));
  const effectivePriority=isCached?priority+20:priority;
  const cache=contextCache(ctx);
  const old=cache.get(id);
  if(old?.region===region){queue.promote(id,effectivePriority);return old.promise;}
  const entry={region,get:null,promise:null};
  entry.promise=queue.run(id,async()=>{
    const loop=diskLoop(region);
    const buf=stream?await ctx.openDiskSample(region,loop,readBlob,id,levels):await ctx.openNativeBytes(region,readBlob);
    if(!buf)return null;
    const mappedLoop=loop?{buffer:buf,start:loop.start+loop.fade,end:loop.end,base:0}:null;
    return entry.get={buf,region,duration:buf.duration,nativeDisk:true,mappedLoop};
  },effectivePriority).catch(()=>null).finally(()=>{
    if(!entry.get&&cache.get(id)===entry)cache.delete(id);
    while(cache.size>384){
      const victim=[...cache.entries()].find(([,v])=>v.get);
      if(!victim)break;
      cache.delete(victim[0]);
    }
  });
  cache.set(id,entry);
  return entry.promise;
}
