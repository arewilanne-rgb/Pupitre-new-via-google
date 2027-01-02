// Stereo sample peaks, measured on the Android control thread, not the audio callback.
// Opt-in (enabled when Diagnostics opens) so idle playback allocates zero analysers.
const sessions=new WeakMap();
let enabled=false;
const activeContexts=new Set();
export function isPeakWatchEnabled(){return enabled;}
export function setPeakWatchEnabled(on){
 const next=!!on;
 if(next===enabled)return enabled;
 enabled=next;
 for(const c of [...activeContexts]){
  if(c.state==='closed'){activeContexts.delete(c);sessions.delete(c);continue;}
  const s=sessions.get(c);if(!s)continue;
  if(enabled){
   for(const p of s.points.values())attachPoint(c,p);
   startTimer(c,s);
  }else{
   stopTimer(s);
   for(const p of s.points.values())detachPoint(p);
  }
 }
 return enabled;
}
function attachPoint(c,p){
 if(p.split||!p.source||c.state==='closed')return;
 const split=c.createChannelSplitter(2),channels=[c.createAnalyser(),c.createAnalyser()];
 p.source.connect(split);
 channels.forEach((a,i)=>split.connect(a,i));
 p.split=split;p.channels=channels;
}
function detachPoint(p){
 if(!p.split)return;
 try{p.source?.disconnect(p.split);}catch{}
 try{p.split.disconnect();}catch{}
 p.split=null;p.channels=null;
}
function startTimer(c,s){
 if(s.timer||!s.points.size||!enabled)return;
 s.timer=setInterval(()=>{try{poll(c,s);}catch{s.failed=true;}},240);
}
function stopTimer(s){
 if(s.timer){clearInterval(s.timer);s.timer=null;}
}
export function recordWindow(entry,l,r,now){
 const pk=Math.max(l,r);
 if(!Number.isFinite(pk))return;
 entry.windows++;
 if(pk>entry.peak){entry.peak=pk;entry.peakAt=now;}
 if(pk>=1)entry.overWindows++;
}
function poll(c,session){
 if(c.state==='closed'){stopTimer(session);session.points.clear();sessions.delete(c);activeContexts.delete(c);return;}
 if(!enabled||c.state!=='running')return;
 const points=[...session.points.values()].filter(p=>p.channels);
 if(!points.length)return;
 const levels=c.stageLevels(points.flatMap(p=>p.channels),session.frames);
 if(!levels||levels.length!==4*points.length)return;
 const now=c.currentTime;
 points.forEach((p,i)=>recordWindow(p,levels[4*i],levels[4*i+2],now));
}
export function watch(c,id,stage,source){
 if(!source||!c.stageLevels||!c.supports?.('meters')||c._t?.offline)return;
 let s=sessions.get(c);
 if(!s){
  s={points:new Map(),frames:Math.min(32768,Math.ceil(c.sampleRate*.32)),timer:null,failed:false};
  sessions.set(c,s);
  activeContexts.add(c);
 }
 const key=JSON.stringify([id,stage]);
 const entry=s.points.get(key);
 if(entry?.source===source){
  if(enabled&&!entry.split)attachPoint(c,entry);
  if(enabled)startTimer(c,s);
  return;
 }
 if(entry)unwatch(c,id,stage);
 if(s.points.size>=96)return;
 const p={id,stage,source,split:null,channels:null,windows:0,overWindows:0,peak:0,peakAt:null};
 if(enabled)attachPoint(c,p);
 s.points.set(key,p);
 if(enabled)startTimer(c,s);
}
export function unwatch(c,id,stage){
 const s=sessions.get(c);if(!s)return;
 for(const [key,p] of s.points){
  if(id!==undefined&&p.id!==id||stage&&p.stage!==stage)continue;
  detachPoint(p);s.points.delete(key);
 }
 if(!s.points.size){stopTimer(s);sessions.delete(c);activeContexts.delete(c);}
}
export function peakReport(c){
 const s=sessions.get(c);if(!s)return null;
 return {enabled,frames:s.frames,failed:!!s.failed,truePeak:false,points:[...s.points.values()].map(({id,stage,windows,overWindows,peak,peakAt})=>
  ({id,stage,windows,overWindows,peakAt,peakDbFS:peak>0?Math.round(200*Math.log10(peak))/10:null}))};
}
