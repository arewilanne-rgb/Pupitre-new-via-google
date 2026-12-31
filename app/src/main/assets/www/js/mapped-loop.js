import { yieldAudioWork } from './audio-yield.js';
import { loopCrossfadeGains } from './source-crossfade.js';
// Prepared PCM belongs to the sample cache. All auxiliary references are weak.
const cache = new WeakMap(), live = new Map(), byContent = new Map(), pending = new Map();
const jobsByBuffer = new WeakMap();
let trimmed = 0, trimmedBytes = 0;
let sequence = 0, copies = 0, copiedBytes = 0, hits = 0, adjusted = 0, prepareMs = 0, yields = 0;
const trimmable = r => r.loopMode === 'loop_continuous';
const DEFAULT_LOOP_XFADE_SEC = 0.025; // Lot 8 : 25 ms de fondu égal-puissance par défaut autour de loopEnd -> loopStart
const effectiveCrossfade = (r, sr) => {
  if (!r?.loopMode?.startsWith('loop_')) return 0;
  if (r.loopCrossfade > 0) return r.loopCrossfade;
  const rate = sr || r.sampleRate || 44100;
  return Math.round(DEFAULT_LOOP_XFADE_SEC * rate);
};
const signature = (r, sr) => [r.loopStart,r.loopEnd,effectiveCrossfade(r, sr),r.loopCrossfadeMode || 'equal_power',trimmable(r) ? 'c'+(r.offset || 0) : r.loopMode || ''].join(':');
const PAD = 128;
export function sustainMovementConfig(random = Math.random) {
  // Lot 8 : LFO très lent (0.35..0.65 Hz, phase aléatoire par voix) après 350 ms modulant filtre ±4 % et pan ±3 %
  return {
    delaySec: 0.35,
    frequencyHz: 0.35 + random() * 0.30,
    phase: random(),
    filterDepthRatio: 0.04,
    panDepth: 0.03,
  };
}
export function playableRange(r, length, start) {
  const offset = r.offset || 0;
  if (!trimmable(r) || !(offset < r.loopEnd)) return {base:0,last:length};
  const base = Math.max(0, Math.min(offset, start)), last = Math.min(length, r.loopEnd + PAD);
  return last - base < length * .9 ? {base,last} : {base:0,last:length};
}
function contentKey(r) {
  if (!/^[a-f0-9]{64}$/i.test(r?.sha256 || '') || !Number.isInteger(r.frames) || !Number.isInteger(r.channels) || !Number.isFinite(r.sampleRate)) return null;
  return [r.sha256.toLowerCase(),r.frames,r.channels,r.sampleRate,signature(r, r.sampleRate)].join(':');
}
export function findPreparedMappedSample(r) {
  if (!r?.loopMode?.startsWith('loop_') || !effectiveCrossfade(r, r.sampleRate)) return null;
  const key = contentKey(r), value = key && byContent.get(key)?.deref();
  if (!value) { if (key) byContent.delete(key); return null; }
  hits++;
  return { buf:value.buffer, region:r, stream:null, duration:value.buffer.length / value.buffer.sampleRate, mappedLoop:value };
}
export function prepareMappedSample(ctx, s) {
  if (!s?.buf || s.stream || !s.region?.loopMode?.startsWith('loop_') || s.mappedLoop) return s;
  const shared = findPreparedMappedSample(s.region);
  const value = shared?.mappedLoop || mappedLoop(ctx, s.buf, s.region);
  return { ...s, buf:value.buffer, mappedLoop:value };
}
export async function prepareMappedSampleAsync(ctx, s) {
  if (!s?.buf || s.stream || !s.region?.loopMode?.startsWith('loop_') || s.mappedLoop) return s;
  const shared = findPreparedMappedSample(s.region);
  if (shared) return { ...s, ...shared };
  const key = contentKey(s.region);
  let jobs = jobsByBuffer.get(s.buf);
  if (!jobs) { jobs = new Map(); jobsByBuffer.set(s.buf, jobs); }
  const loopKey = signature(s.region, s.buf.sampleRate);
  let job = (key && pending.get(key)) || jobs.get(loopKey);
  if (!job) {
    job = (async () => {
      const blocks = prepareBlocks(ctx, s.buf, s.region);
      let step = blocks.next();
      while (!step.done) { yields++; await yieldAudioWork(); step = blocks.next(); }
      return step.value;
    })();
    jobs.set(loopKey, job);
    if (key) pending.set(key, job);
  }
  try { const value = await job; return { ...s, buf:value.buffer, mappedLoop:value }; }
  finally {
    if (jobs.get(loopKey) === job) jobs.delete(loopKey);
    if (key && pending.get(key) === job) pending.delete(key);
  }
}
// Preserve starts inside a loop. Only optional onset adjustments are capped
// ahead of a loop seam. Keep an authored start even when the allowed trim is zero.
export function mappedStartOffset(authoredFrame, base, sampleRate, end, loopStart, adjustment) {
  const authored = Math.max(0, authoredFrame - base) / sampleRate;
  const maxOffset = Math.max(0, end - 1 / sampleRate);
  const adjustmentEnd = Math.min(maxOffset, loopStart > 0 ? loopStart - .005 : maxOffset);
  return Math.min(maxOffset, authored + Math.min(Math.max(0, adjustment), Math.max(0, adjustmentEnd - authored)));
}

export function mappedLoop(ctx, buffer, r) {
  const blocks = prepareBlocks(ctx, buffer, r);
  let step = blocks.next();
  while (!step.done) step = blocks.next();
  return step.value;
}
function* prepareBlocks(ctx, buffer, r) {
  const requested = effectiveCrossfade(r, buffer.sampleRate);
  const safeStart = Number.isFinite(r.loopStart) && r.loopStart >= 0 ? r.loopStart : 0;
  const safeEnd = Number.isFinite(r.loopEnd) && r.loopEnd > safeStart ? Math.min(buffer.length, r.loopEnd) : buffer.length;
  if (!requested || !r.loopMode?.startsWith('loop_')) return {buffer,start:safeStart,end:safeEnd};
  let variants = cache.get(buffer);
  if (!variants) { variants = new Map(); cache.set(buffer, variants); }
  const key = signature(r, buffer.sampleRate), old = variants.get(key)?.deref();
  if (old) { hits++; return old; }
  const started = performance.now(), a = r.loopStart, b = r.loopEnd;
  if (a == null || b == null || a < 0 || b > buffer.length || b <= a) return {buffer,start:safeStart,end:safeEnd};
  const n = Math.min(requested, Math.floor((b-a)/2));
  if (n < 2) return {buffer,start:a,end:b};
  const {base,last} = playableRange(r, buffer.length, a+n), length = last-base;
  const out = ctx.createBuffer(buffer.numberOfChannels,length,buffer.sampleRate);
  const linear = r.loopCrossfadeMode === 'linear', sources = [], outputs = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const source = buffer.getChannelData(c), target = out.getChannelData(c);
    sources.push(source); outputs.push(target);
    for (let offset = 0; offset < length; offset += 131072) {
      target.set(source.subarray(base+offset,base+Math.min(length,offset+131072)),offset);
      if (length >= 262144) yield;
    }
  }
  // Estimate phase correlation over loop seam so in-phase loops don't swell +3 dB while uncorrelated loops stay equal-power
  let corr = null;
  if (!linear) {
    let xy = 0, xx = 0, yy = 0;
    const step = Math.max(1, Math.floor(n / 512));
    for (const source of sources) for (let i = 0; i < n; i += step) {
      const sOut = source[b - n + i], sIn = source[a + i];
      xy += sOut * sIn; xx += sOut * sOut; yy += sIn * sIn;
    }
    if (xx * yy > 1e-18) corr = Math.max(0, Math.min(1, xy / Math.sqrt(xx * yy)));
  }
  for (let i = 0; i < n; i++) {
    const x = i/(n-1);
    let fadeOut, fadeIn;
    if (linear) { fadeOut = 1 - x; fadeIn = x; }
    else { const g = loopCrossfadeGains(x, corr); fadeOut = g.gainOut; fadeIn = g.gainIn; }
    for (let c = 0; c < sources.length; c++) outputs[c][b-n+i-base] = sources[c][b-n+i]*fadeOut + sources[c][a+i]*fadeIn;
    if (i && i % 4096 === 0) yield;
  }
  if (base || last < buffer.length) { trimmed++; trimmedBytes += (buffer.length-length)*buffer.numberOfChannels*4; }
  const value = {buffer:out,start:a+n-base,end:b-base,base,requested,used:n,adjusted:n!==requested};
  const size = out.length*out.numberOfChannels*4;
  if (value.adjusted) adjusted++;
  copies++; copiedBytes+=size; prepareMs+=performance.now()-started;
  if (typeof WeakRef !== 'undefined') {
    variants.set(key,new WeakRef(value)); live.set(++sequence,{ref:new WeakRef(out),bytes:size});
    const identity = contentKey(r);
    if (identity && r.frames === buffer.length && r.channels === buffer.numberOfChannels && r.sampleRate === buffer.sampleRate) {
      byContent.set(identity,new WeakRef(value));
      while (byContent.size > 2048) byContent.delete(byContent.keys().next().value);
    }
    if (live.size > 256) for (const [id,e] of live) if (!e.ref.deref()) live.delete(id);
  }
  return value;
}
export function mappedLoopStats() {
  let bytes=0,cached=0;
  for (const [id,e] of live) { if (e.ref.deref()) {bytes+=e.bytes;cached++;} else live.delete(id); }
  return {bytes,cached,trimmed,trimmedBytes,copies,copiedBytes,hits,prepareMs,adjusted,yields,evictions:0,separateCacheBytes:0,managedBy:'sample-cache',weakReferences:typeof WeakRef!=='undefined'};
}

// Compare multiple in-phase, rising zero crossings in the sustained part.
// Reject weak or dissimilar pairs, including an out-of-phase stereo channel.
export function inferSustainLoop(buffer, region) {
  const sr=buffer.sampleRate, end=Math.min(buffer.length,region.end??buffer.length);
  const fade=Math.round(.035*sr), offset=Math.max(0,region.offset||0);
  if(end/sr>12||end-offset<fade*6)return null;
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  // For longer samples (>2.5 s), locate the most stable RMS sustain window in the second half.
  let from=Math.max(offset,Math.floor(end*2/3));
  let searchEnd=end;
  if(end/sr>2.5){
    const win=Math.max(fade*6,Math.round(Math.min(2.2*sr,(end-offset)*.38)));
    const hopRms=Math.max(1,Math.round(.1*sr));
    const rms=a=>{let s=0;for(let i=0;i<channels[0].length;i++){const x=channels[0][i];if(i>=a&&i<Math.min(end,a+Math.round(.2*sr)))s+=x*x;}return Math.sqrt(s/Math.max(1,Math.round(.2*sr)));};
    let bestScore=Infinity,bestStart=from;
    const minStart=Math.max(offset,Math.floor(end*.35)),maxStart=Math.max(minStart,end-win);
    for(let s=minStart;s<=maxStart;s+=hopRms){
      const r0=rms(s),r1=rms(Math.min(end-1,s+Math.floor(win*.5))),r2=rms(Math.min(end-1,s+win-Math.round(.2*sr)));
      const avg=(r0+r1+r2)/3;
      if(avg<1e-4)continue;
      const spread=(Math.abs(r0-avg)+Math.abs(r1-avg)+Math.abs(r2-avg))/(3*avg);
      if(spread<bestScore){bestScore=spread;bestStart=s;}
    }
    if(Number.isFinite(bestScore)){from=bestStart;searchEnd=Math.min(end,bestStart+win);}
  }
  if(searchEnd-from<fade*5)return null;
  const crossings=[];
  for(let i=from+fade;i<searchEnd-fade;i++){
    const x=channels[0];
    if(x[i-1]<=0&&x[i]>0)crossings.push(i);
  }
  const hop=Math.max(1,Math.ceil(crossings.length/64));
  const candidates=crossings.filter((_,i)=>i%hop===0);
  let best=null;
  for(const start of candidates)for(const tail of candidates){
    const last=tail+fade;
    if(last-start<Math.max(fade*4,.14*sr)||last>end)continue;
    let score=1;
    for(const channel of channels){
      let a=0,b=0,ab=0,da=0,db=0,frontA=0,frontB=0;
      // First differences estimate high-frequency energy. Compare attack
      // and tail balance so a decaying transient cannot become a sustained buzz.
      for(let i=0;i<fade-1;i+=Math.max(1,Math.floor(fade/256))){
        const x=channel[start+i],y=channel[tail+i];
        a+=x*x;b+=y*y;ab+=x*y;
        da+=(channel[start+i+1]-x)**2;db+=(channel[tail+i+1]-y)**2;
        if(i<fade/2){frontA+=x*x;frontB+=y*y;}
      }
      if(a<1e-6||b<1e-6){score=0;break;}
      const color=Math.abs(Math.log((da/a+1e-8)/(db/b+1e-8)));
      const drift=Math.abs(frontA/a-frontB/b);
      if(color>.55||drift>.12){score=0;break;}
      score=Math.min(score,ab/Math.sqrt(a*b)*Math.min(a,b)/Math.max(a,b)-.06*color-.25*drift);
    }
    if(score>=.83&&(!best||score+(last-start)/sr*.035>best.score))
      best={start,last,score:score+(last-start)/sr*.035};
  }
  if(!best)return null;
  return {...region,loopStart:best.start,loopEnd:best.last,loopMode:'loop_continuous',loopCrossfade:fade,loopCrossfadeMode:'equal_power'};
}
