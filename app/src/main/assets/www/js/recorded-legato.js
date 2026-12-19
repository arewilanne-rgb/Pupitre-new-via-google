// Recorded interval selection is separate from ordinary sustain envelopes.
let playbackMode='wide';
export function setRecordedLegatoMode(mode){playbackMode=['off','native','wide'].includes(mode)?mode:'native';}
export const getRecordedLegatoMode=()=>playbackMode;
const transpose=e=>playbackMode==='native'?0:(e.legatoTranspose??2);
const histories=new WeakMap(),counts={transitions:0,unavailableIntervals:0,unlinkedNotes:0,rejectedTransitions:0};
export const recordedLegatoStats=()=>({...counts});
export const clearRecordedLegato=ctx=>histories.delete(ctx);
export function legatoPool(e,midi,vel,o={}){
 const v=Math.round(vel*127),base=e.regions.filter(r=>r.art==='sus'&&midi>=r.lokey&&midi<=r.hikey&&v>=r.lovel&&v<=r.hivel);
 if(playbackMode==='off'||o.art&&!['rleg','leg'].includes(o.art))return base;
 if(Number.isInteger(o.fromMidi)){let p=e.regions.filter(r=>r.recordedInterval===true&&r.art==='rleg'&&midi>=r.lokey&&midi<=r.hikey&&v>=r.lovel&&v<=r.hivel&&Math.abs(midi-r.root)<=transpose(e)&&r.fromNote+midi-r.root===o.fromMidi);if(p.length){const d=Math.min(...p.map(r=>Math.abs(midi-r.root)));const root=Math.min(...p.filter(r=>Math.abs(midi-r.root)===d).map(r=>r.root));return p.filter(r=>r.root===root);}}return base;
}
export function legatoPreloadPool(e,midi,vel,o={}){const base=legatoPool(e,midi,vel,{art:'sus'}),v=Math.round(vel*127);return playbackMode==='off'||o.art&&!['rleg','leg'].includes(o.art)?base:base.concat(e.regions.filter(r=>r.recordedInterval===true&&r.art==='rleg'&&midi>=r.lokey&&midi<=r.hikey&&v>=r.lovel&&v<=r.hivel&&Math.abs(midi-r.root)<=transpose(e)));}
export function linkRecordedNote(ctx,key,midi,time,duration,voice,enabled){let map=histories.get(ctx);if(!map){map=new Map();histories.set(ctx,map);}const p=map.get(key),same=p&&Math.abs(time-p.time)<1e-5,linked=enabled&&p&&!same&&!p.ambiguous&&!p.voice.cancelled&&p.voice.sampleStarted&&!p.voice.supersededByLegato&&time>=p.time&&time<=Math.min(p.noteEnd,p.voice.end)+.035&&(!p.voice.releasedAt||time-p.voice.releasedAt<=.035);map.set(key,{midi,time,noteEnd:time+duration,voice,ambiguous:!!same});return linked?{midi:p.midi,voice:p.voice}:null;}
export function countRecordedSelection(linked,r){if(r?.recordedInterval)counts.transitions++;else if(linked)counts.unavailableIntervals++;else counts.unlinkedNotes++;}
// 5.5 (Lot 0.2.4) : valider la transition et sa tenue de destination AVANT d'éteindre la voix précédente.
export function validateRecordedTransition(meta,region,transitionSample,tailSample,midi,dur){
 if(!region?.recordedInterval)return{ok:false,reason:'not_recorded_interval'};
 if(!transitionSample?.buf||!(transitionSample.buf.duration>.015)){counts.rejectedTransitions++;return{ok:false,reason:'missing_transition_sample'};}
 const rate=2**(((midi-region.root)*100+(region.tune||0))/1200);
 const clip=transitionSample.buf.duration/rate;
 const fade=Math.min(.04,clip*.18);
 const join=Math.max(.02,clip-fade-.02);
 const needsTail=!!region.tailId&&dur>join;
 if(region.tailId&&!tailSample?.buf){counts.rejectedTransitions++;return{ok:false,reason:'missing_tail'};}
 if(needsTail){
  const tr=tailSample.region||{root:midi,tune:0};
  const maxTranspose=Math.max(3,meta?.legatoTranspose??3);
  if(Math.abs(midi-tr.root)>maxTranspose){counts.rejectedTransitions++;return{ok:false,reason:'tail_transpose_out_of_range'};}
  const offset=Math.min(tailSample.buf.duration*.25,.15);
  const tailRate=2**(((midi-tr.root)*100+(tr.tune||0))/1200);
  if((tailSample.buf.duration-offset)/tailRate<.02){counts.rejectedTransitions++;return{ok:false,reason:'tail_too_short'};}
 }
 return{ok:true,needsTail,clip,join,fade};
}
export function stopPreviousRecordedVoice(v,t){
 if(!v||v.supersededByLegato)return;
 v.supersededByLegato=true;
 v.endCause='legato_handoff';
 const rem=Number.isFinite(v.end)?Math.max(.002,v.end-t):.012;
 const fade=Math.min(.008,rem);
 const stopAt=Math.min(Number.isFinite(v.end)?v.end:Infinity,t+Math.min(.012,rem));
 const g=v.out.gain;
 if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(t);
 else{g.cancelScheduledValues(t);g.setValueAtTime(v.envelopeAt?v.envelopeAt(t):g.value,t);}
 g.linearRampToValueAtTime(0,t+fade);
 for(const n of v.nodes||[])try{n.stop(stopAt);}catch(_){}
 v.end=stopAt;
}
