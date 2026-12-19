// Stereo sample peaks, measured on the Android control thread, not the audio callback.
const sessions=new WeakMap();
export function recordWindow(entry,l,r,now){
 const pk=Math.max(l,r);
 if(!Number.isFinite(pk))return;
 entry.windows++;
 if(pk>entry.peak){entry.peak=pk;entry.peakAt=now;}
 if(pk>=1)entry.overWindows++;
}
function poll(c,session){
 if(c.state==='closed'){clearInterval(session.timer);session.points.clear();sessions.delete(c);return;}
 if(c.state!=='running')return;
 const points=[...session.points.values()];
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
  s={points:new Map(),frames:Math.min(32768,Math.ceil(c.sampleRate*.32))};
  sessions.set(c,s);
  s.timer=setInterval(()=>{try{poll(c,s);}catch{s.failed=true;}},240);
 }
 const key=JSON.stringify([id,stage]);
 let entry=s.points.get(key);
 if(entry?.source===source){source.connect(entry.split);return;}
 if(entry)unwatch(c,id,stage);
 if(s.points.size>=96)return;
 const split=c.createChannelSplitter(2),channels=[c.createAnalyser(),c.createAnalyser()];
 source.connect(split);
 channels.forEach((a,i)=>split.connect(a,i));
 s.points.set(key,{id,stage,source,split,channels,windows:0,overWindows:0,peak:0,peakAt:null});
}
export function unwatch(c,id,stage){
 const s=sessions.get(c);if(!s)return;
 for(const [key,p] of s.points){
  if(id!==undefined&&p.id!==id||stage&&p.stage!==stage)continue;
  try{p.source.disconnect(p.split);}catch{}
  p.split.disconnect();s.points.delete(key);
 }
 if(!s.points.size){clearInterval(s.timer);sessions.delete(c);}
}
export function peakReport(c){
 const s=sessions.get(c);if(!s)return null;
 return {frames:s.frames,failed:!!s.failed,truePeak:false,points:[...s.points.values()].map(({id,stage,windows,overWindows,peak,peakAt})=>
  ({id,stage,windows,overWindows,peakAt,peakDbFS:peak>0?Math.round(200*Math.log10(peak))/10:null}))};
}
