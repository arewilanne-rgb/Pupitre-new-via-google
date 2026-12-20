const groups=new WeakMap();
const noteIds=new WeakMap();
let sequence=0;
let noteSeq=0;

// 5.5 (Lot 0.3) : tampon circulaire borné des fins de notes (sans audio ni chemin privé)
export const NOTE_END_CAUSES=Object.freeze([
 'natural_end',
 'release',
 'author_choke',
 'legato_handoff',
 'voice_steal',
 'late_start',
 'data_underrun',
 'clip_end',
 'explicit_stop'
]);

const MAX_HISTORY=256;
const MAX_REPORTS=32;
const historyRing=new Array(MAX_HISTORY);
let historyHead=0;
let historyCount=0;
const reports=[];

export function nextNoteId(v){
 if(v&&noteIds.has(v))return noteIds.get(v);
 const id=++noteSeq;
 if(v)noteIds.set(v,id);
 return id;
}

export function groupIdOf(v){
 if(!v)return 0;
 const key=v.noteGroup||v;
 if(!groups.has(key))groups.set(key,++sequence);
 return groups.get(key);
}

export function recordNoteEnd(v,cause='natural_end',detail={}){
 if(!v||v._endLogged)return null;
 v._endLogged=true;
 const safeCause=NOTE_END_CAUSES.includes(cause)?cause:'natural_end';
  const schedStart=Number.isFinite(v.scheduledStart)?v.scheduledStart:null;
  const rawOff=Number.isFinite(v.noteOff)?v.noteOff:(Number.isFinite(v.releasedAt)?v.releasedAt:null);
  const safeOff=rawOff!=null&&schedStart!=null?Math.max(schedStart,rawOff):rawOff;
  const entry={
   noteId:nextNoteId(v),
   noteGroup:groupIdOf(v),
   track:v.busId||null,
   bank:v.bankId||v.instId||null,
   region:v.regionId||null,
   midi:Number.isFinite(v.midi)?v.midi:null,
   playMode:v.legMode||(v.liveHeld?'live':'score'),
   scheduledStart:schedStart,
   actualStart:Number.isFinite(v.startedAt)?v.startedAt:schedStart,
   noteOff:safeOff,
  pedal:!!detail.pedal,
  availableDuration:Number.isFinite(detail.availableDuration)?detail.availableDuration:(Number.isFinite(v.end)&&Number.isFinite(v.scheduledStart)?Math.max(0,v.end-v.scheduledStart):null),
  loopMode:detail.loopMode??v.loopMode??null,
  outGain:Number.isFinite(detail.outGain)?detail.outGain:null,
  inGain:Number.isFinite(detail.inGain)?detail.inGain:null,
  load:Number.isFinite(detail.load)?detail.load:null,
  cause:safeCause,
  at:Number.isFinite(detail.at)?detail.at:(Number.isFinite(v.end)?v.end:null)
 };
 historyRing[historyHead]=entry;
 historyHead=(historyHead+1)%MAX_HISTORY;
 if(historyCount<MAX_HISTORY)historyCount++;
 return entry;
}

export function noteEndHistory(limit=64){
 const count=Math.min(historyCount,Math.max(0,limit|0));
 const out=new Array(count);
 for(let i=0;i<count;i++){
  const idx=(historyHead-count+i+MAX_HISTORY)%MAX_HISTORY;
  out[i]=historyRing[idx];
 }
 return out;
}

export function markCutoffReport(contextTime,windowSeconds=10,note=''){
 const now=Number.isFinite(contextTime)?contextTime:0;
 const win=Math.max(1,Math.min(60,Number.isFinite(windowSeconds)?windowSeconds:10));
 const all=noteEndHistory(MAX_HISTORY);
 const recent=all.filter(e=>e&&Number.isFinite(e.at)&&e.at>=now-win&&e.at<=now+.5);
 const report={
  id:reports.length+1,
  markedAt:new Date().toISOString(),
  contextTime:now,
  windowSeconds:win,
  note:String(note||'').slice(0,200),
  eventsCount:recent.length,
  events:recent.slice(-48)
 };
 reports.push(report);
 if(reports.length>MAX_REPORTS)reports.shift();
 return report;
}

export function cutoffReports(){return reports.slice();}

export function clearNoteHistory(){
 historyRing.fill(undefined);
 historyHead=0;
 historyCount=0;
 reports.length=0;
}

// Passive export-only snapshot. A long authored release is not a stuck note.
export function noteLifecycleSnapshot(contextTime,voices,limit=128){
 const list=[...voices],items=list.slice(0,limit).map(v=>{
  const key=v.noteGroup||v;if(!groups.has(key))groups.set(key,++sequence);
  const releases=[v.releasedAt,v.mappedReleasedAt,v.decentChokedAt,v.noteOff].filter(x=>Number.isFinite(x)&&x>=0),release=releases.length?Math.min(...releases):null,pending=!v.nodes?.length;
  const deadline=release===null?Infinity:pending?release+2:Math.max(release+2,Number.isFinite(v.end)?v.end+.25:Infinity);
  return{instrument:v.instId||null,note:Number.isFinite(v.midi)?v.midi:null,noteGroup:groups.get(key),releasedAt:v.releasedAt??null,mappedReleasedAt:v.mappedReleasedAt??null,decentChokedAt:v.decentChokedAt??null,noteOff:v.noteOff??null,end:v.end??null,pending,suspectedStuck:contextTime>deadline&&!v.cancelled};
 });
 return{contextTime,total:list.length,truncated:list.length>limit,suspectedStuck:items.filter(v=>v.suspectedStuck).length,voices:items};
}
