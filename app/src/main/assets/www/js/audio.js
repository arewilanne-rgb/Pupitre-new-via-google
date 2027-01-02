import {emotionConfig,joinShape,nuance} from './emotion.js';
import {makeEmotionBus} from './emotion-bus.js';
import {watch,unwatch,peakReport} from './peak-watch.js';
import {layerTrim,polyDensityGain,pruneNoteLayers,protectionStats,downstreamGain} from './import-safety.js';
import {routeStrip,unlinkStrip} from './studio-bus.js';
import {slidePlan,slideSource,joinDuration,retireTake,usableOverlap} from './connected-notes.js';
import {heldEnvelopeAt} from './mapped-envelope.js';
import {velocityBehavior} from './source-crossfade.js';
import {clarityTargets} from './mix-check.js';
import {phraseGesture,phraseEnvelope,victimScore,roomRecorded} from './musical-phrasing.js';
import {sympatheticChanges} from './sympathetic.js';
import {createReleaseEvent,releaseControlSnapshot} from './release-event.js';
import {speakerMonitor} from './speaker-monitor.js';
import {bankProgram,zoneProgram,bankProgramStats} from './bank-program.js';
import {behaviorGain,behaviorHasLiveGain,behaviorCurve} from './bank-behavior.js';
import {mappedAmplitude, DECENT_CURVES, velocityAttackSeconds} from './mapped-envelope.js';
import {faithfulPlayback,configurePlaybackFidelity,acousticFamily} from './playback-fidelity.js';
import { mappedFilterLive, attachFilterLfo, attachFilterEnvelopeCents, attachFilterLfoCents, applyFilterCcCutoff } from './mapped-filter-live.js';
import { groupVoiceEffects, extraVoiceFilters, velocityFilterCutoff, BUTTERWORTH_LP_Q_DB, onePoleLowpass, createAuthoredFilter } from './mapped-extra-filters.js';
import {noteLifecycleSnapshot,recordNoteEnd,noteEndHistory,cutoffReports} from './note-lifecycle.js';
import {mappedVibrato} from './mapped-vibrato.js';
import {decentNoteEvent,registerDecentChoke} from './decent-chokes.js';
import {NativeBounce,NativeAudioContext,nativeEngineAvailable} from './native-audio.js';
import { evalTable } from './ctl-table.js';
import { createDecentFx, setDfxTempo, effectParams } from './dfx-runtime.js';
import { bankGain, bankGainDb, bankReverbMode, bankBoost } from './bank-config.js';
import { velocityGain } from './bank-expression.js';
import { microRoundRobin } from './sample-sequence.js';
import { hermite4, transpositionCompensation } from './interp-comp.js';
import {getPlaybackSample,loadPlaybackSample,pedalAnchor} from './samples.js';
import { bankAllowsAutoTrim,importedEnvelope,importedVoicing,mappedVelocityLayers } from './import-profile.js';
import { presenceProfileFor } from './inst-presets.js';
import {setPcmPlaybackProbe} from './decoded-pcm-store.js';
import {mappedLoop,mappedLoopStats,sustainMovementConfig,mappedStartOffset} from './mapped-loop.js';
import {createMarkGraph,prepareMarkIR,preparedMarkIR,disposeMarkContext,markGraphStats,markControls} from './mark-runtime.js';
import {markDuration,timingSummary} from './runtime-metrics.js';
import {effectTailSeconds} from './effect-tail.js';
import {ClockDiscontinuityGuard,AudioClockHealth,readAudioClock,readPlaybackStats,readOutputTimestamp} from './audio-clock-health.js';
import {disposeDspNode} from './dsp-dispose.js';
import {observePlayback} from './playback-health.js';
import {prepareSustain,preparedSustain,sustainPreparationStats} from './performance-buffer.js';
import {linkRecordedNote,clearRecordedLegato,countRecordedSelection,validateRecordedTransition,stopPreviousRecordedVoice,recordedLegatoStats} from './recorded-legato.js';
import { chunkSource } from './stream-samples.js';
import {performanceOn,performanceSettings,configurePerformance,strength,performancePlayable,curveValue,railsbackStretchCents,registerReleaseFactor,chordSpreadSeconds} from './performance.js';
import {nativeVoice,clearPerformanceVoices,performanceMetrics,setLightPerformance} from './performance-voice.js';
import {selectPerformance} from './samples.js';
export {performanceMetrics};
export function setPerformance(settings){configurePerformance(settings);if(ctx&&!offline){if(!transport.playing){silence();resetContext();}else{if(spk){spk.dispose?.();spk.nodes.forEach(n=>{try{n.disconnect();}catch(_){}});spk=null;}wireOutput();Object.entries(buses).forEach(([id,b])=>wireStage(b,id));}}}
import { synth as cinematicSynth, PROGRAMS } from './cinematic.js';
import { kitSynth } from './drumkit.js';
export { encodeWav } from './wav.js';
// Moteur audio : synthèse orchestrale en WebAudio, réverbération de salle,
// et transport avec ordonnancement anticipé (lookahead).
import { inst,extensionInstrument } from './instruments.js';
import { mtof } from './theory.js';
import { createChain, normalizeFx, makeIR, makeSpaceIR, irSeconds,prepareSpaceIR,preparedSpaceIR,roomIRStats } from './fx.js';
import { chooseLatencyHint, isAndroidAgent, isStableHint, bufferLookAhead, transportStartLead, ANDROID_BUFFER_S } from './output-buffer.js';
import {prepareStudioReverb} from './fx-studio.js';
import { createEffect, defaultParams, scheduleSet } from './fxrack.js';
import { SPACES, MAX_SPACES, MAX_SPACES_LIVE, stageDepthFor, stageZoneWeights, keyToPan, DEFAULT_DRY_ROOM_SEND, shouldUseDefaultRoomSend, hasAuthorReverb } from './spaces.js';
import { altKey, sampleName, nearestKey, getSample, layerPartner, loadSample, preloadEvents, isDecaying, loadManifest, manifestReady, layerName, isFixed, hitShift, sampleMeta, levelTable, selectRegion, selectRegions, regionPool, setSampleKeyswitch, cacheInfo, resetRoundRobin, captureSamplePlaybackState, restoreSamplePlaybackState, releaseFullSamples, releaseExportPins } from './samples.js';
import { prepareAssets, getBuffer } from './daw/assets.js';

let ctx = null;
let nativeGraph=false,nativeGraphFailed=false,nativeFallbackPending=false,nativeGraphError='',recoverableRetries=0;
const nativeFailureKey='pupitre.native-failures';
let nativeFailures=[];
try{const saved=JSON.parse(localStorage.getItem(nativeFailureKey)||'[]');if(Array.isArray(saved))nativeFailures=saved.filter(e=>e&&typeof e.error==='string').slice(-8);}catch(_){}
function rememberNativeFailure(detail){
 const snapshot={};for(const k of ['frames','sampleRate','buffer','burst','latency','xruns','convolutionLate','garbageOverflows','load','failed','error','bufferRequested','bufferCapacity','bufferLimit','bufferAdjustments','bufferRecovering','bufferTuneError','initialBufferError','outputProfile','performanceMode','sharingMode','audioApi','callbackOverruns','callbackPeakLoad','transfers'])if(detail?.[k]!==undefined)snapshot[k]=detail[k];
 const entry={at:new Date().toISOString(),code:detail?.code||'native_failure',error:String(detail?.error||'Le flux natif a été interrompu.'),snapshot};
 nativeFailures.push(entry);nativeFailures=nativeFailures.slice(-8);
 try{localStorage.setItem(nativeFailureKey,JSON.stringify(nativeFailures));}catch(_){}
 return entry;
}
export function setNativeGraph(on){
  const value=!!on;if(value===nativeGraph&&!nativeGraphFailed)return;
  nativeGraph=value;nativeGraphFailed=false;nativeGraphError='';recoverableRetries=0;
  if(ctx&&!offline&&!rec)resetContext();
}
export function nativeGraphInfo(){return {requested:nativeGraph,available:nativeEngineAvailable(),active:!!ctx?.__native,failed:nativeGraphFailed,error:nativeGraphError,lastFailure:nativeFailures.at(-1)||null,failures:nativeFailures.map(e=>({...e,snapshot:{...e.snapshot}}))};}
function graphFailure(c,detail){
  if(ctx!==c||offline||nativeGraphFailed)return;
  if(detail?.recoverable){
    if(++recoverableRetries>3)nativeGraphFailed=true;
  }else{
    nativeGraphFailed=true;
  }
  nativeGraphError=String(detail?.error||'Le flux natif a été interrompu.');
  const failure=rememberNativeFailure(detail);
  const resumeSnap=!rec&&transport.playing&&transport.lastPlayArgs?{beat:transport.absolutePosition(),args:transport.lastPlayArgs}:null;
  if(rec){nativeFallbackPending=true;transport.stop();}else resetContext();
  let resumed=false;
  if(resumeSnap){try{resumed=!!transport.resumeFromBeat(resumeSnap.beat,resumeSnap.args);}catch(_){resumed=false;}}
  document.dispatchEvent(new CustomEvent('native-engine-fallback',{detail:{error:nativeGraphError,capture:!!rec,resumed,failure}}));
}

// Moteur : 'hd' = échantillons d'instruments réels, 'synth' = synthèse légère
let engine = 'hd';
export function setEngine(e) { engine = e === 'synth' ? 'synth' : 'hd'; if (engine === 'hd') loadManifest(); }
export function getEngine() { return engine; }
loadManifest();
let variants = {};
// 3.26.12 : boutons d'instrument importés (Decent : volumes de couches, attaque, relâchement…), réglés par piste.
// Valeurs normalisées 0…1 ; sans réglage, la position par défaut du preset (d) s'applique.
const trackControls = {};
setDfxTempo(() => currentBpm);
export function setTrackControls(trackId, values) {
 if(values&&typeof values==='object'&&Object.keys(values).length)trackControls[trackId]={...values};else delete trackControls[trackId];
 const current=trackControls[trackId]||{},at=ctx?.currentTime||0;
 buses[trackId]?.dfx?.apply(current,at);buses[trackId]?.dfxAlt?.forEach(g=>g.apply(current,at));
 if(buses[trackId]?.dfx)updateBankSend(buses[trackId]);
 // One control gesture has the same timestamp for every mic and sample layer.
 for(const v of active)if(v.busId===trackId)v.decentControlApply?.(current,at);
}
export function setBankMidiCC(trackId,instrumentId,cc,value){
 if(!Number.isFinite(value))return false;
 const instrument=inst(instrumentId),list=instrument?.controls?.filter(c=>c.cc===cc)||[];if(!list.length)return !!instrument?.unsupportedCC?.includes(cc);
 const next={...(trackControls[trackId]||{})},x=Math.max(0,Math.min(1,value));for(const c of list)next[c.id]=x;
 setTrackControls(trackId,next);return true;
}
export function trackControlValues(trackId) { return trackControls[trackId] || null; }
export const regionControlsForTests = (r, busId) => regionControls(r, busId);
function regionControls(r, busId, curves = null) {
  const values = trackControls[busId] || null, out = { gain: 1, curved: [] };
  for (const q of r.ctl) {
    if (curves?.[q.c]?.length && (q.p === 'AMP_VOLUME' || q.p === 'AMP_DB')) { out.curved.push({ q, curve: curves[q.c] }); continue; }
    const x = Math.max(0, Math.min(1, Number(values?.[q.c] ?? q.d))), y = q.t ? evalTable(q.t, x) : q.lo + (q.hi - q.lo) * x;
    if (q.p === 'AMP_VOLUME') out.gain *= Math.max(0, y);
    else if (q.p === 'AMP_DB') out.gain *= Math.pow(10, Math.max(-120, Math.min(24, y)) / 20);
    else if (/^(EXTRA_|[FA]LFO_)/.test(q.p)) out[q.p]=Math.max(0,y);
    else if (q.p === 'FILTER_POS') out.filterPos = x;
    else out[{ AMP_VEL_TRACK:'ampVelTrack',VIB_FREQ:'vibFrequency',VIB_DELAY:'vibDelay',VIB_AMOUNT:'vibAmount',ENV_ATTACK: 'attack', ENV_DECAY: 'decay', ENV_SUSTAIN: 'sustain', ENV_RELEASE: 'release', FILTER_RES: 'filterRes', FILTER_VEL: 'fvel', FENV_A: 'fa', FENV_D: 'fd', FENV_S: 'fs', FENV_R: 'fr', FENV_AMT: 'famt', HP_FREQ: 'hpHz', CHORUS_MIX: 'chorusMix', LAYER_ON: 'layerOn', GLIDE: 'glide' }[q.p]] = Math.max(0, y);
  }
  return out;
}
// Mixeur : un bus de volume par instrument
let mix = {};
let buses = {};
// Bus des pistes du DAW : gain, panoramique et vu-mètre propres à chaque piste
let busParams = {};
const gainOf = id => {
  if (busParams[id]) return busParams[id].gain;
  return mix[id] && mix[id].mute ? 0 : (mix[id] && typeof mix[id].vol === 'number' ? mix[id].vol : 1);
};
const trackExternal={};
export function setTrackExternal(id,instId,settings={}){const meta=sampleMeta(inst(instId)?.sample),mark=meta?.mark,old=trackExternal[id];if(!mark){delete trackExternal[id];if(buses[id]?.mark){buses[id].mark.dispose();delete buses[id].mark;}return;}const value=markControls(settings,mark);trackExternal[id]={instId,settings:value};if(!old){busMod[id]={mode:'nuance',value:value.mix};if(buses[id]?.mod){buses[id].mod.stop();delete buses[id].mod;}if(buses[id])buses[id].me.gain.setValueAtTime(1,ctx.currentTime);}if(buses[id]?.mark)buses[id].mark.apply(value);}
// 3.26.19 : effets d'origine d'une banque Decent (IR fournie, réverbération, écho), un graphe par piste et par instrument.
// Tant que l'IR n'est pas prête en direct, les notes passent sans effet (pas d'attente sur la première note).
// 3.29.32 : renfort d'une banque très basse : compression douce puis limiteur, entre ses voix (ou ses effets) et la piste.
// Le gain de la banque peut alors monter au niveau de l'orchestre sans que les attaques ne saturent.
let boostCurveCache=null;
function boostCurve(){
 if(boostCurveCache)return boostCurveCache;
 const n=2049,c=new Float32Array(n);
 for(let i=0;i<n;i++){
  const x=i/(n-1)*2-1,a=Math.abs(x);
  const y=a<=0.944?a:0.944+0.046*Math.tanh((a-0.944)/0.046);
  c[i]=Math.sign(x)*y;
 }
 return boostCurveCache=c;
}
function bankDestination(busId,sample,instrument=null){
 const b=busFor(busId);
 const imported=String(sample).startsWith('pk_ext_')||sampleMeta(sample)?.mapped&&sampleMeta(sample)?.pack;
 if(imported&&!b.guard&&ctx.supports?.('tplimiter')){
   const guard=ctx.createTruePeakLimiter();
   const input=ctx.createGain();
   guard.ceiling.value=-1.0;guard.release.value=.18;input.connect(guard);guard.connect(b);b.guard=input;b.peakGuard=guard;
   if(!offline){watch(ctx,busId,'beforeBankLimiter',input);watch(ctx,busId,'afterBankLimiter',guard);}
 }
 let target=imported&&b.guard?b.guard:b;
 if(instrument&&presenceProfileOn&&!faithfulPlayback()){
  const prof=presenceProfileFor(instrument)?.bands;
  if(prof?.length){
   if(!b.presenceEq){
    const nodes=prof.map(band=>{const f=ctx.createBiquadFilter();f.type=band.type||'peaking';f.frequency.value=band.frequency;f.Q.value=band.Q;f.gain.value=band.gain;return f;});
    for(let i=0;i<nodes.length-1;i++)nodes[i].connect(nodes[i+1]);
    nodes[nodes.length-1].connect(target);
    b.presenceEq={input:nodes[0],nodes,prof};
   }
   target=b.presenceEq.input;
  }
 }
 if(!bankBoost(sample))return target;
 if(b.boost)return b.boost.input;
 if(imported&&ctx.supports?.('studio45')){
  // Smooth expressive reinforcement before the per-track True-Peak Limiter so quiet banks bloom cleanly.
  const input=ctx.createGain(),comp=ctx.studioProcessor('pro'),pre=ctx.createGain();
  comp.threshold.value=-12;comp.ratio.value=2.0;comp.hpf.value=90;
  comp.attackMs.value=22;comp.releaseMs.value=140;
  pre.gain.value=10**(2/20);
  input.connect(comp);comp.connect(pre);pre.connect(target);
  b.boost={input,comp,pre};stats.bankBoosts=(stats.bankBoosts||0)+1;
  return input;
 }
 const input=ctx.createGain(),comp=ctx.createDynamicsCompressor(),lim=ctx.createDynamicsCompressor();
 comp.threshold.value=-12;comp.knee.value=10;comp.ratio.value=2.0;comp.attack.value=.022;comp.release.value=.14;
 lim.threshold.value=-1.5;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=.002;lim.release.value=.06;
 // écrêtage doux transparent au-dessus de -0,5 dBFS, plafonné asymptotiquement à -0,09 dBFS
 const pre=ctx.createGain(),clip=ctx.createWaveShaper();pre.gain.value=1.0;clip.curve=boostCurve();try{clip.oversample='2x';}catch(_){}
 input.connect(comp);comp.connect(lim);lim.connect(pre);pre.connect(clip);clip.connect(target);b.boost={input,comp,lim,pre,clip};stats.bankBoosts=(stats.bankBoosts||0)+1;return input;
}
let presenceProfileOn=true;
export function setPresenceProfile(on){
 const v=!!on;if(v===presenceProfileOn)return;presenceProfileOn=v;
 if(!ctx)return;const t=ctx.currentTime;
 for(const b of Object.values(buses))if(b.presenceEq){b.presenceEq.nodes.forEach((n,i)=>{if(b.presenceEq.prof[i]&&n.gain)n.gain.setTargetAtTime(v?b.presenceEq.prof[i].gain:0,t,.03);});}
}
export const presenceProfileActive=()=>presenceProfileOn;
function dfxGraphFor(instrument,busId){const meta=sampleMeta(instrument?.sample);if(!meta?.dfx)return null;const b=busFor(busId),key=instrument.sample;if(b.dfx&&b.dfxKey===key&&!!b.dfx.boost===bankBoost(key))return b.dfx;
 if(b.dfx&&b.dfxKey===key){try{b.dfx.dispose();}catch(_){}b.dfx=null;b.dfxKey=null;}
 // 3.26.30 : articulations de banque sur une même piste : on garde les graphes déjà prêts (3 au plus) au lieu de
 // les refaire à chaque changement d'articulation (IR rechargée, traîne coupée)
 const kept=b.dfxAlt?.get(key);if(kept&&!!kept.boost!==bankBoost(key)){b.dfxAlt.delete(key);try{kept.dispose();}catch(_){}}else if(kept){b.dfxAlt.delete(key);if(b.dfx)b.dfxAlt.set(b.dfxKey,b.dfx);b.dfx=kept;b.dfxKey=key;kept.setReverbMode(dfxMode(key));updateBankSend(b,instrument);return kept;}
 const voiceContext = ctx, irs = [], pendingIRs = [];
 for (const [i, effect] of effectParams(meta.dfx.chain,instrument.controls||[],trackControls[busId]||{}).entries()) {
   if (effect.type !== 'conv') continue;
   const sample = getSample(key, effect.irId, true);
   const ir = sample && preparedMarkIR(voiceContext, sample.buf);
   if (ir) irs[i] = ir;
   else {
     if (offline) throw Error('Réverbération de la banque non préparée');
     pendingIRs.push({i, id:effect.irId});
   }
 }
 if(b.dfx){(b.dfxAlt||(b.dfxAlt=new Map())).set(b.dfxKey,b.dfx);if(b.dfxAlt.size>3){const [k,g]=b.dfxAlt.entries().next().value;try{g.dispose();}catch(_){}b.dfxAlt.delete(k);}}
 const graph = createDecentFx(voiceContext,bankDestination(busId,key,instrument),meta.dfx.chain,irs,instrument.controls||[],trackControls[busId]||{},{reverb:dfxMode(key),buses:meta.dfx.buses||[],resolveImpulse:async id=>{const sample=getSample(key,id,true)||await loadSample(voiceContext,key,id,true);if(!sample)throw Error('Réponse impulsionnelle indisponible');const ir=await prepareMarkIR(voiceContext,sample.buf);if(voiceContext.__native)await voiceContext.prepareBuffer(ir);return ir;},onError:error=>document.dispatchEvent(new CustomEvent('audio-error',{detail:error.message}))});
 b.dfx = graph; b.dfx.pendingIR = pendingIRs.length > 0; b.dfxKey = key; graph.boost = bankBoost(key); updateBankSend(b,instrument);
 let remaining = pendingIRs.length;
 for (const entry of pendingIRs) {
   loadSample(voiceContext,key,entry.id,true).then(async sample => {
     if (!sample) throw Error('Réverbération de la banque indisponible');
     const ir = await prepareMarkIR(voiceContext,sample.buf);
     if (ctx !== voiceContext) return;
     if (voiceContext.__native) await voiceContext.prepareBuffer(ir);
     if (ctx !== voiceContext) return;
     graph.attachImpulse(entry.i,ir,entry.id);
     graph.pendingIR = --remaining > 0;
     updateBankSend(b,instrument);
   }).catch(error => { if (ctx === voiceContext) document.dispatchEvent(new CustomEvent('audio-error',{detail:error.message})); });
 }
 return graph;
}

// 3.28.1 : réverbération d'une banque : celle de la banque, la salle partagée du morceau ou coupée (réglage de la
// banque) ; en lecture légère, « celle de la banque » passe aussi dans la salle partagée (une convolution par piste
// en moins, écoute seulement : l'export et Préparer gardent le réglage choisi).
function dfxMode(key){const m=bankReverbMode(key);return m!=='bank'?m:faithfulPlayback()||sampleMeta(key)?.dfx?.preserveAuthorIR?'bank':lightActive()?'room':'bank';}
function updateBankSend(b,instrument=null){
 let send=b.dfx?b.dfx.roomSend():0;
 // 3.29.41 (Lot 12) : envoi spatial par défaut de 16 % (-16 dB) vers la salle commune pour les banques importées sèches
 if(send<=1e-4&&instrument&&!roomRecorded(sampleMeta(instrument.sample))&&!faithfulPlayback()&&!b.sends&&shouldUseDefaultRoomSend(instrument,sampleMeta(instrument.sample),bankReverbMode(instrument.sample))){
  send=DEFAULT_DRY_ROOM_SEND*(b.stage||b.cinema?.45:1);
 }
 if(send>1e-4){if(!b.bankSend){b.bankSend=ctx.createGain();b.bankSend.gain.value=offline?send:0;b.out.connect(b.bankSend);const pre=ctx.createDelay?ctx.createDelay(0.05):null;if(pre){const isSolo=/solo|piano|voix|vocal|lead|flute|violon|cello/i.test((instrument?.nom||'')+' '+(instrument?.fam||''));pre.delayTime.value=isSolo?0.024:0.012;b.bankSend.connect(pre);pre.connect(sendRev);b.bankSendPre=pre;}else{b.bankSend.connect(sendRev);}}loadSendIR();if(offline)b.bankSend.gain.value=send;else b.bankSend.gain.setTargetAtTime(send,ctx.currentTime,.05);}
 else if(b.bankSend){if(offline)b.bankSend.gain.value=0;else b.bankSend.gain.setTargetAtTime(0,ctx.currentTime,.05);}
}
// à rappeler quand les réglages de banque changent ou quand la lecture légère commence ou s'arrête
export function refreshBankFx(){
 if(!ctx)return;
 for(const b of Object.values(buses)){if(!b.dfx)continue;b.dfx.setReverbMode(dfxMode(b.dfxKey));b.dfxAlt?.forEach((g,k)=>g.setReverbMode(dfxMode(k)));updateBankSend(b);}
}
export function bankFxInfo(id){const b=buses[id];return b?.dfx?{mode:b.dfx.reverbMode(),send:b.bankSend?b.bankSend.gain.value:0,roomSend:b.dfx.roomSend(),convolvers:b.dfx.liveConvolvers()}:null;}
function markGraphFor(instrument,busId,options={}){const meta=sampleMeta(instrument.sample);if(!meta?.mark)return null;const b=busFor(busId),key=instrument.sample;if(b.mark&&b.markKey!==key){b.mark.dispose();b.mark=null;}if(!b.mark){const sample=getSample(key,meta.mark.irId,true);if(!sample){if(offline)throw Error('IR Violin Experiments non préparée');return null;}const ir=preparedMarkIR(ctx,sample.buf);if(!ir){if(offline)throw Error('Fréquence IR Violin Experiments non préparée');return null;}b.mark=createMarkGraph(ctx,b,meta.mark,ir,offline?options:trackExternal[busId]?.settings||options);b.markKey=key;}return b.mark;}
// Compatibility only: old saved colour values cannot reactivate the removed EQ.
export function setTrackColor(){}
export function trackColorInfo(){return {value:.5,nodes:0,lowDb:0,highDb:0,removed:true};}
function busFor(id) {
  if(buses[id])clearOrphanDeadline(buses[id]);
  if (!buses[id]) {
    const g = ctx.createGain();
    g.gain.value = gainOf(id)*groupGainForTrack(id);
    // automation : volume puis expression, en série après le fader
    const av = ctx.createGain();
    const ae = ctx.createGain();
    const ce=ctx.createGain(),me=ctx.createGain();ae.connect(ce);ce.connect(me);
    // g (fader) → [couleur] → pre → [effets d'insert] → av (automation volume) → ae (expression) → [modulation] → pan
    const pre = ctx.createGain();
    g.connect(pre); pre.connect(av); av.connect(ae);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = busParams[id] ? busParams[id].pan || 0 : 0; me.connect(pan); }
    // 3.19.0 : prise après le panoramique (et après les effets de l'ambiance, placés là en stéréo : à leur réglage
    // nul ils ne changent rien, ni le volume ni la loi du panoramique) ; la scène, le pupitre et les envois y puisent
    const tap = ctx.createGain();
    g.strip=ctx.createGain();(pan || me).connect(tap); tap.connect(g.strip);
    const out = tap;
    const meter = null; // créé à la demande, seulement quand la table de mixage l'affiche
    g.pan = pan; g.meter = meter; g.av = av; g.ae = ae;g.ce=ce;g.me=me; g.out = out; g.pre = pre; g.tap = tap;
    buses[id] = g;wireStrip(id);
    if(!offline){
      watch(ctx,id,'beforeInserts',pre);
      watch(ctx,id,'afterInserts',av);
      watch(ctx,id,'afterAmbiance',tap);
    }
    pre.connect(sidechainFeed(id));
    if (trackTone[id] || trackAmb[id]) wireTone(g, id);
    if (trackRack[id] && trackRack[id].length) wireRack(g, id);
    if (trackAmb[id] && trackAmb[id].fx && trackAmb[id].fx.length) wireAmbFx(g, id);
    if (busMod[id]) applyMod(g, id, ctx.currentTime, true);
    if(busParams[id]?.frozen)returnBus(g,id);
    if (busStage[id]) wireStage(g, id);
    if (busSection[id]) wireSection(g, id);
  }
  return buses[id];
}
// ---------- Scène orchestrale (3.16) ----------
// Dans une salle, les cordes sont devant, les bois au milieu, cuivres et percussions au fond : plus loin, un son
// arrive plus terne (l'air et la distance mangent les aigus) et plus noyé dans la salle. Chaque piste reçoit une
// profondeur selon sa famille : léger plateau aigu en moins et envoi vers la salle partagée. Une piste neutre ne
// coûte rien ; un filtre et un gain par piste sinon.
const busStage = {};
const explicitStage = new Set();
let stageOn = true;
// 3.29.25 : scène orchestrale « mesurée » (réglage par défaut) : premières réflexions et salle partagée tirées des réponses
// mesurées de St Paul's Hall (Huddersfield, bibliothèque MAIR, CC BY 4.0, voir tools/banques/mair-32925.py) au lieu des
// réflexions calculées. Choisie explicitement dans les réglages, elle reste active en écoute fidèle (comme une ambiance
// choisie) : chaque pupitre est placé dans une vraie salle, sans rien changer à ses échantillons. « calculée » : scène de la
// 3.18 (contournée en écoute fidèle) ; « off » : aucune scène.
let stageMode = 'measured';
export function stageDepthOf(instId) { return stageDepthFor(inst(instId)); }
export function setStage(on) { setStageMode(on === false ? 'off' : stageMode === 'off' ? 'measured' : stageMode); }
export function setStageMode(mode) {
  const m = ['measured', 'computed', 'off'].includes(mode) ? mode : 'measured';
  const rebuild = m !== stageMode && (m === 'measured' || stageMode === 'measured');
  stageMode = m; stageOn = m !== 'off';
  if (!ctx || offline) return;
  if (rebuild) resetStageZones();
  if (m === 'measured') prepareHall(ctx).then(H => { if (H && ctx && !offline && stageMode === 'measured') { resetStageZones(); loadSendIR(true); } });
  else loadSendIR(true);
  Object.entries(buses).forEach(([id, b]) => wireStage(b, id));
}
export const stageActive = () => stageOn;
export const stageModeOf = () => stageMode;
// Réponses de la salle mesurée, décodées à la fréquence de chaque contexte (écoute 48 kHz, export souvent 44,1 kHz)
const hallBytes = {}, hallSets = new Map();
let hallMeta = null;
function hallFetch(name) { return hallBytes[name] || (hallBytes[name] = fetch('halls/stpauls/' + name).then(r => { if (!r.ok) throw Error('Salle mesurée absente : ' + name); return r.arrayBuffer(); }).catch(e => { delete hallBytes[name]; throw e; })); }
export function prepareHall(c = ctx) {
  if (stageMode !== 'measured' || !c || c.state === 'closed') return Promise.resolve(null);
  const sr = c.sampleRate, have = hallSets.get(sr);
  if (have) return have instanceof Promise ? have : Promise.resolve(have);
  const p = (async () => {
    if (!hallMeta) hallMeta = await fetch('halls/stpauls/hall.json').then(r => { if (!r.ok) throw Error('Salle mesurée absente'); return r.json(); });
    const decodeWith = () => {
      if (c && c.state !== 'closed') return c;
      if (ctx && ctx.state !== 'closed') return ctx;
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      return OAC ? new OAC(2, 128, sr || 48000) : null;
    };
    const dec = b => {
      const target = decodeWith();
      if (!target) throw Error('Décodeur audio indisponible');
      return target.decodeAudioData(b.slice(0));
    };
    const zones = await Promise.all(hallMeta.zones.map(z => hallFetch(z.file).then(dec)));
    const room = await hallFetch(hallMeta.room.file).then(dec);
    const set = { zones, room, meta: hallMeta };
    hallSets.set(sr, set); stats.hallLoaded = (stats.hallLoaded || 0) + 1;
    return set;
  })().catch(e => { hallSets.delete(sr); stats.hallError = String(e && e.message || e); return null; });
  hallSets.set(sr, p);
  return p;
}
function hallReady(sr) { const h = hallSets.get(sr); return h && !(h instanceof Promise) ? h : null; }
export function hallInfo() { return { mode: stageMode, ready: !!(ctx && hallReady(ctx.sampleRate)), meta: hallMeta, error: stats.hallError || null }; }
// zones de scène recalculées (salle mesurée arrivée, ou changement de mode) : les pistes se rebranchent
function resetStageZones() {
  const set = ctx && stageZoneSets.get(ctx);
  if (set) { set.forEach(z => {z?.width?.stop();z?.nodes.forEach(n => { try { n.disconnect(); } catch (_) { /* déjà */ } });}); stageZoneSets.delete(ctx); }
  Object.entries(buses).forEach(([id, b]) => { if (b.stage) { const sendSrc = b.stage.distDelay || b.tap; Object.values(b.stage.sends).forEach(g => { try { sendSrc.disconnect(g); } catch (_) { /* rien */ } try { b.tap.disconnect(g); } catch (_) { /* rien */ } try { g.disconnect(); } catch (_) { /* rien */ } }); b.stage.sends = {}; b.stage.key = ''; } wireStage(b, id); });
}
// 3.17.8 : pupitres de cordes. Les échantillons de violons (Ensemble comme Chambre) sont des pupitres entiers,
// enregistrés en mono. Un vibrato commun ajouté à tout le son (3.17.7) les faisait sonner comme un seul violoniste
// géant, et le mono les ramenait à un point. Dans un vrai pupitre, chaque musicien vibre et respire à sa façon : on
// entend un léger miroitement et une largeur, pas une ondulation. Sur le bus d'une piste de cordes en pupitre (jeu
// expressif « Naturel ») : deux copies retardées de 19 et 27 ms (11 et 17 ms en 3.17.8), chacune avec ses propres petites fluctuations de
// hauteur (lente ±4 centièmes, rapide ±3, vitesses propres à la piste), placées un peu à gauche et un peu à droite.
// Un seul traitement par piste (pas par note) : coût fixe et faible.
const busSection = {};
export function setTrackSection(id, on) {
  on = !!on;
  if (!!busSection[id] === on) return;
  if (on) busSection[id] = true; else delete busSection[id];
  if (ctx && buses[id]) wireSection(buses[id], id);
}
function wireSection(b, id) {
  if (!b.pan || b.ret) return;
  // Le traitement de pupitre est conservé en lecture, même en mode économie.
  if (busSection[id] && !faithfulPlayback() && !b.section) {
    let hsh = 7; for (const c of String(id)) hsh = (Math.imul(hsh, 31) + c.charCodeAt(0)) | 0;
    const r = k => ((Math.imul(hsh ^ k * 2654435761, 2246822519) >>> 0) / 4294967296);
    // 3.18.0 : copies calculées en mono (moitié moins de calcul), un seul filtre passe-bande (≈ 230 Hz - 4 kHz)
    const nodes = [], oscs = [], mono = ctx.createGain();
    mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
    b.tap.connect(mono); nodes.push(mono);
    [[0.019, -0.45], [0.027, 0.45]].forEach(([d, p], i) => {
      const dl = ctx.createDelay(0.05); dl.delayTime.value = d;
      const f1 = 0.21 + 0.14 * r(i * 4 + 1), f2 = 4.8 + 0.8 * r(i * 4 + 2);
      // ampleur des variations de retard pour ±4 et ±3 centièmes : a = c·ln2/1200 / (2πf)
      const a1 = 4 * Math.LN2 / 1200 / (2 * Math.PI * f1), a2 = 3 * Math.LN2 / 1200 / (2 * Math.PI * f2);
      [[f1, a1], [f2, a2]].forEach(([f, a]) => { const o = ctx.createOscillator(); o.frequency.value = f; const g = ctx.createGain(); g.gain.value = a; o.connect(g); g.connect(dl.delayTime); o.start(ctx.currentTime + 0.01 + 0.3 * r(i * 4 + 3)); oscs.push(o); nodes.push(o, g); });
      // 3.17.9 : copies limitées à 160 Hz - 5 kHz et un peu plus discrètes (0,3) : moins d'effet de « chorus »
      // (peigne des retards courts, entendu comme un son nasal)
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 950; bp.Q.value = 0.25;
      const pn = ctx.createStereoPanner(); pn.pan.value = p;
      const gg = ctx.createGain(); gg.gain.value = 0.36;
      const secDest = b.stage ? (b.stage.distDelay || b.stage.shelf) : b.strip;
      mono.connect(dl); dl.connect(bp); bp.connect(pn); pn.connect(gg); gg.connect(secDest);
      nodes.push(dl, bp, pn, gg);
    });
    b.section = { nodes, oscs, outs: nodes.filter(n => n.gain?.value === 0.36) };
    stats.sections = (stats.sections || 0) + 1;
  } else if ((!busSection[id] || faithfulPlayback()) && b.section) {
    b.section.oscs.forEach(o => { try { o.stop(); } catch (_) { /* déjà arrêté */ } });
    b.section.nodes.forEach(n => { try { n.disconnect(); } catch (_) { /* rien */ } });
    try { b.tap.disconnect(b.section.nodes[0]); } catch (_) { /* rien */ }
    b.section = null;
  }
}
export function setTrackStage(id, instId, depth = null) {
  // 3.19.0 : une ambiance peut avancer ou reculer la piste (Intime tout devant, Lointain au fond) : depth
  const I = instId ? inst(instId) : null;
  const meta = I?.sample ? sampleMeta(I.sample) : null;
  const isImp = !!I?.pack;
  const authorRev = !!(meta && hasAuthorReverb(meta) && bankReverbMode(I.sample) === 'bank');
  const d = depth === null || depth === undefined ? stageDepthOf(instId) : Math.max(0, Math.min(1, depth));
  const explicit = depth !== null && depth !== undefined;
  const b = ctx && buses[id];
  const flagsChanged = b && (!!b.importedBank !== isImp || !!b.hasAuthorReverb !== authorRev);
  if (b) { b.importedBank = isImp; b.hasAuthorReverb = authorRev; }
  if (!flagsChanged && (busStage[id] || 0) === d && explicitStage.has(id) === explicit) return;
  if (explicit) explicitStage.add(id); else explicitStage.delete(id);
  if (d) busStage[id] = d; else { delete busStage[id]; delete busSection[id]; }
  if (ctx && buses[id]) wireStage(buses[id], id);
}
// 3.18.1 : premières réflexions de la salle selon la place de chaque pupitre. Calculées par sources images dans une
// salle de concert « boîte à chaussures » (24 × 38 × 15 m, conque de scène à ±8 m, couple de micros à 4 m devant la
// scène) pour trois zones de la scène : devant (cordes), milieu (bois), fond (cuivres, percussions). Plus un pupitre
// est loin, plus ses réflexions arrivent tôt après le son direct et fort (le mur du fond de scène, à 19 ms derrière
// les cuivres) : l'oreille le place au fond. Réflexion du sol écartée (3 ms : effet de filtre en peigne), réflexions
// voisines de moins de 2 ms fusionnées. Chaque zone : [retard après le son direct (s), gain, côté], filtre des murs,
// début de la queue de salle (plus tôt au fond). Partagées par toutes les pistes : coût fixe (3 zones).
const STAGE_ZONES = [
  { d: 0.1, s: 0.45, lp: 7500, pre: 0.024, taps: [[0.0318, 0.28, -0.85], [0.0331, 0.26, 0.85], [0.0548, 0.24, -0.97], [0.0556, 0.23, 0.97], [0.0579, 0.17, 0.1], [0.0603, 0.21, -0.05]] },
  { d: 0.45, s: 0.5, lp: 6500, pre: 0.016, taps: [[0.0262, 0.36, -0.8], [0.0277, 0.34, 0.8], [0.0395, 0.39, 0.05], [0.0477, 0.36, -0.93], [0.0486, 0.35, 0.93], [0.0504, 0.26, -0.1], [0.0692, 0.18, -0.72], [0.0701, 0.18, 0.72]] },
  { d: 0.85, s: 0.5, lp: 5500, pre: 0.009, taps: [[0.0195, 0.6, 0], [0.0221, 0.5, -0.75], [0.0234, 0.48, 0.75], [0.0418, 0.47, -0.88], [0.0427, 0.46, 0.88], [0.0435, 0.35, 0.1], [0.0521, 0.27, -0.78], [0.053, 0.26, 0.78], [0.062, 0.2, 0]] },
];
const stageZoneSets = new WeakMap();
let stageEr = true;
export function setStageReflections(on) { stageEr = on !== false; } // tests (comparaison avec / sans réflexions)
const STAGE_DIST_DELAY = [0, 0.005, 0.011];
function stageZone(i) {
  let set = stageZoneSets.get(ctx);
  if (!set) { set = []; stageZoneSets.set(ctx, set); }
  if (set[i]) return set[i];
  const Z = STAGE_ZONES[i], input = ctx.createGain(), nodes = [input];
  // Propagation delay is now applied on the direct path in wireStage() so ERs & Z.pre keep physical timing.
  const stageSrc = input;
  const H = stageMode === 'measured' && stageEr ? hallReady(ctx.sampleRate) : null;
  if (H) {
    // 3.29.25 : premières réflexions mesurées pour cette place sur la scène (2,5 à 120 ms après le son direct), au niveau
    // relevé dans la salle par rapport au son direct ; calcul en mono vers une réponse stéréo (couple ORTF). Gain 1 : la
    // somme mono d'un pupitre centré vaut son niveau par canal (loi du panoramique), référence du son direct mesuré.
    const mono = ctx.createGain(), conv = ctx.createConvolver(), er = ctx.createGain();
    mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
    conv.normalize = false; conv.buffer = H.zones[i]; er.gain.value = H.meta.zones[i].gain;
    stageSrc.connect(mono); mono.connect(conv); conv.connect(er); nodes.push(mono, conv, er);
    const width=i===2&&!faithfulPlayback()?createEffect(ctx,'imager',{width:1.13,mono:170},fxEnv):null;
    if(width){er.connect(width.input);width.output.connect(dryBus);}
    else er.connect(dryBus);
    const pre = ctx.createDelay(0.05), tail = ctx.createGain(); pre.delayTime.value = Z.pre; tail.gain.value = 0.26 * Z.d;
    stageSrc.connect(pre); pre.connect(tail); tail.connect(sendRev); nodes.push(pre, tail);
    loadSendIR();
    set[i] = { input, nodes, width, measured: true };
    stats.stageZones = (stats.stageZones || 0) + 1; stats.measuredZones = (stats.measuredZones || 0) + 1;
    return set[i];
  }
  // une sortie par côté (gauche, centre, droite) : trois panoramiques par zone au lieu d'un par réflexion ; mode
  // économie (téléphone lent) : pas de réflexions pendant la lecture, l'export les garde. Réflexions calculées en
  // mono (moitié moins de calcul) : leur direction vient des murs (côté de chaque réflexion), pas du pupitre.
  const taps = stageEr ? Z.taps : [], sides = new Map();
  let lp = null;
  if (taps.length) {
    const mono = ctx.createGain(), hp = ctx.createBiquadFilter(); lp = ctx.createBiquadFilter();
    mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers'; mono.gain.value = Math.SQRT2; // même énergie qu'en stéréo
    hp.type = 'highpass'; hp.frequency.value = 140; hp.Q.value = BUTTERWORTH_LP_Q_DB; lp.type = 'lowpass'; lp.frequency.value = Z.lp; lp.Q.value = BUTTERWORTH_LP_Q_DB;
    stageSrc.connect(mono); mono.connect(hp); hp.connect(lp); nodes.push(mono, hp, lp);
  }
  taps.forEach(([dt, g, p]) => {
    const side = p < -0.3 ? -1 : p > 0.3 ? 1 : 0;
    if (!sides.has(side)) { const sum = ctx.createGain(), pn = ctx.createStereoPanner(); sides.set(side, { sum, pn, ps: [] }); sum.connect(pn); pn.connect(dryBus); nodes.push(sum, pn); }
    const S = sides.get(side), dl = ctx.createDelay(0.1), gg = ctx.createGain();
    dl.delayTime.value = dt; gg.gain.value = g * Z.s; lp.connect(dl); dl.connect(gg); gg.connect(S.sum); S.ps.push(i===2&&!faithfulPlayback()?Math.max(-1,Math.min(1,p*1.13)):p); nodes.push(dl, gg);
  });
  sides.forEach(S => { S.pn.pan.value = S.ps.reduce((a, b) => a + b, 0) / S.ps.length; });
  // queue de salle : la salle partagée, avec son départ propre à la zone
  const pre = ctx.createDelay(0.05), tail = ctx.createGain(); pre.delayTime.value = Z.pre; tail.gain.value = 0.26 * Z.d;
  stageSrc.connect(pre); pre.connect(tail); tail.connect(sendRev); nodes.push(pre, tail);
  loadSendIR();
  set[i] = { input, nodes };
  stats.stageZones = (stats.stageZones || 0) + 1;
  return set[i];
}
// part de chaque zone pour une profondeur (entre deux zones voisines)
const stageWeights = stageZoneWeights;
export const stageWeightsOf = stageWeights; // tests
function stageAirHz(depth, scale, id) {
  const maxHz = Math.min(20000, ctx.sampleRate * 0.46);
  if (depth <= 0.15 || (faithfulPlayback() && !explicitStage.has(id))) return maxHz;
  const t = Math.min(1, (depth - 0.15) / 0.85) * scale;
  return Math.min(maxHz, 20000 * Math.pow(7500 / 20000, t));
}
function stageDirectGain(depth, scale, id) {
  if (faithfulPlayback() && !explicitStage.has(id)) return 1;
  return Math.pow(10, (-2.5 * depth * scale) / 20);
}
function wireStage(b, id) {
  if (!b.pan || b.ret) return;
  const bypassFaithfulImport = faithfulPlayback() && (b.hasAuthorReverb || (b.importedBank && !explicitStage.has(id)));
  const d = stageOn && !bypassFaithfulImport && (stageMode === 'measured' || !faithfulPlayback() || explicitStage.has(id)) ? busStage[id] || 0 : 0;
  if (d > 0.02) {
    if (!b.stage) {
      const distDelay = ctx.createDelay(0.03);
      distDelay.delayTime.value = Math.min(0.014, d * 0.012);
      const shelf = ctx.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 5000; shelf.gain.value = -3 * d;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = BUTTERWORTH_LP_Q_DB; lp.frequency.value = stageAirHz(d, 1, id);
      const distGain = ctx.createGain(); distGain.gain.value = stageDirectGain(d, 1, id);
      try { b.tap.disconnect(b.strip); } catch (_) { /* déjà débranché */ }
      b.tap.connect(distDelay); distDelay.connect(shelf); shelf.connect(lp); lp.connect(distGain); distGain.connect(b.strip);
      b.stage = { distDelay, shelf, lp, distGain, sends: {}, key: '' };
      if (b.section?.outs) b.section.outs.forEach(o => { try { o.disconnect(); o.connect(distDelay); } catch (_) {} });
    }
    // zones de la scène reliées : celles de la profondeur actuelle et celles des autres sections du morceau (3.19.0)
    const zones = new Set(stageWeights(d).map(([z]) => z));
    ((trackAmb[id] && trackAmb[id].shape.zones) || []).forEach(z => zones.add(z));
    const key = [...zones].sort().join(',');
    if (b.stage.key !== key) {
      const sendSrc = b.stage.distDelay || b.tap;
      Object.values(b.stage.sends).forEach(g => { try { sendSrc.disconnect(g); } catch (_) { /* rien */ } try { b.tap.disconnect(g); } catch (_) { /* rien */ } try { g.disconnect(); } catch (_) { /* rien */ } });
      b.stage.sends = {};
      [...zones].forEach(z => { const g = ctx.createGain(); g.gain.value = 0; sendSrc.connect(g); g.connect(stageZone(z).input); b.stage.sends[z] = g; });
      b.stage.key = key;
      stageParams(b, id, d, 0, null, true);
    } else stageParams(b, id, d, ctx.currentTime, null);
  } else if (b.stage) {
    const sendSrc = b.stage.distDelay || b.tap;
    try { b.tap.disconnect(b.stage.distDelay || b.stage.shelf); } catch (_) { /* rien */ }
    Object.values(b.stage.sends).forEach(g => { try { sendSrc.disconnect(g); } catch (_) { /* rien */ } try { b.tap.disconnect(g); } catch (_) { /* rien */ } try { g.disconnect(); } catch (_) { /* rien */ } });
    [b.stage.distDelay, b.stage.shelf, b.stage.lp, b.stage.distGain].forEach(n => { try { n?.disconnect(); } catch (_) { /* rien */ } });
    b.stage = null;
    b.tap.connect(b.strip);
    if (b.section?.outs) b.section.outs.forEach(o => { try { o.disconnect(); o.connect(b.strip); } catch (_) {} });
  }
}
// Parts de chaque zone, plateau d'aigus, absorption de l'air et atténuation directe pour une profondeur
function stageParams(b, id, d, at, touched, immediate = false) {
  if (!b.stage) return;
  const depth = d === null || d === undefined ? busStage[id] || 0 : d;
  const roomScale = (b.recordedSpace || b.hasAuthorReverb) && !faithfulPlayback() && !explicitStage.has(id) ? 0.25 : 1;
  // Subtle azimuth-aware ER weighting when a track is panned off-center.
  const panBias = Math.abs(busParams[id]?.pan || 0) * 0.12;
  const erBoost = 1 + 0.15 * depth + panBias;
  const W = new Map(stageWeights(depth));
  Object.entries(b.stage.sends).forEach(([z, g]) => { const v = Math.min(1, (W.get(+z) || 0) * roomScale * erBoost); if (immediate) g.gain.value = v; else setParam(g.gain, v, at, touched); });
  const sh = -3 * depth * roomScale, air = stageAirHz(depth, roomScale, id), dg = stageDirectGain(depth, roomScale, id);
  const dt = Math.min(0.014, Math.max(0, depth) * 0.012 * roomScale);
  if (immediate) {
    if (b.stage.distDelay) b.stage.distDelay.delayTime.value = dt;
    b.stage.shelf.gain.value = sh;
    if (b.stage.lp) b.stage.lp.frequency.value = air;
    if (b.stage.distGain) b.stage.distGain.gain.value = dg;
  } else {
    if (b.stage.distDelay) setParam(b.stage.distDelay.delayTime, dt, at, touched);
    setParam(b.stage.shelf.gain, sh, at, touched);
    if (b.stage.lp) setParam(b.stage.lp.frequency, air, at, touched);
    if (b.stage.distGain) setParam(b.stage.distGain.gain, dg, at, touched);
  }
}
function returnBus(b,id){
 if(b.ret)return b.ret;
 const nodes=Array.from({length:5},()=>ctx.createGain()),pan=ctx.createStereoPanner();
 nodes[0].gain.value=gainOf(id);pan.pan.value=busParams[id]?.pan||0;
 for(let i=1;i<nodes.length;i++)nodes[i-1].connect(nodes[i]);nodes[4].connect(pan);pan.connect(sendMixBus || master);
 b.ret={input:nodes[0],av:nodes[1],ae:nodes[2],ce:nodes[3],me:nodes[4],pan,nodes:[...nodes,pan]};return b.ret;
}
// 3.30.0 : Bus de groupes (Sous-mixages / VCA) de console studio (Cordes, Cuivres, Bois, Percu, Claviers, Voix)
export const SUBGROUPS = [
  { id: 'cordes', label: 'Cordes', color: '#e3b25e' },
  { id: 'cuivres', label: 'Cuivres', color: '#e07a5f' },
  { id: 'bois', label: 'Bois', color: '#81b29a' },
  { id: 'percu', label: 'Percu', color: '#f28482' },
  { id: 'claviers', label: 'Claviers', color: '#7ea8e8' },
  { id: 'voix', label: 'Voix', color: '#c084fc' },
];
const trackGroup = {};
const groupParams = {};
const stripSettings=new Map();
const emotions=new Map();
export function setEmotionTrack(t,live=false,globalAmount=0){
 const id=t.id,instObj=inst(t.inst),meta=instObj?.sample?sampleMeta(instObj.sample):null;
 const hasBankReverb=!!(meta?.dfx?.chain?.some(e=>e.type==='reverb'||e.type==='conv')&&dfxMode(instObj.sample)==='bank');
 const hasAuthorVibrato=!!(meta?.regions?.some(r=>r.vibrato&&((r.vibrato.depthCents||0)>2||(r.vibrato.amount||0)>.05)));
 const cfg=emotionConfig(t,instObj?.fam,{hasBankReverb,hasAuthorVibrato,globalAmount}),before=emotions.get(id);
 if(!cfg&&!before)return;
 if(cfg)emotions.set(id,cfg);else emotions.delete(id);
 if(!ctx||offline||!buses[id])return;
 const b=buses[id];
 if(!!before!==!!cfg)wireStrip(id);
 else if(cfg&&b.cinema&&(live||before.scene!==cfg.scene||before.amount!==cfg.amount||before.frisson!==cfg.frisson||before.lane!==cfg.lane||before.family!==cfg.family||before.inst!==cfg.inst||before.name!==cfg.name||before.hasRoom!==cfg.hasRoom||before.hasAuthorVibrato!==cfg.hasAuthorVibrato))
  b.cinema.configure(cfg,'live');
}

export function setStrip(id,values){stripSettings.set(id,values||{});if(ctx&&!offline&&buses[id])wireStrip(id);}
function wireStrip(id){
 const b=buses[id],gid=isolated?null:trackGroup[id];if(!b?.strip)return;
 const cfg=emotions.get(id);
 if(cfg&&!b.cinema)b.cinema=makeEmotionBus(ctx,id,cfg,lightActive(),dryBus);
 if(!cfg&&b.cinema){b.cinema.stop();b.cinema=null;}
 routeStrip(ctx,b,dryBus,gid,getGroupParams(gid),isolated?{}:(stripSettings.get(id)||{}),stageZone,sidechainFeed);
}
export function getTrackGroup(id) { return trackGroup[id] || ''; }
export function getGroupParams(gid) { return groupParams[gid] || { gain: 1, mute: false, glue: false }; }
export function groupGainForTrack(id) {
  if(isolated)return 1;
  const gid = trackGroup[id];
  if (!gid) return 1;
  const gp = groupParams[gid];
  if (!gp) return 1;
  return gp.mute ? 0 : (Number.isFinite(gp.gain) ? gp.gain : 1);
}
export function setTrackGroup(id, groupId) {
  const next = groupId || '';
  if ((trackGroup[id] || '') === next) return;
  if (next) trackGroup[id] = next; else delete trackGroup[id];
  if (busParams[id]) setBusParams(id, busParams[id]);
}
export function setGroupParams(gid, { gain = 1, mute = false, glue,...params } = {}) {
  if (!gid) return;
  const prev = groupParams[gid] || { gain: 1, mute: false, glue: false };
  const nextGlue = glue !== undefined ? !!glue : !!prev.glue;
  groupParams[gid] = { ...prev,...params,gain: Math.max(0, Math.min(1.5, Number.isFinite(gain) ? gain : 1)), mute: !!mute, glue: nextGlue };
  if (!ctx || offline) return;
  for (const [tid, g] of Object.entries(trackGroup)) {
    if (g === gid && busParams[tid]) setBusParams(tid, busParams[tid]);
  }
}
// 3.31.0 : Sidechain / Ducking ultra-léger entre pistes et Auto-Ducking sur la réverbération partagée
const trackDucking = {}; // targetId -> { sourceId, depthDb, release }
let reverbDuckDb = 0,reverbKeys=null;
export function setTrackDucking(targetId, cfg) {
  if (!targetId) return;
  if (!cfg || !cfg.sourceId || cfg.sourceId === targetId || !(Number(cfg.depthDb) > 0)) {
    delete trackDucking[targetId];
    return;
  }
  trackDucking[targetId] = {
    automatic:!!cfg.automatic,sourceId: String(cfg.sourceId),
    depthDb: Math.max(0, Math.min(18, Number(cfg.depthDb) || 4)),
    release: Math.max(0.05, Math.min(1.5, Number(cfg.release) || 0.25)),
  };
}
export function getTrackDucking(targetId) { return trackDucking[targetId] || null; }
export function setReverbDucking(depthDb = 0,keys=null) { reverbKeys=keys?.length?new Set(keys):null; reverbDuckDb = Math.max(0, Math.min(12, Number(depthDb) || 0)); }
export function getReverbDucking() { return reverbDuckDb; }
function triggerDucking(sourceBusId, at, vel = 0.7) {
  if (isolated || !ctx || !sourceBusId) return;
  if(!gainOf(sourceBusId)||!groupGainForTrack(sourceBusId))return;
  const vScale = 1;
  const t = Math.max(ctx.currentTime, at || ctx.currentTime);
  for (const [targetId, cfg] of Object.entries(trackDucking)) {
    if (cfg.sourceId !== sourceBusId) continue;
    if(cfg.automatic&&ctx.supports?.('studio45')&&stripSettings.get(targetId)?.dynamicKey)continue;
    const tb = buses[targetId]||busFor(targetId);
    if (!tb || !tb.gain) continue;
    const baseGain = (busParams[targetId]?.gain ?? 1) * groupGainForTrack(targetId);
    if (baseGain <= 1e-4) continue;
    const dip = baseGain * Math.pow(10, -(cfg.depthDb * vScale) / 20);
    try {
      tb.gain.setTargetAtTime(dip, t, 0.014);
      tb.gain.setTargetAtTime(baseGain, t + 0.045, cfg.release * 0.4);
    } catch (_) { /* contexte fermé */ }
  }
  if (reverbDuckDb > 0 && sendRev?.gain&&(!reverbKeys||reverbKeys.has(sourceBusId))) {
    const dipRev = Math.pow(10, -(reverbDuckDb * vScale) / 20);
    try {
      sendRev.gain.setTargetAtTime(dipRev, t, 0.016);
      sendRev.gain.setTargetAtTime(1, t + 0.05, 0.06);
    } catch (_) { /* contexte fermé */ }
  }
}
// 3.31.0 : Auto-Clarity — démasquage fréquentiel doux (320 Hz, −2.2 dB) sur les pistes d'accompagnement quand ≥ 3 pistes jouent
let autoClarityOn = false;
export function setAutoClarity(on) {
  autoClarityOn=!!on;
  if(ctx)updateAutoClarity(ctx.currentTime,true);
}
export function autoClarityActive() { return autoClarityOn; }
function updateAutoClarity(at,reset=false) {
  if(!ctx||(!reset&&!autoClarityOn))return;
  const targets=autoClarityOn&&!faithfulPlayback()?clarityTargets(active,at):new Map();
  for(const [id,b] of Object.entries(buses)){
    const target=targets.get(id)||0;
    if(target&&!b.clarityEq&&b.ce&&b.me){
      const f=ctx.createBiquadFilter();
      f.type='peaking';f.frequency.value=320;f.Q.value=1.1;f.gain.value=0;
      // ce -> me is independent of the expression and mixing automation chains.
      b.ce.disconnect(b.me);b.ce.connect(f);f.connect(b.me);b.clarityEq=f;
    }
    if(!b.clarityEq)continue;
    const gain=b.clarityEq.gain;
    if(reset)gain.cancelScheduledValues(ctx.currentTime);
    if(reset||b.clarityDb!==target){
      gain.setTargetAtTime(target,Math.max(ctx.currentTime,at),target ? .085 : .16);
      b.clarityDb=target;
    }
  }
}
export function setBusParams(id, { gain = 1, pan = 0,frozen=false } = {}) {
  const previous = busParams[id];
  busParams[id] = { gain, pan,frozen };
  if (!ctx || offline) return;
  const effGain = gain * groupGainForTrack(id);
  wireStrip(id);
  const b = buses[id];
  if (b) {
    b.gain.setTargetAtTime(effGain, ctx.currentTime, 0.02);
    if(frozen){const r=returnBus(b,id);r.input.gain.setTargetAtTime(effGain,ctx.currentTime,.02);r.pan.pan.setTargetAtTime(pan,ctx.currentTime,.02);}
    if (b.pan && (!previous || previous.pan !== pan)) b.pan.pan.setTargetAtTime(pan, ctx.currentTime, 0.02);
  }
}
// Éliminer les bus des pistes supprimées ou des écoutes temporaires abandonnées.
let retainedBusIds=null;
function clearOrphanDeadline(bus){if(!bus)return;clearTimeout(bus.orphanTimer);bus.orphanTimer=null;bus.orphanUntil=null;}
function retirePreview(v){if(v.context===ctx&&retainedBusIds&&!retainedBusIds.has(v.busId)&&!busParams[v.busId])retainTrackBuses([...retainedBusIds]);}
function waitForOrphanTail(id,bus){const A=trackAmb[id],tail=Math.max(bus.mark?.tailSeconds||0,bus.dfx?.tailSeconds||0,effectTailSeconds(trackRack[id],currentBpm)+effectTailSeconds((A?.shape.fx||[]).map((type,i)=>({type,params:A.fx[i]||{}})),currentBpm));if(!tail)return false;if(bus.orphanUntil==null)bus.orphanUntil=ctx.currentTime+tail+.1;if(ctx.currentTime>=bus.orphanUntil)return false;if(!bus.orphanTimer){const c=ctx;bus.orphanTimer=setTimeout(()=>{bus.orphanTimer=null;if(ctx===c&&buses[id]===bus&&retainedBusIds)retainTrackBuses([...retainedBusIds]);},Math.min(1000,Math.max(20,(bus.orphanUntil-ctx.currentTime)*1000)));}return true;}
export function retainTrackBuses(ids) {
  if (offline) return;
  const keep = new Set(ids);retainedBusIds=keep;
  new Set([...Object.keys(busParams),...Object.keys(buses)]).forEach(id=>{
    const bus=buses[id];if(keep.has(id)){clearOrphanDeadline(bus);return;}
    if(!busParams[id]){if([...active,...auxActive].some(v=>v.busId===id)){clearOrphanDeadline(bus);return;}if(bus&&waitForOrphanTail(id,bus))return;}clearOrphanDeadline(bus);
    if (bus) {
      if(bus?.bend){bus.bend.stop();bus.bend.disconnect();}
      unwatch(ctx,id);unlinkStrip(bus);bus.cinema?.stop();emotions.delete(id);stripSettings.delete(id);delete trackGroup[id];delete trackDucking[id];
      (bus.ambRack || []).forEach(fx => fx.stop());
      [bus,bus.guard,bus.peakGuard,bus.av,bus.ae,bus.xg,bus.xb,bus.mx,bus.mixCut,bus.clarityEq,bus.ce,bus.me,bus.pan,bus.tap,bus.meter,bus.pre,...(bus.ins?bus.ins.nodes:[]),...(bus.symp?bus.symp.nodes:[]),...(bus.sends||[]),...(bus.ret?.nodes||[]),...(bus.presenceEq?.nodes||[]),...(bus.boost?[bus.boost.input,bus.boost.comp,bus.boost.lim,bus.boost.pre,bus.boost.clip]:[])].forEach(node => { try { node?.disconnect(); } catch (_) { /* déjà libéré */ } });
      (bus.rack || []).forEach(fx => fx.stop());
      if (bus.section) { bus.section.oscs.forEach(o => { try { o.stop(); } catch (_) { /* rien */ } }); bus.section.nodes.forEach(n => { try { n.disconnect(); } catch (_) { /* rien */ } }); }
      if (bus.mod) bus.mod.stop();
      bus.mark?.dispose();bus.dfx?.dispose();bus.dfx=null;bus.dfxAlt?.forEach(g=>{try{g.dispose();}catch(_){}});bus.dfxAlt=null;
    }
    if (bus && bus.stage) [bus.stage.distDelay, bus.stage.shelf, bus.stage.lp, bus.stage.distGain, ...Object.values(bus.stage.sends)].forEach(n => { try { n?.disconnect(); } catch (_) { /* déjà */ } });
    if (bus) [bus.xr, ...Object.values(bus.spaceSends || {}), bus.resoSend].forEach(n => { try { n?.disconnect(); } catch (_) { /* déjà */ } });
    delete busStage[id];delete busSection[id];
    delete trackExternal[id];delete buses[id]; delete busParams[id]; delete trackTone[id]; delete toneSig[id]; delete trackRack[id]; delete rackSig[id]; delete busMod[id]; delete trackAmb[id]; delete ambSig[id];
  });
  pruneSpaces();
  pruneSidechainFeeds();
}
// 3.30.1 : pré-création des bus de pistes avant le premier tick de lecture
export function warmTrackBuses(ids) {
  if (!ctx || offline || !Array.isArray(ids)) return;
  for (const id of ids) {
    if (id != null && !buses[id]) busFor(id);
  }
}
export function resetTrackBus(id){retainTrackBuses(Object.keys(busParams).filter(x=>x!==id));}
// ---------- Couleur de piste (presets d'ambiance) ----------
// tone = { low, mid, high (dB), cut (0..1), drive (0..1), rev, dly (envois 0..1), att, rel, bright (-1..1), gain (dB) }
// Les inserts ne sont créés que si la piste en a besoin : une piste neutre ne coûte aucun nœud de plus.
const trackTone = {};
const toneSig = {};
let sendRev = null, sendDly = null, dlyNode = null;
const TONE_DEF = { low: 0, mid: 0, high: 0, cut: 1, drive: 0, rev: 0, dly: 0, att: 0, rel: 0, bright: 0, gain: 0 };
const needsInserts = T => T && (Math.abs(T.low) > 0.01 || Math.abs(T.mid) > 0.01 || Math.abs(T.high) > 0.01 || T.cut < 0.999 || T.drive > 0.005);
const cutHz = c => Math.min(20000, 260 * Math.pow(2, c * 6.3));
// 3.18.1 : la courbe de saturation amplifie les sons faibles de k / tanh(k) (+4 dB à 0,05) : le volume montait au lieu
// de seulement colorer ; compensé exactement (même volume pour un son faible, seules les crêtes sont arrondies)
// 3.19.0 : une seule courbe (k = 13) et deux gains : le signal entre réduit de a = k/13 et ressort multiplié par
// tanh(13)/k. Même son qu'avant (tanh(k·x)/k), mais la saturation peut maintenant glisser d'une valeur à l'autre
// (changement d'ambiance entre deux sections) sans recalculer de courbe. Saturation nulle : k = 0,25, transparent.
const DRIVE_K = 13;
const driveK = amount => amount > 0.005 ? 1 + amount * 12 : 0.25;
let driveCurveBuf = null;
function driveCurve() {
  if (driveCurveBuf) return driveCurveBuf;
  const n = 4096, c = new Float32Array(n), norm = Math.tanh(DRIVE_K);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(DRIVE_K * x) / norm; }
  return (driveCurveBuf = c);
}
export function setTrackTone(id, tone) {
  const T = tone ? { ...TONE_DEF, ...tone } : null;
  const neutral = !T || Object.keys(TONE_DEF).every(k => Math.abs(T[k] - TONE_DEF[k]) < 1e-6);
  const sig = neutral ? '' : JSON.stringify(T);
  if (toneSig[id] === sig) return;
  toneSig[id] = sig;
  if (neutral) delete trackTone[id]; else trackTone[id] = T;
  if (ctx && buses[id]) wireTone(buses[id], id);
}
// Réglage d'un paramètre : en direct (rampe courte) ou programmé à l'instant « at » (changement de section : glisse
// avec une constante de 0,15 s puis se fige ; paramètre noté pour l'annulation à l'arrêt)
function setParam(param, v, at, touched, tc = 0.03) {
  if (!Number.isFinite(v)) return;
  try {
    if (touched) { param.setTargetAtTime(v, at, 0.15); param.setValueAtTime(v, at + 1.05); touched.add(param); }
    else param.setTargetAtTime(v, at, tc);
  } catch (_) { /* hors limites */ }
}
function toneParams(n, T, at, touched) {
  setParam(n.low.gain, T.low, at, touched); setParam(n.mid.gain, T.mid, at, touched); setParam(n.high.gain, T.high, at, touched);
  setParam(n.lp.frequency, cutHz(T.cut), at, touched);
  if (n.sh) { const k = driveK(T.drive); setParam(n.pre.gain, k / DRIVE_K, at, touched); setParam(n.post.gain, Math.tanh(DRIVE_K) / k, at, touched); }
}
function wireTone(b, id) {
  const T = trackTone[id], A = trackAmb[id], S = A ? A.shape : null;
  const now = ctx.currentTime;
  const wantIns = needsInserts(T) || !!(S && S.ins);
  const driveOn = (T && T.drive > 0.005) || !!(S && S.drive);
  // mise à jour douce si la structure ne change pas (réglage en direct d'un curseur)
  if (b.ins && wantIns && b.ins.drive === driveOn) toneParams(b.ins, T || TONE_DEF, now, null);
  else {
    try { b.disconnect(); } catch (_) { /* rien */ }
    if (b.ins) b.ins.nodes.forEach(x => { try { x.disconnect(); } catch (_) { /* rien */ } });
    b.ins = null;
    b.rewired = (b.rewired || 0) + 1;
    if (wantIns) {
      const V = T || TONE_DEF;
      const low = ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 220; low.gain.value = V.low;
      const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1300; mid.Q.value = 0.8; mid.gain.value = V.mid;
      const high = ctx.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 5200; high.gain.value = V.high;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutHz(V.cut); lp.Q.value = 0.6;
      const nodes = [low, mid, high, lp];
      b.connect(low); low.connect(mid); mid.connect(high); high.connect(lp);
      let last = lp, sh = null, pre = null, post = null;
      if (driveOn) {
        const k = driveK(V.drive);
        pre = ctx.createGain(); pre.gain.value = k / DRIVE_K;
        sh = ctx.createWaveShaper(); sh.curve = driveCurve(); sh.oversample = '2x';
        post = ctx.createGain(); post.gain.value = Math.tanh(DRIVE_K) / k;
        lp.connect(pre); pre.connect(sh); sh.connect(post); last = post; nodes.push(pre, sh, post);
      }
      last.connect(b.pre);
      b.ins = { nodes, low, mid, high, lp, sh, pre, post, drive: driveOn };
    } else b.connect(b.pre);
  }
  wireSends(b, id);
  sendParams(b, T || TONE_DEF, A ? A.x : null, now, null);
}
// ---------- 3.19.0 : salles des ambiances, résonance accordée, fins de phrase ----------
// Chaque ambiance envoie la piste dans sa propre salle (spaces.js) ; une salle est partagée par toutes les pistes
// qui l'utilisent et n'est créée qu'au premier envoi. trackAmb[id] = { x (réglages en cours), shape (structure :
// toutes les salles, effets et zones de scène qu'utilisent les sections du morceau), touched (paramètres programmés) }.
const trackAmb = {};
const ambSig = {};
const spaceSets = new WeakMap();
const resoSets = new WeakMap();
let resoFreqs = [];
const RESO_SEND = 0.9, RESO_RET = 0.8;
function spaceIn(id) {
  const S = SPACES[id];
  if (!S || S.kind === 'commune') { loadSendIR(); return sendRev; }
  let m = spaceSets.get(ctx);
  if (!m) { m = new Map(); spaceSets.set(ctx, m); }
  if (m.has(id)) return m.get(id).input;
  // Même plafond de salles en lecture et à l’export ; pas de substitution liée au mode économie.
  if (m.size >= MAX_SPACES) { loadSendIR(); stats.spaceFallback = (stats.spaceFallback || 0) + 1; return sendRev; }
  const input = ctx.createGain(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), pre = ctx.createDelay(0.25), out = ctx.createGain();
  // 3.30.3 : Abbey Road Reverb Trick (passe-haut 160 Hz + passe-bas doux 7,2 kHz) pour éliminer boue et souffle métallique
  hp.type = 'highpass'; hp.frequency.value = 160; hp.Q.value = BUTTERWORTH_LP_Q_DB;
  lp.type = 'lowpass'; lp.frequency.value = (S.tone ?? 0.5) > 0.88 ? 11000 : 7200; lp.Q.value = BUTTERWORTH_LP_Q_DB;
  pre.delayTime.value = (S.pre || 0) / 1000;
  input.connect(hp); hp.connect(lp); lp.connect(pre);
  let fx = null, conv = null;
  if (S.kind === 'shimmer') {
    fx = createEffect(ctx, 'shimmer', { size: S.rt, shimmer: S.shimmer || 0.5, interval: 'octave', tone: 6500, pre: 0, mix: 1 }, fxEnv);
    pre.connect(fx.input); fx.output.connect(out);
    out.gain.value = (S.level || 1) * 0.62;
  } else {
    conv = ctx.createConvolver(); conv.buffer = makeSpaceIR(ctx, id, S);
    pre.connect(conv); conv.connect(out);
    // le convolueur normalise la puissance moyenne : l'énergie de la salle suit sa longueur, ramenée ici à celle de
    // la salle commune (même dosage, même volume de réverbération)
    out.gain.value = Math.sqrt(irSeconds(3.2) / irSeconds(S.rt)) * (S.level || 1);
  }
  out.connect(sendMixBus || master);
  m.set(id, { input, out, fx, nodes: [input, hp, lp, pre, out, ...(conv ? [conv] : [])] });
  stats.spaces = (stats.spaces || 0) + 1;
  return input;
}
// Salle qu'aucune piste n'utilise plus : libérée en lecture (fondu court, puis les nœuds sont débranchés)
function pruneSpaces() {
  const m = ctx && spaceSets.get(ctx);
  if (!m || offline || !m.size) return;
  const wanted = new Set();
  Object.values(trackAmb).forEach(A => ((A.shape && A.shape.spaces) || []).forEach(s => wanted.add(s)));
  [...m.keys()].filter(sid => !wanted.has(sid)).forEach(sid => {
    const R = m.get(sid); m.delete(sid);
    Object.values(buses).forEach(b => { const g = b.spaceSends && b.spaceSends[sid]; if (g) { try { g.disconnect(); } catch (_) { /* déjà */ } delete b.spaceSends[sid]; } });
    try { R.out.gain.setTargetAtTime(0, ctx.currentTime, 0.12); } catch (_) { /* contexte fermé */ }
    setTimeout(() => { R.nodes.forEach(n => { try { n.disconnect(); } catch (_) { /* déjà */ } }); if (R.fx) { try { R.fx.stop(); } catch (_) { /* déjà */ } } }, 1500);
    stats.spacesFreed = (stats.spacesFreed || 0) + 1;
  });
}
export function spacesLive() { const m = ctx && spaceSets.get(ctx); return m ? [...m.keys()] : []; } // tests
// Structure du bus d'une piste (tests : la comparaison A/B ne doit rien reconstruire)
export function busInfo(id) {
  const b = buses[id];
  if (!b) return null;
  return { rewired: b.rewired || 0, ins: !!b.ins, drive: !!(b.ins && b.ins.drive), spaces: Object.keys(b.spaceSends || {}), reso: !!b.resoSend, rack: (b.rack || []).length, ambFx: (b.ambRack || []).length, zones: b.stage ? Object.keys(b.stage.sends).map(Number) : [], xr: !!b.xr };
}
// Résonance accordée : un résonateur (AudioWorklet) partagé, accordé sur la gamme du morceau (setScalePcs)
function resoIn() {
  let R = resoSets.get(ctx);
  if (R) return R.input;
  if (!ctx.__dspReady || typeof AudioWorkletNode === 'undefined') return null;
  const input = ctx.createGain(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), out = ctx.createGain();
  hp.type = 'highpass'; hp.frequency.value = 160; lp.type = 'lowpass'; lp.frequency.value = 7000;
  const node = new AudioWorkletNode(ctx, 'pupitre-resonator', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { freqs: resoFreqs } });
  input.connect(hp); hp.connect(node); node.connect(lp); lp.connect(out); out.gain.value = RESO_RET; out.connect(sendMixBus || master);
  R = { input, node, nodes: [input, hp, node, lp, out] };
  resoSets.set(ctx, R);
  stats.resonance = (stats.resonance || 0) + 1;
  return input;
}
function tuneResonance(pcs) {
  const f = [];
  for (let m = 48; m <= 84; m++) if (pcs.includes(((m % 12) + 12) % 12)) f.push(mtof(m));
  if (f.join() === resoFreqs.join()) return;
  resoFreqs = f;
  const R = ctx && resoSets.get(ctx);
  if (R) R.node.port.postMessage({ freqs: f });
}
// Envois après le fader : b.out → xr (fins de phrase) → salle commune, écho, salles des ambiances, résonance
function wireSends(b, id) {
  const T = trackTone[id], A = trackAmb[id], S = A ? A.shape : null;
  const want = (T && (T.rev > 0.001 || T.dly > 0.001)) || !!(S && (S.spaces.length || S.reso || S.swell));
  if (!want || b.ret) return;
  if (!b.sends) {
    const xr = ctx.createGain(), r = ctx.createGain(), d = ctx.createGain();
    r.gain.value = 0; d.gain.value = 0;
    b.out.connect(xr); xr.connect(r); xr.connect(d);
    const revPre = ctx.createDelay ? ctx.createDelay(0.05) : null;
    if (revPre) {
      const sec = b.section || '';
      revPre.delayTime.value = ['solo', 'lead', 'voice', 'piano', 'claviers'].includes(sec) ? 0.024 : 0.012;
      r.connect(revPre); revPre.connect(sendRev); b.sendRevPre = revPre;
    } else {
      r.connect(sendRev);
    }
    d.connect(sendDly);
    b.sends = [r, d]; b.xr = xr; b.spaceSends = {}; b.resoSend = null;
  }
  (S ? S.spaces : []).forEach(sid => {
    const old = b.spaceSends[sid];
    if (old && !old.__common) return;
    if (old) { try { old.disconnect(); } catch (_) { /* déjà */ } delete b.spaceSends[sid]; } // repli dans la salle commune : on réessaie (une salle a pu se libérer)
    const g = ctx.createGain(); g.gain.value = 0; b.xr.connect(g);
    const dest = spaceIn(sid); g.connect(dest); if (dest === sendRev) g.__common = true;
    b.spaceSends[sid] = g;
  });
  if (S && S.reso && !b.resoSend) { const ri = resoIn(); if (ri) { const g = ctx.createGain(); g.gain.value = 0; b.xr.connect(g); g.connect(ri); b.resoSend = g; } }
  if (T && T.rev > 0.001) loadSendIR();
  if (T && T.dly > 0.001) sendDlyOn();
}
function sendParams(b, T, x, at, touched) {
  // recalage du volume du preset : sur la prise après le panoramique (son direct, scène et envois ensemble)
  if (b.tap) setParam(b.tap.gain, Math.pow(10, ((x && x.trim) || 0) / 20), at, touched);
  if (!b.sends) return;
  const sp = x && x.space && SPACES[x.space] && SPACES[x.space].kind !== 'commune' ? x.space : null;
  const masterRevMix = currentFx?.reverb?.on ? Math.max(0, Math.min(1, currentFx.reverb.mix || 0)) : 0;
  const revMul = 1.25 * (1 - 0.35 * Math.min(1, masterRevMix * 1.5));
  setParam(b.sends[0].gain, sp && b.spaceSends[sp] ? 0 : T.rev * revMul, at, touched);
  setParam(b.sends[1].gain, T.dly * 0.75, at, touched);
  Object.entries(b.spaceSends || {}).forEach(([sid, g]) => setParam(g.gain, sid === sp ? T.rev * revMul : 0, at, touched));
  if (b.resoSend) setParam(b.resoSend.gain, (x && x.reso || 0) * RESO_SEND, at, touched);
}
// Ambiance complète d'une piste. spec = { x: { space, reso, stage, … } (réglages en cours, intensité appliquée),
// shape: { spaces, reso, swell, ins, drive, zones } } ; le son (tone) passe par setTrackTone, les effets du preset par
// setTrackFx (en tête du rack), la profondeur de scène par setTrackStage.
export function setTrackAmbiance(id, spec) {
  const sig = spec ? JSON.stringify(spec) : '';
  if (ambSig[id] === sig) return;
  ambSig[id] = sig;
  const prev = trackAmb[id];
  if (spec) trackAmb[id] = { x: spec.x || {}, shape: { spaces: [], zones: [], fx: [], ...(spec.shape || {}) }, fx: spec.fx || [], touched: prev ? prev.touched : null };
  else delete trackAmb[id];
  pruneSpaces(); // d'abord : une salle libérée par ce changement sert tout de suite à la nouvelle
  if (ctx && buses[id]) { wireTone(buses[id], id); wireStage(buses[id], id); wireAmbFx(buses[id], id); }
}
// Effets de l'ambiance : après le panoramique, en stéréo (structure = shape.fx, réglages = fx)
function wireAmbFx(b, id) {
  if (!b.tap || b.ret) return;
  const A = trackAmb[id], types = A ? A.shape.fx || [] : [], params = A ? A.fx || [] : [];
  const sig = types.join('>');
  const src = b.pan || b.mod?.vib || b.mod?.lp || b.me;
  if (b.ambSig === sig && b.ambRack) { b.ambRack.forEach((fx, i) => { if (params[i]) fx.set(params[i]); }); return; }
  (b.ambRack || []).forEach(fx => fx.stop());
  try { src.disconnect(b.tap); } catch (_) { /* rien */ }
  if (b.ambIn) { try { src.disconnect(b.ambIn); } catch (_) { /* rien */ } }
  b.ambRack = null; b.ambIn = null; b.ambSig = sig;
  if (!types.length) { src.connect(b.tap); return; }
  const fxs = types.map((type, i) => createEffect(ctx, type, params[i] || {}, fxEnv));
  let node = src;
  fxs.forEach(fx => { node.connect(fx.input); node = fx.output; });
  node.connect(b.tap);
  b.ambRack = fxs; b.ambIn = fxs[0].input;
}
// Changement d'ambiance programmé (section du morceau) : value = { tone, x, fx } ; tout glisse en ~0,5 s à partir de « at »
function applyAmbAt(id, V, at) {
  const A = trackAmb[id];
  if (!A || !V) return;
  // export : paramètres du rendu hors ligne, jamais gardés pour l'annulation de la lecture en direct
  const b = busFor(id), touched = offline ? new Set() : A.touched || (A.touched = new Set());
  const T = { ...TONE_DEF, ...(V.tone || {}) };
  if (b.ins) toneParams(b.ins, T, at, touched);
  sendParams(b, T, V.x || {}, at, touched);
  stageParams(b, id, V.x && V.x.stageD, at, touched);
  (V.fx || []).forEach((p, i) => { if (b.ambRack && b.ambRack[i] && p) scheduleSet(b.ambRack[i], p, at, touched); });
}
// Arrêt de la lecture : on annule les changements programmés et on revient à l'ambiance de la piste
function resetAmbiance(now) {
  Object.entries(trackAmb).forEach(([id, A]) => {
    if (!A.touched || !A.touched.size) return;
    A.touched.forEach(p => { try { p.cancelScheduledValues(now); } catch (_) { /* rien */ } });
    A.touched.clear();
    const b = buses[id];
    if (!b) return;
    if (b.ins) toneParams(b.ins, trackTone[id] || TONE_DEF, now, null);
    sendParams(b, trackTone[id] || TONE_DEF, A.x, now, null);
    stageParams(b, id, A.x.stageD, now, null);
    if (b.ambRack) b.ambRack.forEach((fx, i) => { if (A.fx[i]) fx.set(A.fx[i]); });
  });
}
function swellNode(b) { return b.xr || null; }
let sendConv = null;
// 3.29.25 : salle partagée mesurée (St Paul's Hall, sans son direct) quand la scène est « mesurée », sinon la salle calculée
function loadSendIR(change = false) {
  if (!sendConv) return;
  const H = stageMode === 'measured' ? hallReady(ctx.sampleRate) : null;
  if (H) { if (sendConv.__hall !== H.room) { sendConv.buffer = H.room; sendConv.__hall = H.room; } return; }
  if (!sendConv.buffer || (change && sendConv.__hall)) { sendConv.buffer = makeIR(ctx, 3.2, 0.5); sendConv.__hall = null; }
}
// 3.26.26 : salle partagée du morceau. Les envois de réverbération des pistes (réglages fins, Ambiances sans salle
// propre) arrivent dans UNE salle : par défaut la salle d'origine, ou une réverbération Studio choisie (préréglage), calculée
// une seule fois pour toutes les pistes au lieu d'une réverbération d'insert par piste.
let sendRoomParams = null, sendRoomFx = null, sendRoomGen = 0, sendRoomBypass = false;
export const sendRoomActive = () => !!sendRoomParams;
export const sendRoomBypassed = () => sendRoomBypass;
export function setSendRoomBypass(on) { sendRoomBypass = !!on; if (ctx && !offline) wireSendRoom(); }
let sendRevClean = null;
function wireSendRoom() {
  if (!sendRev || !sendConv) return;
  try { sendRev.disconnect(); } catch (_) { /* rien */ }
  try { sendRevClean?.out?.disconnect(); } catch (_) { /* rien */ }
  if (sendRoomFx) { try { sendRoomFx.output.disconnect(); } catch (_) { /* rien */ } sendRoomFx.stop(); sendRoomFx = null; }
  if (sendRoomBypass && !offline) return;
  const room = sendRoomParams || (!offline ? lightRoomParams : null);
  if (room) {
    // Feed spaceverb directly so its own lowcut/highcut controls span 20 Hz .. 20 kHz unclipped.
    sendRoomFx = createEffect(ctx, 'spaceverb', { ...room, mix: 1 }, { ...fxEnv, id: 'salle-partagee' });
    sendRev.connect(sendRoomFx.input);
    sendRoomFx.output.connect(sendMixBus || master);
  } else {
    // Keep Abbey Road 180 Hz / 8.8 kHz shaping only on the fallback procedural convolver.
    if (sendRevClean) { sendRev.connect(sendRevClean.in); sendRevClean.out.connect(sendConv); }
    else sendRev.connect(sendConv);
  }
}
export function setSendRoom(params) {
  const next = params && typeof params === 'object' ? { ...defaultParams('spaceverb'), ...params, mix: 1 } : null;
  if (JSON.stringify(next) === JSON.stringify(sendRoomParams)) return Promise.resolve();
  const gen = ++sendRoomGen;
  if (!next) { sendRoomParams = null; if (ctx && !offline) wireSendRoom(); return Promise.resolve(); }
  // Réglages directs fluides (pré-délai, filtres, largeur, ducking) sans couper la réverbération active.
  if (ctx && !offline && sendRoomFx && sendRoomParams && !sendRoomBypass) {
    sendRoomParams = next;
    sendRoomFx.set(next);
    return Promise.resolve();
  }
  // salle Studio calculée d'avance (fil de calcul séparé) : pas d'à-coup pendant le jeu
  const c = ctx;
  return (c ? prepareStudioReverb(c, next, fxEnv).catch(() => null) : Promise.resolve()).then(() => { if (gen !== sendRoomGen) return; sendRoomParams = next; if (ctx && !offline) wireSendRoom(); });
}
function buildSends() {
  sendRev = ctx.createGain();
  // Abbey Road Reverb Trick sur la salle partagée de secours (passe-haut 180 Hz + passe-bas doux 8,8 kHz)
  const revHp = ctx.createBiquadFilter(), revLp = ctx.createBiquadFilter();
  revHp.type = 'highpass'; revHp.frequency.value = 180; revHp.Q.value = BUTTERWORTH_LP_Q_DB;
  revLp.type = 'lowpass'; revLp.frequency.value = 8800; revLp.Q.value = BUTTERWORTH_LP_Q_DB;
  revHp.connect(revLp); sendRevClean = { in: revHp, out: revLp };
  // la salle partagée n'est calculée qu'au premier envoi d'une piste (démarrage plus rapide)
  const conv = ctx.createConvolver(); sendConv = conv;
  const revOut = ctx.createGain(); revOut.gain.value = 1;
  conv.connect(revOut); revOut.connect(sendMixBus || master);
  sendRoomFx = null; wireSendRoom();
  sendDly = ctx.createGain();
  dlyNode = ctx.createDelay(3); dlyNode.delayTime.value = 0.75 * 60 / currentBpm;
  const fb = ctx.createGain(); fb.gain.value = 0.38;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3600;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180;
  const dOut = ctx.createGain(); dOut.gain.value = 0.7;
  sendDly.connect(hp); hp.connect(dlyNode); dlyNode.connect(tone); tone.connect(fb); fb.connect(dlyNode);
  tone.connect(dOut);
  const toRev = ctx.createGain(); toRev.gain.value = 0.35; dOut.connect(toRev);
  // l'écho partagé (boucle de réinjection, calculée en permanence une fois branchée) n'est relié
  // au master qu'au premier envoi d'une piste
  sendDlyOn = () => { if (sendDlyLive) return; sendDlyLive = true; dOut.connect(sendMixBus || master); toRev.connect(sendRev); };
  sendDlyLive = false;
}
let sendDlyOn = () => {}, sendDlyLive = false;
// 3.26.26 : compensation des aigus. Chromium lit les sons à une autre hauteur ou à une autre fréquence (44,1 kHz lus
// à 48 kHz : TOUTES les notes en direct sur la tablette) par interpolation linéaire, qui atténue les aigus : −1,5 dB à
// 10 kHz, −3 dB à 14 kHz, −5 dB à 18 kHz (mesuré, tests/hf-comp-32626-browser.cjs). Un seul filtre sur le master
// (plateau aigu RBJ, pente 0,5, 14,5 kHz, +6,25 dB) rend cet air perdu, à ±0,1 dB jusqu'à 14 kHz. Export à 44,1 kHz :
// les notes jouées à leur hauteur d'origine ne passent pas par l'interpolation, dosage réduit (65 %).
// Pas dans les rendus bruts (Figer, analyse) : la piste figée est compensée une fois, à la lecture.
let hfOn = true, hfNode = null, hfRaw = false;
export function setHfComp(on) { const v = !!on; if (v === hfOn) return; hfOn = v; refreshHfComp(); }
function refreshHfComp() { if (ctx && !offline && chain && masteringIn) { try { chain.output.disconnect(hfNode); hfNode.disconnect(); } catch (_) { /* rien */ } hfNode = makeHfComp(ctx, hfAmount()); chain.output.connect(hfNode); hfNode.connect(masteringIn); } }
export const hfCompActive = () => hfOn && !faithfulPlayback();
function hfAmount() { if (faithfulPlayback() || !hfOn || (offline && hfRaw) || ctx?.__native) return 0; return ctx.sampleRate <= 44100 ? 0.65 : 1; }
export function hfShelfCoefs(fs, amount) {
  const g = 6.25 * amount, f0 = Math.min(14500, fs * 0.45), A = Math.pow(10, g / 40), w = 2 * Math.PI * f0 / fs, cw = Math.cos(w), sw = Math.sin(w), S = 0.5;
  const al = sw / 2 * Math.sqrt((A + 1 / A) * (1 / S - 1) + 2), sa = 2 * Math.sqrt(A) * al;
  return { b: [A * ((A + 1) + (A - 1) * cw + sa), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - sa)], a: [(A + 1) - (A - 1) * cw + sa, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - sa] };
}
function makeHfComp(c, amount) {
  if (!(amount > 0) || typeof c.createIIRFilter !== 'function') return c.createGain();
  const { b, a } = hfShelfCoefs(c.sampleRate, amount);
  return c.createIIRFilter(b.map(x => x / a[0]), a.map(x => x / a[0]));
}
// ---------- Effets d'insert (rack) par piste et sur le master ----------
let trackRack = {};
const rackSig = {};
let masterRack = [], masterRackSig = '', masterIn = null, masterFx = [];
// origin : instant du début du morceau (effets calés sur la mesure : gate rythmique)
const sidechainFeeds=new WeakMap();
function sidechainFeed(id){let m=sidechainFeeds.get(ctx);if(!m){m=new Map();sidechainFeeds.set(ctx,m);}if(!m.has(id))m.set(id,ctx.createGain());return m.get(id);}
// A deleted source may still be selected by another compressor. Keep that silent
// feed so recreating the source reconnects it; retire only unreferenced feeds.
function pruneSidechainFeeds(){
 const feeds=ctx&&sidechainFeeds.get(ctx);if(!feeds||offline)return;
 const wanted=new Set([...Object.keys(buses),...Object.keys(busParams)]);
 for(const s of stripSettings.values())if(s.dynamicKey)wanted.add(s.dynamicKey.sourceId);
 const lists=[...Object.values(trackRack),masterFx,activeMastering()];
 for(const A of Object.values(trackAmb))lists.push((A.shape.fx||[]).map((type,i)=>({type,params:A.fx[i]})));
 for(const list of lists)for(const f of list||[])if(f.on!==false&&f.type==='studiocomp'&&f.params?.source&&f.params.source!=='interne')wanted.add(f.params.source);
 for(const [id,node]of feeds)if(!wanted.has(id)){try{node.disconnect();}catch(_){}feeds.delete(id);}
}
const fxEnv = { sidechain:id=>sidechainFeed(id), bpm: () => currentBpm, origin: () => (offline ? 0.05 : transport.playing ? transport.start : ctx.currentTime), resolveHallIR: (c = ctx) => hallFetch('room.flac').then(ab => c.decodeAudioData(ab.slice(0))) };
const structSig = list => (list || []).filter(f => f.on !== false).map(f => f.type).join('>');
export function setTrackFx(id, list) {
  const clean = (list || []).filter(f => f && f.type);
  const sig = JSON.stringify(clean);
  if (rackSig[id] === sig) return;
  const before = structSig(trackRack[id]);
  rackSig[id] = sig;
  trackRack[id] = clean;
  if (!ctx || !buses[id]) return;
  if (before === structSig(clean) && buses[id].rack) updateRack(buses[id].rack, clean);
  else wireRack(buses[id], id);
}
const rackParamKeys=new WeakMap();
// 3.29.41 : pool de bus réverbération auxiliaires partagés par contexte. Plusieurs pistes utilisant
// la même réverbération (spaceverb/reverb) partagent une seule instance de convolution au lieu d'en
// dupliquer N, avec mélange sec/mouillé indépendant par piste.
const sharedAuxReverbs=new WeakMap();
const SHARED_REVERB_TYPES=new Set(['spaceverb','reverb']);
function sharedReverbPool(c){
  let m=sharedAuxReverbs.get(c);
  if(!m){m=new Map();sharedAuxReverbs.set(c,m);}
  return m;
}
function reverbAuxKey(type,params){
  const p={...(params||{})};
  delete p.mix;
  return type+':'+JSON.stringify(p);
}
function acquireSharedReverb(c,type,params){
  const pool=sharedReverbPool(c),key=reverbAuxKey(type,params);
  let entry=pool.get(key);
  if(!entry){
    const wetFx=createEffect(c,type,{...(params||{}),mix:1},{...fxEnv,id:'aux-rev-'+key.slice(0,24)});
    wetFx.output.connect(sendMixBus || master);
    entry={key,fx:wetFx,refs:0};
    pool.set(key,entry);
  }
  entry.refs++;
  return entry;
}
function releaseSharedReverb(c,entry){
  if(!entry)return;
  entry.refs--;
  if(entry.refs<=0){
    const pool=sharedAuxReverbs.get(c);
    if(pool&&pool.get(entry.key)===entry)pool.delete(entry.key);
    try{entry.fx.output.disconnect();}catch(_){}
    try{entry.fx.stop();}catch(_){}
  }
}
function createSharedReverbWrapper(c,type,params){
  const input=c.createGain(),dry=c.createGain(),send=c.createGain(),output=c.createGain();
  const applyMix=mix=>{
    const m=Math.max(0,Math.min(1,Number.isFinite(mix)?mix:0.3));
    const t=c.currentTime;
    dry.gain.setTargetAtTime(Math.cos(m*Math.PI*0.5),t,0.015);
    send.gain.setTargetAtTime(Math.sin(m*Math.PI*0.5),t,0.015);
  };
  let curParams={...(params||{})};
  let entry=acquireSharedReverb(c,type,curParams);
  input.connect(dry);dry.connect(output);
  input.connect(send);send.connect(entry.fx.input);
  applyMix(curParams.mix);
  return{
    input,output,
    sharedAux:true,
    set(next){
      if(!entry)return;
      const np={...(next||{})};
      const nextKey=reverbAuxKey(type,np);
      if(nextKey!==entry.key){
        try{send.disconnect();}catch(_){}
        releaseSharedReverb(c,entry);
        entry=acquireSharedReverb(c,type,np);
        send.connect(entry.fx.input);
      }
      curParams=np;
      applyMix(np.mix);
    },
    retime(){
      entry?.fx?.retime?.();
    },
    stop(){
      try{input.disconnect();}catch(_){}
      try{dry.disconnect();}catch(_){}
      try{send.disconnect();}catch(_){}
      try{output.disconnect();}catch(_){}
      if(entry){releaseSharedReverb(c,entry);entry=null;}
    }
  };
}
export function sharedReverbStats(){
  const pool=ctx&&sharedAuxReverbs.get(ctx);
  if(!pool)return{buses:0,refs:0};
  let refs=0;for(const e of pool.values())refs+=e.refs;
  return{buses:pool.size,refs};
}
function buildRack(list, from, to, allowSharedReverb = false) {
  const activeList = list.filter(f => f.on !== false);
  const fxs = activeList.map((f, idx) => {
    // 5.5.1 : convolution is linear (conv(A)+conv(B)=conv(A+B)) — sharing an identical tail reverb bus is bit-identical even in faithful mode.
    const isTail = idx === activeList.length - 1;
    const useShared = allowSharedReverb && !offline && SHARED_REVERB_TYPES.has(f.type) && (!faithfulPlayback() || isTail);
    const fx = useShared
      ? createSharedReverbWrapper(ctx, f.type, f.params)
      : createEffect(ctx, f.type, f.params, {...fxEnv,id:f.id});
    rackParamKeys.set(fx,JSON.stringify(f.params||{}));
    return fx;
  });
  let node = from;
  fxs.forEach(fx => { node.connect(fx.input); node = fx.output; });
  node.connect(to);
  return fxs;
}
function updateRack(rack, list) {
  const on = list.filter(f => f.on !== false);
  rack.forEach((fx,i)=>{if(!on[i])return;const key=JSON.stringify(on[i].params||{});if(rackParamKeys.get(fx)===key)return;fx.set(on[i].params||{});rackParamKeys.set(fx,key);});
}
// 3.26.29 : en lecture légère (écoute seulement), les réverbérations d'insert des pistes ne sont plus calculées une fois
// par piste : chaque piste envoie l'équivalent (sin(dosage·π/2), le niveau de la salle dans l'insert) dans la salle
// partagée, qui prend, si le morceau n'en a pas choisi, la première réverbération Studio retirée. Une salle au lieu
// de N : c'est le traitement le plus lourd mesuré. Retour au rack complet dès que la lecture légère s'arrête.
const LIGHT_REVERBS = new Set(['spaceverb', 'abyss', 'shimmer', 'reverb']);
let lightRoomParams = null;
function lightRack(id) {
  const list = trackRack[id] || [];
  if (faithfulPlayback() || !lightActive()) return { list, send: 0 };
  const moved = list.filter(f => f.on !== false && LIGHT_REVERBS.has(f.type));
  if (!moved.length) return { list, send: 0 };
  const send = Math.sqrt(moved.reduce((e, f) => e + Math.sin(Math.max(0, Math.min(1, f.params?.mix ?? 0.3)) * Math.PI / 2) ** 2, 0));
  return { list: list.filter(f => !moved.includes(f)), send, room: moved.find(f => f.type === 'spaceverb') || null };
}
function wireRack(b, id) {
  try { b.pre.disconnect(); } catch (_) { /* rien */ }
  (b.rack || []).forEach(fx => fx.stop());
  b.pre.connect(sidechainFeed(id));
  const L = lightRack(id);
  b.rack = buildRack(L.list, b.pre, b.av, true);
  if(!offline)watch(ctx,id,'beforeInserts',b.pre);
  b.rackLight = L.send > 0;
  if (L.send > 0 && !offline) {
    if (!b.lightSend) { b.lightSend = ctx.createGain(); b.out.connect(b.lightSend); b.lightSend.connect(sendRev); }
    b.lightSend.gain.setTargetAtTime(L.send, ctx.currentTime, 0.05);
  } else if (b.lightSend) { b.lightSend.gain.setTargetAtTime(0, ctx.currentTime, 0.05); }
}
// lecture légère activée ou arrêtée : performances des voix + racks des pistes + salle partagée provisoire
function applyLight() {
  setLightPerformance(lightActive());
  if (!ctx || offline) return;
  refreshBankFx();
  let room = null;
  Object.entries(buses).forEach(([id, b]) => {
    const L = lightRack(id);
    if (!room && L.room) room = { ...defaultParams('spaceverb'), ...L.room.params, mix: 1 };
    if ((L.send > 0) !== !!b.rackLight) wireRack(b, id);
  });
  const next = lightActive() ? room : null;
  if (JSON.stringify(next) !== JSON.stringify(lightRoomParams)) { lightRoomParams = next; if (!sendRoomParams) { if (next) loadSendIR(); wireSendRoom(); } }
}
export function lightRackInfo(id) { const b = buses[id]; return b ? { rack: (b.rack || []).length, light: !!b.rackLight, send: b.lightSend ? b.lightSend.gain.value : 0, room: !!(sendRoomParams || lightRoomParams) } : null; }
export function setMasterFx(list) {
  masterFx = (list || []).filter(f => f && f.type);
  const sig = JSON.stringify(masterFx);
  if (sig === masterRackSig || !ctx || !masterIn) { masterRackSig = sig; return; }
  const sameShape = structSig(JSON.parse(masterRackSig || '[]')) === structSig(masterFx) && masterRack.length;
  masterRackSig = sig;
  if (sameShape) { updateRack(masterRack, masterFx); return; }
  wireMasterRack();
}
function wireMasterRack() {
  try { masterIn.disconnect(); } catch (_) { /* rien */ }
  masterRack.forEach(fx => fx.stop());
  masterRack = buildRack(masterFx, masterIn, chain.input);
  if(!offline)watch(ctx,'@master','beforeRack',masterIn);
}
function retimeRacks() {
  Object.values(buses).forEach(b => { (b.rack || []).forEach(fx => fx?.retime?.()); (b.ambRack || []).forEach(fx => fx?.retime?.()); });
  masterRack.forEach(fx => fx?.retime?.());
  masteringRack.forEach(fx => fx?.retime?.());
  sendRoomFx?.retime?.();
}

// ---------- Mastering ----------
// Chaîne placée tout au bout : pistes → effets du master → console d'effets → MASTERING → volume → sécurité.
// song.mastering = { on, fx: [{ id, type, on, params }] }. Avec un limiteur de mastering, le limiteur
// de sécurité ne garde qu'un rôle de garde-fou à 0 dBFS (sinon il écraserait le volume visé).
let masteringRack = [], masteringSig = '', masteringIn = null, sendMixBus = null, masteringFx = [], masteringOverride = null;
let safety = null, outBus = null, spk = null, heavyOut = false;
const activeMastering = () => masteringOverride || masteringFx;
// Finition automatique (3.8) : sans mastering, le morceau passe quand même par un égaliseur doux (moins de boue,
// un peu de présence et d'air), une légère colle et un niveleur qui l'amène vers −14 LUFS. Le garde-fou propre
// fait le reste. Appliquée aussi à l'export du morceau (même son), jamais aux pistes séparées ni au rendu brut.
let finishOn = true, rackIsFinish = false;
export function setFinish(on) { finishOn = !!on; if (ctx && masteringIn && !offline) wireMastering(); }
export const finishActive = () => finishOn && !faithfulPlayback() && !masteringFx.some(f => f.on !== false);
export function setPlaybackFidelity(on) {
 configurePlaybackFidelity(on);
 if(ctx&&!offline)updateAutoClarity(ctx.currentTime,true);
 if(ctx&&!offline){resetStageZones();for(const b of Object.values(buses))resetSympathy(b,ctx.currentTime);}
 if(ctx&&!offline){
  if(spk){spk.dispose?.();spk.nodes.forEach(n=>{try{n.disconnect();}catch(_){}});spk=null;}
  wireOutput();refreshHfComp();if(masteringIn)wireMastering();applyLight();
  Object.entries(buses).forEach(([id,b])=>{wireStage(b,id);wireSection(b,id);});
 }
}
// 3.18.1 : les nuances sont gardées. Le niveleur suivait le volume du moment : un passage p était remonté jusqu'à
// +9 dB et un ff baissé, si bien qu'un crescendo de p à ff (≈ 13 dB) n'en gardait que 2 (mesuré : étendue de volume
// de 1,3 LU sur un adagio orchestral). À l'export, le volume est maintenant mesuré sur tout le morceau (BS.1770) et
// corrigé par un gain constant (finishRender) ; en lecture, le niveleur suit les passages les plus forts entendus
// récemment (worklet pupitre-leveler) et remonte de 4 dB au plus (un premier crescendo garde l'essentiel de son ampleur).
const FINISH_LEVEL = { get target(){return performanceOn()?-18:-14;}, get maxBoost(){return performanceOn()?4:9;}, maxCut: 2 };
let finishExport = false;
const FINISH = () => [
  { type: 'meq', on: true, params: { ...defaultParams('meq'), cut: 28, mud: -1, presence: 0.5, air: 1 } },
  { type: 'glue', on: true, params: { ...defaultParams('glue'), threshold: -10, ratio: '1,5:1', attack: '30 ms', release: '0,6 s', makeup: 0, mix: 0.6 } },
  ...(finishExport ? [] : [{ type: 'level', on: true, params: { target: FINISH_LEVEL.target, maxBoost: performanceOn()?1.5:4, maxCut: FINISH_LEVEL.maxCut, fallbackGain: performanceOn()?0:3 } }]),
];
// Volume intégré d'un rendu (BS.1770 : pondération K, blocs de 400 ms recouverts à 75 %, seuils −70 LUFS et −10 LU)
export function loudnessOf(buf) {
  // Full-rate BS.1770 K-weighting (D = 1) avoids HF aliasing on bright orchestral mixes.
  const D = 1, fs = buf.sampleRate / D, hop = Math.round(0.1 * fs), hops = Math.floor(buf.length / D / hop), he = new Float64Array(hops);
  const Vh = Math.pow(10, 3.99984385397 / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let K = Math.tan(Math.PI * 1681.974450955533 / fs), Q = 0.7071752369554196, a0 = 1 + K / Q + K * K;
  const p0 = (Vh + Vb * K / Q + K * K) / a0, p1 = 2 * (K * K - Vh) / a0, p2 = (Vh - Vb * K / Q + K * K) / a0, pa1 = 2 * (K * K - 1) / a0, pa2 = (1 - K / Q + K * K) / a0;
  K = Math.tan(Math.PI * 38.13547087602444 / fs); Q = 0.5003270373238773; a0 = 1 + K / Q + K * K;
  const qa1 = 2 * (K * K - 1) / a0, qa2 = (1 - K / Q + K * K) / a0;
  for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) {
    const x = buf.getChannelData(c);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
    for (let h = 0; h < hops; h++) {
      let e = 0;
      for (let i = h * hop, end = i + hop; i < end; i++) {
        const v = x[i * D], y = p0 * v + p1 * x1 + p2 * x2 - pa1 * y1 - pa2 * y2;
        const z = y - 2 * y1 + y2 - qa1 * z1 - qa2 * z2; // second étage : numérateur 1, −2, 1 (norme)
        x2 = x1; x1 = v; y2 = y1; y1 = y; z2 = z1; z1 = z;
        e += z * z;
      }
      he[h] += e;
    }
  }
  const L = e => -0.691 + 10 * Math.log10(e), z = [];
  for (let h = 0; h + 4 <= hops; h++) z.push((he[h] + he[h + 1] + he[h + 2] + he[h + 3]) / (4 * hop));
  const abs = z.filter(e => e > 0 && L(e) > -70);
  if (!abs.length) return -Infinity;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10, kept = abs.filter(e => L(e) > rel);
  return L(kept.reduce((a, b) => a + b, 0) / kept.length);
}
// Finition de l'export : gain constant vers −14 LUFS (bornes du niveleur), puis le garde-fou habituel (−1 dBFS)
async function finishRender(buf) {
  const t0 = performance.now(), I = loudnessOf(buf), gDb = Number.isFinite(I) ? Math.max(-FINISH_LEVEL.maxCut, Math.min(FINISH_LEVEL.maxBoost, FINISH_LEVEL.target - I)) : 0, g = Math.pow(10, gDb / 20);
  let pk = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { const v = d[i] * g; d[i] = v; if (v > pk) pk = v; else if (-v > pk) pk = -v; } }
  stats.finishLufs = Number.isFinite(I) ? +I.toFixed(1) : null; stats.finishGain = +gDb.toFixed(1); stats.finishPeak = +(20 * Math.log10(pk + 1e-9)).toFixed(1);
  // crêtes sous le plafond du garde-fou (−1 dBFS, avec 0,5 dB de marge pour les crêtes entre échantillons) : rien à limiter
  if (pk < dbLinA(-1.5)) { stats.finishMs = [Math.round(performance.now() - t0), 0]; return buf; }
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, off = new OAC(buf.numberOfChannels, buf.length, buf.sampleRate);
  await loadDsp(off);
  const src = off.createBufferSource(); src.buffer = buf;
  const saved = ctx; ctx = off;
  let guard;
  try { guard = makeSafety(); guard.apply(false); } finally { ctx = saved; }
  src.connect(guard.input); guard.output.connect(off.destination); src.start(0);
  const tA = performance.now(), out = await off.startRendering();
  stats.finishMs = [Math.round(tA - t0), Math.round(performance.now() - tA)];
  return out;
}

function rackList() {
  const a = activeMastering().filter(f => f.on !== false);
  rackIsFinish = !(a.length || masteringOverride || !finishOn || faithfulPlayback());
  return rackIsFinish ? FINISH() : activeMastering();
}
export function setMastering(m) {
  const list = m && m.on !== false ? (m.fx || []).filter(f => f && f.type) : [];
  const sig = JSON.stringify(list);
  if (sig === masteringSig && (!ctx || masteringIn)) return;
  const sameShape = structSig(masteringFx) === structSig(list) && masteringRack.length && !rackIsFinish && list.some(f => f.on !== false);
  masteringFx = list; masteringSig = sig;
  if (!ctx || !masteringIn) return;
  if (sameShape) { updateRack(masteringRack, list); return; }
  wireMastering();
}
function wireMastering() {
  try { masteringIn.disconnect(); } catch (_) { /* rien */ }
  masteringRack.forEach(fx => fx.stop());
  masteringRack = buildRack(rackList(), masteringIn, master);
  if(!offline)watch(ctx,'@master','beforeMastering',masteringIn);
  applySafety();
  updateHeavy();
}
function applySafety() {
  if (!safety) return;
  safety.apply(activeMastering().some(f => f.on !== false && f.type === 'mlimit'));
}
// Une chaîne de mastering chargée demande plus de calcul : en mode automatique, le moteur prend alors un
// tampon audio « équilibré » (un peu plus de retard au clavier, mais plus de grésillements de surcharge).
function updateHeavy() {
  const heavy = activeMastering().filter(f => f.on !== false).length >= 3;
  if (heavy === heavyOut) return;
  heavyOut = heavy;
  if (ctx && !offline && !rec && !transport.playing && ctxHint !== wantedHint()) resetContext();
}

// ---------- Traitements dans le fil audio (AudioWorklet) ----------
// Le limiteur à anticipation (worklets/pupitre-dsp.js) remplace les compresseurs WebAudio rapides
// qui faisaient grésiller les graves. Chargé une fois par contexte audio ; sans AudioWorklet, repli.
const DSP_URL = 'worklets/pupitre-dsp.js';
const dbLinA = d => Math.pow(10, d / 20);
// 3.26.7 : moteur « natif » pour la lecture en direct. Dès qu'un AudioWorkletNode existe, Chrome calcule TOUT le son
// dans le fil de l'AudioWorklet ; sur Android, la priorité de ce fil dépend de la WebView (essais de terrain) et il peut
// être placé sur un cœur lent. Sans AudioWorklet, le son est calculé dans le fil audio natif. Les traitements
// passent alors à leurs équivalents natifs (garde-fou et limiteurs : compresseur WebAudio ; niveleur : gain fixe ;
// résonance accordée absente). Les rendus hors ligne (export, Préparer) gardent toujours les AudioWorklets.
let nativeDsp = false;
export function setNativeDsp(on) { const v = !!on; if (v === nativeDsp) return; nativeDsp = v; if (ctx && !offline && !rec) resetContext(); }
export const nativeDspActive = () => nativeDsp;
export function loadDsp(c) {
  if (!c || c.state === 'closed' || !c.audioWorklet || typeof AudioWorkletNode === 'undefined') return Promise.resolve(false);
  if (nativeDsp && !(c instanceof OfflineAudioContext)) return Promise.resolve(false);
  if (!c.__dsp) c.__dsp = c.audioWorklet.addModule(DSP_URL).then(() => { c.__dspReady = true; return true; }, () => false);
  return c.__dsp;
}
export const dspReady = () => !!(ctx && ctx.__dspReady);
// 3.31.2 : Monitoring Casque Pro propre (écoute temps réel uniquement — jamais appliqué aux exports WAV)
let hpBoostDb = 1.5; // +1,5 dB par défaut sur écouteurs/casque (réglable 0..+6 dB, réduit automatiquement si Mastering actif)
let hpCrossfeed = false;
let monitorDim = false;
let monitorMono = false;
function activeMonitorMakeupDb(mastered = activeMastering().some(f => f.on !== false && f.type === 'mlimit')) {
  if (offline) return 0;
  const hp = (outRoute !== 'speaker') ? (mastered ? Math.min(1.2, hpBoostDb * 0.35) : hpBoostDb) : 0;
  const dim = monitorDim ? -15 : 0;
  return Math.max(-24, Math.min(6, hp + dim));
}
export function setHeadphoneBoostDb(db) {
  hpBoostDb = Math.max(0, Math.min(6, Number.isFinite(+db) ? +db : 1.5));
  if (ctx && !offline) applySafety();
}
export function setHeadphoneCrossfeed(on) {
  hpCrossfeed = !!on;
  if (ctx && !offline) applySafety();
}
export function setMonitorDim(on) {
  monitorDim = !!on;
  if (ctx && !offline) applySafety();
}
export function setMonitorMono(on) {
  monitorMono = !!on;
  if (ctx && !offline) applySafety();
}
export function monitorInfo() {
  const mastered = activeMastering().some(f => f.on !== false && f.type === 'mlimit');
  const activeHpBoostDb = (!offline && outRoute !== 'speaker') ? (mastered ? Math.min(1.5, hpBoostDb * 0.35) : hpBoostDb) : 0;
  return { hpBoostDb, activeHpBoostDb, crossfeed: hpCrossfeed, activeCrossfeed: !offline && hpCrossfeed && outRoute !== 'speaker', dim: monitorDim, mono: monitorMono, route: outRoute };
}
// Garde-fou de fin de chaîne : ne dépasse jamais le plafond (−1 dBFS, ou 0 dBFS derrière un limiteur de mastering)
function makeSafety() {
  if (ctx.__native && typeof ctx.createTruePeakLimiter === 'function' && ctx.supports?.('tplimiter')) {
    // 3.30.3 / 3.31.0 : Limiteur True-Peak C++ natif (lookahead 3 ms + 4x Catmull-Rom + DC-Blocker 15 Hz + Bass Mono <110 Hz + BS2B Crossfeed + Mono Check + Gain casque)
    const lim = ctx.createTruePeakLimiter();
    lim.masterPolish = !faithfulPlayback();
    return {
      input: lim,
      output: lim,
      worklet: false,
      nativeTp: true,
      stop() { disposeDspNode(lim); },
      apply(mastered) {
        const t = ctx.currentTime;
        const air=activeMastering().find(f=>f.type==='mlimit'&&f.on!==false)?.params?.sideAir||0;
        lim.masterPolish = !faithfulPlayback()||air>0;
        if(ctx.supports?.('studio45'))lim._attr(17,air);
        lim.crossfeed = !offline && hpCrossfeed && outRoute !== 'speaker';
        lim.monoCheck = !offline && monitorMono;
        lim.ceiling.setValueAtTime(mastered ? -0.1 : -1.0, t);
        lim.release.setValueAtTime(mastered ? 0.08 : 0.16, t);
        lim.makeup.setValueAtTime(activeMonitorMakeupDb(mastered), t);
      },
    };
  }
  if (ctx.__dspReady && typeof AudioWorkletNode !== 'undefined') {
    const lim = new AudioWorkletNode(ctx, 'pupitre-limiter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
    if (!offline) { const c = ctx; lim.port.onmessage = e => { if (e.data && e.data.type === 'load') { noteRenderLoad(c, e.data); if (c === ctx && typeof e.data.gr === 'number') headroomWindow(-20 * Math.log10(Math.max(1e-4, e.data.gr))); } }; }
    return { input: lim, output: lim, worklet: true, port: lim.port, stop(){disposeDspNode(lim);}, apply(mastered) { const t = ctx.currentTime; lim.parameters.get('ceiling').setValueAtTime(dbLinA(mastered ? -0.1 : -1), t); lim.parameters.get('release').setValueAtTime(mastered ? 0.1 : 0.25, t); lim.parameters.get('isp')?.setValueAtTime(1, t); if (headNode && !offline) headNode.gain.setTargetAtTime(dbLinA(headDb + activeMonitorMakeupDb(mastered)), t, 0.04); } };
  }
  // Le compresseur WebAudio ajoute un gain automatique d'environ +1,7 dB à ce réglage : on le retire.
  // Un écrêtage doux final garantit que les crêtes très rapides (6 voix à vel=127) ne dépassent jamais 0 dBFS.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2.5; limiter.knee.value = 0; limiter.ratio.value = 20;
  limiter.attack.value = 0.002; limiter.release.value = 0.2;
  const trim = ctx.createGain(); trim.gain.value = ctx.__native ? 0.92 : 0.82;
  const pre = ctx.createGain(); pre.gain.value = 0.5;
  const clip = ctx.createWaveShaper(); clip.curve = boostCurve(); try { clip.oversample = 'none'; } catch (_) {}
  limiter.connect(trim); trim.connect(pre); pre.connect(clip);
  return { input: limiter, output: clip, comp: limiter, worklet: false, stop(){disposeDspNode(limiter);disposeDspNode(trim);disposeDspNode(pre);disposeDspNode(clip);}, apply(mastered) { const t = ctx.currentTime; limiter.threshold.setValueAtTime(mastered ? -0.5 : -2.5, t); trim.gain.setValueAtTime(ctx.__native ? (mastered ? 1 : 0.92) : (mastered ? 0.95 : 0.82), t); if (headNode && !offline) headNode.gain.setTargetAtTime(dbLinA(headDb + activeMonitorMakeupDb(mastered)), t, 0.04); } };
}

// 3.26.2 : charge du moteur audio mesurée dans le garde-fou (voir worklets/pupitre-dsp.js). Interrogée une fois par
// seconde pendant la lecture. Une charge proche de 100 % veut dire que la tablette ne calcule plus le son assez vite :
// le tampon ne peut alors plus rien rattraper, il faut alléger (Préparer, moins de salles ou d'effets).
const loadState = { now: null, avg: null, peak: 0, high: 0, polls: 0, contextId: null, warned: false };
let loadPollAt = 0;
function noteRenderLoad(c, d) {
  if (c !== ctx || !d || !(d.wall > 200)) return;
  let est = d.busy / d.wall;
  // une attente par paquet est comptée comme un bloc de calcul : correction selon le nombre de blocs par paquet
  const B = Math.round((c.baseLatency || 0) * c.sampleRate / 128);
  const fix = v => B >= 4 ? (v * B - 1) / (B - 1) : v;
  est = Math.max(0, Math.min(1.5, fix(est)));
  const peak = Math.max(est, Math.max(0, Math.min(1.5, fix(d.peak || 0))));
  loadState.contextId = contextId(c);
  loadState.now = est; loadState.avg = loadState.avg == null ? est : loadState.avg * 0.8 + est * 0.2;
  loadState.peak = Math.max(loadState.peak, peak); loadState.polls++;
  loadState.high = est >= 0.9 ? loadState.high + 1 : 0;
  loadState.over80 = est >= 0.8 ? (loadState.over80 || 0) + 1 : 0;
  if (autoLightAllowed() && !lightAuto && transport.playing && loadState.over80 >= 3) {
    lightAuto = true; applyLight();
    document.dispatchEvent(new CustomEvent('audio-light', { detail: { load: est } }));
  }
  if (transport.playing && loadState.high >= 4 && !loadState.warned) {
    loadState.warned = true;
    document.dispatchEvent(new CustomEvent('audio-overload', { detail: { load: est } }));
  }
}
// 3.26.26 : réserve automatique. Le garde-fou (−1 dBFS) rattrape les crêtes, mais s'il travaille sans cesse le son
// paraît écrasé (surtout en moteur natif, où c'est un compresseur WebAudio). On mesure sa plus forte réduction chaque
// seconde ; au-delà de 1 dB, le niveau envoyé au garde-fou baisse par petits pas (−6 dB au plus) ; après 10 s calmes,
// il remonte de 0,5 dB. Un simple gain : aucun calcul audio en plus. Lecture en direct seulement (l'export a sa finition).
let headNode = null, headDb = 0, autoHead = true, headWorst = 0, headAt = 0, headCalm = 0;
export function setAutoHeadroom(on) { autoHead = !!on; if (!autoHead) { headDb = 0; headCalm = 0; if (headNode && ctx && !offline) headNode.gain.setTargetAtTime(1, ctx.currentTime, 0.2); } }
export const headroomDb = () => headDb;
function headroomWindow(worst) {
  if (!autoHead || offline || (!transport.playing && active.size === 0) || !headNode) return;
  const before = headDb;
  if (worst > 1) { headDb = Math.max(-6, headDb - (worst > 3 ? 1.5 : 0.75)); headCalm = 0; }
  else if (worst < 0.3) { if (++headCalm >= 10 && headDb < 0) { headDb = Math.min(0, headDb + 0.5); headCalm = 0; } }
  else headCalm = 0;
  if (headDb !== before) { try { headNode.gain.setTargetAtTime(dbLinA(headDb), ctx.currentTime, 0.4); } catch (_) { /* contexte fermé */ } stats.headroomDb = headDb; }
}
function pollHeadroom() {
  if (!safety || offline) return;
  if (safety.comp) {
    headWorst = Math.max(headWorst, -(safety.comp.reduction || 0));
  } else if (safety.nativeTp && (transport.playing || active.size > 0)) {
    if (typeof safety.input?.reduction === 'number') {
      headWorst = Math.max(headWorst, -(safety.input.reduction || 0));
    } else {
      const mastered = activeMastering().some(f => f.on !== false && f.type === 'mlimit');
      const effPeak = masterLevel() * dbLinA(headDb + activeMonitorMakeupDb(mastered));
      const thresh = mastered ? 0.92 : 0.82;
      if (effPeak > thresh) headWorst = Math.max(headWorst, 20 * Math.log10(effPeak / thresh));
    }
  } else {
    return; // garde-fou en worklet : mesure envoyée avec la charge
  }
  const t = performance.now(); if (t - headAt < 1000) return; headAt = t;
  const w = headWorst; headWorst = 0; headroomWindow(w);
}
export function injectHeadroomForTests(worst) { headroomWindow(worst); }
function pollRenderLoad() {
  const t = performance.now();
  if (t - loadPollAt < 1000 || !safety || !safety.port || offline) return;
  loadPollAt = t;
  try { safety.port.postMessage('load'); } catch (_) { /* contexte fermé */ }
}
// { now, avg, peak } en fraction du temps réel (null tant que rien n'a été mesuré)
export function renderLoad() {
  if(ctx?.__native&&!offline){const s=ctx.engineStats();return {now:s.load??null,avg:s.load??null,peak:null,estimated:false,contextId:contextId(ctx),source:'native',xruns:s.xruns??null,reconnects:s.reconnects??0};}
  const r = x => x == null ? null : Math.round(x * 1000) / 1000;
  return { now: r(loadState.now), avg: r(loadState.avg), peak: r(loadState.peak), polls: loadState.polls, contextId: loadState.contextId, estimated: true };
}
export function injectRenderLoadForTests(d) { if (ctx && !offline) noteRenderLoad(ctx, d); } // tests
function resetRenderLoad(keepPeak = false) { loadState.now = null; loadState.avg = null; loadState.high = 0; loadState.warned = false; if (!keepPeak) { loadState.peak = 0; loadState.polls = 0; } }

// ---------- Adaptation d’écoute des haut-parleurs ----------
// Legacy speakerBoost values cannot restore harmonic generation or compression.
let spkMode='auto',speakerConfig={profile:'source',amount:.5};
export function setSpeakerMode(m){spkMode=['auto','on','off'].includes(m)?m:'auto';if(ctx&&!offline)wireOutput();}
export function speakerActive(){return spkMode!=='off'&&outRoute==='speaker';}
export function setSpeakerMonitor(config){speakerConfig={profile:['clarity','s8u'].includes(config?.profile)?config.profile:'source',amount:Math.max(0,Math.min(1,Number.isFinite(+config?.amount)?+config.amount:.5))};if(spk?.apply)spk.apply(speakerConfig);if(ctx&&!offline)wireOutput();}
export function speakerMonitorInfo(){return{...speakerConfig,route:outRoute,active:!offline&&speakerActive()&&speakerConfig.profile!=='source'&&speakerConfig.amount>0,...(spk?.info?.()||{}),calibrated:false};}
function makeSpeaker(){return speakerMonitor(ctx,speakerConfig);}
// Retained export for host parity tests and old callers; no harmonic bass path.
export function makePresenceSpeaker(context=ctx){return speakerMonitor(context,{profile:'source',amount:0});}

// master → [haut-parleur] → garde-fou → sortie
function wireOutput() {
  if (!ctx || !outBus || !safety) return;
  try { outBus.disconnect(); } catch (_) { /* rien */ }
  const want = !offline && speakerActive();
  if (want && !spk) spk = makeSpeaker();
  if (!want && spk) { spk.dispose?.();spk.nodes.forEach(n => { try { n.disconnect(); } catch (_) {} });spk = null; }
  if (spk) { outBus.connect(spk.input); spk.output.connect(headNode || safety.input); } else outBus.connect(headNode || safety.input);
  applySafety();
}
// Le module de traitement est arrivé après la création du moteur : le garde-fou et le limiteur de mastering passent au worklet
function upgradeOutput() {
  if (!ctx || offline || !outBus) return;
  const old = safety;
  safety = makeSafety();
  safety.output.connect(ctx.destination);
  watch(ctx,'@master','afterSafety',safety.output);
  if (headNode) { try { headNode.disconnect(); } catch (_) { /* rien */ } headNode.connect(safety.input); }
  old.stop();
  applySafety(); wireOutput();
  if (rackIsFinish || activeMastering().some(f => f.type === 'mlimit')) wireMastering();
  // 3.19.0 : la résonance accordée attend le module de traitement
  Object.entries(buses).forEach(([id, b]) => { if (trackAmb[id] && trackAmb[id].shape.reso && !b.resoSend) wireTone(b, id); });
}
export function masteringActive() { return activeMastering().some(f => f.on !== false); }

// ---------- Mesure du volume (LUFS, d'après la norme EBU R128 / ITU-R BS.1770) ----------
// Pondération K (deux filtres), puis énergie moyenne sur ~0,4 s (momentané) ; le court terme (3 s)
// et l'intégré (depuis le début de la lecture, avec les seuils de la norme) sont calculés à la lecture.
let loud = null;
export function loudnessMeter() {
  if (!ctx || offline) return null;
  if (!loud) {
    const k1 = ctx.createBiquadFilter(), k2 = ctx.createBiquadFilter(), sp = ctx.createChannelSplitter(2);
    k1.type = 'highshelf'; k1.frequency.value = 1681; k1.gain.value = 4; // pré-filtre « tête »
    k2.type = 'highpass'; k2.frequency.value = 38; k2.Q.value = -6.015; // filtre RLB (Q linéaire 0.5003 = -6.015 dB en WebAudio)
    const size = ctx.sampleRate > 60000 ? 32768 : 16384;
    const an = [0, 1].map(() => { const a = ctx.createAnalyser(); a.fftSize = size; return a; });
    const pk = [0, 1].map(() => { const a = ctx.createAnalyser(); a.fftSize = 2048; return a; });
    const sp2 = ctx.createChannelSplitter(2);
    master.connect(k1); k1.connect(k2); k2.connect(sp); sp.connect(an[0], 0); sp.connect(an[1], 1);
    master.connect(sp2); sp2.connect(pk[0], 0); sp2.connect(pk[1], 1);
    const buf = new Float32Array(size), pbuf = new Float32Array(2048);
    let hist = [], blocks = [], peakHold = 0, peakAt = 0;
    loud = {
      reset() { hist = []; blocks = []; peakHold = 0; },
      read() {
        const now = performance.now();
        let e = 0, peak = 0;
        // 3.29.25 : moteur natif : énergie et crête calculées par le moteur (64 Kio de moins par lecture et par canal)
        an.forEach(a => { const L = a.levels?.(size); if (L) { e += L.meanSquare; return; } a.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < size; i++) s += buf[i] * buf[i]; e += s / size; });
        pk.forEach(a => { const L = a.levels?.(2048); if (L) { if (L.peak > peak) peak = L.peak; return; } a.getFloatTimeDomainData(pbuf); for (let i = 0; i < 2048; i++) { const v = Math.abs(pbuf[i]); if (v > peak) peak = v; } });
        // le volume général (écoute) est retiré : on mesure ce qui sera exporté
        const vol = Math.max(1e-4, master.gain.value);
        e /= vol * vol; peak /= vol;
        const lufs = e > 1e-10 ? -0.691 + 10 * Math.log10(e) : -Infinity;
        hist.push({ t: now, e }); while (hist.length && now - hist[0].t > 3000) hist.shift();
        const se = hist.reduce((a, b) => a + b.e, 0) / hist.length;
        if (transport.playing && lufs > -70) blocks.push(e);
        if (blocks.length > 20000) blocks.splice(0, 5000);
        let integ = -Infinity;
        if (blocks.length) {
          const mean = blocks.reduce((a, b) => a + b, 0) / blocks.length, rel = mean * 0.1; // seuil relatif −10 LU
          const kept = blocks.filter(b => b >= rel);
          if (kept.length) integ = -0.691 + 10 * Math.log10(kept.reduce((a, b) => a + b, 0) / kept.length);
        }
        if (peak >= peakHold || now - peakAt > 2500) { peakHold = peak; peakAt = now; }
        return { momentary: lufs, short: se > 1e-10 ? -0.691 + 10 * Math.log10(se) : -Infinity, integrated: integ, peak: 20 * Math.log10(Math.max(peakHold, 1e-6)) };
      },
    };
  }
  return loud;
}

// ---------- Roue de modulation ----------
// mode 'nuance' : volume et brillance ensemble (comme le CC1 des banques orchestrales) ;
// 'vibrato' : vibrato de plus en plus large ; 'filtre' : filtre résonant qui s'ouvre.
const busMod = {}; // id → { mode, value }
export const MOD_MODES = { nuance: 'Nuance', vibrato: 'Vibrato', filtre: 'Filtre' };
// Chaîne de la roue de modulation, créée seulement quand elle agit : roue au maximum en mode nuance ou à zéro en
// vibrato = rien à faire. Le vibrato (délai modulé + oscillateur, coûteux) n'est ajouté qu'en mode vibrato.
// Avant 3.9, chaque piste traînait en permanence filtre + délai modulé + oscillateur (et 3 ms de retard).
function modChain(b, wantVib = false) {
  if (b.mod && (b.mod.vib || !wantVib)) return b.mod;
  const dest = b.pan || b.tap;
  if (!b.mod) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = BUTTERWORTH_LP_Q_DB;
    try { b.me.disconnect(); } catch (_) { /* rien */ }
    b.me.connect(lp); lp.connect(dest);
    const m = { lp, vib: null, lfoO: null, lfoG: null };
    m.stop = () => { try { if (m.lfoO) m.lfoO.stop(); } catch (_) { /* déjà */ } [m.lp, m.vib, m.lfoG].forEach(n => { try { if (n) n.disconnect(); } catch (_) { /* déjà */ } }); };
    b.mod = m;
  }
  if (wantVib && !b.mod.vib) {
    const m = b.mod;
    const vib = ctx.createDelay(0.05); vib.delayTime.value = 0.003;
    const lfoO = ctx.createOscillator(); lfoO.frequency.value = 5.4;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0;
    lfoO.connect(lfoG); lfoG.connect(vib.delayTime); lfoO.start();
    try { m.lp.disconnect(); } catch (_) { /* rien */ }
    m.lp.connect(vib); vib.connect(dest);
    Object.assign(m, { vib, lfoO, lfoG });
  }
  return b.mod;
}
const modNeutral = M => (M.mode === 'vibrato' ? M.value <= 0.001 : M.value >= 0.999);
function modTargets(mode, v) {
  if (mode === 'vibrato') return { gain: 1, freq: 20000, q: BUTTERWORTH_LP_Q_DB, depth: v * 0.0007 };
  if (mode === 'filtre') return { gain: 1, freq: 150 * Math.pow(2, v * 7), q: 4.5, depth: 0 };
  return { gain: 0.18 + 0.82 * v, freq: 500 * Math.pow(2, v * 5.3), q: BUTTERWORTH_LP_Q_DB, depth: 0 };
}
function applyMod(b, id, at, set) {
  if(trackExternal[id]||b.mark)return;
  const M = busMod[id];
  if (!M) return;
  const T = modTargets(M.mode, M.value);
  const now = ctx.currentTime;
  if (!b.mod && modNeutral(M)) { if (set && M.mode === 'nuance') b.me.gain.setTargetAtTime(T.gain, now, 0.02); return; }
  const m = modChain(b, M.mode === 'vibrato');
  if (set) {
    m.lp.frequency.setTargetAtTime(Math.min(20000, T.freq), now, 0.02);
    m.lp.Q.setTargetAtTime(T.q, now, 0.05);
    if (m.lfoG) m.lfoG.gain.setTargetAtTime(T.depth, now, 0.05);
    if (M.mode === 'nuance') b.me.gain.setTargetAtTime(T.gain, now, 0.02);
  }
}
function resonates(instrument) {
  if(!instrument||instrument.hybrid||instrument.drum||instrument.kit)return false;
  const meta=sampleMeta(instrument.sample);
  return ['keys','plucked'].includes(meta?.importRole)||
    /piano|kawai|harp|harpe|guitar|guitare/i.test(instrument.nom||'')||
    instrument.preset==='piano'&&!instrument.pack;
}
function sympathyState(b) {
  return b.sympState??=( {notes:new Map(),pedal:[]} );
}
function sympResonanceBus(b) {
  if (b.symp) return b.symp;
  const wet=ctx.createGain();
  wet.gain.value=0;
  const filters=[16,18,20].map(q=>{
    const bp=ctx.createBiquadFilter();bp.type='bandpass';bp.Q.value=q;
    bp.frequency.value=220;b.connect(bp);bp.connect(wet);return bp;
  });
  // Two quiet early reflections preserve the track's own expression, pan and mute.
  wet.connect(b.pre);
  const reflections=[];
  for(const [seconds,gain] of [[.017,.18],[.033,.11]]){
    const delay=ctx.createDelay(.06),level=ctx.createGain();
    delay.delayTime.value=seconds;level.gain.value=gain;
    wet.connect(delay);delay.connect(level);level.connect(b.pre);
    reflections.push(delay,level);
  }
  return b.symp={gain:wet.gain,nodes:[wet,...filters,...reflections],filters};
}
function scheduleSympathy(b, at) {
  const state=sympathyState(b), now=Math.max(at,ctx.currentTime);
  const pastTime=offline?now:ctx.currentTime;
  for(const [id,n]of state.notes)if(n.end<=pastTime)state.notes.delete(id);
  const past=state.pedal.findLast(p=>p.at<=pastTime);
  state.pedal=state.pedal.filter(p=>p.at>pastTime);
  if(past)state.pedal.unshift(past);
  const points=sympatheticChanges(state.notes,state.pedal,now);
  if(!b.symp&&!points.some(p=>p.gain>0))return;
  const sx=sympResonanceBus(b);
  holdGain(sx.gain,now);
  for(const f of sx.filters)holdGain(f.frequency,now);
  for(const point of points){
    sx.gain.setTargetAtTime(faithfulPlayback()?0:point.gain*Math.max(.35,strength('resonance')),point.at,point.gain?.023:.060);
    if(point.gain&&point.root!==null){
      const hz=Math.max(20,mtof(point.root));
      sx.filters.forEach((filter,i)=>filter.frequency.setTargetAtTime(Math.min(4200,hz*[1,1.4983,2][i]),point.at,.025));
    }
  }
}
function startSympatheticNote(v,instrument,midi,start,end,opts) {
  if(faithfulPlayback()||opts.trigger||opts._releaseSample||opts.reverse||!resonates(instrument))return;
  const b=buses[v.busId];
  if(!b||(!v.group&&!(v.end>0)))return;
  const state=sympathyState(b), gate={midi,start,end};
  state.notes.set(v,gate);
  const finish=at=>{
    if(buses[v.busId]!==b||!state.notes.has(v))return;
    gate.end=Math.min(gate.end,at);
    if(gate.end<=gate.start)state.notes.delete(v);
    scheduleSympathy(b,at);
  };
  v.stopSympathy=finish;
  for(const child of v.group||[])child.stopSympathy=at=>{
    if((v.group||[]).every(x=>x.end<=at||x.cancelled))finish(at);
  };
  scheduleSympathy(b,start);
}
export function setBusSustain(id,on,at=null,instId=null,variant=null,{sounds=true}={}) {
  if(!ctx||!id)return;
  const b=busFor(id), when=at??ctx.currentTime;
  const level=typeof on==='number'?Math.max(0,Math.min(1,on)):(on?1:0);
  const down=level>=0.2;
  const changed=!!b.sustainOn!==down;
  b.sustainOn=down;
  b.sustainLevel=level;
  const I=instId?inst(instId):null;
  if(!faithfulPlayback()&&(b.sympState||resonates(I))){
    const state=sympathyState(b);
    state.pedal=state.pedal.filter(p=>p.at!==when);
    state.pedal.push({at:when,down,level});state.pedal.sort((a,b)=>a.at-b.at);
    scheduleSympathy(b,when);
  }
  if(!changed||!I||!sounds)return;
  const trigger=down?'pedal':'pedal_up',name=sampleName(instId,variant);
  const anchor=pedalAnchor(sampleMeta(name),trigger);
  if(anchor)playNote(instId,anchor.midi,when+.005,1,Math.max(1/127,anchor.vel),
    {bus:id,variant,art:anchor.art,trigger,_releaseSample:true});
}
function exprBrightnessDb(v) {
  const x = Math.max(0, Math.min(1, Number(v) || 0));
  return x < 0.7 ? -1.2 * (1 - x / 0.7) : 1.6 * ((x - 0.7) / 0.3);
}
export function setBusExpression(id,v){if(ctx&&!offline){const b=busFor(id),value=Math.max(0,Math.min(1,v));b.ae.gain.setTargetAtTime(value,ctx.currentTime,.025);b.ret?.ae.gain.setTargetAtTime(value,ctx.currentTime,.025);if(!faithfulPlayback()&&!b.xbAuthored){exprNodes(b);b.xb.frequency.setTargetAtTime(2600,ctx.currentTime,.03);b.xb.gain.setTargetAtTime(exprBrightnessDb(value),ctx.currentTime,.035);}}}
export function setBusPressure(id,v){if(ctx&&!offline){const b=busFor(id),value=Math.max(0,Math.min(1,v));b.ce.gain.setTargetAtTime(value,ctx.currentTime,.025);b.ret?.ce.gain.setTargetAtTime(value,ctx.currentTime,.025);
 const at=ctx.currentTime;
 for(const voice of active)if(voice.busId===id)voice.pressureTimbre?.(value,at);
}}
export function setNotePressure(id,midi,v){if(ctx&&!offline){const value=Math.max(0,Math.min(1,v)),at=ctx.currentTime;
 for(const voice of active)if(voice.busId===id&&voice.midi===midi)voice.pressureTimbre?.(value,at);
}}
export function setBusPitch(id, value, rangeSemitones = 2) {
  if (!ctx || offline) return;
  const b = busFor(id);
  let created = false;
  if (!b.bend) {
    b.bend = ctx.createConstantSource();
    b.bend.offset.value = 0;
    b.bend.start();
    created = true;
  }
  if (created) {
    for (const voice of active) {
      if (voice.busId !== id || !voice.nodes) continue;
      for (const n of voice.nodes) {
        if (n && n.detune) {
          try {
            b.bend.connect(n.detune);
            (voice.cleanup ??= []).push({ disconnect: () => { try { b.bend.disconnect(n.detune); } catch (_) { /* ok */ } } });
          } catch (_) { /* ok */ }
        }
      }
    }
  }
  const norm = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0.5));
  const cents = (norm - 0.5) * 2 * (rangeSemitones || 2) * 100;
  const now = ctx.currentTime;
  try {
    b.bend.offset.cancelScheduledValues(now);
    b.bend.offset.setTargetAtTime(cents, now, 0.008);
  } catch (_) {
    b.bend.offset.value = cents;
  }
}
// Valeur de la roue jouée en direct (0 à 1)
export function setBusMod(id, value, mode) {
  if(ctx&&!offline&&(trackExternal[id]||buses[id]?.mark)){const b=busFor(id);busMod[id]={mode:'nuance',value:Math.max(0,Math.min(1,value))};b.mark?.liveMix(value);if(trackExternal[id])trackExternal[id].settings.mix=value;return;}
  const prev = busMod[id];
  busMod[id] = { mode: mode || (prev && prev.mode) || 'nuance', value: Math.max(0, Math.min(1, value)) };
  if (!ctx || offline) return;
  const b = busFor(id);
  if (prev && prev.mode === 'nuance' && busMod[id].mode !== 'nuance') b.me.gain.setTargetAtTime(1, ctx.currentTime, 0.03);
  applyMod(b, id, ctx.currentTime, true);
  if(busMod[id].mode==='nuance')for(const v of active)if(v.perfBus===id&&!v.cancelled&&v.end>ctx.currentTime)for(const update of v.perfControls||[])update(busMod[id].value);
}
export function setTrackModMode(id, mode) {
  if (busMod[id] && busMod[id].mode === mode) return;
  if (!busMod[id]) { busMod[id] = { mode, value: mode === 'vibrato' ? 0 : 1 }; return; }
  setBusMod(id, busMod[id].value, mode);
}

// Retouches de jeu propres à l'instrument et à la piste (attaque, relâchement, brillance, niveau)
function shapeFor(instrument, bus, o = null) {
  // 3.19.0 : une note peut porter le réglage de sa section (o.toneAt) ; une doublure, son volume et son attaque
  const V = instrument.voice, T = o && o.toneAt ? { ...TONE_DEF, ...o.toneAt } : bus ? trackTone[bus] : null;
  const lg = o && o.layGain, la = o && o.layAtt;
  if (!V && !T && !lg && !la) return null;
  return {
    bright: (V && V.bright || 0) + (T ? T.bright : 0),
    att: (V && V.att || 1) * (T ? Math.pow(2, T.att * 1.6) : 1) * (la || 1),
    rel: (V && V.rel || 1) * (T ? Math.pow(2, T.rel * 1.6) : 1),
    gain: (V && V.gain || 1) * (T ? Math.pow(10, T.gain / 20) : 1) * (lg || 1),
  };
}

// Automation programmée par le transport : param 'vol' | 'expr' | 'pan', set = saut immédiat sinon rampe linéaire
const controllerTouches=new Set();
export function beginControllerTouch(id,param){
 const key=id+':'+param;if(controllerTouches.has(key)||!ctx)return;controllerTouches.add(key);const b=busFor(id),now=ctx.currentTime;
 if(param==='emotion')return;
 if(param==='mod')b.mark?.cancel(now);
 const params=param==='mod'?[b.me.gain,b.mod?.lp.frequency,b.mod?.lp.Q,b.mod?.lfoG?.gain]:[param==='expr'?b.ae.gain:b.ce.gain,param==='expr'?b.ret?.ae.gain:b.ret?.ce.gain];
 for(const p of params)if(p){if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(now);else{p.cancelScheduledValues(now);p.setValueAtTime(p.value,now);}}
}
// 3.18.1 : moteur d'expression : volume (« xg ») et brillance (« xb », étagère d'aigus ; fréquence « xf » selon la
// famille, song.js) de la piste, entre l'expression et la pression ; créés seulement quand une courbe les utilise
// 3.29.34 : suivi du mixage automatique (« mx ») : gain propre, entre l'automation de volume et l'expression,
// créé seulement quand une piste en a un ; tes automations de volume restent à part
function mixNode(b) {
  if (b.mx) return b.mx;
  const mx = ctx.createGain();try { mx.gain.automationRate = 'k-rate'; } catch (_) {}
  try { b.av.disconnect(b.ae); } catch (_) { /* déjà débranché */ }
  b.av.connect(mx); mx.connect(b.ae); b.mx = mx; return mx;
}
function melodyCutNode(b) {
  if(b.mixCut)return b.mixCut;
  const source=mixNode(b);
  const filter=ctx.createBiquadFilter();
  filter.type='peaking';filter.frequency.value=2200;filter.Q.value=1.3;filter.gain.value=0;
  try { filter.gain.automationRate='k-rate'; } catch (_) {}
  source.disconnect(b.ae);source.connect(filter);filter.connect(b.ae);
  return b.mixCut=filter;
}
function exprNodes(b) {
  if (b.xg) return b;
  const xg = ctx.createGain(), xb = ctx.createBiquadFilter(); xb.type = 'highshelf'; xb.frequency.value = 2200; xb.gain.value = 0;
  // courbes lentes : une valeur par bloc de 128 échantillons suffit (inaudible). En « a-rate », un filtre dont le
  // gain suit une rampe recalcule ses coefficients à chaque échantillon : mesuré, 6 à 12 % du calcul d'un morceau
  try { xg.gain.automationRate = 'k-rate'; xb.gain.automationRate = 'k-rate'; xb.frequency.automationRate = 'k-rate'; } catch (_) { /* ancien navigateur */ }
  try { b.ae.disconnect(b.ce); } catch (_) { /* déjà débranché */ }
  b.ae.connect(xg); xg.connect(xb); xb.connect(b.ce);
  b.xg = xg; b.xb = xb;
  return b;
}
function automate(id, param, value, at, set, instId, variant) {
  if(!offline&&controllerTouches.has(id+':'+param))return;
  const b = busFor(id);
  if(trackExternal[id]&&!b.mark)markGraphFor(inst(trackExternal[id].instId),id,trackExternal[id].settings);
  // 3.19.0 : ambiance d'une section (changement programmé) et fins de phrase qui s'envolent dans la salle
  if(param==='emotion'){b.cinema?.apply(value,at,set?'start':'ramp');return;}
  if(param==='fxLane'){
    const i=lightRack(id).list.filter(f=>f.on!==false).findIndex(f=>f.id===value.id);
    if(b.rack?.[i])scheduleSet(b.rack[i],value.params,at,b.fxTouched??=new Set());
    return;
  }
  if(param==='pitch'){
    if(!b.bend){b.bend=ctx.createConstantSource();b.bend.offset.value=0;b.bend.start();}
    const p=b.bend.offset;
    if(set){p.cancelScheduledValues(at);p.setValueAtTime(value,at);}else p.linearRampToValueAtTime(value,at);
    return;
  }
  if (param === 'amb') { applyAmbAt(id, value, at); return; }
  if (param === 'sustain') { setBusSustain(id,value>=.5,at,instId,variant,{sounds:!set||value>=.5});return; }
  if (param === 'xr') {
    const x = swellNode(b);
    if (!x) return;
    const A = trackAmb[id], touched = A && !offline ? (A.touched || (A.touched = new Set())) : null;
    try { if (set) { x.gain.cancelScheduledValues(at); x.gain.setValueAtTime(value, at); } else x.gain.linearRampToValueAtTime(value, at); if (touched) touched.add(x.gain); } catch (_) { /* hors limites */ }
    return;
  }
  if (param === 'mixCut') {
    if(ctx.supports?.('studio45')&&stripSettings.get(id)?.dynamicKey)return;
    const gain=melodyCutNode(b).gain;
    if(set){gain.cancelScheduledValues(at);gain.setValueAtTime(value,at);}
    else gain.setTargetAtTime(value,at,.035);
    return;
  }
  if (param === 'mx') {
    const mx = mixNode(b);
    try { if (set) { mx.gain.cancelScheduledValues(at); mx.gain.setValueAtTime(value, at); } else mx.gain.linearRampToValueAtTime(value, at); } catch (_) { /* hors limites */ }
    return;
  }
  if (param === 'xg' || param === 'xb' || param === 'xf') {
    exprNodes(b);
    if (param === 'xb') b.xbAuthored = true;
    const prm = param === 'xg' ? b.xg.gain : param === 'xb' ? b.xb.gain : b.xb.frequency;
    try { if (set) { prm.cancelScheduledValues(at); prm.setValueAtTime(value, at); } else prm.linearRampToValueAtTime(value, at); } catch (_) { /* hors limites */ }
    return;
  }
  if(param==='mod'&&b.mark){b.mark.scheduleMix(value,at,set);return;}
  if (param === 'mod') {
    const M = busMod[id] || (busMod[id] = { mode: 'nuance', value });
    M.value = value;
    const T = modTargets(M.mode, value);
    const ramp = (prm, v) => { try { if (set) { prm.cancelScheduledValues(at); prm.setValueAtTime(v, at); } else prm.linearRampToValueAtTime(v, at); } catch (e) { /* hors limites */ } };
    // automation de la roue : la nuance seule ne demande que le volume d'expression
    if (M.mode === 'nuance' && !b.mod && value >= 0.999) { ramp(b.me.gain, T.gain); return; }
    const m = modChain(b, M.mode === 'vibrato');
    ramp(m.lp.frequency, Math.min(20000, T.freq)); ramp(m.lp.Q, T.q); if (m.lfoG) ramp(m.lfoG.gain, T.depth);
    if (M.mode === 'nuance') ramp(b.me.gain, T.gain);
    return;
  }
  const ret=b.ret;if(ret){const rp=param==='vol'?ret.av.gain:param==='expr'?ret.ae.gain:param==='pressure'?ret.ce.gain:param==='pan'?ret.pan.pan:null;if(rp){if(set){rp.cancelScheduledValues(at);rp.setValueAtTime(value,at);}else rp.linearRampToValueAtTime(value,at);}}
  const p = param === 'vol' ? b.av.gain : param === 'expr' ? b.ae.gain : param === 'pressure' ? b.ce.gain : b.pan ? b.pan.pan : null;
  if (!p) return;
  try {
    if (set) { p.cancelScheduledValues(at); p.setValueAtTime(value, at); } else p.linearRampToValueAtTime(value, at);
    // 3.30.3 : morphing spectral dynamique sur CC11/expression (brillance couplée au crescendo sur banques monocouches)
    if (param === 'expr' && !faithfulPlayback() && !b.xbAuthored) {
      exprNodes(b);
      const db = exprBrightnessDb(value);
      if (set) { b.xb.frequency.setValueAtTime(2600, at); b.xb.gain.cancelScheduledValues(at); b.xb.gain.setValueAtTime(db, at); }
      else b.xb.gain.linearRampToValueAtTime(db, at);
    }
  } catch (e) { /* valeur hors limites */ }
}
function resetSympathy(b,now) {
  if(b.sympState){b.sympState.notes.clear();b.sympState.pedal=[];}
  if(b.symp){holdGain(b.symp.gain,now);b.symp.gain.setTargetAtTime(0,now,.04);}
}
function resetAutomation() {
  controllerTouches.clear();
  if (!ctx || offline) return;
  const now = ctx.currentTime;
  resetAmbiance(now);
  Object.values(buses).forEach(b => { b.sustainOn=false; if (b.xr) { b.xr.gain.cancelScheduledValues(now); b.xr.gain.setTargetAtTime(1, now, 0.05); } resetSympathy(b,now); });
  Object.entries(buses).forEach(([id, b]) => {
    [b.av && b.av.gain, b.ae && b.ae.gain,b.ce && b.ce.gain,b.ret?.av.gain,b.ret?.ae.gain,b.ret?.ce.gain].forEach(p => { if (p) { p.cancelScheduledValues(now); p.setTargetAtTime(1, now, 0.03); } });
    if (b.xg) { b.xg.gain.cancelScheduledValues(now); b.xg.gain.setTargetAtTime(1, now, 0.03); b.xb.gain.cancelScheduledValues(now); b.xb.gain.setTargetAtTime(0, now, 0.03); b.xbAuthored = false; }
    b.cinema?.reset();
    if(b.bend){b.bend.offset.cancelScheduledValues(now);b.bend.offset.setTargetAtTime(0,now,.01);}
    if(b.fxTouched?.size){for(const p of b.fxTouched)p.cancelScheduledValues(now);b.fxTouched.clear();updateRack(b.rack||[],lightRack(id).list);}
    if (b.mixCut) { b.mixCut.gain.cancelScheduledValues(now); b.mixCut.gain.setTargetAtTime(0,now,.03); }
    if (b.mx) { b.mx.gain.cancelScheduledValues(now); b.mx.gain.setTargetAtTime(1, now, 0.03); }
    if (b.pan) { b.pan.pan.cancelScheduledValues(now); b.pan.pan.setTargetAtTime(busParams[id] ? busParams[id].pan || 0 : 0, now, 0.03); }
    b.mark?.reset();
    if (b.mod) { [b.mod.lp.frequency, b.mod.lp.Q, b.mod.lfoG && b.mod.lfoG.gain].forEach(p => { if (p) p.cancelScheduledValues(now); }); applyMod(b, id, now, true); }
  });
}
const meterBuf = new Float32Array(512);
// Niveau d'une piste (0 à 1) pour les vu-mètres
export function busLevel(id) {
  const b = buses[id];
  if (!b || offline) return 0;
  if (!b.meter) { b.meter = ctx.createAnalyser(); b.meter.fftSize = 512; b.out.connect(b.meter); }
  // 3.29.25 : moteur natif : crête calculée par le moteur, tous les vu-mètres de l'image en un seul appel
  const L = b.meter.levels?.(512); if (L) return L.peak;
  b.meter.getFloatTimeDomainData(meterBuf);
  let pk = 0;
  for (let i = 0; i < meterBuf.length; i++) { const a = Math.abs(meterBuf[i]); if (a > pk) pk = a; }
  return pk;
}
let masterMeter = null;
export function masterLevel() {
  if (!ctx || !master) return 0;
  if (!masterMeter) { masterMeter = ctx.createAnalyser(); masterMeter.fftSize = 512; master.connect(masterMeter); }
  const L = masterMeter.levels?.(512); if (L) return L.peak;
  masterMeter.getFloatTimeDomainData(meterBuf);
  let pk = 0;
  for (let i = 0; i < meterBuf.length; i++) { const a = Math.abs(meterBuf[i]); if (a > pk) pk = a; }
  return pk;
}
// 3.30.1 : spectre log-fréquence temps réel (30 Hz..18 kHz) — C++ RealFFT 512 pts sur moteur natif (< 30 µs)
const specTimeBuf = new Float32Array(256);
export function masterSpectrum(bins = 48) {
  if (!ctx || !master || offline) return null;
  if (!masterMeter) { masterMeter = ctx.createAnalyser(); masterMeter.fftSize = 512; master.connect(masterMeter); }
  try {
    if (ctx.__native && typeof masterMeter.spectrum === 'function') {
      const dbBins = masterMeter.spectrum(bins);
      if (dbBins && dbBins.length) {
        const out = new Float32Array(dbBins.length);
        for (let i = 0; i < dbBins.length; i++) out[i] = Math.max(0, Math.min(1, (dbBins[i] + 72) / 68));
        return out;
      }
    }
    if (typeof masterMeter.getFloatFrequencyData === 'function' && !ctx.__native) {
      const fd = new Float32Array(masterMeter.frequencyBinCount);
      masterMeter.getFloatFrequencyData(fd);
      const out = new Float32Array(bins), sr = ctx.sampleRate || 48000, nyq = sr * 0.5;
      for (let i = 0; i < bins; i++) {
        const f = 20 * Math.pow(1000, i / Math.max(1, bins - 1));
        const idx = Math.max(0, Math.min(fd.length - 1, Math.round((f / nyq) * (fd.length - 1))));
        out[i] = Math.max(0, Math.min(1, (fd[idx] + 90) / 84));
      }
      return out;
    }
    masterMeter.getFloatTimeDomainData(specTimeBuf);
    const out = new Float32Array(bins), N = specTimeBuf.length, sr = ctx.sampleRate || 48000;
    for (let i = 0; i < bins; i++) {
      const f = 20 * Math.pow(1000, i / Math.max(1, bins - 1));
      const w = (2 * Math.PI * f) / sr;
      let re = 0, im = 0;
      for (let n = 0; n < N; n += 2) {
        const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / (N - 1));
        const x = specTimeBuf[n] * win;
        re += x * Math.cos(w * n);
        im -= x * Math.sin(w * n);
      }
      const mag = Math.hypot(re, im) / (N * 0.25);
      const db = 20 * Math.log10(Math.max(1e-5, mag));
      out[i] = Math.max(0, Math.min(1, (db + 72) / 68));
    }
    return out;
  } catch (_) { return null; }
}
let diagnosticMeter=null;
export function stereoCorrelation(){
 if(!ctx||offline||!master)return null;
 if(diagnosticMeter?.source!==master)signalLevels();
 const {analysers,buffers}=diagnosticMeter;
 analysers.forEach((a,i)=>{buffers[i].fill(0);a.getFloatTimeDomainData(buffers[i]);});
 const [l,r]=buffers;let ll=0,rr=0,lr=0;
 for(let i=0;i<l.length;i++){ll+=l[i]*l[i];rr+=r[i]*r[i];lr+=l[i]*r[i];}
 return Math.min(ll,rr)<1e-8?null:Math.max(-1,Math.min(1,lr/Math.sqrt(ll*rr)));
}
export function signalLevels(){
 if(!ctx||!master||offline)return null;
 if(diagnosticMeter?.source!==master){
  if(diagnosticMeter){try{diagnosticMeter.source.disconnect(diagnosticMeter.splitter);diagnosticMeter.splitter.disconnect();}catch(_){}}
  const splitter=ctx.createChannelSplitter(2),analysers=[ctx.createAnalyser(),ctx.createAnalyser()];master.connect(splitter);analysers.forEach((a,i)=>{a.fftSize=1024;splitter.connect(a,i);});diagnosticMeter={source:master,splitter,analysers,buffers:[new Float32Array(1024),new Float32Array(1024)]};
 }
 const channels=diagnosticMeter.analysers.map((a,i)=>{const L=a.levels?.(1024);if(L)return{peak:L.peak,rms:Math.sqrt(L.meanSquare)};const d=diagnosticMeter.buffers[i];a.getFloatTimeDomainData(d);let peak=0,sum=0;for(const x of d){peak=Math.max(peak,Math.abs(x));sum+=x*x;}return{peak,rms:Math.sqrt(sum/d.length)};});return{channels,peak:Math.max(...channels.map(c=>c.peak)),rms:Math.sqrt(channels.reduce((n,c)=>n+c.rms*c.rms,0)/2),windowFrames:1024,sampleRate:ctx.sampleRate,truePeak:false};
}
export function releaseSignalMeter(){if(!diagnosticMeter)return;try{diagnosticMeter.source.disconnect(diagnosticMeter.splitter);diagnosticMeter.splitter.disconnect();}catch(_){}diagnosticMeter=null;}
export function setMix(m) {
  mix = m || {};
  if (!ctx || offline) return;
  Object.entries(buses).forEach(([id, g]) => g.gain.setTargetAtTime(gainOf(id)*groupGainForTrack(id), ctx.currentTime, 0.03));
}
// Variantes de son choisies dans le projet (instrument → variante)
export function getVariants(){return {...variants};}
export function setVariants(map) { variants = map || {}; }
let dryBus, chain, master;
let currentFx = normalizeFx(null);
let currentBpm = 84;
const waves = {};
let noiseBuf = null;
const active = new Set();

export function audioCtx() { return ctx; }
let offline = false,isolated=false;

// ---------- Sortie audio ----------
// Bluetooth : le casque réclame des paquets réguliers. Avec un petit tampon (latence minimale),
// le moindre retard crée des trous : grésillements. En mode « stable », le tampon est plus grand.
let tabletProfile=false;
// 3.26.2 : WebView Android → tampon demandé en secondes (voir output-buffer.js) ; forçable pour les tests
let androidOut = typeof navigator !== 'undefined' && isAndroidAgent(navigator.userAgent);
let outMode = 'auto';        // 'auto' | 'rapide' | 'stable'
let outRoute = 'speaker';    // 'speaker' | 'wired' | 'bluetooth' (donné par l'appli Android)
let ctxHint = null;
const clockHealth=new AudioClockHealth(),contextIds=new WeakMap(),softResynced=new WeakSet();
let contextSequence=0,routeResetPending=false;
function contextId(c){if(!c)return null;if(!contextIds.has(c))contextIds.set(c,++contextSequence);return contextIds.get(c);}
const recoveryLog=[];
const driftNotified=new WeakSet();
const discontinuityGuard=new ClockDiscontinuityGuard();
async function resyncOutput(c,reason='Dérive de l’horloge audio'){
 if(softResynced.has(c)||ctx!==c||offline||rec||hiddenAt||document.visibilityState==='hidden'||c.state!=='running')return;
 softResynced.add(c);
 const event={at:new Date().toISOString(),contextId:contextId(c),reason,action:'pause-and-recreate'};
 recoveryLog.push(event);
 if(recoveryLog.length>20)recoveryLog.shift();
 document.dispatchEvent(new CustomEvent('audio-recovery-pause'));
 // Stop first so no future tick or pending note can add to the old stream.
 transport.stop();
 document.dispatchEvent(new CustomEvent('pupitre-pause'));
 try{
  resetContext();
  event.newContextId=contextId(ctx);
  document.dispatchEvent(new CustomEvent('audio-error',{detail:'Lecture mise en pause : sortie audio désynchronisée. Appuie sur Lecture pour reprendre.'}));
 }catch(error){
  event.error=error.message;
  document.dispatchEvent(new CustomEvent('audio-error',{detail:'Sortie audio interrompue : '+error.message}));
 }
}
export function reinitializeAudioOutput(){
 if(offline||rec)throw Error('Arrête l’enregistrement ou le rendu avant de réinitialiser la sortie.');
 if(!ctx){ensureAudio();return;}
 resetContext();
}
// Mode économie (appareil modeste) : tampon « équilibré », un peu plus grand que le minimum, qui évite
// les craquements quand le processeur est chargé ; le décalage au clavier reste à peine perceptible.
let preferBalanced = false;
// avance de programmation des notes : plus large sur les appareils modestes (le fil principal peut être pris un moment)
// Avance de programmation des notes. Elle grandit d'elle-même quand le fil principal prend du retard (geste lourd,
// chargement, téléphone lent) puis redescend doucement : le morceau ne bégaie pas pendant qu'on manipule l'appli.
let laExtra = 0, laLastTick = 0;
const schedulerHealth={pressureWaits:0,ticks:0,lateEvents:0,missedEvents:0,maxTickGapMs:0,maxLatenessMs:0};
// 3.29.25 : moteur natif : les notes sont programmées 0,5 s à l'avance (au lieu de 0,22 à 0,3 s). Le moteur les joue à
// l'échantillon près quel que soit le fil de l'interface : une pause de celui-ci (598 ms mesurées sur la tablette) ne fait
// plus taire la musique. Une modification pendant la lecture s'entend un peu plus tard ; l'arrêt reste immédiat.
const NATIVE_AHEAD = 0.5;
// 3.29.27 : séquenceur à longue avance du moteur natif. Appli en arrière-plan ou écran éteint (le fil de l'interface
// n'est plus réveillé que de loin en loin), les notes sont confiées au moteur 6 s à l'avance ; après un gel de l'interface,
// l'avance grandit jusqu'à 3 s puis redescend. Les notes ainsi confiées ne sont pas figées : une modification, un
// changement de tempo ou un saut les reprend au-delà de 0,5 s (voir transport.rewindTo).
const NATIVE_HIDDEN_AHEAD = 6, NATIVE_STALL_MAX = 3;
let pageHidden = typeof document !== 'undefined' && !!document.hidden;
const nativeLong = () => !!(ctx?.__native && !offline && !rec);
const lookAhead = () => (ctx?.__native && !offline ? (pageHidden && nativeLong() ? NATIVE_HIDDEN_AHEAD : NATIVE_AHEAD) : preferBalanced ? 0.3 : 0.22) + laExtra + (ctx && !offline ? bufferLookAhead(ctxHint, ctx.baseLatency) : 0);
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  pageHidden = !!document.hidden;
  // avant que l'interface ne s'endorme : remplir tout de suite l'avance longue
  if (pageHidden && transport.playing && nativeLong()) { sequencerStats.hiddenFills++; transport.tick(); }
});
const sequencerStats = { hiddenFills: 0, rewinds: 0, cancelled: 0, maxAheadS: 0 };
export function sequencerInfo() { return { ...sequencerStats, hidden: pageHidden, native: nativeLong(), aheadS: ctx ? +lookAhead().toFixed(3) : 0 }; }
export function setPageHiddenForTest(on) { pageHidden = !!on; }
export function transportVoicesForTest() { return [...active, ...auxActive].filter(v => v.transportAt != null && !v.cancelled).map(v => ({ at: v.transportAt, midi: v.midi, inst: v.instId })); }
let transportTag = null; const transportClicks = [];
// Retire les notes (et clics) de la lecture programmés après `after` ; renvoie leur nombre
function cancelTransportAfter(after) {
  if (!ctx) return 0;
  const now = ctx.currentTime; let n = 0;
  for (const v of [...active, ...auxActive]) {
    if ((v.cancelled&&v.retiringAt==null) || !(v.transportAt > after)) continue;
    n++; v.noteRelease?.cancelIfUnstarted?.(now); v.cancelled = true;
    for (const x of v.nodes || []) try { x.stop(now); } catch (_) { /* pas démarrée */ }
    try { holdGain(v.out.gain, now); v.out.gain.setValueAtTime(0, now); } catch (_) { /* voix terminée */ }
    dropVoice(v); auxActive.delete(v);
  }
  for (let i = transportClicks.length - 1; i >= 0; i--) { const c = transportClicks[i]; if (c.at <= now) { transportClicks.splice(i, 1); continue; } if (c.at > after) { try { c.o.stop(now); } catch (_) {} try { c.g.disconnect(); } catch (_) {} transportClicks.splice(i, 1); n++; } }
  sequencerStats.cancelled += n;
  return n;
}
// Defer distant events under pressure. Keep the current chord atomic and
// preserve the full background window when Android throttles timers.
function deferForVoices(delay,used,cap,hidden,sameBeat){
 if(hidden||sameBeat)return false;
 const horizon=used>=cap*.9 ? .12 : used>=cap*.75 ? .32 : used>=cap*.60 ? .65 : Infinity;
 return delay>horizon;
}
function trackTickGap() {
  const now = performance.now();schedulerHealth.ticks++;
  if (laLastTick) {
    markDuration('scheduler.gap',laLastTick);schedulerHealth.maxTickGapMs=Math.max(schedulerHealth.maxTickGapMs,now-laLastTick);
    const gap = (now - laLastTick) / 1000;
    if (gap > 0.09) laExtra = Math.min(ctx?.__native ? NATIVE_STALL_MAX : 0.6, Math.max(laExtra, gap * (ctx?.__native ? 2.5 : 1.4)));
    else laExtra = Math.max(0, laExtra - 0.0015);
  }
  laLastTick = now;
}
export function setLowPowerAudio(on) { preferBalanced = !!on; if (ctx && !offline && !rec && !transport.playing && !active.size && ctxHint !== wantedHint()) resetContext(); }
// 3.26.27 : garde de stabilité. En mode Automatique sur Android, des coupures mesurées pendant la lecture (compteur de
// trous du navigateur quand la WebView le donne, sinon horloge audio irrégulière) font passer le tampon de 100 à 170 ms,
// appliqué à l'arrêt de la lecture (jamais en plein morceau) et retenu dans les réglages. Déjà à 170 ms : lecture légère.
let stableAuto = false, stablePending = false, stableGuard = { key: null, base: null };
let keyboardOutput = false, keyboardSafe = false;
export const autoStableActive = () => stableAuto;
function stabilityGuard(c, clock) {
  if ((!transport.playing && !(keyboardOutput && active.size)) || offline || rec) return false;
  const pb = readPlaybackStats(c), key = contextId(c) + ':' + transport.id, nativeXruns = c.__native ? c.healthStats()?.xruns : null;
  const n = Number.isFinite(nativeXruns) ? nativeXruns : pb.supported && Number.isFinite(pb.underrunEvents) ? pb.underrunEvents : null;
  if (stableGuard.key !== key) { stableGuard = { key, base: n }; return false; }
  const under = n != null && stableGuard.base != null ? n - stableGuard.base : 0;
  if (!(under >= 2 || clock.status === 'unstable')) return false;
  if (outMode === 'auto' && androidOut && !stableAuto && ctxHint !== ANDROID_BUFFER_S.stable) {
    stableAuto = true; stablePending = true; stableGuard.base = n; stats.autoStable = { underruns: under, clock: clock.status };
    document.dispatchEvent(new CustomEvent('audio-stable', { detail: { underruns: under, clock: clock.status } }));
    return true;
  }
  // 3.26.28 : déjà 170 ms, ou tampon agrandi en attente de l'arrêt mais les coupures continuent pendant ce morceau :
  // lecture légère tout de suite (nouvelles notes plus légères, sans interruption)
  if (under >= 4 && (ctxHint === ANDROID_BUFFER_S.stable || stablePending) && autoLightAllowed() && !lightAuto) {
    lightAuto = true; applyLight(); stableGuard.base = n;
    document.dispatchEvent(new CustomEvent('audio-light', { detail: { load: loadState.now || 0.8, underruns: under } }));
  }
  return false;
}
// 3.29.5 : ouvrir ou fermer le clavier ne change plus le tampon de sortie. Changer de tampon oblige à recréer tout le
// moteur audio : bus, effets, salles, et surtout renvoi au moteur natif de chaque son déjà chargé (plus de 500 Mio
// pour un morceau chargé, par le pont Android). La 3.29.4 le faisait à chaque ouverture et fermeture du clavier :
// plusieurs dizaines de secondes de ralentissements, et l'appli figée sur toute note dont le son n'était pas revenu.
// « Faible latence » reste un choix explicite des Réglages.
function wantedHint() {
  return chooseLatencyHint({ mode: outMode === 'auto' && stableAuto ? 'stable' : outMode, keyboard: false, route: outRoute, android: androidOut, tablet: tabletProfile, lowPower: preferBalanced, heavy: heavyOut });
}
export function configureOutput({ mode, route, deviceModel, platform, autoStable, keyboard } = {}) {
  if (autoStable !== undefined) { stableAuto = !!autoStable; if (!stableAuto) { stablePending = false; keyboardSafe = false; } }
  if (keyboard !== undefined) keyboardOutput = !!keyboard;
  if(deviceModel!==undefined)tabletProfile=/\bSM-X90[06]/i.test(deviceModel);
  if(platform!==undefined)androidOut=platform==='android';
  if (mode) outMode = mode;
  const routeChanged = route && route !== outRoute;
  if (route) outRoute = route;
  if (routeChanged) keyboardSafe = false;
  if (ctx && !offline && (ctxHint !== wantedHint() || routeChanged)) {
    if (!rec && !transport.playing && !active.size) resetContext();
    else { routeResetPending = true; if (routeChanged) wireOutput(); }
  }
}
export function keyboardOutputInfo() {
  return { requested: keyboardOutput, safe: keyboardSafe, pending: routeResetPending || stablePending,
    requestedBufferMs: typeof ctxHint === 'number' ? Math.round(ctxHint * 1000) : null,
    bluetoothExtraLatencyMeasured: false, warmup: { ...keyboardWarmup } };
}
// Retard de la sortie (casque Bluetooth…) en secondes : sert à caler l'affichage sur ce qu'on entend
export function outputDelay() { return ctx ? Math.max(0, (ctx.baseLatency || 0) + (ctx.outputLatency || 0)) : 0; }
export function playbackStartDelay() { ensureAudio(); return transportStartLead(ctxHint, ctx.baseLatency); }
export function outputInfo() {
  return { keyboard:keyboardOutputInfo(),latencyScope:'engine estimate; physical key-to-sound latency and Bluetooth codec delay not measured',nativeGraph:nativeGraphInfo(),nativeStats:ctx?.__native?ctx.engineStats():null,contextId:contextId(ctx),needsRouteReset:routeResetPending,clock:clockHealth.snapshot(),playback:ctx&&!offline?readPlaybackStats(ctx):{supported:false},timestamp:ctx&&!offline?readOutputTimestamp(ctx):null,recoveries:recoveryLog.map(event=>({...event})),mode: outMode, autoStable: stableAuto, route: outRoute, stable: isStableHint(ctxHint),requestedLatencyHint:ctxHint,light:lightPlayback(),dspEngine:nativeDsp?'native':'worklet',platform:androidOut?'android':'other',requestedBufferMs:typeof ctxHint==='number'?Math.round(ctxHint*1000):null,baseLatencyMs:ctx?Math.round((ctx.baseLatency||0)*1000):0,renderLoad:renderLoad(),deviceProfile:tabletProfile?'tab-s8-ultra':'generic',latency: ctx ? Math.round(((ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * 1000) : 0, rate: ctx ? ctx.sampleRate : 0 };
}
// Recrée le moteur avec un autre tampon (les échantillons déjà chargés sont conservés)
function safeCloseContext(c) {
  if (!c || c.state === 'closed') return;
  try { Promise.resolve(c.close?.()).catch(() => {}); } catch (_) { /* déjà fermé */ }
}
function resetContext() {
  cancelKeyboardPreload();
  if(ctx)disposeMarkContext(ctx);
  try { transport.stop(); } catch (_) { /* rien en cours */ }
  active.forEach(v => { v.cancelled=true;try { (v.nodes || []).forEach(n => n.stop()); } catch (_) { /* voix finie */ } });
  active.clear();
  const old = ctx;
  ctx = null;routeResetPending=false;
  safeCloseContext(old);
  ensureAudio();
  document.dispatchEvent(new CustomEvent('audio-reset'));
}

// 3.18.4 : sortie de l'appli et retour. Sur la tablette, après un passage en arrière-plan, le contexte audio repris
// pouvait jouer saturé et craquant sur tous les instruments (sortie audio d'Android rendue puis reprise sous le
// contexte). Au départ, le contexte est mis en pause proprement ; au retour, il est recréé (les sons chargés restent).
let hiddenAt = 0;
export function audioSuspend() {
  if (!ctx || offline || rec || ctx.state === 'closed') return;
  hiddenAt = Date.now();
  try { Promise.resolve(ctx.suspend?.()).catch(() => {}); } catch (_) { /* déjà en pause ou fermé */ }
}
export function audioResume() {
  if (!ctx || offline || rec || !hiddenAt) return false;
  hiddenAt = 0;
  // 3.29.5 : moteur natif : simple reprise (le flux Android n'a pas été rendu ; la saturation au retour concernait
  // WebAudio). Recréer le moteur renvoyait tous les sons au retour de chaque passage en arrière-plan.
  if (ctx.__native && !routeResetPending && ctx.state !== 'closed') {
    try { Promise.resolve(ctx.resume?.()).catch(() => {}); const s = ctx.healthStats(); if (!s.failed && ctx.state === 'running') { stats.nativeResumes = (stats.nativeResumes || 0) + 1; return false; } } catch (_) { /* moteur perdu : recréé ci-dessous */ }
  }
  resetContext();
  stats.resumes = (stats.resumes || 0) + 1;
  return true;
}
export function ensureAudio() {
  if (offline) return ctx;
  if (!ctx || ctx.state === 'closed') {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = null;
    ctxHint = wantedHint();
    const nativeOpts={latencyHint:ctxHint};
    const webOpts={latencyHint:ctxHint,...(tabletProfile?{sampleRate:48000}:{})};
    if(nativeGraph&&!nativeGraphFailed&&nativeEngineAvailable()){
      try{ctx=new NativeAudioContext(nativeOpts);}catch(e){nativeGraphFailed=true;nativeGraphError=String(e.message||e);}
    }
    if(!ctx){try{ctx=new AC(webOpts);}catch(_){ctx=new AC();}}
    const native=ctx;
    if(native.__native)native.addEventListener('enginefailure',e=>queueMicrotask(()=>graphFailure(native,e.detail)));
    clockHealth.reset(contextId(ctx));
    try{build();}catch(e){
      if(!ctx.__native)throw e;const broken=ctx;ctx=null;nativeGraphFailed=true;nativeGraphError=String(e.message||e);safeCloseContext(broken);return ensureAudio();
    }
    if(ctx.__native)recoverableRetries=0;
    const c = ctx;
    loadDsp(c).then(ok => { if (ok && ctx === c && c.state !== 'closed' && !offline) upgradeOutput(); });
  }
  if (ctx.state === 'suspended' && !hiddenAt) {
    try { Promise.resolve(ctx.resume?.()).catch(() => {}); } catch (_) { /* contexte fermé entre-temps */ }
  }
  return ctx;
}

function build({ bypassConsole = false } = {}) {
  if(!offline){unwatch(ctx);Object.values(buses).forEach(b=>{b.cinema?.stop();clearOrphanDeadline(b);});}
  buses = {};
  busVoices = new Map();
  masterMeter = null;
  master = ctx.createGain();
  master.gain.value = masterVol;
  chain = createChain(ctx);
  // entrée du master : les pistes y arrivent, puis les effets du master, puis la console d'effets
  masterIn = ctx.createGain();
  dryBus = masterIn;
  masterRack = [];
  if (bypassConsole) masterIn.connect(master);
  else masterRack = buildRack(masterFx, masterIn, chain.input);
  masteringIn = ctx.createGain();
  sendMixBus = ctx.createGain();
  sendMixBus.connect(masteringIn);
  hfNode = makeHfComp(ctx, hfAmount());
  chain.output.connect(hfNode); hfNode.connect(masteringIn);
  masteringRack = buildRack(rackList(), masteringIn, master);
  loud = null;
  // Garde-fou de fin de chaîne : un mélange trop fort sature (craquements) au lieu de rester propre.
  outBus = ctx.createGain(); master.connect(outBus);
  spk = null;
  safety = makeSafety(); safety.output.connect(ctx.destination);
  if(!offline){
    watch(ctx,'@master','beforeRack',masterIn);
    watch(ctx,'@master','beforeConsole',chain.input);
    watch(ctx,'@master','beforeMastering',masteringIn);
    watch(ctx,'@master','afterMastering',master);
    watch(ctx,'@master','afterSafety',safety.output);
  }
  headNode = ctx.createGain(); headNode.gain.value = offline ? 1 : dbLinA(headDb); headNode.connect(safety.input);
  applySafety(); wireOutput();
  chain.setTempo(currentBpm);
  chain.apply(currentFx, { immediate: true });
  buildSends();
  // 3.29.25 / 3.30.1 : salle mesurée chargée en fond ; ne jamais reconstruire les convolveurs en pleine lecture
  if (stageMode === 'measured') {
    const c0 = ctx;
    prepareHall(c0).then(H => {
      if (!H || ctx !== c0 || offline || stageMode !== 'measured') return;
      const applyHall = () => { if (ctx === c0 && !offline && stageMode === 'measured') { resetStageZones(); loadSendIR(true); } };
      if (!transport.playing) applyHall();
      else {
        const onStop = ev => { if (!ev.detail?.playing) { document.removeEventListener('transport', onStop); applyHall(); } };
        document.addEventListener('transport', onStop);
      }
    });
  }

  waves.oboe = wave([1, 0.95, 1.0, 0.8, 0.62, 0.48, 0.32, 0.22, 0.14, 0.09, 0.05]);
  waves.clarinet = wave([1, 0.04, 0.62, 0.03, 0.38, 0.02, 0.22, 0.02, 0.12, 0.01, 0.06]);
  waves.bassoon = wave([1, 0.85, 0.72, 0.62, 0.5, 0.36, 0.26, 0.18, 0.11, 0.07]);
  waves.flute = wave([1, 0.18, 0.06, 0.03]);

  const len = ctx.sampleRate * 1;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
}

function wave(harmonics) {
  const real = new Float32Array(harmonics.length + 1);
  const imag = new Float32Array(harmonics.length + 1);
  harmonics.forEach((a, i) => { imag[i + 1] = a; });
  return ctx.createPeriodicWave(real, imag);
}

// Applique les réglages de la console d'effets (projet en cours)
export function applyFx(fx, opts = {}) {
  currentFx = normalizeFx(fx);
  if (chain) chain.apply(currentFx, opts);
}
export function getFx() { return currentFx; }

function setTempoFx(bpm) {
  currentBpm = bpm;
  if (chain) chain.setTempo(bpm);
  if (dlyNode && ctx) dlyNode.delayTime.setTargetAtTime(0.75 * 60 / bpm, ctx.currentTime, 0.05);
  // 3.26.31 : échos de banque calés sur le tempo
  if (ctx && !offline) Object.values(buses).forEach(b => { b.dfx?.retime?.(); b.dfxAlt?.forEach(g => g.retime?.()); });
  if (ctx) retimeRacks();
}

let masterVol = 0.9;
export function setVolume(v) {
  masterVol = v;
  if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
}

// ---------- Voix ----------

// Polyphonie maximale : au-delà, les voix les plus anciennes (d'abord celles qui s'éteignent) sont coupées en douceur
const DEFAULT_VOICES = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 4) ? 72 : 128;
let MAX_VOICES = DEFAULT_VOICES;
// Plafond explicite des voix ; le mode économie ne réduit plus ce plafond.
export function setVoiceLimit(n) { MAX_VOICES = n || DEFAULT_VOICES; }
// 3.26.6 : lecture légère (écoute seulement ; l'export et Préparer gardent tout). 32 voix au plus en direct : à la
// limite, la note remplacée est celle dont la fin (relâchement, réverbération de l'échantillon) a commencé le plus tôt,
// donc la plus faible ; et le piano « Réalisme » sans résonances sympathiques, vibrato réservé aux solistes.
// mode 'auto' : s'active pour la séance quand le moteur dépasse 80 % pendant 3 s de lecture.
export const LIGHT_VOICES = 24; // 3.26.8 : 32 → 24 (tablette encore à 85 % du temps réel à 30 voix)
let lightMode = 'auto', lightAuto = false;
const autoLightAllowed = () => lightMode === 'auto' && !faithfulPlayback();
const lightActive = () => !offline && (lightMode === 'on' || (autoLightAllowed() && lightAuto));
export function setLightPlayback(mode) { lightMode = ['on', 'off', 'auto'].includes(mode) ? mode : 'auto'; if (lightMode !== 'auto') lightAuto = false; applyLight(); }
export function lightPlayback() { return { mode: lightMode, active: lightActive(), auto: lightAuto, voices: LIGHT_VOICES }; }
let adaptiveVoiceCap = MAX_VOICES;
const voiceCap = () => {
  const base = lightActive() ? Math.min(MAX_VOICES, LIGHT_VOICES) : MAX_VOICES;
  return offline ? base : Math.min(base, Math.max(24, adaptiveVoiceCap));
};
const STEAL_FADE_SEC = 0.018;
const STEAL_STOP_PAD = 0.024;
// 3.29.41 : vol de voix musical — priorité : 1) fin imminente, 2) même hauteur déjà jouée sur la piste,
// 3) note déjà relâchée avec la plus faible énergie résiduelle, 4) note active la plus faible/ancienne
// en protégeant légèrement les basses fondamentales (midi < 48).
export function pickMusicalVictim(voices, now, { midi = null, busId = null, releasedOnly = false } = {}) {
  let best = null, bestScore = Infinity;
  for (const v of voices) {
    if (v.nodes === undefined && v.end === undefined) continue;
    const off = v.releasedAt ?? v.noteOff;
    const isReleased = off != null && off <= now && !v.ignoreNoteOff;
    if (releasedOnly && !isReleased) continue;
    const score=victimScore(v,now,midi!=null&&v.midi===midi&&(busId==null||busId===v.busId));
    if (score < bestScore) { bestScore = score; best = v; }
  }
  return best;
}
function fadeOutStolenVoice(victim, now) {
  recordCut(victim,'polyphonie globale',now);
  victim.endCause='voice_steal';
  if(!offline)recordNoteEnd(victim,'voice_steal',{at:now,outGain:victim.envelopeAt?.(now)??null});
  // Keep the sounding tail reachable by Stop, even after its slot is reassigned.
  if(victim.nodes?.length&&now>ctx.currentTime+.002){
    auxActive.add(victim);victim.retiringAt=now;
  }
  victim.end=Math.min(victim.end??Infinity,now+STEAL_STOP_PAD);
  releasePolyphony(victim);
  victim.stopSympathy?.(now);
  victim.cancelled = true;
  (victim.nodes || []).forEach(n => { try { n.stop(now + STEAL_STOP_PAD); } catch (_) { /* déjà arrêtée */ } });
  try { holdGain(victim.out.gain, now); victim.out.gain.linearRampToValueAtTime(0, now + STEAL_FADE_SEC); } catch (_) { /* voix terminée */ }
}
function stealFaintest(hint = null, allowActive = false) {
  const now = ctx.currentTime;
  let victim = pickMusicalVictim(active, now, { ...(hint || {}), releasedOnly: true });
  if ((!victim || !victim.nodes) && allowActive) victim = pickMusicalVictim(active, now, { ...(hint || {}), releasedOnly: false });
  if (!victim || !victim.nodes) return false;
  stats.stolen++; stats.lightStolen = (stats.lightStolen || 0) + 1; active.delete(victim);
  fadeOutStolenVoice(victim, now);
  return true;
}
// 3.31.0 / 5.5.5 : Polyphonie adaptative progressive pilotée par la charge DSP (évite les spirales xruns > 100 % et protège les notes tenues)
function updateAdaptivePolyphony(load) {
  if (offline || !Number.isFinite(load)) return;
  const minCap = Math.max(24, Math.round(MAX_VOICES * 0.3));
  if (load >= 1.0) {
    adaptiveVoiceCap = Math.max(minCap, adaptiveVoiceCap - 18);
    if (ctx && active.size > minCap) { for (let i = 0; i < 6 && active.size > minCap; i++) if (!stealFaintest(null, active.size > minCap + 8)) break; }
  } else if (load >= 0.85) {
    adaptiveVoiceCap = Math.max(minCap, adaptiveVoiceCap - 12);
    if (ctx && active.size > minCap) { for (let i = 0; i < 4 && active.size > minCap; i++) if (!stealFaintest()) break; }
  } else if (load >= 0.72) {
    adaptiveVoiceCap = Math.max(Math.round(MAX_VOICES * 0.55), adaptiveVoiceCap - 6);
    if (ctx && active.size > adaptiveVoiceCap) { for (let i = 0; i < 2 && active.size > adaptiveVoiceCap; i++) if (!stealFaintest()) break; }
  } else if (load < 0.58 && adaptiveVoiceCap < MAX_VOICES) {
    adaptiveVoiceCap = Math.min(MAX_VOICES, adaptiveVoiceCap + 6);
  }
}
// nombre de voix qui sonnent encore (tests, diagnostic des notes bloquées)
export function activeVoices() { return active.size; }
export function playbackHealthForTests() { return capturePlaybackHealth(); } // tests
// diagnostic : notes abandonnées parce que leur son est arrivé trop tard
const stats = { late: 0, stolen: 0 };
// 3.29.5 : garde de charge du moteur natif. Son horloge ne dérive pas quand il manque de temps : il coupe le son,
// puis, après des coupures répétées, il est abandonné pour WebAudio (tout le moteur recréé, bien plus lent). La garde
// agit avant : charge mesurée ≥ 80 % pendant 1,5 s avec des notes en cours, ou coupure mesurée → lecture légère
// automatique (écoute allégée, export intact). Lecture légère désactivée : délestage doux des queues + avertissement.
let nativeGuard={ctx:null,since:0,xruns:null,notified:false,trips:0,load:0};
function nativeLoadGuard(c){
 if(!c.__native)return;
 const s=c.healthStats(),now=performance.now(),x=Number.isFinite(s.xruns)&&s.xruns>=0?s.xruns:null;
 if(nativeGuard.ctx!==c)nativeGuard={ctx:c,since:0,xruns:x,notified:false,trips:nativeGuard.trips,load:0};
 const dx=x!=null&&nativeGuard.xruns!=null?Math.max(0,x-nativeGuard.xruns):0,load=Number(s.load)||0;nativeGuard.xruns=x;nativeGuard.load=load;
 if(!(transport.playing||active.size>0)){nativeGuard.since=0;updateAdaptivePolyphony(0);return;}
 updateAdaptivePolyphony(load);
 // 5.5.5 : si le flux natif subit de vrais xruns ou une charge >= 92 %, délester immédiatement queues puis voix faibles pour éviter les pics 4x et la dérive d'horloge.
 if((dx>=1||load>=.92)&&active.size>24){
  const allowActive=load>=1.05||dx>=2;
  for(let i=0;i<6&&active.size>24;i++)if(!stealFaintest(null,allowActive))break;
 }
 if(load>=.8){if(!nativeGuard.since)nativeGuard.since=now;}else nativeGuard.since=0;
 const sustained=!!nativeGuard.since&&now-nativeGuard.since>=1500;
 if(!sustained&&dx<4)return;
 if(autoLightAllowed()){if(!lightAuto){lightAuto=true;nativeGuard.trips++;applyLight();document.dispatchEvent(new CustomEvent('audio-light',{detail:{load:Math.max(load,.8),underruns:dx,native:true}}));}}
 else if((lightMode==='off'||faithfulPlayback())&&sustained&&!nativeGuard.notified){nativeGuard.notified=true;document.dispatchEvent(new CustomEvent('audio-overload',{detail:{load,native:true}}));}
}
export const nativeGuardInfo=()=>({load:nativeGuard.load,sustainedMs:nativeGuard.since?Math.round(performance.now()-nativeGuard.since):0,trips:nativeGuard.trips,warned:nativeGuard.notified});
// 3.31.0 : Instantané léger pour la jauge DSP / Voix / XRuns dans la barre haute
export function dspGaugeSnapshot() {
  const rl = renderLoad();
  const rawLoad = Number.isFinite(rl?.now) ? rl.now : (Number.isFinite(nativeGuard.load) ? nativeGuard.load : null);
  const loadPct = rawLoad != null ? Math.min(100, Math.max(0, Math.round(rawLoad * 100))) : null;
  const xruns = Number.isFinite(rl?.xruns) ? rl.xruns : (Number.isFinite(nativeGuard.xruns) ? nativeGuard.xruns : 0);
  const cap = voiceCap();
  const status = (loadPct != null && loadPct >= 80) || xruns > 0 ? 'hot' : (loadPct != null && loadPct >= 60) || active.size >= cap * 0.85 ? 'warn' : 'ok';
  return { loadPct, voices: active.size, voiceCap: cap, xruns, status, lightActive: lightActive(), playing: !!transport.playing };
}
function capturePlaybackHealth(){
 if(!ctx||offline)return null;
 reapStaleVoices(ctx.currentTime);
 const c=ctx,p=sustainPreparationStats(),clock=clockHealth.observe({contextId:contextId(c),...readAudioClock(c),visible:document.visibilityState!=='hidden'});
 // 3.26.7 : l'horloge audio dit la vérité quand le fil audio manque de processeur (la mesure de charge ne voit pas le
 // temps où le fil n'a pas tourné) : moins de 92 % du temps réel pendant la lecture → lecture légère automatique
 if(autoLightAllowed()&&!lightAuto&&transport.playing&&Number.isFinite(clock.ratio)&&clock.ratio<.92&&(clock.status==='suspect'||clock.status==='unstable')){lightAuto=true;applyLight();document.dispatchEvent(new CustomEvent('audio-light',{detail:{load:1/clock.ratio,clock:clock.ratio}}));}
 nativeLoadGuard(c);
 if(stabilityGuard(c,clock))driftNotified.add(c); // un seul message : le tampon agrandi répond à l'instabilité
 if(clock.status==='unstable' && !driftNotified.has(c)){
  driftNotified.add(c);
  document.dispatchEvent(new CustomEvent('audio-output-drift'));
 }
 if(routeResetPending&&!transport.playing&&!active.size&&!rec)setTimeout(()=>{if(ctx===c&&!transport.playing&&!active.size&&!rec&&!offline)resetContext();},0);
 if(stablePending&&!transport.playing&&!active.size&&!rec)setTimeout(()=>{if(ctx===c&&stablePending&&!transport.playing&&!active.size&&!rec&&!offline){stablePending=false;if(ctxHint!==wantedHint())resetContext();}},0);
 const n=c.__native?c.healthStats():null,nativeOutput=n?{load:n.load??null,xruns:n.xruns??null,buffer:n.buffer??null,sampleRate:c.sampleRate,callbackOverruns:n.callbackOverruns??null,convolutionLate:n.convolutionLate??null,transfers:n.transfers,caps:n.caps??null,voiceNodes:n.voiceNodes??null,voicesCulled:n.voicesCulled??null,sleepingCompressors:n.sleepingCompressors??null}:null;
 return {contextId:contextId(c),contextTime:c.currentTime,contextState:c.state,clock,outputTimestamp:readOutputTimestamp(c),browserPlayback:readPlaybackStats(c),nativeOutput,playing:transport.playing,voices:active.size,stolen:stats.stolen,lateSamples:stats.late,lateEvents:schedulerHealth.lateEvents,missedEvents:schedulerHealth.missedEvents,maxSchedulerGapMs:schedulerHealth.maxTickGapMs,preparationActive:p.queue.active,preparationPending:p.queue.pending,loopCacheBytes:p.bytes,resources:audioResources()};
}
const recentCuts=[];
function recordCut(v,reason,cutAt=ctx?.currentTime){
 if(offline)return;
 recentCuts.push({instrument:v.instId||v.busId,midi:v.midi,reason,at:ctx?.currentTime,cutAt,start:v.scheduledStart??v.startedAt,noteOff:v.noteOff,legato:v.legMode??null});
 if(recentCuts.length>48)recentCuts.shift();
}
export function audioStats(includeTimings=true) { return {stagePeaks:peakReport(ctx),importProtection:{...protectionStats(ctx),layerTrims:stats.importLayerTrims||0},recentCuts:recentCuts.slice(),noteHistory:noteEndHistory(64),cutoffReports:cutoffReports(),diskPreloadMs:ctx?.healthStats?.()?.diskPreloadMs,diskGaps:ctx?.healthStats?.()?.transfers?.diskGaps||[],noteLifecycle:includeTimings?noteLifecycleSnapshot(ctx?.currentTime||0,active):undefined,timings:includeTimings?timingSummary():undefined,resources:audioResources(),bankPrograms:bankProgramStats(),mappedLoops:mappedLoopStats(),markEffects:markGraphStats(ctx),roomPreparation:roomIRStats(ctx), ...stats, voices:active.size, voiceLimit:MAX_VOICES,adaptiveVoiceCap,cache:cacheInfo(),sustainPreparation:sustainPreparationStats(),recordedLegato:recordedLegatoStats(),output:outputInfo(),monitor:monitorInfo(),speakerMonitor:speakerMonitorInfo(),headroomDb:headDb,autoHeadroom:autoHead,hfComp:hfOn,sendRoom:!!sendRoomParams,sharedReverbs:sharedReverbStats(),scheduler:{...schedulerHealth,lookAheadMs:lookAhead()*1000} }; }

export function audioResources(){const list=Object.values(buses),spaces=ctx&&spaceSets.get(ctx);return{scope:'current-context tracked graph',contextId:ctx?contextId(ctx):null,buses:list.length,trackRacks:list.reduce((n,b)=>n+(b.rack?.length||0),0),ambianceRacks:list.reduce((n,b)=>n+(b.ambRack?.length||0),0),masterRack:masterRack.length,masteringRack:masteringRack.length,sections:list.filter(b=>b.section).length,sectionOscillators:list.reduce((n,b)=>n+(b.section?.oscs?.length||0),0),modulations:list.filter(b=>b.mod).length,spaces:spaces?.size||0,stageZones:(ctx&&stageZoneSets.get(ctx)||[]).filter(Boolean).length,resonators:ctx&&resoSets.has(ctx)?1:0,voices:active.size,polyphonyGroups:busVoices.size,polyphonyReferences:[...busVoices.values()].reduce((n,l)=>n+l.length,0),sidechainFeeds:ctx?(sidechainFeeds.get(ctx)?.size||0):0,auxiliaryVoices:auxActive.size,trackedSourcesAwaitingEnd:[...active,...auxActive].reduce((n,v)=>n+(v.pendingSources||0),0),orphanCleanupTimers:list.filter(b=>b.orphanTimer!=null).length,nativeConnectionsMeasured:false,allNativeNodesMeasured:false};}
export function prepareAmbianceRooms(ids){if(!ctx||offline)return null;const c=ctx,missing=[...new Set(ids)].filter(id=>SPACES[id]&&SPACES[id].kind!=='commune'&&SPACES[id].kind!=='shimmer'&&!preparedSpaceIR(c,id)).slice(0,MAX_SPACES);if(!missing.length)return null;return Promise.all(missing.map(id=>prepareSpaceIR(c,id,SPACES[id])));}

// 3.31.1 : Purge automatique des voix expirées / annulées dont onended ne s'est pas déclenché
function disposeStaleVoice(v, pool) {
  (v.nodes || []).forEach(n => { try { n.onended = null; n.stop(0); } catch (_) {} });
  try { v.out?.disconnect(); } catch (_) {}
  try { v.pan?.disconnect(); } catch (_) {}
  (v.cleanup || []).forEach(n => { try { n?.disconnect(); } catch (_) {} });
  v.decentChokeCleanup?.();
  v.decentChokeCleanup = null;
  v.pendingSources = 0;
  pool.delete(v);
  releasePolyphony(v);
  retirePreview(v);
}
export function reapStaleVoices(now = ctx?.currentTime) {
  if (!Number.isFinite(now)) return 0;
  let reaped = 0;
  for (const pool of [active, auxActive]) {
    for (const v of [...pool]) {
      const deadContext = ctx && v.context && v.context !== ctx;
      const staleCancelled = v.cancelled && now > Math.min(v.end ?? now, v.releasedAt ?? now) + 0.35;
      const staleEnded = Number.isFinite(v.end) && now > v.end + (pool===active&&pool.size>=voiceCap() ? .08 : 1.2);
      if (deadContext || staleCancelled || staleEnded) {
        disposeStaleVoice(v, pool);
        reaped++;
      }
    }
  }
  if (reaped) stats.reaped = (stats.reaped || 0) + reaped;
  return reaped;
}

function stealVoice(hint = null,when=ctx.currentTime) {
  // A reservation is not an attack. Schedule the release close to the new onset.
  const now = Math.max(ctx.currentTime,when-.004);
  const victim = pickMusicalVictim(active, now, hint || {});
  if (!victim) return;
  stats.stolen++; active.delete(victim);
  fadeOutStolenVoice(victim, now);
}
// Fige un volume à l'instant t, même au milieu d'une courbe (fondus du legato) : sans cela, couper la note
// pendant un fondu levait une erreur et la note continuait.
function holdGain(param, t) {
  if (param.cancelAndHoldAtTime) { param.cancelAndHoldAtTime(t); return; }
  param.cancelScheduledValues(t); param.setValueAtTime(param.value, t);
}
// Polyphonie par piste : au-delà de POLY notes qui sonnent ensemble sur une même piste, la plus ancienne
// s'éteint en douceur au début de la nouvelle. Valable en direct et à l'export (où il n'y avait aucune limite :
// des notes rapides de piano, de timbales ou de célesta empilaient des dizaines de résonances et rendaient
// l'export très lent).
const POLY = 36;
let busVoices = new Map();
// Capture the owning map/list: offline rendering temporarily replaces the live
// map, and old-context ended callbacks may arrive after a new output is built.
function releasePolyphony(v){
 const owner=v.polyphony;if(!owner)return;v.polyphony=null;
 const i=owner.list.indexOf(v);if(i>=0)owner.list.splice(i,1);
 if(!owner.list.length&&owner.map.get(owner.key)===owner.list)owner.map.delete(owner.key);
}
function cutVoice(v, t) {
  v.endCause=v.endCause||'voice_steal';
  if(!offline)recordNoteEnd(v,v.endCause,{at:t,outGain:v.envelopeAt?.(t)??null});
  if (!v.nodes) v.cancelled = true; // encore en attente de son : ne démarrera pas
  (v.nodes || []).forEach(n => { try { n.stop(t + STEAL_STOP_PAD); } catch (_) { /* déjà arrêtée */ } });
  v.end = t + STEAL_STOP_PAD;
  v.stopSympathy?.(t);
  try { holdGain(v.out.gain, t); v.out.gain.linearRampToValueAtTime(0, t + STEAL_FADE_SEC); } catch (_) { /* voix terminée */ }
}
function limitPolyphony(key, when, noteGroup = null, hint = null) {
  let list = busVoices.get(key);
  if (!list) { list = []; busVoices.set(key, list); }
  for (let i = list.length - 1; i >= 0; i--) if (list[i].end <= when) list.splice(i, 1);
  // Une note importée peut porter plusieurs micros et couches CC1.
  const groups = () => new Set(list.map(v => v.noteGroup || v));
  while (!(noteGroup && list.some(v => v.noteGroup === noteGroup)) && groups().size >= POLY) {
    const victim = pickMusicalVictim(list, when, hint || {}) || list[0];
    const members = victim.noteGroup ? list.filter(v => v.noteGroup === victim.noteGroup) : [victim];
    for (const voice of members) {
      list.splice(list.indexOf(voice), 1);
      recordCut(voice,'limite de piste',when);
      cutVoice(voice, Math.max(when, ctx.currentTime));
    }
  }
  return list;
}
function voiceOut(instrument, when, busId = null, polyKey = null, noteGroup = null, hint = null) {
  const trackId = busId || instrument.id;
  const stealHint = hint ? { ...hint, busId: trackId } : { busId: trackId };
  if (!offline && active.size >= voiceCap()) reapStaleVoices(ctx.currentTime);
  if (!offline && active.size >= voiceCap()) {
    while (active.size >= voiceCap() && stealFaintest(stealHint)) { /* toujours libérer d'abord les queues déjà relâchées */ }
    if (active.size >= voiceCap()) stealVoice(stealHint, when);
  }
  const key=polyKey || busId || instrument.id;
  const polyList = limitPolyphony(key, Math.max(when, ctx.currentTime), noteGroup, stealHint);
  // 3.29.25 : moteur natif : la sortie de la voix est une voix fusionnée (un GainNode qui peut aussi porter la source
  // d'échantillon et son filtre de nuance, voir playSampleVoice) ; la synthèse et les effets s'y branchent comme avant
  const out = !offline && fusedVoices && ctx.__native && ctx.supports?.('voice') ? ctx.createPupitreVoice() : ctx.createGain();
  // sur une piste du DAW, le panoramique est porté par le bus : inutile d'en créer un par note
  const graph=markGraphFor(instrument,trackId,trackExternal[trackId]?.settings||{})||dfxGraphFor(instrument,trackId),destination=graph?.input||bankDestination(trackId,instrument.sample,instrument);
  const track=buses[trackId];
  if(!offline&&track&&track.bankInput!==destination&&(instrument.pack||String(instrument.sample).startsWith('pk_ext_'))){
    track.bankInput=destination;watch(ctx,trackId,'bankInput',destination);
  }
  if(track&&track.spaceSample!==instrument.sample){
    track.spaceSample=instrument.sample;
    track.recordedSpace=roomRecorded(sampleMeta(instrument.sample));
    if(track.stage)stageParams(track,trackId,null,ctx.currentTime,null);
  }
  if(!graph&&instrument?.pack&&buses[trackId]&&!buses[trackId].bankSend&&!buses[trackId].sends)updateBankSend(buses[trackId],instrument);
  const pan = !busId && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan) {
    pan.pan.value = busId ? 0 : instrument.pan || 0;
    out.connect(pan);
    pan.connect(destination);
  } else {
    out.connect(destination);
  }
  const v = { out, pan, graph, destination, noteGroup, context:ctx, busId:trackId, midi:hint?.midi??null, vel:hint?.vel??null, startedAt:when, end: when + 8, noteOff: when };
  if (transportTag != null) v.transportAt = transportTag; // fin provisoire, précisée par finish() ; noteOff : fin de la note écrite
  polyList.push(v);
  v.polyphony={map:busVoices,list:polyList,key};
  if(!offline){active.add(v);observePlayback(capturePlaybackHealth,active.size);}
 // les voix d'export ne doivent pas subir un Stop de l'écoute en direct
  return v;
}

function finish(v, nodes, end) {
  const vibrato=buses[v.busId]?.cinema?.vib;
  if(vibrato&&!v.isReleaseSample&&!v.hasAuthorVibrato&&!v.skipBusVibrato)for(const n of nodes)if(n.detune&&n.buffer){
    vibrato.connect(n.detune);
    (v.cleanup??=[]).push({disconnect:()=>vibrato.disconnect(n.detune)});
  }
  const bend=buses[v.busId]?.bend;
  if(bend)for(const n of nodes)if(n.detune){
    bend.connect(n.detune);
    (v.cleanup??=[]).push({disconnect:()=>bend.disconnect(n.detune)});
  }
  v.end = end;
  v.nodes = nodes;
  let pending = nodes.length;v.pendingSources=pending;
  nodes.forEach(n => {
    try { n.stop(end + 0.05); } catch (e) { /* arrêt déjà programmé */ }
    n.onended = () => {
      pending--;v.pendingSources=pending;
      if (pending <= 0) {
        if(!offline)recordNoteEnd(v,v.endCause||(v.releasedAt!=null||v.mappedReleasedAt!=null||v.sampleReleasedAt!=null?'release':'natural_end'),{at:ctx?.currentTime});
        try { v.out.disconnect(); if (v.pan) v.pan.disconnect(); } catch (e) { /* déjà déconnecté */ }
        (v.cleanup||[]).forEach(n=>{try{n.disconnect();}catch(_){}});
        active.delete(v);auxActive.delete(v);releasePolyphony(v);retirePreview(v);v.decentChokeCleanup?.();v.decentChokeCleanup=null;
        if(ctx===v.context)updateAutoClarity(ctx.currentTime);
      }
    };
  });
}

function env(g, t, a, peak, sustain, end, rel) {
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  if (sustain !== peak) g.gain.setTargetAtTime(sustain, t + a, 0.25);
  g.gain.setValueAtTime(sustain, Math.max(t + a, end));
  g.gain.setTargetAtTime(0, Math.max(t + a, end), rel / 3);
}

function vibrato(oscs, f, t, depth = 0.0045, rate = 5.3, delay = 0.28) {
  const lfo = ctx.createOscillator();
  lfo.frequency.value = rate + Math.random() * 0.4;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(f * depth, t + delay + 0.35);
  lfo.connect(g);
  oscs.forEach(o => g.connect(o.frequency));
  lfo.start(t);
  return lfo;
}

const PRESETS = {
  strings(v, f, t, dur, vel, opts = {}) {
    if (opts.pizz) return PRESETS.pizz(v, f, t, dur, vel);
    const short = dur < 0.22;
    const va = opts.variant || 'ensemble';
    const det = va === 'solo' ? [0, 4] : va === 'epique' ? [-14, -5, 3, 12] : [-9, -2, 6];
    const oscs = det.map(c => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = c + (Math.random() * 3 - 1.5);
      return o;
    });
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const cutMul = va === 'sourdine' ? 0.42 : va === 'epique' ? 1.3 : va === 'solo' ? 1.15 : 1;
    const cut = Math.min(9500, (f * 3.2 + 900 + 2600 * vel) * cutMul);
    lp.frequency.setValueAtTime(cut * 0.55, t);
    lp.frequency.linearRampToValueAtTime(cut, t + (short ? 0.03 : 0.25));
    lp.Q.value = 0.6;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = f * 0.6;
    const g = ctx.createGain();
    const a = short ? 0.018 : (va === 'sourdine' ? 0.14 : 0.07) + (1 - vel) * 0.22;
    const lvl = 0.085 * (0.35 + vel) * (va === 'solo' ? 1.25 : va === 'sourdine' ? 0.85 : va === 'epique' ? 0.85 : 1);
    const end = t + dur;
    env(g, t, a, lvl, lvl * 0.92, end, short ? 0.12 : 0.42);
    oscs.forEach(o => o.connect(lp));
    lp.connect(hp);
    const nodes = [...oscs];
    if (opts.trem) {
      // Trémolo : l'archet frotte très vite, le volume frémit
      const tg = ctx.createGain(); tg.gain.value = 0.68;
      const lfo = ctx.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 12.5 + Math.random();
      const lg = ctx.createGain(); lg.gain.value = 0.32;
      lfo.connect(lg); lg.connect(tg.gain); lfo.start(t);
      hp.connect(tg); tg.connect(g);
      nodes.push(lfo);
    } else hp.connect(g);
    g.connect(v.out);
    if (!short && !opts.trem) nodes.push(va === 'solo' ? vibrato(oscs, f, t, 0.0065, 5.6, 0.16) : vibrato(oscs, f, t, 0.004, 5.4, 0.3));
    oscs.forEach(o => o.start(t));
    finish(v, nodes, end + (short ? 0.3 : 1.2));
  },

  pizz(v, f, t, dur, vel) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f; o2.detune.value = 7;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.5;
    lp.frequency.setValueAtTime(Math.min(6000, f * 6 + 1500 * vel), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.2), t + 0.25);
    const g = ctx.createGain();
    const lvl = 0.16 * (0.4 + vel);
    const ring = f < 150 ? 0.9 : 0.55;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(lvl, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0008, t + ring);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(v.out);
    o.start(t); o2.start(t);
    finish(v, [o, o2], t + ring);
  },

  harp(v, f, t, dur, vel) {
    const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2;
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(9000, f * 8), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.5), t + 1.2);
    const g = ctx.createGain();
    const lvl = 0.22 * (0.4 + vel);
    const ring = Math.min(2.4, Math.max(0.8, dur + 1.2)) * (f < 200 ? 1.4 : 1);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(lvl, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + ring);
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(v.out);
    o1.start(t); o2.start(t);
    finish(v, [o1, o2], t + ring);
  },

  flute(v, f, t, dur, vel, opts = {}) {
    const airy = opts.variant === 'aerienne';
    const o = ctx.createOscillator(); o.setPeriodicWave(waves.flute); o.frequency.value = f;
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(8000, f * 2); bp.Q.value = airy ? 0.7 : 1.2;
    const ng = ctx.createGain(); ng.gain.value = (airy ? 0.11 : 0.035) * (0.5 + vel);
    const g = ctx.createGain();
    const lvl = 0.13 * (0.45 + vel);
    const end = t + dur;
    env(g, t, dur < 0.2 ? 0.025 : 0.07, lvl * 1.05, lvl, end, 0.18);
    o.connect(g); n.connect(bp); bp.connect(ng); ng.connect(g); g.connect(v.out);
    const nodes = [o, n];
    if (dur > 0.3) nodes.push(vibrato([o], f, t, airy ? 0.009 : 0.005, airy ? 4.4 : 5.0, 0.22));
    o.start(t); n.start(t);
    finish(v, nodes, end + 0.5);
  },

  reed(v, f, t, dur, vel, w, lpf, level) {
    const o = ctx.createOscillator(); o.setPeriodicWave(w); o.frequency.value = f;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.value = Math.min(lpf, f * 7 + 1200 * vel); lp.Q.value = 0.8;
    const g = ctx.createGain();
    const lvl = level * (0.4 + vel);
    const end = t + dur;
    env(g, t, dur < 0.2 ? 0.02 : 0.05, lvl * 1.08, lvl, end, 0.14);
    o.connect(lp); lp.connect(g); g.connect(v.out);
    const nodes = [o];
    if (dur > 0.3) nodes.push(vibrato([o], f, t, 0.0035, 5.6, 0.25));
    o.start(t);
    finish(v, nodes, end + 0.45);
  },
  piccolo(v, f, t, dur, vel, opts) { PRESETS.flute(v, f, t, dur, vel * 0.85, opts); },
  // saxophones et anches libres (cornemuse, harmonica, didgeridoo) : timbre riche, toutes les harmoniques
  sax(v, f, t, dur, vel) { PRESETS.reed(v, f, t, dur, vel, waves.bassoon, 3600, 0.09); },
  coranglais(v, f, t, dur, vel) { PRESETS.reed(v, f, t, dur, vel, waves.oboe, 3000, 0.085); },
  bassclarinet(v, f, t, dur, vel) { PRESETS.reed(v, f, t, dur, vel, waves.clarinet, 1800, 0.11); },
  contrabassoon(v, f, t, dur, vel) { PRESETS.reed(v, f, t, dur, vel, waves.bassoon, 1100, 0.12); },
  guitar(v, f, t, dur, vel) { PRESETS.harp(v, f, t, dur, vel); },

  // Orgue : jeux additionnés (tirasses), le grand orgue ajoute les harmoniques aiguës
  organ(v, f, t, dur, vel, opts = {}) {
    const doux = opts.variant === 'doux';
    const stops = doux ? [[1, 1], [2, 0.45]] : [[0.5, 0.5], [1, 1], [2, 0.75], [3, 0.4], [4, 0.38], [6, 0.2], [8, 0.16]];
    const g = ctx.createGain();
    const lvl = (doux ? 0.07 : 0.045) * (0.5 + vel * 0.5);
    const end = t + dur;
    env(g, t, 0.03, lvl, lvl, end, 0.15);
    const nodes = [];
    stops.forEach(([r, a]) => {
      if (f * r > 15000) return;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * r;
      const og = ctx.createGain(); og.gain.value = a;
      o.connect(og); og.connect(g); o.start(t); nodes.push(o);
    });
    g.connect(v.out);
    finish(v, nodes, end + 0.5);
  },

  // Lames et cloches : partiels inharmoniques qui s'éteignent à des vitesses différentes
  bars(v, f, t, dur, vel, spec, level, trem = 0) {
    const out = ctx.createGain(); out.connect(v.out);
    const nodes = [];
    let endAll = t;
    if (trem) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = trem;
      const lg = ctx.createGain(); lg.gain.value = 0.35; out.gain.value = 0.65;
      lfo.connect(lg); lg.connect(out.gain); lfo.start(t); nodes.push(lfo);
    }
    spec.forEach(([ratio, amp, dec]) => {
      const fr = f * ratio;
      if (fr > 16000 || fr < 20) return;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fr;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * amp * (0.35 + vel), t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0004, t + dec);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dec + 0.05);
      nodes.push(o); endAll = Math.max(endAll, t + dec);
    });
    finish(v, nodes, endAll);
  },
  vibraphone(v, f, t, dur, vel) { PRESETS.bars(v, f, t, dur, vel, [[1, 1, Math.max(1.2, Math.min(3.5, dur + 1))], [4, 0.22, 1]], 0.14, 5.5); },
  marimba(v, f, t, dur, vel) { PRESETS.bars(v, f, t, dur, vel, [[1, 1, 0.7], [3.93, 0.35, 0.18], [9.9, 0.08, 0.06]], 0.2); },
  bells(v, f, t, dur, vel) { PRESETS.bars(v, f, t, dur, vel, [[0.5, 0.25, 4.5], [1, 1, 4], [2.76, 0.5, 2.6], [5.4, 0.3, 1.6], [8.93, 0.15, 0.9]], 0.12); },

  // Cymbales : bruit métallique filtré ; le roulement enfle sur toute la durée
  cymbal(v, f, t, dur, vel, opts = {}) {
    const roll = opts.variant === 'roll';
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4500;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 7800; pk.gain.value = 6;
    const g = ctx.createGain();
    const lvl = 0.22 * (0.3 + vel);
    let endAt;
    if (roll) {
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(lvl, t + Math.max(0.3, dur));
      g.gain.setTargetAtTime(0, t + Math.max(0.3, dur), 0.15); endAt = t + dur + 0.8;
    } else {
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + 0.003);
      g.gain.setTargetAtTime(0, t + 0.01, 0.9); endAt = t + 3.5;
    }
    n.connect(hp); hp.connect(pk); pk.connect(g); g.connect(v.out); n.start(t);
    finish(v, [n], endAt);
  },
  snare(v, f, t, dur, vel) {
    const hits = dur > 0.45 ? Math.floor(dur / 0.06) : 1;
    const nodes = [];
    for (let k = 0; k < hits; k++) {
      const tt = t + k * 0.06;
      const a = hits > 1 ? vel * (0.45 + 0.55 * (k / hits)) : vel;
      const n = ctx.createBufferSource(); n.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32 * (0.3 + a), tt); g.gain.exponentialRampToValueAtTime(0.0005, tt + 0.16);
      n.connect(bp); bp.connect(g); g.connect(v.out); n.start(tt); n.stop(tt + 0.2); nodes.push(n);
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(220, tt); o.frequency.exponentialRampToValueAtTime(160, tt + 0.05);
      const og = ctx.createGain(); og.gain.setValueAtTime(0.2 * (0.3 + a), tt); og.gain.exponentialRampToValueAtTime(0.0005, tt + 0.08);
      o.connect(og); og.connect(v.out); o.start(tt); o.stop(tt + 0.1); nodes.push(o);
    }
    finish(v, nodes, t + hits * 0.06 + 0.2);
  },

  oboe(v, f, t, dur, vel) { PRESETS.reed(v, f, t, dur, vel, waves.oboe, 5200, 0.075); },
  clarinet(v, f, t, dur, vel) { PRESETS.reed(v, f, t, dur, vel, waves.clarinet, 3600, 0.09); },
  bassoon(v, f, t, dur, vel) { PRESETS.reed(v, f, t, dur, vel, waves.bassoon, 2200, 0.09); },

  brass(v, f, t, dur, vel, o, opts = {}) {
    const va = opts.variant || 'classique';
    if (va === 'epique') o = { ...o, q: o.q + 0.9, bright: o.bright * 1.35, level: o.level * 1.1, attack: o.attack * 1.3, braam: true };
    if (va === 'sourdine') o = { ...o, bright: o.bright * 0.9, level: o.level * 0.8, mute: true };
    const oscs = [0, o.det].map(c => {
      const x = ctx.createOscillator(); x.type = 'sawtooth'; x.frequency.value = f; x.detune.value = c; return x;
    });
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = o.q;
    const top = Math.min(o.max, f * (o.bright + o.velBright * vel));
    const a = dur < 0.2 ? 0.02 : o.attack;
    lp.frequency.setValueAtTime(f * 1.1, t);
    lp.frequency.linearRampToValueAtTime(top, t + a + 0.04);
    lp.frequency.setTargetAtTime(top * 0.82, t + a + 0.05, 0.3);
    const g = ctx.createGain();
    const lvl = o.level * (0.3 + vel);
    const end = t + dur;
    env(g, t, a, lvl, lvl * 0.9, end, o.rel);
    oscs.forEach(x => x.connect(lp));
    if (o.mute) {
      // sourdine : le pavillon bouché ne laisse passer qu'une bande nasillarde
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(3200, 900 + f * 2); bp.Q.value = 2.2;
      const mk = ctx.createGain(); mk.gain.value = 6.5;
      lp.connect(bp); bp.connect(mk); mk.connect(g);
    } else lp.connect(g);
    g.connect(v.out);
    const nodes = [...oscs];
    if (o.braam) {
      // « braam » : une octave grave carrée sous le cuivre
      const s2 = ctx.createOscillator(); s2.type = 'square'; s2.frequency.value = f / 2;
      const sl = ctx.createBiquadFilter(); sl.type = 'lowpass'; sl.frequency.value = Math.min(900, f * 2.5);
      const sg2 = ctx.createGain(); sg2.gain.value = 0.32;
      s2.connect(sl); sl.connect(sg2); sg2.connect(lp); s2.start(t); nodes.push(s2);
    }
    if (o.sub) {
      const s = ctx.createOscillator(); s.type = 'sine'; s.frequency.value = f;
      const sg = ctx.createGain(); sg.gain.value = 0.6; s.connect(sg); sg.connect(g); s.start(t); nodes.push(s);
    }
    oscs.forEach(x => x.start(t));
    finish(v, nodes, end + o.rel + 0.4);
  },
  horn(v, f, t, dur, vel, opts) { PRESETS.brass(v, f, t, dur, vel, { det: 5, q: 1.1, bright: 1.6, velBright: 3.2, max: 2400, attack: 0.07, level: 0.08, rel: 0.3 }, opts); },
  trumpet(v, f, t, dur, vel, opts) { PRESETS.brass(v, f, t, dur, vel, { det: 4, q: 1.4, bright: 2.2, velBright: 6.5, max: 7000, attack: 0.035, level: 0.065, rel: 0.2 }, opts); },
  trombone(v, f, t, dur, vel, opts) { PRESETS.brass(v, f, t, dur, vel, { det: 6, q: 1.2, bright: 1.8, velBright: 5, max: 4000, attack: 0.055, level: 0.075, rel: 0.25 }, opts); },
  tuba(v, f, t, dur, vel, opts) { PRESETS.brass(v, f, t, dur, vel, { det: 4, q: 0.9, bright: 1.8, velBright: 2.6, max: 1300, attack: 0.07, level: 0.09, rel: 0.3, sub: true }, opts); },

  // Piano : partiels légèrement inharmoniques qui s'éteignent d'autant plus vite qu'ils sont aigus
  piano(v, f, t, dur, vel, opts = {}) {
    const va = opts.variant || 'feutre';
    const felt = va === 'feutre', wide = va === 'cinema';
    const B = 0.00035;
    const nPart = f > 1500 ? 3 : f > 700 ? 5 : 7;
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    const bright = felt ? f * 2.2 + 500 + 900 * vel : f * 6 + 1500 + 4000 * vel;
    lp.frequency.setValueAtTime(Math.min(12000, bright), t);
    lp.frequency.setTargetAtTime(Math.min(12000, bright * 0.55), t + 0.02, 0.6);
    out.connect(lp); lp.connect(v.out);
    const lvl = (felt ? 0.2 : 0.16) * (0.3 + vel);
    const sustain = Math.max(1.2, 7 - Math.log2(f / 55) * 1.1) * (felt ? 0.75 : 1);
    const end = t + dur;
    const rel = wide ? 1.4 : felt ? 0.22 : 0.35;
    const stopAt = Math.min(t + sustain * 1.2, end + rel * 3) + 0.05;
    const nodes = [];
    for (let k = 1; k <= nPart; k++) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = f * k * Math.sqrt(1 + B * k * k);
      const g = ctx.createGain();
      const amp = lvl / Math.pow(k, felt ? 1.6 : 1.15);
      const tau = sustain / Math.pow(k, 0.7) / 3;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + (felt ? 0.006 : 0.002));
      g.gain.setTargetAtTime(0, t + 0.006, tau);
      g.gain.setTargetAtTime(0, Math.max(t + 0.01, end), rel / 3);
      o.connect(g); g.connect(out); o.start(t); o.stop(stopAt);
      nodes.push(o);
    }
    if (wide) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * 2.002;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl * 0.18, t + 0.15);
      g.gain.setTargetAtTime(0, t + 0.2, sustain / 3); g.gain.setTargetAtTime(0, Math.max(t + 0.2, end), rel / 3);
      o.connect(g); g.connect(out); o.start(t); o.stop(stopAt); nodes.push(o);
    }
    // marteau (et mécanique audible sur le piano feutré)
    const n = ctx.createBufferSource(); n.buffer = noiseBuf;
    const nb = ctx.createBiquadFilter(); nb.type = felt ? 'lowpass' : 'bandpass'; nb.frequency.value = felt ? 700 : Math.min(6000, f * 4); nb.Q.value = 0.8;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(lvl * (felt ? 0.5 : 0.25), t); ng.gain.exponentialRampToValueAtTime(0.0003, t + (felt ? 0.06 : 0.025));
    n.connect(nb); nb.connect(ng); ng.connect(out); n.start(t); n.stop(t + 0.1); nodes.push(n);
    finish(v, nodes, stopAt);
  },

  // Célesta, glockenspiel, boîte à musique : partiels de cloche
  celesta(v, f, t, dur, vel, opts = {}) {
    const va = opts.variant || 'celesta';
    const spec = va === 'glock' ? [[1, 1, 2.2], [2.76, 0.45, 1.2], [5.4, 0.25, 0.6]]
      : va === 'boite' ? [[1, 1, 0.9], [3.01, 0.3, 0.4], [6.2, 0.12, 0.2]]
      : [[1, 1, 1.4], [4, 0.28, 0.5], [10.1, 0.08, 0.15]];
    const lvl = (va === 'glock' ? 0.13 : va === 'boite' ? 0.24 : 0.16) * (0.4 + vel);
    const nodes = [];
    let endAll = t;
    spec.forEach(([ratio, amp, dec]) => {
      const fr = f * ratio;
      if (fr > 16000) return;
      const o = ctx.createOscillator(); o.type = va === 'boite' && ratio === 1 ? 'triangle' : 'sine'; o.frequency.value = fr;
      if (va === 'boite') o.detune.value = Math.random() * 8 - 4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl * amp, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dec);
      o.connect(g); g.connect(v.out); o.start(t); o.stop(t + dec + 0.05);
      nodes.push(o); endAll = Math.max(endAll, t + dec);
    });
    finish(v, nodes, endAll);
  },

  // Chœur : source riche filtrée par les formants d'une voyelle
  choir(v, f, t, dur, vel, opts = {}) {
    const va = opts.variant || 'aah';
    const F = va === 'ooh' ? [[350, 1, 6], [650, 0.5, 7], [2400, 0.12, 9]]
      : va === 'mmm' ? [[280, 1, 4], [900, 0.15, 5], [2200, 0.04, 6]]
      : [[760, 1, 6], [1180, 0.7, 7], [2800, 0.25, 9]];
    const src = [-11, -3, 4, 12].map(c => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c + Math.random() * 4 - 2; return o; });
    const mix = ctx.createGain(); mix.gain.value = 0.5;
    src.forEach(o => o.connect(mix));
    const sum = ctx.createGain();
    F.forEach(([fr, amp, q]) => {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = q;
      const g = ctx.createGain(); g.gain.value = amp * 2.2;
      mix.connect(bp); bp.connect(g); g.connect(sum);
    });
    const breath = ctx.createBufferSource(); breath.buffer = noiseBuf; breath.loop = true;
    const bb = ctx.createBiquadFilter(); bb.type = 'bandpass'; bb.frequency.value = F[1][0]; bb.Q.value = 1.5;
    const bg = ctx.createGain(); bg.gain.value = va === 'mmm' ? 0.004 : 0.012;
    breath.connect(bb); bb.connect(bg); bg.connect(sum);
    const g = ctx.createGain();
    const lvl = (va === 'mmm' ? 0.2 : va === 'aah' ? 0.27 : 0.11) * (0.35 + vel);
    const end = t + dur;
    env(g, t, 0.22 + (1 - vel) * 0.2, lvl, lvl * 0.95, end, 0.5);
    sum.connect(g); g.connect(v.out);
    const nodes = [...src, breath, vibrato(src, f, t, 0.0045, 5.1, 0.35)];
    src.forEach(o => o.start(t)); breath.start(t);
    finish(v, nodes, end + 0.9);
  },

  // Nappe de synthé cinéma
  pad(v, f, t, dur, vel, opts = {}) {
    const va = opts.variant || 'chaude';
    const det = va === 'cristal' ? [-7, 7] : [-12, -4, 5, 13];
    const oscs = det.map(c => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c; return o; });
    if (va === 'cristal') { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * 2; oscs.push(o); const o3 = ctx.createOscillator(); o3.type = 'triangle'; o3.frequency.value = f * 3.001; oscs.push(o3); }
    if (va === 'sombre') { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f / 2; oscs.push(o); }
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = va === 'sombre' ? 2 : 0.9;
    const base = va === 'sombre' ? 380 : va === 'cristal' ? 4200 : 1300;
    lp.frequency.setValueAtTime(base * 0.5, t);
    lp.frequency.linearRampToValueAtTime(base, t + 1.2);
    const lfo = ctx.createOscillator(); lfo.frequency.value = va === 'sombre' ? 0.12 : 0.25;
    const lg = ctx.createGain(); lg.gain.value = base * 0.35;
    lfo.connect(lg); lg.connect(lp.frequency); lfo.start(t);
    const g = ctx.createGain();
    const lvl = 0.05 * (0.4 + vel);
    const end = t + dur;
    env(g, t, va === 'cristal' ? 0.4 : 0.8, lvl, lvl, end, 1.3);
    oscs.forEach(o => o.connect(lp)); lp.connect(g); g.connect(v.out);
    oscs.forEach(o => o.start(t));
    finish(v, [...oscs, lfo], end + 1.8);
  },

  // Taikos et grosse caisse : peau tendue, hauteur qui chute
  taiko(v, f, t, dur, vel, opts = {}) {
    const big = opts.variant === 'grosse';
    const base = big ? 48 : Math.max(55, Math.min(110, f));
    const dec = big ? 1.6 : 0.7;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(base * (big ? 1.6 : 2.4), t);
    o.frequency.exponentialRampToValueAtTime(base, t + (big ? 0.12 : 0.06));
    const g = ctx.createGain();
    const lvl = (big ? 0.55 : 0.5) * (0.3 + vel);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dec);
    o.connect(g); g.connect(v.out); o.start(t); o.stop(t + dec + 0.05);
    const n = ctx.createBufferSource(); n.buffer = noiseBuf;
    const nb = ctx.createBiquadFilter(); nb.type = 'bandpass'; nb.frequency.value = big ? 180 : 420; nb.Q.value = 0.9;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(lvl * (big ? 0.5 : 0.9), t); ng.gain.exponentialRampToValueAtTime(0.0005, t + (big ? 0.25 : 0.12));
    n.connect(nb); nb.connect(ng); ng.connect(v.out); n.start(t); n.stop(t + 0.3);
    finish(v, [o, n], t + dec);
  },

  // Impact cinéma : coup massif, sous-grave qui plonge et souffle
  impact(v, f, t, dur, vel) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(32, t + 1.4);
    const g = ctx.createGain();
    const lvl = 0.5 * (0.3 + vel);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + 0.004);
    g.gain.setTargetAtTime(0, t + 0.05, 0.55);
    const sh = ctx.createWaveShaper(); const c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(2.5 * x); } sh.curve = c;
    o.connect(g); g.connect(sh); sh.connect(v.out); o.start(t); o.stop(t + 2.4);
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    const nl = ctx.createBiquadFilter(); nl.type = 'lowpass';
    nl.frequency.setValueAtTime(5000, t); nl.frequency.exponentialRampToValueAtTime(200, t + 1.2);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(lvl * 0.45, t); ng.gain.setTargetAtTime(0, t + 0.02, 0.35);
    n.connect(nl); nl.connect(ng); ng.connect(v.out); n.start(t); n.stop(t + 2.4);
    finish(v, [o, n], t + 2.4);
  },

  // ---------- Raretés (synthèse) ----------
  // Thérémine : onde presque pure, glissé d'approche et large vibrato tardif
  theremin(v, f, t, dur, vel) {
    const o = ctx.createOscillator(); o.type = 'sine';
    const o2 = ctx.createOscillator(); o2.type = 'triangle';
    o.frequency.setValueAtTime(f * 0.955, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.14);
    o2.frequency.setValueAtTime(f * 0.955, t); o2.frequency.exponentialRampToValueAtTime(f, t + 0.14);
    const g2 = ctx.createGain(); g2.gain.value = 0.22;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(9000, f * 5); lp.Q.value = 0.4;
    const g = ctx.createGain();
    const lvl = 0.085 * (0.4 + vel);
    const end = t + dur;
    env(g, t, 0.13, lvl, lvl * 0.92, end, 0.4);
    o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(v.out);
    const nodes = [o, o2, vibrato([o, o2], f, t, 0.013, 5.7, 0.18)];
    o.start(t); o2.start(t);
    finish(v, nodes, end + 0.6);
  },
  // Ondes Martenot : ruban électrique, timbre « ondes » plus résonance métallique de la palme
  ondes(v, f, t, dur, vel) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const sq = ctx.createOscillator(); sq.type = 'square'; sq.frequency.value = f;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(7000, f * 3); bp.Q.value = 3.5;
    const sg = ctx.createGain(); sg.gain.value = 0.18;
    const palm = ctx.createBiquadFilter(); palm.type = 'peaking'; palm.frequency.value = Math.min(9000, f * 6.3); palm.Q.value = 12; palm.gain.value = 9;
    const g = ctx.createGain();
    const lvl = 0.085 * (0.4 + vel);
    const end = t + dur;
    env(g, t, 0.06, lvl, lvl * 0.9, end, 0.55);
    o.connect(palm); sq.connect(bp); bp.connect(sg); sg.connect(palm); palm.connect(g); g.connect(v.out);
    const nodes = [o, sq, vibrato([o, sq], f, t, 0.008, 6.2, 0.25)];
    o.start(t); sq.start(t);
    finish(v, nodes, end + 0.7);
  },
  // Harmonica de verre : sinusoïdes pures légèrement désaccordées (battements), attaque frottée lente
  glass(v, f, t, dur, vel) {
    const spec = [[1, 1], [1.0035, 0.55], [2.01, 0.22], [3.0, 0.07]];
    const g = ctx.createGain();
    const lvl = 0.065 * (0.4 + vel);
    const end = t + dur;
    env(g, t, 0.28, lvl, lvl * 0.95, end, 1.3);
    const nodes = spec.map(([r, a]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * r;
      const og = ctx.createGain(); og.gain.value = a;
      o.connect(og); og.connect(g); o.start(t); return o;
    });
    g.connect(v.out);
    finish(v, nodes, end + 1.6);
  },
  // Scie musicale : glissé vers la note, vibrato qui s'élargit, léger frottement d'archet
  saw(v, f, t, dur, vel) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.93, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.22);
    const h2 = ctx.createOscillator(); h2.type = 'sine';
    h2.frequency.setValueAtTime(f * 1.86, t); h2.frequency.exponentialRampToValueAtTime(f * 2, t + 0.22);
    const hg = ctx.createGain(); hg.gain.value = 0.12;
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(8000, f * 2); bp.Q.value = 6;
    const ng = ctx.createGain(); ng.gain.value = 0.012 * (0.5 + vel);
    const g = ctx.createGain();
    const lvl = 0.08 * (0.4 + vel);
    const end = t + dur;
    env(g, t, 0.2, lvl, lvl * 0.9, end, 0.5);
    o.connect(g); h2.connect(hg); hg.connect(g); n.connect(bp); bp.connect(ng); ng.connect(g); g.connect(v.out);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2;
    const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.022, t + Math.max(0.4, dur));
    lfo.connect(lg); lg.connect(o.frequency); lg.connect(h2.frequency);
    [o, h2, n, lfo].forEach(x => x.start(t));
    finish(v, [o, h2, n, lfo], end + 0.7);
  },
  // Waterphone : partiels inharmoniques frottés dont la hauteur ondule (l'eau qui bouge dans le résonateur)
  waterphone(v, f, t, dur, vel) {
    const spec = [[1, 1, 0], [2.76, 0.45, 9], [5.4, 0.25, -14], [8.93, 0.12, 21]];
    const g = ctx.createGain();
    const lvl = 0.06 * (0.4 + vel);
    const end = t + Math.max(dur, 0.8);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(lvl, t + 0.45);
    g.gain.setTargetAtTime(lvl * 0.7, t + 0.45, 0.8);
    g.gain.setValueAtTime(lvl * 0.7, end);
    g.gain.setTargetAtTime(0, end, 1.2);
    const wob = ctx.createOscillator(); wob.frequency.value = 0.35 + Math.random() * 0.3;
    const wg = ctx.createGain(); wg.gain.value = 38;
    wob.connect(wg);
    const nodes = [wob];
    spec.forEach(([r, a, det]) => {
      const fr = f * r;
      if (fr > 15000) return;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fr; o.detune.value = det;
      wg.connect(o.detune);
      const og = ctx.createGain(); og.gain.value = a;
      o.connect(og); og.connect(g); o.start(t); nodes.push(o);
    });
    wob.start(t);
    g.connect(v.out);
    finish(v, nodes, end + 4);
  },
  // Tam-tam : souffle grave qui enfle après la frappe puis s'éteint très lentement
  tamtam(v, f, t, dur, vel) {
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    const bp1 = ctx.createBiquadFilter(); bp1.type = 'bandpass'; bp1.frequency.value = 420; bp1.Q.value = 1.2;
    const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 2300; bp2.Q.value = 2;
    const ng1 = ctx.createGain(), ng2 = ctx.createGain();
    const lvl = 0.12 * (0.3 + vel);
    ng1.gain.setValueAtTime(lvl * 0.4, t); ng1.gain.linearRampToValueAtTime(lvl, t + 0.35); ng1.gain.setTargetAtTime(0, t + 0.4, 1.9);
    ng2.gain.setValueAtTime(0, t); ng2.gain.linearRampToValueAtTime(lvl * 0.5, t + 0.9); ng2.gain.setTargetAtTime(0, t + 1, 1.4);
    n.connect(bp1); bp1.connect(ng1); ng1.connect(v.out); n.connect(bp2); bp2.connect(ng2); ng2.connect(v.out);
    const nodes = [n];
    [[1, 0.5], [1.48, 0.3], [2.13, 0.22], [2.95, 0.15]].forEach(([r, a]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = Math.max(40, f / 2) * r;
      const og = ctx.createGain();
      og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(lvl * a, t + 0.02); og.gain.setTargetAtTime(0, t + 0.05, 2.2);
      o.connect(og); og.connect(v.out); o.start(t); nodes.push(o);
    });
    n.start(t);
    finish(v, nodes, t + 8);
  },
  // Enclume : métal frappé, partiels inharmoniques courts et clic d'impact
  anvil(v, f, t, dur, vel) {
    PRESETS.bars(v, f, t, dur, vel, [[1, 1, 0.9], [2.31, 0.6, 0.6], [3.9, 0.45, 0.4], [6.12, 0.3, 0.25], [8.6, 0.2, 0.15]], 0.16);
  },

  timpani(v, f, t, dur, vel, opts = {}) {
    const hits = [];
    if (opts.roll && dur > 0.4) {
      for (let x = 0; x < dur; x += 0.065) hits.push({ t: t + x, vel: vel * (0.55 + 0.25 * Math.random()) * (opts.cresc ? 0.5 + 0.5 * (x / dur) : 1) });
    } else hits.push({ t, vel });
    const nodes = [];
    const out = ctx.createGain(); out.gain.value = 1; out.connect(v.out);
    let last = t;
    hits.forEach(h => {
      const partials = [[1, 1], [1.5, 0.42], [1.98, 0.26], [2.44, 0.12]];
      const lvl = 0.3 * (0.3 + h.vel);
      const dec = opts.roll ? 0.5 : 1.8;
      partials.forEach(([ratio, amp]) => {
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(f * ratio * 1.025, h.t);
        o.frequency.exponentialRampToValueAtTime(f * ratio, h.t + 0.09);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, h.t);
        g.gain.linearRampToValueAtTime(lvl * amp, h.t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0005, h.t + dec / ratio);
        o.connect(g); g.connect(out); o.start(h.t); o.stop(h.t + dec + 0.1);
        nodes.push(o);
      });
      const n = ctx.createBufferSource(); n.buffer = noiseBuf;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(lvl * 0.5, h.t);
      ng.gain.exponentialRampToValueAtTime(0.0005, h.t + 0.07);
      n.connect(lp); lp.connect(ng); ng.connect(out); n.start(h.t); n.stop(h.t + 0.1);
      nodes.push(n);
      last = h.t + dec;
    });
    v.end = last;
    let pending = nodes.length;v.pendingSources=pending;
    nodes.forEach(n => {
      n.onended = () => {
        pending--;v.pendingSources=pending;
        if (pending <= 0) { try { v.out.disconnect(); if (v.pan) v.pan.disconnect(); } catch (e) { /* ok */ } active.delete(v);auxActive.delete(v);releasePolyphony(v);retirePreview(v); }
      };
    });
  },
};

// ---------- Voix échantillonnée ----------
// Réglages par famille : attaque, relâchement, niveau, et comportement (tenu ou résonant)
const SUSTAIN_REL = { strings: 0.35, winds: 0.16, brass: 0.22, choir: 0.45, pad: 1.3, organ: 0.18 };
// Corrections de niveau mesurées instrument par instrument
const NAME_GAIN = { vs_cb_spic: 2.5, vs_cb_pizz: 2, vs_tb_stac: 2, vs_tu_stac: 1.8, vs_fl_stac: 1.6, vs_vla_pizz: 1.3, vs_vc_sus: 1.4, vs_hn_mute: 0.65, vc_timp: 2.4, vc_timproll: 1.4, vc_piano: 1.4, vc_organ: 1.9, vc_organq: 2.2, vc_renorgan: 1.1, vc_vibes: 0.45, vc_marimba: 1.7, vc_chimes: 1.4, vc_crash: 1.8, vc_snare: 1.8, vc_recorder: 0.75, vc_harpsi: 1.3, vc_glock: 1.6, vc_xylo: 2.2, vc_woodblock: 3, vc_gong: 0.6, vc_anvil: 2.5, vc_harmonica: 1.8, vc_glass: 1.8, vc_vibbow: 1.5, vc_psaltery: 2.5, vc_ocean: 2, vc_vibraslap: 1.8, vc_triangle: 1.5, vc_tamb: 1.2, vc_sleigh: 2, vc_ratchet: 4, vc_slapstick: 4, vc_bassdrum: 1.3, vc_didge: 4, vc_dantranh: 2.2, vc_balafon: 2.2, shamisen: 3.4, fx_2_soundtrack: 2.6, fx_4_atmosphere: 1.7, woodblock: 1.6, glockenspiel: 1.3, acoustic_bass: 1.2, harpsichord: 0.9, koto: 1.1, sitar: 0.9, baritone_sax: 1.15, fx_3_crystal: 0.85, contrabass: 1.6, tuba: 1.9, timpani: 2.2, acoustic_grand_piano: 1.7, acoustic_guitar_nylon: 2, tubular_bells: 1.8, choir_aahs: 1.4, voice_oohs: 1.4, marimba: 1.5, english_horn: 0.75, vibraphone: 0.8, taiko_drum: 1.3, vc_wartoms: 3, vc_tenors: 3, vc_marchsnare: 1.6, vc_epicdrum: 4, vc_epiccrash: 1.6, vc_bigong: 0.7, vc_brake: 1.8, vs_tb_fall: 2, vs_tb_buzz: 2.6, vs_fl_solo: 1.8, vs_bn_solo: 1.7, vs_tb_solo: 2.7, vc_upright: 1.35, vc_belltree: 1.7, vc_latin: 2, vc_fmpiano: 1.25 };
// 3.16 : profil mémorisé par nom (une vingtaine d'expressions régulières évitées à chaque note)
const profileCache = new Map();
function sampleProfile(name) {
  const meta = sampleMeta(name);
  if (meta && meta.profile) return meta.profile; // banque ajoutée : réglages fournis avec les sons
  let P = profileCache.get(name);
  if (!P) { P = baseProfile(name); profileCache.set(name, P); }
  return P;
}
function baseProfile(name) {
  if (/_(pizz|spic|stac)(__p)?$/.test(name)) return { kind: 'ring', att: 0.002, rel: 0.25, lvl: 0.44 };
  if (/timproll/.test(name)) return { kind: 'pad', att: 0.06, rel: 0.7, lvl: 0.5 };
  if (/^vc_(gong|crash|suscym|triangle|tamb|sleigh|marktree|ratchet|slapstick|anvil|snare|bassdrum|framedrum|darbuka|woodblock|vibraslap|flexatone|siren|ocean|didge|timp|wartoms|tenors|marchsnare|epicdrum|epiccrash|bigong|brake)/.test(name)) return { kind: 'drum', att: 0.001, rel: 1.2, lvl: 0.5 };
  if (/^vc_(belltree|latin)|^vs_glockgliss/.test(name)) return { kind: 'drum', att: 0.001, rel: 1.2, lvl: 0.5 };
  if (/^vs_(fl|ob|bn)_solo/.test(name)) return { kind: 'winds', att: 0.02, rel: 0.2, lvl: 0.4 };
  if (/^vs_(tp|tb)_solo/.test(name)) return { kind: 'brass', att: 0.015, rel: 0.24, lvl: 0.4 };
  if (/upright|fmpiano/.test(name)) return { kind: 'piano', att: 0.002, rel: 0.3, lvl: 0.45 };
  if (/glass|psaltery|vibbow/.test(name)) return { kind: 'pad', att: 0.18, rel: 1.3, lvl: 0.4 };
  if (/tb_fall/.test(name)) return { kind: 'ring', att: 0.01, rel: 0.4, lvl: 0.42 };
  if (/hn_mute|tp_harmon|tb_buzz/.test(name)) return { kind: 'brass', att: 0.015, rel: 0.22, lvl: 0.4 };
  if (/^vs_(vln|vla|vc|cb)_/.test(name)) return { kind: 'strings', att: 0.03, rel: 0.35, lvl: 0.42 };
  if (/fiddle/.test(name)) return { kind: 'strings', att: 0.02, rel: 0.25, lvl: 0.4 };
  if (/sax|recorder|ocarina|shakuhachi|bagpipe|shanai|blown_bottle|whistle|harmonica|accordion/.test(name)) return { kind: 'winds', att: 0.02, rel: 0.18, lvl: 0.38 };
  if (/synth_choir/.test(name)) return { kind: 'choir', att: 0.08, rel: 0.5, lvl: 0.34 };
  if (/fx_/.test(name)) return { kind: 'pad', att: 0.15, rel: 1.4, lvl: 0.32 };
  if (/reed_organ/.test(name)) return { kind: 'organ', att: 0.03, rel: 0.2, lvl: 0.32 };
  if (/melodic_tom|orchestra_hit|woodblock|agogo/.test(name)) return { kind: 'drum', att: 0.001, rel: 1, lvl: 0.48 };
  if (/string|violin|viola|cello|contrabass|tremolo/.test(name)) return { kind: 'strings', att: 0.03, rel: SUSTAIN_REL.strings, lvl: 0.42 };
  if (/flute|oboe|horn|clarinet|bassoon|piccolo|english/.test(name) && !/french/.test(name)) return { kind: 'winds', att: 0.015, rel: SUSTAIN_REL.winds, lvl: 0.4 };
  if (/french_horn|trumpet|trombone|tuba|brass/.test(name)) return { kind: 'brass', att: 0.012, rel: SUSTAIN_REL.brass, lvl: 0.4 };
  if (/choir|voice/.test(name)) return { kind: 'choir', att: 0.07, rel: SUSTAIN_REL.choir, lvl: 0.36 };
  if (/pad_/.test(name)) return { kind: 'pad', att: 0.3, rel: SUSTAIN_REL.pad, lvl: 0.3 };
  if (/organ/.test(name)) return { kind: 'organ', att: 0.02, rel: SUSTAIN_REL.organ, lvl: 0.28 };
  if (/piano/.test(name)) return { kind: 'piano', att: 0.002, rel: 0.3, lvl: 0.45 };
  if (/timpani|taiko/.test(name)) return { kind: 'drum', att: 0.001, rel: 1.5, lvl: 0.5 };
  return { kind: 'ring', att: 0.002, rel: 1.4, lvl: 0.42 }; // harpe, guitare, célesta, vibraphone, cloches…
}

// Filtre de nuance d'une note (passe-bas doux). Un IIRFilterNode a été essayé en 3.9 : plus lent que le biquad
// dans le moteur réel (mesuré), on garde BiquadFilterNode, mais seulement quand il s'entend (voir le seuil).
// 3.29.25 : voix fusionnées du moteur natif (réglage interne, désactivable pour les comparaisons)
let fusedVoices = true;
export function setFusedVoices(on) { fusedVoices = !!on; }
export function fusedVoicesInfo() { return { enabled: fusedVoices, available: !!(ctx && ctx.__native && ctx.supports?.('voice')), stats }; }
function voiceLowpass(hz) {
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = BUTTERWORTH_LP_Q_DB; f.frequency.value = hz;
  f.hz = hz;
  return f;
}
function applyVoicePan(v, deltaPan) {
  if (!Number.isFinite(deltaPan) || Math.abs(deltaPan) < 1e-4) return v.pan || null;
  if (v.pan) {
    v.pan.pan.value = Math.max(-1, Math.min(1, v.pan.pan.value + deltaPan));
    return v.pan;
  }
  if (!ctx.createStereoPanner || !v.destination) return null;
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, deltaPan));
  try { v.out.disconnect(v.destination); } catch (_) { try { v.out.disconnect(); } catch (_) {} }
  v.out.connect(p);
  p.connect(v.destination);
  v.pan = p;
  return p;
}
// Contiguous excerpts may end during voiced sound. Keep their PCM untouched and
// fade only the final 8 ms in playback to avoid a hard cutoff at the file boundary.
function fadeVoiceEnd(param,start,end,valueAt){if(end<=start){param.cancelScheduledValues(start);param.setValueAtTime(0,start);return;}const at=Math.max(start,end-.008);if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(at);else{param.cancelScheduledValues(at);param.setValueAtTime(Math.max(0,valueAt(at)),at);}param.linearRampToValueAtTime(0,end);}
function voiceBankGain(name,v){
 const id=v.busId||v.instId;
 const hasLimiter=!!(buses[id]?.guard||buses[id]?.boost||bankBoost(name)||ctx?.supports?.('tplimiter'));
 return bankGain(name,{external:!!sampleMeta(name)?.pack&&!!sampleMeta(name)?.mapped,track:id,hasLimiter,...downstreamGain(trackRack[id],activeMastering())});
}
function playRecordedTransition(v,s,name,midi,t,dur,vel,opts){
 const r=s.region,tail=getSample(name,r.tailId,true);if(!tail)throw Error('Tenue du legato non préchargée');
 const sh=opts.shape||{},rate=2**(((midi-r.root)*100+(r.tune||0))/1200),tr=tail.region,tailRate=2**(((midi-tr.root)*100+(tr.tune||0))/1200),a=ctx.createGain(),b=ctx.createGain(),source=ctx.createBufferSource(),target=ctx.createBufferSource();source.buffer=s.buf;source.playbackRate.value=rate;target.buffer=tail.buf;target.playbackRate.value=tailRate;
 if(tr.loopStart!=null&&tr.loopEnd>tr.loopStart&&tr.loopMode!=='one_shot'){target.loop=true;target.loopStart=tr.loopStart/tail.buf.sampleRate;target.loopEnd=Math.min(tail.buf.duration,tr.loopEnd/tail.buf.sampleRate);}
 source.connect(a);target.connect(b);a.connect(v.out);b.connect(v.out);
 const clip=s.buf.duration/rate,fade=Math.min(.04,clip*.18),join=Math.max(.02,clip-fade-.02),offset=Math.min(tail.buf.duration*.25,.15),use=dur>join&&Math.abs(midi-tr.root)<=3,tailEnd=target.loop?Infinity:join+(tail.buf.duration-offset)/tailRate;
 a.gain.setValueAtTime(1,t);b.gain.setValueAtTime(0,t);
 if(use){
  const tg=r.tailGain||1;
  if(fade>.001){
   const cOut=new Float32Array(33),cIn=new Float32Array(33);
   for(let i=0;i<=32;i++){const u=i/32;cOut[i]=Math.cos(u*Math.PI/2);cIn[i]=tg*Math.sin(u*Math.PI/2);}
   try{a.gain.setValueCurveAtTime(cOut,t+join,fade);b.gain.setValueCurveAtTime(cIn,t+join,fade);}
   catch(_){a.gain.setValueAtTime(1,t+join);a.gain.linearRampToValueAtTime(0,t+join+fade);b.gain.setValueAtTime(0,t+join);b.gain.linearRampToValueAtTime(tg,t+join+fade);}
  }else{
   a.gain.setValueAtTime(1,t+join);a.gain.linearRampToValueAtTime(0,t+join+fade);b.gain.setValueAtTime(0,t+join);b.gain.linearRampToValueAtTime(tg,t+join+fade);
  }
  target.start(t+join,offset);
 }
 const peak=.75*velocityGain(vel,{ampVelTrack:r.ampVelTrack??100})*10**((r.volume||0)/20)*(sh.gain||1)*voiceBankGain(name,v)*(opts.importTrim??1),release=Math.max(.008,(r.release||.08)*(sh.rel||1)),off=t+dur,g=v.out.gain,valueAt=when=>when<t?0:peak*Math.min(1,(when-t)/.008);v.envelopeAt=valueAt;g.value=0;g.setValueAtTime(0,t);g.linearRampToValueAtTime(peak,t+.008);g.setValueAtTime(valueAt(off),off);g.setTargetAtTime(0,off,release/3);source.start(t);const end=Math.min(t+(use?tailEnd:clip),off+release*1.8);fadeVoiceEnd(g,t,end,when=>when<off?valueAt(when):valueAt(off)*Math.exp(-(when-off)/(release/3)));v.cleanup=[a,b];
 v.liveRelease=now=>{if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(now);else{g.cancelScheduledValues(now);g.setValueAtTime(valueAt(now),now);}g.setTargetAtTime(0,now,release/3);fadeVoiceEnd(g,now,Math.min(v.end,now+release*1.8),when=>valueAt(now)*Math.exp(-(when-now)/(release/3)));for(const n of use?[source,target]:[source])try{n.stop(now+release*1.8);}catch(_){}v.end=Math.min(v.end,now+release*1.8);};
 if(!use){target.disconnect();b.disconnect();}finish(v,use?[source,target]:[source],end+.005);source.stop(Math.min(end,use?t+join+fade:t+clip));if(use)target.stop(end);
}

function attachReleaseEvent(v,name,instId,midi,t,dur,vel,opts){
 if(v.noteRelease||opts.trigger||opts._releaseSample||sampleMeta(name)?.releaseTriggerVersion!==1)return;
 const context=ctx,selectionVelocity=vel/(opts.velK||1),pools=new Map(['release','release_key'].map(trigger=>[trigger,regionPool(name,midi,selectionVelocity,{...opts,trigger})||[]]));
 if(![...pools.values()].some(p=>p.length))return;
 const prepared=new Map();for(const pool of pools.values())for(const r of pool){const sample=getPlaybackSample(ctx,name,r.id,true);if(sample)prepared.set(r.id,sample);}
 const cancel=voice=>{voice.cancelled=true;for(const n of voice.nodes||[])try{n.stop(context.currentTime);}catch(_){}try{voice.out.gain.cancelScheduledValues(context.currentTime);voice.out.gain.setValueAtTime(0,context.currentTime);}catch(_){};};
 v.noteRelease=createReleaseEvent({start:t,gate:t+dur,live:!!opts.liveHeld,pool:kind=>pools.get(kind),select:(trigger,held,candidates)=>selectRegions(name,midi,selectionVelocity,{...opts,trigger,heldSeconds:held,bankControls:trackControls[v.busId]}).filter(r=>candidates.includes(r)),cancel,
  spawn:(r,at,gain)=>{
   if(ctx!==context)return null;const sample=prepared.get(r.id)||getPlaybackSample(context,name,r.id,true),buffer=sample?.mappedLoop?.buffer||sample?.buf;
   if(!sample||!offline&&context.__native&&context.isBufferReady&&!context.isBufferReady(buffer)){if(offline)throw Error('Release non préparée : '+name+'/'+r.id);recordCut(v,'relâchement non préparé');stats.releaseNotReady=(stats.releaseNotReady||0)+1;document.dispatchEvent(new CustomEvent('audio-error',{detail:'Release non préparée : prépare la zone du clavier avant de jouer.'}));return null;}
   const voice=voiceOut(inst(instId),at,v.busId,null,null,{midi,vel});voice.instId=instId;voice.midi=midi;voice.isReleaseSample=true;voice.scheduledStart=at;voice.noteOff=at+sample.buf.duration;
   playMappedVoice(voice,sample,name,midi,at,sample.buf.duration,vel,{...opts,_releaseSample:true,liveHeld:false,legato:null,ctlCurve:releaseControlSnapshot(opts.ctlCurve,Math.max(0,Math.min(1,(at-t)/Math.max(.001,dur)))),releaseGain:gain});stats.releaseSamples=(stats.releaseSamples||0)+1;return voice;
  }
 });
}

const phrases=new WeakMap(),chords=new WeakMap();
function playMappedVoice(v,s,name,midi,t,dur,vel,opts){
 const inferred=!faithfulPlayback()&&s.inferredLoop&&(offline||!ctx.__native||ctx.isBufferReady?.(s.inferredLoop.buffer));
 if(inferred)s={...s,region:s.inferredRegion,mappedLoop:s.inferredLoop};
 v.sampleStarted=true;v.scheduledStart=t;v.bankId=name;const r=s.region;v.regionId=r?.id||null;v.loopMode=r?.loopMode||null;const program=zoneProgram(r),previous=v.legatoPrevious;v.legatoPrevious=null;
 if(sampleMeta(name)?.recordedLegato){
  countRecordedSelection(!!previous,r);
  if(r.recordedInterval){
   const tail=r.tailId?getSample(name,r.tailId,true):null;
   const check=validateRecordedTransition(sampleMeta(name),r,s,tail,midi,dur);
   if(check.ok){
    stopPreviousRecordedVoice(previous,t);
    if(r.tailId)return playRecordedTransition(v,s,name,midi,t,dur,vel,opts);
   }else{
    recordCut(v,'transition enregistrée indisponible ('+check.reason+')',t);
    if(previous&&!previous.supersededByLegato){
     const rem=Number.isFinite(previous.end)?Math.max(.008,Math.min(.03,previous.end-t)):.03;
     try{holdGain(previous.out.gain,t);previous.out.gain.linearRampToValueAtTime(0,t+rem);}catch(_){}
     previous.end=Math.min(Number.isFinite(previous.end)?previous.end:Infinity,t+rem+.005);
     previous.supersededByLegato=true;previous.endCause='legato_handoff';
     previous.noteRelease?.cancel?.();
    }
   }
  }
 }
 if(r.micBus!==undefined&&v.graph?.inputFor){const micIn=v.graph.inputFor(r.micBus),outlet=v.pan||v.out;outlet.disconnect();outlet.connect(micIn);v.destination=micIn;}
 const ctlv=r.ctl?regionControls(r,v.busId,opts.ctlCurve):null,liveMicGain=r.ctl?.some(q=>q.p==='AMP_VOLUME'||q.p==='AMP_DB');
 const largeGroup=(v.noteGroup?.length||1)>4;
 const keepSilentLive=!offline&&!lightActive()&&!largeGroup&&nativeGuard.load<.75&&(opts.liveHeld||dur>.15);
 if(ctlv&&ctlv.gain<=1e-4&&!ctlv.curved.length&&(!liveMicGain||!keepSilentLive)){dropVoice(v);return;}
 // Keep initially muted layers available on modest sustained notes, but never spawn silent zombies on massive multi-mic/multi-layer banks or under DSP load.
 const liveSwitch=ctlv?.layerOn!==undefined&&keepSilentLive&&r.loopMode!=='one_shot';
 if(!liveSwitch&&ctlv?.layerOn<.5){dropVoice(v);return;}
 const instrumentObj=v.instId?inst(v.instId):null;
 const voicing=!faithfulPlayback()&&!opts._releaseSample?importedVoicing(sampleMeta(name)):null;
 const gesture=opts._releaseSample?null:opts.gesture;
 const zoneEnvelope=phraseEnvelope(importedEnvelope(program.envelope,r,voicing),r,gesture);
 const isPerc=!!(isFixed(name)||instrumentObj?.kit||instrumentObj?.drum||instrumentObj?.hits||instrumentObj?.fam==='percu');
 const isPiano=!isPerc&&(instrumentObj?.fam==='claviers'||/piano|grand|kawai|upright|felt|steinway|bosendorfer/i.test(name+' '+(instrumentObj?.nom||'')));
 // 3.30.3 : micro-étalement d'accords (évite l'addition en phase des attaques simultanées sur le limiteur)
 let chordSpread=0;
 if(!faithfulPlayback()&&!isPerc&&!opts._releaseSample&&!opts.liveHeld&&r.art!=='__ir'&&v.busId!=null){
  if(!chords.has(ctx))chords.set(ctx,new Map());
  const lastChordOnTrack=chords.get(ctx),group=v.noteGroup||v;
  const prev=lastChordOnTrack.get(v.busId);
  if(prev&&Math.abs(prev.t-t)<0.002&&prev.noteGroup!==group){
   prev.idx=Math.min(5,prev.idx+1);prev.noteGroup=group;
   chordSpread=chordSpreadSeconds(prev.idx,strength('humanize'));
   prev.spread=chordSpread;
  }else if(prev?.noteGroup===group)chordSpread=prev.spread||0;
  else if(!prev||Math.abs(prev.t-t)>=0.002){
   lastChordOnTrack.set(v.busId,{t,idx:0,noteGroup:group});
  }
 }
 // Keep attacks and intonation coherent across takes. Variation lives in the gesture.
 const semitoneDelta=isPerc?0:(midi-r.root);
 const railsback=isPiano&&!faithfulPlayback()?railsbackStretchCents(midi):0;
 const repeatPitchMicro=opts._repeatPitchMicro&&['cordes','bois','cuivres','voix'].includes(instrumentObj?.fam)?opts._repeatPitchMicro:0;
 const rate=Math.pow(2,((midi-r.root)*(r.scaleTuning??100)+(r.tune||0)+railsback+repeatPitchMicro)/1200),sr=s.buf.sampleRate;
 const prepared=s.mappedLoop||mappedLoop(ctx,s.buf,r);let src=null;
 const base=prepared.base||0,last=Math.min((r.end??(s.buf.length+base))-base,prepared.buffer.length)/sr,loop=r.loopMode==='loop_continuous'||r.loopMode==='loop_sustain',one=r.loopMode==='one_shot';
 const prepStart=Number.isFinite(prepared.start)?Math.max(0,prepared.start):0;
 const prepEnd=Number.isFinite(prepared.end)&&prepared.end>prepStart?Math.min(prepared.buffer.length,prepared.end):prepared.buffer.length;
 // Only leading silence detected by the shared disk/PCM rule can move the start.
 const autoTrimSec=!faithfulPlayback()&&!r.offset&&!r.offsetExplicit&&s.autoTrimOffset>0?s.autoTrimOffset:0;
 const oldAutoTrim=r.autoTrimmed&&r.autoTrimStartSamples===r.offset&&!r.offsetExplicit;
 const keepTrim=!faithfulPlayback()&&bankAllowsAutoTrim(sampleMeta(name),name);
 const offset=mappedStartOffset(oldAutoTrim&&!keepTrim?0:r.offset||0,base,sr,last,loop?prepStart/sr:0,autoTrimSec);
 // 3.29.10 : une couche d'une même note (micro, prise) arrivée en retard part à la position où en sont ses sœurs déjà
 // jouées. La référence exclut sampleDelay : ce délai appartient au preset, pas au chargement.
 // L’enveloppe et le vibrato gardent leur attaque locale ; seul le curseur PCM est recalé ici.
 let begin=offset,first=Infinity;
 if(loop&&v.noteGroup)for(const x of v.noteGroup)if(x!==v&&!x.cancelled&&x.mappedStartAt!==undefined)first=Math.min(first,x.mappedStartAt);
 const behind=t-first,catchUp=behind>.03&&behind<120;
 if(catchUp){const ls=prepStart/sr,le=prepEnd/sr;begin=offset+behind*rate;if(begin>=le&&le>ls)begin=ls+(begin-ls)%(le-ls);stats.caughtUp=(stats.caughtUp||0)+1;}
 v.mappedStartAt=catchUp?first:t;
 let output=v.out;const cleanup=[],liveUpdates=[];let liveFilter=null,primaryFilterNode=null;
 // 3.29.41 (Lot 12) + 5.10 : préserver l'image stéréo native des banques importées (pas de double panning), Key-to-Pan sur sources mono uniquement
 const nativeStereo=(s.buf?.numberOfChannels||r.channels||1)>=2&&!!sampleMeta(name)?.pack;
 const kPan=!faithfulPlayback()&&!opts._releaseSample&&!nativeStereo&&r.art!=='__ir'?keyToPan(midi,instrumentObj,{isMonophonic:!!r.decentChoke}):0;
 const totalPan=Math.max(-1,Math.min(1,(r.pan||0)+kPan));
 const voicePanNode=Math.abs(totalPan)>1e-4?applyVoicePan(v,totalPan):v.pan;
 // 3.29.27 : envois de la couche vers les bus d'effets de l'auteur (salle, écho), après l'enveloppe, à son propre dosage
 if(r.sends?.length&&v.graph?.sendInput){const outlet=v.pan||v.out;for(const [k,amount] of r.sends){const input=v.graph.sendInput(k);if(!input||!(amount>0))continue;const send=ctx.createGain();send.gain.value=amount;outlet.connect(send);send.connect(input);cleanup.push(send);}}
 // All imported controlled layers remain alive at zero, including banks without mic buses. Moving
 // the wheel can reveal the other layer without restarting the held note.
 if(liveSwitch){
  const gate=ctx.createGain();gate.gain.value=ctlv.layerOn>=.5?1:0;
  gate.connect(output);output=gate;cleanup.push(gate);
  liveUpdates.push((_,at)=>gate.gain.setTargetAtTime(regionControls(r,v.busId).layerOn>=.5?1:0,at,.012));
 }
 if(liveMicGain){const layer=ctx.createGain();layer.gain.value=ctlv.gain;layer.connect(output);output=layer;cleanup.push(layer);liveUpdates.push((values,at)=>{let gain=1;for(const q of r.ctl)if((q.p==='AMP_VOLUME'||q.p==='AMP_DB')&&!opts.ctlCurve?.[q.c]?.length){const x=Math.max(0,Math.min(1,Number(values[q.c]??q.d))),y=q.t?evalTable(q.t,x):q.lo+(q.hi-q.lo)*x;gain*=q.p==='AMP_DB'?10**(y/20):Math.max(0,y);}layer.gain.setTargetAtTime(gain,at,.02);});}
 if(r.velocityMode==='linear'&&r.ctl?.some(q=>q.p==='AMP_VEL_TRACK')){
  const pressure=ctx.createGain(),initialTrack=ctlv?.ampVelTrack??r.ampVelTrack??1;let currentTrack=initialTrack;
  pressure.gain.value=velocityGain(vel,{ampVelTrack:initialTrack});pressure.connect(output);output=pressure;cleanup.push(pressure);
  liveUpdates.push((_values,at)=>{const track=regionControls(r,v.busId,opts.ctlCurve).ampVelTrack??r.ampVelTrack??1;if(track===currentTrack)return;currentTrack=track;pressure.gain.setTargetAtTime(velocityGain(vel,{ampVelTrack:track}),at,.02);});
 }
 const behavior=velocityBehavior(r,faithfulPlayback());
 if(behavior){
  const layer=ctx.createGain(),curve=behaviorCurve(behavior,midi,vel,trackControls[v.busId],opts.ctlCurve,dur);layer.gain.value=curve?curve[0]:behaviorGain(behavior,midi,vel,trackControls[v.busId]);
  if(curve&&dur>.001)layer.gain.setValueCurveAtTime(curve,t+.0001,Math.max(.001,dur-.0001));
  layer.connect(output);output=layer;cleanup.push(layer);
  if(behaviorHasLiveGain(behavior))liveUpdates.push((values,at)=>{if(layer.gain.cancelAndHoldAtTime)layer.gain.cancelAndHoldAtTime(at);else layer.gain.cancelScheduledValues(at);layer.gain.setTargetAtTime(behaviorGain(behavior,midi,vel,values),at,.02);});
 }
 if(r.markLayer){const layer=ctx.createGain(),graph=buses[v.busId]?.mark;if(!graph)throw Error('Mélange Mark non préparé');layer.connect(output);cleanup.push(layer,graph.bind(layer.gain,r.markLayer,t));output=layer;}
 // 3.26.14 : couche pilotée par la courbe Modulation (molette CC1) pendant la note ; après la note, la dernière valeur reste.
 if(ctlv?.curved.length){const dur0=Math.max(.001,dur);for(const {q,curve} of ctlv.curved){const cg=ctx.createGain(),y=x=>{x=Math.max(0,Math.min(1,x));const w=q.t?evalTable(q.t,x):q.lo+(q.hi-q.lo)*x;return q.p==='AMP_DB'?Math.pow(10,Math.max(-120,Math.min(24,w))/20):Math.max(0,w);};cg.gain.setValueAtTime(y(curve[0][1]),t);for(const [x,val] of curve.slice(1))cg.gain.linearRampToValueAtTime(y(val),t+Math.max(0,Math.min(1,x))*dur0);cg.connect(output);output=cg;cleanup.push(cg);}}
 // Compensation légère uniquement sur les prises sans filtre auteur.
 const tComp=!faithfulPlayback()&&!opts._releaseSample&&r.art!=='__ir'&&!isPerc?transpositionCompensation(semitoneDelta):null;
 const authoredFilter=r.filterHz||r.filterType||r.ftab||r.extraFilters?.length||r.fenv||r.filterVelocity||r.sfzFilters?.length;
 if(!authoredFilter&&tComp?.highShelfDb<-.1&&!lightActive()&&active.size<14){
  const shelf=ctx.createBiquadFilter();shelf.type='highshelf';shelf.frequency.value=tComp.highShelfHz;
  shelf.gain.value=tComp.highShelfDb;shelf.connect(output);output=shelf;cleanup.push(shelf);
 }
 if(!authoredFilter&&tComp?.active&&tComp.presenceDb>.1&&!lightActive()&&active.size<14){
  const pk=ctx.createBiquadFilter();pk.type='peaking';pk.frequency.value=tComp.presenceHz;pk.Q.value=tComp.presenceQ;pk.gain.value=tComp.presenceDb;pk.connect(output);output=pk;cleanup.push(pk);
 }
 // 3.26.16 + 3.30.1 : filtres de couche fidèles (SFZ 1 & 2, Decent 1p/2p/4p/6p, enveloppes, LFO, CC)
 const vfAmt=r.vf?r.vf.amt*(ctlv?.fvel??1)*(1-Math.max(0,Math.min(1,vel))):0;
 if(r.groupFx?.length){const gfx=groupVoiceEffects(ctx,r.groupFx,ctlv,output,cleanup,t,(r.loopMode==='one_shot'?Infinity:t+dur)+Math.max(.5,(r.release||.1)*4)+2);output=gfx.output;liveUpdates.push((_values,at)=>gfx.update(r.ctl?regionControls(r,v.busId,opts.ctlCurve):null,at));}
 if(r.extraFilters)output=extraVoiceFilters(ctx,r,vfAmt,output,cleanup,ctlv,apply=>liveUpdates.push((_,at)=>apply(regionControls(r,v.busId),at)));
 else if(r.vf&&!r.vf.main&&vfAmt>1e-4){const f2=createAuthoredFilter(ctx,{type:'lowpass',hz:Math.max(10,Math.min(ctx.sampleRate*.45,evalTable(r.vf.tab,Math.max(0,r.vf.x0-vfAmt)))),qDb:BUTTERWORTH_LP_Q_DB,staticOnly:true},cleanup);f2.output.connect(output);output=f2.input;}
 const wantSustainLfo=loop&&!authoredFilter&&!gesture&&!faithfulPlayback()&&!opts._releaseSample&&!isPerc&&!r.filterLfo&&!(r.sfzFilters?.length)&&!lightActive()&&active.size<4&&(dur>.9||opts.liveHeld);
 let fusedVelCutoff=null;
 const filterEnvReleases=[],sfzLfoDeferred=[];
 const startNote=t+(r.sampleDelay||0),oneShotNote=r.loopMode==='one_shot',offNote=t+dur;
 const curTrackCtl=trackControls[v.busId]||{};
 if(r.sfzFilters?.length){
  // 3.30.1 : chaîne complète SFZ (Filtre 1 -> Filtre 2, 1p/2p/4p/6p, LP/HP/BP/BRF/PKF/LS/HS, veltrack, keytrack, fileg, fillfo, CC)
  for(const sf of [...r.sfzFilters].reverse()){
   const vNorm=Math.max(0,Math.min(1,vel));
   const baseDetune=(sf.velTrackCents?sf.velTrackCents*vNorm:0)
    +(sf.keyTrackCents?(midi-(sf.keyCenter??60))*sf.keyTrackCents:0)
    +(sf.randomCents?(Math.random()*2-1)*sf.randomCents:0);
   const ccDetune=vals=>{let s=0;for(const b of sf.cutoffCc||[]){const x=Math.max(0,Math.min(1,Number(vals?.[b.c]??0)));s+=x*b.cents;}return s;};
   const ccResDb=vals=>{let s=0;for(const b of sf.resCc||[]){const x=Math.max(0,Math.min(1,Number(vals?.[b.c]??0)));s+=x*b.db;}return s;};
   const totalResDb=(sf.resDb||0)+ccResDb(curTrackCtl);
   const hasMod=!!(sf.eg||sf.lfo||sf.cutoffCc?.length||sf.resCc?.length);
   const qDbVal=Math.max(-24,Math.min(40,totalResDb+BUTTERWORTH_LP_Q_DB));
   const linQVal=Math.max(0.0001,Math.min(40,0.70710678*Math.pow(10,totalResDb/20)));
   const flt=createAuthoredFilter(ctx,{
    type:sf.type,hz:sf.hz,qDb:qDbVal,q:linQVal,gainDb:sf.gainDb||0,
    detune:baseDetune+ccDetune(curTrackCtl),staticOnly:!hasMod
   },cleanup);
   flt.output.connect(output);output=flt.input;
   if(!primaryFilterNode)primaryFilterNode=flt;
   if(sf.eg){
    const egH=attachFilterEnvelopeCents(ctx,flt,sf.eg,{start:startNote,gate:oneShotNote?Infinity:offNote,velNorm:vNorm},cleanup);
    if(egH)filterEnvReleases.push(egH);
   }
   if(sf.lfo)sfzLfoDeferred.push({flt,lfo:sf.lfo});
   if(sf.cutoffCc?.length||sf.resCc?.length){
    liveUpdates.push((vals,at)=>{
     if(sf.cutoffCc?.length){
      const d=baseDetune+ccDetune(vals);
      flt.setDetune(d,at,true);
     }
     if(sf.resCc?.length){
      const rDb=(sf.resDb||0)+ccResDb(vals);
      const qv=flt.spec.usesDbQ?Math.max(-24,Math.min(40,rDb+BUTTERWORTH_LP_Q_DB)):Math.max(0.0001,Math.min(40,0.70710678*Math.pow(10,rDb/20)));
      flt.setQ(qv,at,true);
     }
    });
   }
  }
 }
 else if(r.ftab){
  const nyq=ctx.sampleRate*.45,hz=x=>Math.max(10,Math.min(nyq,evalTable(r.ftab,Math.max(0,Math.min(1.0001,x))))),x0=(ctlv?.filterPos??r.fx0)-(r.vf?.main?vfAmt:0);
  const res=ctlv?.filterRes;
  const initQDb=res!=null?20*Math.log10(Math.max(1e-3,res)):(r.filterLinearQ!==undefined?20*Math.log10(r.filterLinearQ):(r.filterQ??BUTTERWORTH_LP_Q_DB));
  const flt=createAuthoredFilter(ctx,{type:r.filterType||(r.filterOnePole?'lowpass_1pl':'lowpass'),poles:r.filterPoles,hz:hz(x0),qDb:initQDb,staticOnly:false},cleanup);
  const fe=r.fenv&&{delay:r.fenv.delay||0,hold:r.fenv.hold||0,a:Math.max(.001,ctlv?.fa??r.fenv.a),d:Math.max(.001,ctlv?.fd??r.fenv.d),s:Math.max(0,Math.min(1,ctlv?.fs??r.fenv.s)),r:Math.max(.005,ctlv?.fr??r.fenv.r),amt:ctlv?.famt??r.fenv.amt};
  if(!fe||!fe.amt)flt.setFrequency(hz(x0),t,false);
  else{const env=u=>u<fe.a?u/fe.a:u<fe.a+fe.d?1+(fe.s-1)*(u-fe.a)/fe.d:fe.s,one0=r.loopMode==='one_shot',gate=one0?Infinity:Math.max(.002,dur),first=Math.min(gate,fe.a+fe.d),N=Math.max(2,Math.min(128,Math.ceil(first/.03)+1)),c=new Float32Array(N);
   for(let i=0;i<N;i++)c[i]=hz(x0+fe.amt*env(first*i/(N-1)));
   for(const f of flt.biquads){f.frequency.setValueAtTime(c[0],t);f.frequency.setValueCurveAtTime(c,t+1e-4,Math.max(.001,first-1e-4));}
   if(gate<Infinity&&fe.r>0.001){const e0=env(gate),M=32,rc=new Float32Array(M);for(let i=0;i<M;i++)rc[i]=hz(x0+fe.amt*e0*(1-i/(M-1)));for(const f of flt.biquads)f.frequency.setValueCurveAtTime(rc,t+gate+2e-4,fe.r);}}
  liveFilter=mappedFilterLive(ctx,flt,r.ftab,x0,res??r.filterLinearQ??10**((r.filterQ??BUTTERWORTH_LP_Q_DB)/20),fe,t,one?Infinity:t+dur);
  liveUpdates.push((_values,at)=>{const c=r.ctl?regionControls(r,v.busId,opts.ctlCurve):null;const amount=r.vf?r.vf.amt*(c?.fvel??1)*(1-Math.max(0,Math.min(1,vel))):0;const env=r.fenv&&{delay:r.fenv.delay||0,hold:r.fenv.hold||0,a:Math.max(.001,c?.fa??r.fenv.a),d:Math.max(.001,c?.fd??r.fenv.d),s:Math.max(0,Math.min(1,c?.fs??r.fenv.s)),r:Math.max(.005,c?.fr??r.fenv.r),amt:c?.famt??r.fenv.amt};liveFilter.apply((c?.filterPos??r.fx0)-(r.vf?.main?amount:0),c?.filterRes??r.filterLinearQ??10**((r.filterQ??BUTTERWORTH_LP_Q_DB)/20),at,env);});
  flt.output.connect(output);output=flt.input;primaryFilterNode=flt;
 }
 else if(r.filterOnePole||r.filterType||(r.filterHz&&(r.filterHz<ctx.sampleRate*.49||r.filterVelocity||r.filterLfo||r.filterCc||ctlv?.filterRes!=null))){
  // 3.30.1 : respecter la fréquence de coupure statique de l'auteur (ne jamais l'écraser par velocityFilterCutoff sans filVelTrack explicite)
  const vf=r.filterVelocity;
  const vNorm=Math.max(0,Math.min(1,vel));
  let baseHz=r.filterHz||16500;
  const hasExplicitFvt=Number.isFinite(Number(r.filVelTrack))&&Number(r.filVelTrack)>0;
  if(vf)baseHz=baseHz+vf.amount*(vf.lo+(vf.hi-vf.lo)*vNorm);
  else if(hasExplicitFvt)baseHz=velocityFilterCutoff(vel,{explicitHz:baseHz,filVelTrack:Number(r.filVelTrack),fMin:Math.max(1000,baseHz*0.32),lockedLow:baseHz<500});
  const res=ctlv?.filterRes;
  const qDbVal=res!=null?20*Math.log10(Math.max(1e-3,res)):(r.filterLinearQ!==undefined?20*Math.log10(r.filterLinearQ):(r.filterQ??BUTTERWORTH_LP_Q_DB));
  const hasLive=!!(r.filterLfo||r.filterCc||r.fenv||res!=null||r.ctl?.some(q=>q.p==='FILTER_RES'));
  const flt=createAuthoredFilter(ctx,{type:r.filterType||(r.filterOnePole?'lowpass_1pl':'lowpass'),poles:r.filterPoles,hz:Math.max(10,Math.min(ctx.sampleRate*.49,baseHz)),qDb:qDbVal,gainDb:r.filterGain||0,staticOnly:!hasLive},cleanup);
  flt.output.connect(output);output=flt.input;primaryFilterNode=flt;
  if(r.ctl?.some(q=>q.p==='FILTER_RES')){
   liveUpdates.push((_values,at)=>{const c=regionControls(r,v.busId,opts.ctlCurve);if(c?.filterRes!=null)flt.setQ(flt.spec.usesDbQ?20*Math.log10(Math.max(1e-3,c.filterRes)):Math.max(1e-3,c.filterRes),at,true);});
  }
 }
 else if(!authoredFilter&&!faithfulPlayback()&&!opts._releaseSample&&r.art!=='__ir'&&!isPerc&&!r.extraFilters?.length&&!r.filterHz&&!r.filterCc&&!r.filterLfo&&!r.fenv&&r.filVelTrack===undefined){
  // 5.10 (Lot 2) : pas de passe-bas synthétique sur les banques multi-vélocités (pp/mp/mf/ff déjà enregistrées) ;
  // animation douce réservée aux zones strictement monocouches sous vel < 0.95.
  const velLayers=mappedVelocityLayers(sampleMeta(name),r);
  const isMultiVel=velLayers>1||(Number.isFinite(r.lovel)&&r.lovel>0)||(Number.isFinite(r.hivel)&&r.hivel<127)||(Number.isFinite(r.loVel)&&r.loVel>0)||(Number.isFinite(r.hiVel)&&r.hiVel<127);
  if(!isMultiVel&&vel<0.95){
   const fMin=Math.max(voicing?.minHz??5800,5800);
   const fc=Math.max(200,Math.min(ctx.sampleRate*.49,velocityFilterCutoff(vel,{fMin,fMax:18000,filVelTrack:0.42})));
   const needDiscreteFilter=!!r.filterLfo||!!r.filterCc||wantSustainLfo;
   if(fc<16000||needDiscreteFilter){
    if(!needDiscreteFilter&&output===v.out&&!!v.out.isPupitreVoice&&!r.vibrato&&!r.ampLfo&&!v.out.sourceUsed){
     fusedVelCutoff=fc;
    }else{
     const f=voiceLowpass(fc);f.connect(output);output=f;primaryFilterNode=f;cleanup.push(f);
    }
   }
  }
 }
 // 3.30.1 : trémolo (SFZ amplfo_* ou Decent <lfo> AMP_VOLUME)
 let ampLfoNode=null;
 if(r.ampLfo&&(ctlv?.ALFO_AMOUNT!=null||Math.abs(r.ampLfo.depthDb||0)>0.05||Math.abs(r.ampLfo.depthLin||0)>0.005)&&(r.ampLfo.frequency||0)>0){
  const tg=ctx.createGain();tg.gain.value=1;tg.connect(output);output=tg;cleanup.push(tg);ampLfoNode=tg;
 }
 // 3.29.27 : voix fusionnée native pour les banques importées : quand la couche n'a ni filtre discret, ni effet, ni
 // gain intermédiaire, ni vibrato modulé, la source d'échantillon (et son filtre de vélocité) est portée par la voix native
 const fusedMapped=output===v.out&&!!v.out.isPupitreVoice&&!r.vibrato&&!v.out.sourceUsed;
 src=fusedMapped?v.out.source:ctx.createBufferSource();if(fusedMapped){v.out.sourceUsed=true;stats.fusedMapped=(stats.fusedMapped||0)+1;if(fusedVelCutoff!=null)primaryFilterNode=v.out.lowpass(fusedVelCutoff,BUTTERWORTH_LP_Q_DB);}
 src.buffer=prepared.buffer;src.playbackRate.value=rate;
 if(loop){src.loop=true;src.loopStart=prepStart/sr;src.loopEnd=prepEnd/sr;}
 if(!fusedMapped)src.connect(output);
 v.mappedSources=[src];
 const shape=opts.shape||{},start=startNote+chordSpread,oneShot=oneShotNote,off=offNote+chordSpread;v.scheduledStart=start;if(!Number.isFinite(v.noteOff)||v.noteOff<start)v.noteOff=Math.max(start,off);
 // 3.29.27 : glissement de l'auteur en jeu monophonique : départ à la hauteur de la note encore tenue sur la piste
 if(ctlv?.glide>.001&&r.decentChoke){let prev=null;for(const x of v.polyphony?.list||[])if(x!==v&&x.busId===v.busId&&x.instId===v.instId&&Number.isFinite(x.midi)&&x.midi!==midi&&(x.scheduledStart??Infinity)<start&&(x.releasedAt!=null?x.releasedAt>=start-.03:(x.noteOff??x.end)>=start-.06)&&(!prev||x.scheduledStart>prev.scheduledStart))prev=x;
  if(prev){const cents=(prev.midi-midi)*100,g=Math.min(10,ctlv.glide);src.detune.setValueAtTime(cents,start);src.detune.linearRampToValueAtTime(0,start+g);v.glideEnd=start+g;v.vibAnchor=prev.vibAnchor??prev.scheduledStart;stats.authorGlides=(stats.authorGlides||0)+1;
   // 3.29.36 : la note étouffée suit le même glissé pendant son fondu : les deux prises restent à la même hauteur au
   // lieu de battre l'une contre l'autre (creux et petit accroc à chaque liaison)
   for(const x of v.polyphony?.list||[])if(x!==v&&x.busId===v.busId&&x.instId===v.instId&&x.midi===prev.midi&&x.scheduledStart===prev.scheduledStart&&x.mappedSources&&x.legatoFollowAt!==start&&!((x.glideEnd??0)>start)){x.legatoFollowAt=start;for(const s0 of x.mappedSources)try{s0.detune.setValueAtTime(0,start);s0.detune.linearRampToValueAtTime(-cents,start+g);}catch(_){/* prise déjà arrêtée */}stats.legatoFollows=(stats.legatoFollows||0)+1;}}}
  if(r.pitchEg&&r.pitchEg.depth){
   const peg=r.pitchEg,pAtk=Math.max(.001,peg.attack||0),pDec=Math.max(.001,peg.decay||.05);
   src.detune.setValueAtTime(0,start);
   if(pAtk>.001){src.detune.linearRampToValueAtTime(peg.depth,start+pAtk);src.detune.linearRampToValueAtTime(0,start+pAtk+pDec);}
   else{src.detune.setValueAtTime(peg.depth,start);src.detune.linearRampToValueAtTime(0,start+pDec);}
  }
  if(!oneShot&&start>=off){dropVoice(v);return;}
  // 5.9.1 (Lot 3) : courbe de vélocité musicale adaptée au nombre de couches (12 dB multi-couches / 22 dB monocouche,
  // gamma 0.65) appliquée en mode fidèle comme en mode créatif pour éviter la double atténuation -34 dB par défaut.
  const velTrack=ctlv?.ampVelTrack??r.ampVelTrack;
  const layers=mappedVelocityLayers(sampleMeta(name),r);
  const isMultiLayer=layers>1||(Number.isFinite(r.lovel)&&r.lovel>0)||(Number.isFinite(r.hivel)&&r.hivel<127);
  const velOpts={multiLayer:isMultiLayer,...(velTrack!==undefined?{ampVelTrack:velTrack}:{})};
  let velocity=r.velocityMode==='linear'&&r.ctl?.some(q=>q.p==='AMP_VEL_TRACK')?1:velocityGain(vel,velOpts);
  if(r.velCurve){
   const pts=Object.entries(r.velCurve).map(([k,val])=>[+k,val]).filter(([k,val])=>Number.isFinite(k)&&Number.isFinite(val)).sort((a,b)=>a[0]-b[0]);
   if(pts.length){
    const vm=Math.max(1,Math.min(127,vel*127));
    if(vm<=pts[0][0])velocity=pts[0][1]*(vm/Math.max(1,pts[0][0]));
    else if(vm>=pts[pts.length-1][0])velocity=pts[pts.length-1][1];
    else for(let i=1;i<pts.length;i++)if(vm<=pts[i][0]){const [x0,y0]=pts[i-1],[x1,y1]=pts[i];velocity=y0+(y1-y0)*((vm-x0)/Math.max(1e-6,x1-x0));break;}
   }
  }
  const importedBank=!!sampleMeta(name)?.pack||String(name).startsWith('pk_ext_');
  // Compter les notes musicales distinctes (pas les couches micro d'une même note) pour ne pas écraser une banque multi-micros
  let sameBusNotes=1;
  if(!faithfulPlayback()&&v.polyphony?.list){
   const seen=new Set();
   for(const x of v.polyphony.list){
    if(x.cancelled||x.busId!==v.busId||(x.end??Infinity)<=start)continue;
    seen.add(x.joinParent||x);
   }
   sameBusNotes=Math.max(1,seen.size);
  }
  const polyTrim=faithfulPlayback()?1:polyDensityGain(sameBusNotes,importedBank);
  const ampKtDb=r.ampKeytrack?(midi-(r.ampKeycenter??60))*r.ampKeytrack:0;
  const ampRandDb=(r.ampRandom?(Math.random()*2-1)*0.5*r.ampRandom:0)+(opts._repeatAmpMicroDb||0);
  const peak=.75*velocity*(gesture?.gain??1)*10**(((r.volume||0)+ampKtDb+ampRandDb)/20)*(shape.gain||1)*(liveMicGain?1:ctlv?ctlv.gain:1)*voiceBankGain(name,v)*(opts.importTrim??1)*(opts.releaseGain??1)*polyTrim;
  const wasAutoTrimmed=keepTrim&&!!(r.autoTrimmed||s.autoTrimmed||autoTrimSec>0);
  const vClamped=Math.max(0,Math.min(1,vel));
  const velAttackOffset=((r.vel2?.attack??r.vel2attack)||0)*vClamped;
  const velDecayOffset=(r.vel2?.decay||0)*vClamped;
  const velSustainOffset=(r.vel2?.sustain||0)*vClamped/100;
  const velReleaseOffset=(r.vel2?.release||0)*vClamped;
  const velHoldOffset=(r.vel2?.hold||0)*vClamped;
  const regRel=!faithfulPlayback()&&!isPerc&&!opts._releaseSample&&!(r.authorAdsr&8)&&!r.ctl?.some(q=>q.p==='ENV_RELEASE')?registerReleaseFactor(midi):1;
  const envelopeCurves = r.envelopeCurves ?? (sampleMeta(name)?.reader?.format === 'decent' && !r.linearRelease ? DECENT_CURVES : null);
  const envelopeSpec=c=>r.ampEnvelope===false?{attack:wasAutoTrimmed?.0015:.0001,hold:0,decay:0,sustain:1,release:.002,delay:0}:{...(envelopeCurves?.some(x=>x)?{curves:envelopeCurves}:{}),linearRelease:r.linearRelease===true,attack:(faithfulPlayback()||(r.authorAdsr&1)||c?.attack!=null)?Math.max(.0001,((c?.attack??zoneEnvelope.attack)+velAttackOffset)*(shape.att||1)):velocityAttackSeconds(Math.max(0.0001,(c?.attack??zoneEnvelope.attack)+velAttackOffset)*(shape.att||1),vel,{isPercussion:isPerc,family:instrumentObj?.fam||'',autoTrimmed:wasAutoTrimmed,semitoneDelta}),hold:Math.max(0,(zoneEnvelope.hold||0)+velHoldOffset),decay:Math.max(0,(c?.decay??zoneEnvelope.decay)+velDecayOffset),sustain:Math.max(0,Math.min(1,(c?.sustain??zoneEnvelope.sustain)+velSustainOffset)),release:Math.max(.002,((c?.release??zoneEnvelope.release)+velReleaseOffset)*(shape.rel||1)*regRel),delay:zoneEnvelope.delay};
 const sourceEnd=start+(last-begin)/rate,g=v.out.gain;let tail=null,tailCancelled=false,finished=false;
 const positionAt=when=>{const raw=begin+Math.max(0,when-start)*rate,ls=prepStart/sr,le=prepEnd/sr;return src.loop&&raw>=le&&le>ls?ls+(raw-ls)%(le-ls):raw;};
 // A live-held sustain exits at its actual cursor by disabling its loop at key-up.
 // Scheduled notes use an unlooped continuation at the precisely scheduled gate.
 if(r.loopMode==='loop_sustain'&&!opts.liveHeld){const pos=positionAt(off);tail=ctx.createBufferSource();tail.buffer=prepared.buffer;tail.playbackRate.value=rate;tail.connect(output);tail.start(off,pos);v.mappedSources?.push(tail);}
 const naturalEnd=oneShot||!loop?sourceEnd:r.loopMode==='loop_sustain'&&!opts.liveHeld?off+(last-positionAt(off))/rate:Infinity;
 const envSpec0=envelopeSpec(ctlv);
 const owner=v.joinParent||v,from=owner.legFrom;
 const canJoin=(opts.legato||opts.art==='leg')&&!opts._releaseSample&&!opts.trigger&&!opts.reverse&&!opts.perfChord&&
  !isPerc&&!isPiano&&!oneShot&&!r.recordedInterval&&!r.decentChoke&&!sampleMeta(name)?.recordedLegato&&
  !['plucked','keys','piano','drum','percussion'].includes(sampleMeta(name)?.importRole)&&!r.ctl?.some(q=>q.p.startsWith('ENV_'));
 const old=canJoin&&from?(from.voice.group||[from.voice]).filter(x=>x.joinLevel&&!x.cancelled&&x.end>start+.008&&
  (x.releasedAt==null||x.releasedAt>=start-.035)&&x.scheduledStart<start-.01):[];
 if(from)from.voice.legFrom=null;
 const joining=old.length&&start-from.time>.025&&envSpec0.delay<.06&&envSpec0.attack<.25;
 if(joining){
  const window=opts.emotional?.amount?joinShape(opts.emotional,start-from.time,dur,midi-from.midi):joinDuration(start-from.time,dur);
  const agility=opts.emotional?.agility||0;
  const authorAttackLocked=!!((r.authorAdsr&1)||ctlv?.attack!=null);
  let targetAttack=!authorAttackLocked&&(agility>.25||opts.emotional?.heldToFast)
   ?Math.max(window,Math.min(envSpec0.attack,Math.max(window,envSpec0.attack*(1-.55*Math.max(agility,.45)))))
   :Math.max(envSpec0.attack,window);
  const atJoin=start+envSpec0.delay;
  const avail=Math.min(...old.map(x=>usableOverlap(x,atJoin,targetAttack).seconds));
  if(avail>0&&avail<targetAttack-1e-6)targetAttack=Math.max(.004,avail);
  envSpec0.attack=targetAttack;
  if(!authorAttackLocked)envSpec0.curves=[0,...(envSpec0.curves||[0,0,0]).slice(1)];
 }
 const amplitude=mappedAmplitude(ctx,g,envSpec0,{start,gate:oneShot?Infinity:off,peak,sourceEnd:naturalEnd,onEnd(end){
  if(!finished)return;v.end=end;
  if(r.loopMode==='loop_sustain'&&!opts.liveHeld&&!v.mappedReleasedAt)src.stop(Math.min(off,end+.005));else src.stop(end+.005);
  if(tail&&!tailCancelled)tail.stop(end+.005);
 }});
 // 3.30.3 : extinction spectrale naturelle au relâchement (Release Damping) sur le filtre existant (0 nœud supplémentaire)
 const dampParam=!authoredFilter&&!faithfulPlayback()&&!isPerc&&!opts._releaseSample&&!r.sfzFilters?.length&&!r.fenv&&!liveFilter&&!r.filterLfo&&!r.filterVelocity&&!r.filterCc
  ?(primaryFilterNode?.frequency?{p:primaryFilterNode.frequency,fc:primaryFilterNode.frequency.value}:null)
  :null;
 if(gesture&&dampParam&&opts.liveHeld){
  v.pressureTimbre=(pressure,at)=>{
   if(v.cancelled||v.mappedReleasedAt!=null||at>=v.noteOff||faithfulPlayback())return;
   const hz=dampParam.fc*2**((pressure-.7)*.4*strength('dynamics'));
   dampParam.p.setTargetAtTime(Math.max(100,Math.min(ctx.sampleRate*.48,hz)),at,.045);
  };
 }
 const applyReleaseDamping=when=>{
  if(!dampParam||!Number.isFinite(when))return;
  const targetHz=Math.max(550,dampParam.fc*0.65);
  if(targetHz<dampParam.fc-80){
   try{dampParam.p.setTargetAtTime(targetHz,when,Math.max(0.06,envSpec0.release*0.55));}catch(_){}
  }
 };
 if(!oneShot&&!opts.liveHeld&&Number.isFinite(off))applyReleaseDamping(off);
 v.envelopeAt=amplitude.valueAt;
 if(r.ctl?.some(q=>/^ENV_/.test(q.p)))liveUpdates.push((_values,at)=>amplitude.apply(envelopeSpec(regionControls(r,v.busId,opts.ctlCurve)),at));
 // 3.30.1 : LFO de filtre SFZ (fillfo_* en cents) avec modulation CC profondeur/fréquence
 for(const item of sfzLfoDeferred){
  const lfoDepthOf=vals=>{let d=item.lfo.depthCents||0;for(const b of item.lfo.depthCc||[])d+=Math.max(0,Math.min(1,Number(vals?.[b.c]??0)))*b.cents;return Math.abs(d);};
  const lfoFreqOf=vals=>{let fr=item.lfo.freq||1;for(const b of item.lfo.freqCc||[])fr+=Math.max(0,Math.min(1,Number(vals?.[b.c]??0)))*b.hz;return Math.max(0.01,Math.min(50,fr));};
  const h=attachFilterLfoCents(ctx,item.flt,{frequency:lfoFreqOf(curTrackCtl),depthCents:lfoDepthOf(curTrackCtl),delay:item.lfo.delay||0,rise:item.lfo.fade||0.02,start,stopAt:amplitude.end+.01},cleanup);
  if(h&&(item.lfo.depthCc?.length||item.lfo.freqCc?.length)){
   liveUpdates.push((vals,at)=>{h.setDepth(lfoDepthOf(vals),at);h.setFrequency(lfoFreqOf(vals),at);});
  }
 }
 // 3.30.1 : trémolo ampLfo (SFZ amplfo_* / Decent LFO AMP_VOLUME)
 if(ampLfoNode&&r.ampLfo){
  const depthLin=ctlv?.ALFO_AMOUNT!=null?Math.min(.95,ctlv.ALFO_AMOUNT*(r.ampLfo.span??.5)):r.ampLfo.depthLin??Math.min(0.95,Math.abs(1-Math.pow(10,-Math.abs(r.ampLfo.depthDb||0)/20)));
  const alfo=ctx.createOscillator(),adep=ctx.createGain();
  alfo.type=r.ampLfo.shape||'sine';alfo.frequency.value=Math.max(0.01,Math.min(50,ctlv?.ALFO_FREQ??r.ampLfo.frequency??4));
  const at0=start+Math.max(0,r.ampLfo.delay||0),fade=Math.max(0,r.ampLfo.fade||0.02);
  adep.gain.setValueAtTime(0,start);if(at0>start)adep.gain.setValueAtTime(0,at0);
  if(fade>0.002)adep.gain.linearRampToValueAtTime(depthLin,at0+fade);else adep.gain.setValueAtTime(depthLin,at0);
  if(ctlv?.ALFO_FREQ!=null||ctlv?.ALFO_AMOUNT!=null)liveUpdates.push((_,at)=>{
   const c=regionControls(r,v.busId);
   if(c.ALFO_FREQ!=null)alfo.frequency.setTargetAtTime(Math.max(.01,Math.min(50,c.ALFO_FREQ)),at,.02);
   if(c.ALFO_AMOUNT!=null)adep.gain.setTargetAtTime(Math.min(.95,c.ALFO_AMOUNT*(r.ampLfo.span??.5)),Math.max(at,at0+fade),.02);
  });
  alfo.connect(adep);adep.connect(ampLfoNode.gain);alfo.start(start);if(Number.isFinite(amplitude.end))alfo.stop(amplitude.end+.01);
  cleanup.push({disconnect(){try{alfo.stop();}catch(_){}try{alfo.disconnect();}catch(_){}try{adep.disconnect();}catch(_){}}});
 }
 // 3.29.41 (Lots 8 & 13) + 3.30.1 : LFO filtre Decent (<modulators><lfo> honorant amount), CC filtre, ou anti-statisme subtil
 if(r.filterLfo&&primaryFilterNode){
  const mod=attachFilterLfo(ctx,primaryFilterNode,{dynamic:ctlv?.FLFO_AMOUNT!=null,frequency:Math.max(.01,ctlv?.FLFO_FREQ??r.filterLfo.frequency??1),depthHz:r.filterLfo.depthHz||0,depthRatio:r.filterLfo.depthRatio||0,amount:ctlv?.FLFO_AMOUNT??r.filterLfo.amount??1,shape:r.filterLfo.shape||'sine',delay:r.filterLfo.delay||0,rise:r.filterLfo.fade??0.05,start,stopAt:amplitude.end+.01},cleanup);
  if(mod&&(ctlv?.FLFO_FREQ!=null||ctlv?.FLFO_AMOUNT!=null))liveUpdates.push((_,at)=>{
   const c=regionControls(r,v.busId);
   if(c.FLFO_FREQ!=null)mod.setFrequency(c.FLFO_FREQ,at);
   if(c.FLFO_AMOUNT!=null)mod.setDepth(Math.min(1,c.FLFO_AMOUNT)*r.filterLfo.depthHz,Math.max(at,start+(r.filterLfo.delay||0)+(r.filterLfo.fade??.05)));
  });
 }else if(wantSustainLfo){
  const sm=sustainMovementConfig();
  if(primaryFilterNode)attachFilterLfo(ctx,primaryFilterNode,{frequency:sm.frequencyHz,depthRatio:sm.filterDepthRatio,delay:sm.delaySec,rise:.3,start,stopAt:amplitude.end+.01,phase:sm.phase},cleanup);
  if(voicePanNode&&active.size<2){
   const plfo=ctx.createOscillator(),pdep=ctx.createGain();plfo.frequency.value=sm.frequencyHz*.83;pdep.gain.value=0;pdep.gain.setValueAtTime(0,start);pdep.gain.setValueAtTime(0,start+sm.delaySec);pdep.gain.linearRampToValueAtTime(sm.panDepth,start+sm.delaySec+.3);plfo.connect(pdep);pdep.connect(voicePanNode.pan);plfo.start(start);if(Number.isFinite(amplitude.end))plfo.stop(amplitude.end+.01);
   cleanup.push({disconnect(){try{plfo.stop();}catch(_){}try{plfo.disconnect();}catch(_){}try{pdep.disconnect();}catch(_){}}});
  }
 }
 if(r.filterCc&&primaryFilterNode){
  liveUpdates.push((values,at)=>{const cid=r.filterCc.controlId;if(cid&&values[cid]!=null)applyFilterCcCutoff(ctx,primaryFilterNode,Number(values[cid]),{fMin:r.filterCc.fMin||450,fMax:r.filterCc.fMax||16500,at});});
 }
 src.start(start,begin);
 if(canJoin){v.joinLevel=amplitude.valueAt;v.joinMainEnd=tail?off:Infinity;}
 if(joining){
  const at=start+envSpec0.delay;
  const slide=slidePlan(owner.legMode,midi-from.midi,start-from.time,dur,{vel,midi,family:instrumentObj?.fam||'',authoredGlide:!!r.authoredGlide,recordedInterval:!!r.recordedInterval});
  if(slide&&opts.emotional?.amount)slide.seconds=Math.min(slide.seconds,envSpec0.attack*1.14,.097);
  slideSource(src,slide,at);
  if(!owner.joinCommitted){
   for(const x of old)retireTake(x,at,envSpec0.attack,u=>heldEnvelopeAt(envSpec0,envSpec0.delay+u*envSpec0.attack),slide);
   owner.joinCommitted=true;from.voice.supersededByLegato=true;
   from.voice.noteRelease?.cancel?.();
   stats.mappedLinks=(stats.mappedLinks||0)+1;
  }
 }
 if(r.vibrato){v.hasAuthorVibrato=true;const live=mappedVibrato(ctx,tail?[src,tail]:[src],r.vibrato,ctlv,start,amplitude.end+.01,cleanup,v.vibAnchor,ampLfoNode?.gain||null);liveUpdates.push((_values,at)=>{live.setStop(amplitude.end+.01);live.apply(r.ctl?regionControls(r,v.busId,opts.ctlCurve):null,at);});}
 else if(r.pitchLfo&&Math.abs(r.pitchLfo.depth||0)>0.01&&(r.pitchLfo.freq||0)>0){v.hasAuthorVibrato=true;mappedVibrato(ctx,tail?[src,tail]:[src],{frequency:r.pitchLfo.freq,cents:r.pitchLfo.depth,delay:r.pitchLfo.delay||0,rise:r.pitchLfo.fade||.28,amount:1},null,start,amplitude.end+.01,cleanup,v.vibAnchor,ampLfoNode?.gain||null);}
 else if(!faithfulPlayback()&&!opts._releaseSample&&opts.emotional?.amount>0.15&&!opts.emotional.chord&&(opts.emotional.agility||0)<0.65&&(dur>=0.45||opts.liveHeld)&&['cordes','bois','cuivres','voix'].includes(instrumentObj?.fam)){
  // 5.10 (Lot 3.2) : vibrato organique par voix sur detune (sans altérer les traînes ni le bus)
  v.skipBusVibrato=true;
  const emoVibFreq=4.85+0.55*(noteHash(midi,start,71)*0.5+0.5);
  const emoVibCents=(8+12*opts.emotional.amount)*(opts.emotional.vibPeak??1);
  mappedVibrato(ctx,tail?[src,tail]:[src],{frequency:emoVibFreq,cents:emoVibCents,delay:opts.emotional.vibDelay??0.28,rise:0.35,amount:1},null,start,amplitude.end+.01,cleanup,v.vibAnchor,null);
 }
 if(liveUpdates.length)v.decentControlApply=(_values,at)=>{if(v.cancelled||v.supersededByLegato||at>=v.end)return;for(const update of liveUpdates)update(_values,at);};
 v.cleanup=cleanup;v.ignoreNoteOff=oneShot;
 v.liveRelease=(now, force=false)=>{
  if((v.supersededByLegato&&!force)||(oneShot&&!force)||now>=amplitude.gate||now>=amplitude.end)return;
  const pos=positionAt(now);v.mappedReleasedAt=now;const minOff=Number.isFinite(v.scheduledStart)?v.scheduledStart:0;v.noteOff=Math.max(minOff,Math.min(v.noteOff??now,now));liveFilter?.release(now);
  for(const egH of filterEnvReleases)egH.release(now);
  if(opts.liveHeld&&gesture&&r.authorAdsr!=null&&!(r.authorAdsr&8)&&!r.ctl?.some(q=>q.p.startsWith('ENV_'))){
   // The keyboard uses a long provisional gate. Use the actual held duration at key-up.
   const delta=(Math.min(1,Math.max(0,now-start)/1.5)-Math.min(1,dur/1.5))*.23*strength('phrase');
   if(Math.abs(delta)>.001)amplitude.apply({...envSpec0,release:envSpec0.release*(1+delta/gesture.release)},now);
  }
  applyReleaseDamping(now);
  if(tail){tailCancelled=true;try{tail.stop(now);}catch(_){}}
  if(r.loopMode==='loop_sustain')src.loop=false;
  amplitude.release(now,r.loopMode==='loop_continuous'?Infinity:Math.max(now,now+(last-pos)/rate));
 };
 finish(v,tail?[src,tail]:[src],amplitude.end+.005);finished=true;
 if(r.loopMode==='loop_sustain'&&!opts.liveHeld)src.stop(Math.min(off,amplitude.end+.005));else src.stop(amplitude.end+.005);
 if(tail)tail.stop(amplitude.end+.005);
 v.noteRelease?.started(v);

 v.decentSilence=(when,mode,decay)=>{v.endCause='author_choke';if(mode==='normal')v.liveRelease(when,true);else{const fade=Number.isFinite(decay)&&decay>.005?decay:.005;/* 3.29.26 : silencingDecay (Erhu : 0,2 s) = fondu de la note étouffée */
  // 3.29.36 : valeur exacte de l'enveloppe au lieu de cancelAndHoldAtTime : pendant un relâchement (setTargetAtTime),
  // Chromium retenait une valeur fausse et la note étouffée perdait la moitié de son niveau d'un coup (clic à la liaison)
  g.cancelScheduledValues(when);g.setValueAtTime(amplitude.valueAt(when),when);g.linearRampToValueAtTime(0,when+fade);for(const n of v.nodes||[])try{n.stop(when+fade+.001);}catch(_){}v.end=Math.min(v.end,when+fade+.001);}};
 v.decentChokeCleanup=registerDecentChoke(ctx,v.busId+':'+name,v.decentEvent,r,v,start,offline?start:ctx.currentTime);

}

// ---------- Legato de jeu (3.16, refait en 3.17.5) ----------
// Un instrument à sons tenus (cordes, vents, cuivres, chœur, orgue, nappe) qui enchaîne deux notes sans silence ne
// « rejoue » plus la seconde : comme un archet qui ne s'arrête pas ou un souffle continu, l'ancienne note glisse
// vers la nouvelle hauteur pendant que la nouvelle entre sans son attaque (lecture décalée après le coup d'archet),
// en fondu croisé. 'leg' = liaison naturelle (glissé bref) ; 'port' = portamento expressif (glissé audible).
// Seule une ligne mélodique est liée : deux notes qui partent ensemble (accord) ne glissent jamais.
const legatoHistories = new WeakMap();
const LEGATO = {
  strings: { glide: 0.055, skip: 0.11 }, winds: { glide: 0.03, skip: 0.06 }, brass: { glide: 0.04, skip: 0.07 },
  choir: { glide: 0.07, skip: 0.13 }, organ: { glide: 0, skip: 0.03 }, pad: { glide: 0.05, skip: 0.16 },
};
export const legatoProfiles = () => ({ ...LEGATO });
let legatoLog = null; // journal des transitions (tests)
let legatoMute = null; // tests : 'old' | 'new' (entendre une seule des deux notes d'un raccord)
export function legatoDebug(on, mute = null) { const l = legatoLog; legatoLog = on ? [] : null; legatoMute = on ? mute : null; return l; }
function linkLegato(key, midi, t, dur, v) {
  let map = legatoHistories.get(ctx);
  if (!map) { map = new Map(); legatoHistories.set(ctx, map); }
  let list = map.get(key);
  if (!list) { list = []; map.set(key, list); }
  for (let i = list.length - 1; i >= 0; i--) { const e = list[i]; if (e.voice.cancelled || Math.min(e.noteEnd, e.voice.group ? Infinity : e.voice.end || Infinity) < t - 1) list.splice(i, 1); }
  const same = list.filter(e => Math.abs(e.time - t) < 0.004);
  // 3.17.5 : une note de la partition qui finit jusqu'à 60 ms avant la suivante reste liée (MIDI importés, notes
  // tracées à la main) ; au clavier, il faut toujours garder la touche précédente (30 ms de marge)
  const held = list.filter(e => e.time < t - 0.004 && !e.voice.supersededByLegato && !e.voice.cancelled && (e.voice.releasedAt != null ? e.voice.releasedAt >= t - 0.03 : e.noteEnd >= t - 0.06));
  const entry = { midi, time: t, noteEnd: t + dur, voice: v, chord: false };
  list.push(entry);
  if (list.length > 32) list.splice(0, list.length - 32);
  if (same.length) { same.forEach(e => { e.chord = true; }); entry.chord = true; return null; }
  if (held.length !== 1 || held[0].chord) return null;
  return held[0]; // même hauteur : note répétée sous la liaison (changement d'archet doux, voir legatoPlan)
}
// Historique : 3.16 glissé simple ; 3.17.3 courbes en S et variation ; 3.17.4 raccord « à hauteur égale » (le
// glissé est une seule courbe partagée : l'ancienne note en joue la première moitié, la nouvelle la seconde, le
// fondu a lieu là où les deux sonnent à la même hauteur), entrée au niveau établi, aplanissement, phrasé.
// 3.17.5 : mesures raccord par raccord (niveau toutes les 5 ms, hauteur, timbre ; 17 cas, 120 transitions) :
//  · creux de 3 à 6 dB (jusqu'à 13 dB) au raccord. À la même hauteur pendant le fondu, les deux échantillons
//    s'annulaient en partie (opposition de phase), surtout les sons presque purs (flûte, hautbois, chœur ooh).
//    → la nouvelle note entre EN PHASE avec l'ancienne (corrélation sur la zone du fondu, décalage d'au plus une
//    demi-période dans l'échantillon), et la loi du fondu suit la corrélation mesurée : puissance constante pour
//    deux sons indépendants, amplitude constante pour deux sons en phase (ni creux, ni bosse).
//  · marches de 5 à 11 dB d'une note à l'autre : échantillons enregistrés à des niveaux différents → niveau tenu
//    de chaque échantillon mesuré (manifeste, « lv ») et lissé selon la hauteur (levelNorm) ; l'écart qui reste
//    au raccord se fond en 0,1 à 0,2 s, comme une nuance qui évolue sous l'archet.
//  · portamento : la note visée n'était atteinte que 150 à 200 ms après le temps → le glissé part avant, lent au
//    départ, plus vif ensuite, et se pose sur le temps (léger dépassement chez les voix) ; sa durée suit
//    l'intervalle, la vélocité (doux = plus lent, fort = plus vif) et la place laissée par les notes.
//  · lié : le milieu de la transition tombe juste avant le temps (on entend la nouvelle note en rythme).
//  · note répétée dans une ligne liée : changement d'archet / coup de langue doux au lieu d'une attaque entière.
//  d0, d1, dmax : durée du glissé lié (base, par demi-ton, plafond) ; w : demi-largeur du fondu ; dip : léger
//  creux d'archet ou de souffle au raccord ; pdip, pw : idem en portamento ; over : dépassement à l'arrivée du
//  portamento (centièmes de ton) ; rep : creux de la note répétée
const LEG = {
  strings: { d0: 0.035, d1: 0.006, dmax: 0.1, w: 0.024, dip: 0.08, pdip: 0.22, pw: 0.03, over: 4, rep: 0.42 },
  winds: { d0: 0.026, d1: 0.002, dmax: 0.045, w: 0.02, dip: 0.03, pdip: 0.1, pw: 0.026, over: 3, rep: 0.38 },
  brass: { d0: 0.032, d1: 0.003, dmax: 0.06, w: 0.022, dip: 0.05, pdip: 0.12, pw: 0.028, over: 5, rep: 0.38 },
  choir: { d0: 0.06, d1: 0.004, dmax: 0.1, w: 0.035, dip: 0.03, pdip: 0.12, pw: 0.04, over: 10, rep: 0.3 },
  pad: { d0: 0.05, d1: 0.003, dmax: 0.09, w: 0.04, dip: 0, pdip: 0.05, pw: 0.045, over: 0, rep: 0.15 },
  organ: { d0: 0, d1: 0, dmax: 0, w: 0.012, dip: 0, pdip: 0, pw: 0.012, over: 0, rep: 0.85 },
};
const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease3 = x => x * x * (3 - 2 * x);
const curveOf = (n, f) => { const c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = f(i / (n - 1)); return c; };
function scheduleCurve(param, from, curve, at, dur) {
  try {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(at); else { param.cancelScheduledValues(at); param.setValueAtTime(from, at); }
    param.setValueCurveAtTime(curve, at + 0.0002, Math.max(0.005, dur));
  } catch (_) { stats.legatoCurveErrors = (stats.legatoCurveErrors || 0) + 1; /* source arrêtée ou automatisation incompatible : note laissée telle quelle */ }
}
// Géométrie d'une transition : courbe de hauteur commune P (0 = ancienne note, 1 = nouvelle), centre du fondu tc,
// creux commun. Rien n'est encore programmé (voir legatoCommit).
function legatoPlan(prev, midi, kind, mode, t, dur, vel, feel) {
  const pv = prev.voice, L = LEGATO[kind], Q = LEG[kind];
  if (!L || !Q || !pv.legSrcs || pv.kind !== kind || pv.cancelled || pv.supersededByLegato) return null;
  // 3.17.6 : notes rapides. Le glissé gardait presque la même durée sur une double croche que sur une blanche :
  // une suite de notes rapides devenait une hauteur qui ondule sans cesse (mesuré : 20 à 58 % du temps à plus de
  // 20 centièmes de la note), un vibrato forcé. Au clavier c'était pire (durée d'une touche tenue inconnue : 120 s).
  // Maintenant tout se règle sur l'écart réel entre les deux attaques (ioi) : sous 0,3 s, pas de portamento ; plus
  // les notes sont rapides, plus le changement est franc (glissé ramené à 20 % de l'écart au plus).
  const ioi = Math.max(0.03, t - prev.time), q = clamp01((ioi - 0.1) / 0.35);
  const iv = midi - prev.midi, a = Math.abs(iv), repeat = iv === 0, port = !repeat && mode === 'port' && a<=5 && L.glide > 0 && ioi >= 0.18;
  const prevDur = Math.max(0.03, Math.min(prev.noteEnd - prev.time, ioi + 0.06));
  const rawDur = dur;
  dur = dur >= 60 ? Math.max(ioi, 0.12) : dur; // touche tenue au clavier : on suppose le même rythme
  const h1 = noteHash(prev.midi * 7 + midi, t, 3), h2 = noteHash(prev.midi * 5 + midi, t, 5);
  const vf = 1.2 - 0.45 * clamp01(vel); // jouée doucement : transition plus lente ; fort : plus vive
  let D = 0, k = 1, over = 0, w, dip, tc, ts0, dipC, dipW;
  if (repeat) { w = Math.min(Q.w, prevDur * 0.2, dur * 0.2); dip = Q.rep; tc = t - 0.004; ts0 = tc; dipC = tc; dipW = w + 0.012; }
  else if (port) {
    D = Math.max(0.05, Math.min(Math.min(0.16, 0.065 + 0.014 * a) * vf * (1 + 0.15 * h1) * (0.6 + 0.4 * q), prevDur * 0.55 + 0.025, dur * 0.6 + 0.025));
    k = 1.35; w = Math.min(Q.pw, D * 0.3); dip = Q.pdip*.25; over = 0;
    ts0 = t + 0.025 + 0.01 * h2 - D; tc = ts0 + D * Math.pow(0.5, 1 / k); dipC = ts0 + D / 2; dipW = D / 2 + 0.02;
  } else {
    D = kind === 'organ' ? 0 : Math.min(Math.min(Q.dmax, Q.d0 + Q.d1 * a) * vf * (1 + 0.15 * h1) * (0.2 + 0.8 * q), ioi * 0.2, dur * 0.3);
    w = Math.min(Q.w, ioi * 0.2, dur * 0.2); dip = Q.dip; tc = t - 0.006; ts0 = tc - D / 2; dipC = tc; dipW = Math.max(D / 2, w) + 0.01;
  }
  // A normal string legato changes note without continuously bending both takes.
  // Keep the deliberate slide for the explicit Portamento mode only.
  if(!port&&(acousticFamily(kind)||kind==='pad')){
    D=0;k=1;over=0;w=(feel?.amount?joinShape(feel,ioi,rawDur,iv):joinDuration(ioi,dur))/2;
    dip=repeat?.08:0;tc=t+w;ts0=tc;dipC=tc;dipW=w+.006;
  }
  w = Math.max(0.006, w);
  // rien avant maintenant (au clavier, la transition part à l'appui) ni avant le début de la note précédente
  const now = ctx.currentTime + 0.006, first = Math.min(ts0, tc - w, dipC - dipW), late = Math.max(0, now - first, prev.time + 0.015 - first);
  tc += late; ts0 += late; dipC += late;
  const ratio = Math.pow(2, iv / 12), S = k === 1 ? ease3 : x => ease3(Math.pow(x, k));
  const P = tau => {
    if (D <= 0) return 0;
    const u = (tau - ts0) / D; let p = S(clamp01(u));
    if (over && u > 0.7) { const z = (u - 0.7) / 0.3; p += over * z * z * Math.exp(2 * (1 - z)); } // dépasse un peu puis se pose
    return p;
  };
  const dipAt = tau => { if (!dip) return 1; const x = (tau - dipC) / dipW; return x <= -1 || x >= 1 ? 1 : 1 - dip * Math.pow(Math.cos(x * Math.PI / 2), 2); };
  return {
    pv, prev, iv, ratio, D, w, tc, ts0, P, dipAt, dipStart: dipC - dipW, dipEnd: dipC + dipW, repeat, port, skip: L.skip,
    mOld: tau => (D > 0 ? Math.pow(ratio, P(tau)) : 1), mNew: tau => (D > 0 ? Math.pow(ratio, P(tau) - 1) : 1),
    pitchEnd: D > 0 ? ts0 + D * (over ? 2.2 : 1) : tc,
  };
}
// Position de lecture d'une voix dans son échantillon (secondes) : vitesse de base + segments de vitesse variable.
// La vitesse de lecture d'AudioBufferSourceNode est un paramètre « k-rate » : Chrome la lit au DÉBUT de chaque bloc
// de 128 échantillons (mesuré avec un tampon qui contient sa propre position : exact à vitesse constante, mais
// avec une vitesse qui varie, la valeur du bloc s'applique au bloc entier). Le modèle fait de même ; sans cela la
// nouvelle note partait jusqu'à 13 échantillons trop tôt et le raccord en phase échouait sur les sons riches
// (trompette : corrélation réelle −0,17 au lieu de 0,78 prévue).
const blockLen = () => 128 / ctx.sampleRate;
function rateAt(M, tau) {
  const B = blockLen(), b = Math.floor(tau / B + 1e-7) * B;
  if (b < M.t0 - 1e-9) return M.v0 ?? M.rate; // bloc commencé avant le départ : valeur d'avant (« value »)
  for (const g of M.segs) if (b >= g.a - 1e-9 && b < g.b) return g.f(Math.max(b, g.a));
  return M.rate;
}
function posOf(M, tau) {
  const B = blockLen();
  let pos = M.skip, at = M.t0, guard = 0;
  while (at < tau - 1e-12 && guard++ < 400000) { const e = Math.min((Math.floor(at / B + 1e-7) + 1) * B, tau); pos += rateAt(M, at) * (e - at); at = e; }
  return pos;
}
const wrapPos = (M, p) => (M.loop && p > M.loop[1] && M.loop[1] > M.loop[0] ? M.loop[0] + ((p - M.loop[0]) % (M.loop[1] - M.loop[0])) : p);
function readBuf(d, sr, p) { const x = p * sr, i = Math.floor(x), n = d.length; if (i < 0 || i >= n) return 0; const y0 = d[i > 0 ? i - 1 : 0], y1 = d[i], y2 = d[i + 1 < n ? i + 1 : n - 1], y3 = d[i + 2 < n ? i + 2 : n - 1]; return hermite4(y0, y1, y2, y3, x - i); }
// Raccord en phase : sur la zone du fondu, les deux notes jouent exactement la même hauteur ; on cherche, à moins
// d'une demi-période près, le point d'entrée de la nouvelle qui ressemble le plus à ce que joue l'ancienne
// (corrélation pondérée). Renvoie le décalage, la corrélation obtenue et le niveau de chaque note au raccord.
function alignJoin(M, Mn, plan) {
  if (faithfulPlayback() || !M.buf || !Mn.buf) return null;
  const { tc, w } = plan, d0 = M.buf.getChannelData(0), d1 = Mn.buf.getChannelData(0), s0 = M.buf.sampleRate, s1 = Mn.buf.sampleRate;
  const fc = plan.D > 0
    ? mtof(plan.prev.midi) * Math.pow(plan.ratio, plan.P(tc))
    : (plan.repeat ? mtof(plan.prev.midi) : Math.sqrt(mtof(plan.prev.midi) * mtof(plan.prev.midi + plan.iv)));
  const span = (plan.D <= 0 && !plan.repeat) ? Math.min(2 * w, Math.max(0.008, 3 / Math.max(40, fc))) : 2 * w;
  const h = Math.min(4 / 44100, Math.max(1 / 48000, 1 / (fc * 64))), n = Math.max(32, Math.floor(span / h)), t0 = tc - span / 2;
  const o = new Float32Array(n), q = new Float64Array(n), win = new Float32Array(n);
  let po = posOf(M, t0), pn = posOf(Mn, t0), so = 0, sw = 0;
  for (let j = 0; j < n; j++) {
    const tau = t0 + j * h;
    o[j] = readBuf(d0, s0, wrapPos(M, po)); q[j] = pn;
    win[j] = Math.pow(Math.sin(Math.PI * (j + 0.5) / n), 2); so += win[j] * o[j] * o[j]; sw += win[j];
    po += h * rateAt(M, tau + h / 2); pn += h * rateAt(Mn, tau + h / 2);
  }
  if (!(so > 1e-12)) return null;
  const period = rateAt(Mn, tc) / fc, K = 48;
  let best = -2, bestD = 0, bestY = 0;
  for (let k = -K / 2; k < K / 2; k++) {
    const dl = k * period / K; if (Mn.skip + dl < 0) continue;
    let sxy = 0, syy = 0;
    for (let j = 0; j < n; j++) { const y = readBuf(d1, s1, wrapPos(Mn, q[j] + dl)); sxy += win[j] * o[j] * y; syy += win[j] * y * y; }
    if (syy <= 1e-12) continue;
    const c = sxy / Math.sqrt(so * syy);
    if (c > best) { best = c; bestD = dl; bestY = syy; }
  }
  if (best < -1) return null;
  return { dskip: bestD, r: best, ampOld: Math.sqrt(so / sw), ampNew: Math.sqrt(bestY / sw), posOld: posOf(M, tc), posNew: posOf(Mn, tc) + bestD };
}
// Programme la transition : glissé et fondu de l'ancienne note, et renvoie l'entrée de la nouvelle
// (nv : { buf, rate, skip, loop, flat, ref, lvl, dur, t, unknown })
function legatoCommit(plan, nv) {
  const tStart = performance.now();
  const { pv, tc, w } = plan, now = ctx.currentTime + 0.003, tIn = tc - w, fadeEnd = tc + w, t0 = Math.min(nv.t, tIn);
  const M = pv.pos || null;
  // ancienne note : première partie de la courbe de hauteur commune
  const tsP = plan.D > 0 ? Math.max(now, Math.min(plan.ts0, tIn)) : null;
  if (tsP !== null) {
    const vm = pv.vibMult || (() => 1);
    pv.legSrcs.forEach(({ node, rate }) => scheduleCurve(node.playbackRate, rate, curveOf(48, x => { const tau = tsP + x * (fadeEnd + 0.02 - tsP); return rate * plan.mOld(tau) * vm(tau); }), tsP, fadeEnd + 0.02 - tsP));
    if (M) { M.segs = M.segs.filter(g => g.a < tsP).map(g => (g.b > tsP ? { ...g, b: tsP } : g)); M.segs.push({ a: tsP, b: fadeEnd + 0.02, f: tau => M.rate * plan.mOld(tau) * vm(tau) }); }
  }
  const Mn = { buf: nv.buf, t0, skip: nv.skip, rate: nv.rate, v0: plan.D > 0 ? nv.rate * plan.mNew(t0) : nv.rate, loop: nv.loop, segs: plan.D > 0 ? [{ a: t0, b: Math.max(t0 + 0.006, plan.pitchEnd), f: tau => nv.rate * plan.mNew(tau) }] : [] };
  let al = null;
  try { al = M && !M.unknown && !nv.unknown ? alignJoin(M, Mn, plan) : null; } catch (_) { al = null; }
  const r = al ? Math.max(0, Math.min(0.95, al.r)) : 0;
  // niveau moyen de chaque note (niveau tenu de l'échantillon aplani × gain programmé) : l'écart restant sera
  // fondu, pas sauté. Pas l'amplitude instantanée au raccord : elle tombe parfois dans un creux du trémolo
  // naturel de l'échantillon, et la nouvelle note s'y calait (creux de 3 à 6 dB mesurés)
  const g0 = tau => Math.max(0.0001, pv.levelAt ? pv.levelAt(tau) : pv.lvl || 0.3);
  let ratio = 1;
  if (M && M.ref && nv.ref) ratio = (g0(tc) * M.ref) / (nv.lvl * nv.ref);
  ratio = Math.max(0.5, Math.min(2, ratio));
  // loi du fondu selon la corrélation r (RBJ) : a² + b² + 2·r·a·b = 1 ; a = ancienne, b = nouvelle = a(−x)
  const odd = x => 0.5625 * Math.sin(Math.PI * x / 2) + 0.0625 * Math.sin(3 * Math.PI * x / 2);
  const fadeOld = x => { if (x <= -1) return 1; if (x >= 1) return 0; const o = odd(x), e = Math.sqrt(Math.max(0, (0.5 - o * o * (1 - r)) / (1 + r))); return Math.max(0, e - o); };
  const xOf = tau => (tau - tc) / w;
  const tsG = Math.max(now, Math.min(tIn, plan.dipStart));
  if (fadeEnd > tsG + 0.002) scheduleCurve(pv.out.gain, g0(tsG), curveOf(64, x => { const tau = tsG + x * (fadeEnd - tsG); return legatoMute === 'old' ? 0 : legatoMute === 'new' ? g0(tau) : g0(tau) * plan.dipAt(tau) * fadeOld(xOf(tau)); }), tsG, fadeEnd - tsG);
  else scheduleCurve(pv.out.gain, g0(tsG), curveOf(2, () => 0), tsG, 0.006);
  if (legatoMute !== 'new') { (pv.nodes || []).forEach(n => { try { n.stop(fadeEnd + 0.03); } catch (_) { /* déjà programmée */ } }); pv.end = Math.min(pv.end, fadeEnd + 0.03); }
  pv.supersededByLegato = true;
  stats.legato = (stats.legato || 0) + 1;
  if (al) { stats.legatoAligned = (stats.legatoAligned || 0) + 1; stats.legatoCorr = (stats.legatoCorr || 0) + r; }
  const elapsed = performance.now() - tStart;
  if (legatoLog && M && M.buf && nv.buf) { // tests : signaux prévus par le modèle sur la zone du fondu (1 échantillon = 1/44100 s)
    const N2 = Math.round(2 * w * 44100), pO = new Float32Array(N2), pN = new Float32Array(N2), Mf = { ...Mn, skip: nv.skip + (al ? al.dskip : 0) };
    const dO = M.buf.getChannelData(0), dN = nv.buf.getChannelData(0);
    for (let j = 0; j < N2; j++) { const tau = tc - w + j / 44100; pO[j] = readBuf(dO, M.buf.sampleRate, wrapPos(M, posOf(M, tau))); pN[j] = readBuf(dN, nv.buf.sampleRate, wrapPos(Mf, posOf(Mf, tau))); }
    legatoLog.pred = { pO: Array.from(pO), pN: Array.from(pN), t0: tc - w };
  }
  stats.legatoMs = (stats.legatoMs || 0) + elapsed;
  if (legatoLog) legatoLog.push({ ms: +elapsed.toFixed(2), tc: +tc.toFixed(4), iv: plan.iv, D: +plan.D.toFixed(3), w: +w.toFixed(3), r: al ? +al.r.toFixed(2) : null, ratio: +ratio.toFixed(2), dskip: al ? +(al.dskip * 1000).toFixed(2) : null, g0: +g0(tc).toFixed(3), lvl: +nv.lvl.toFixed(3), aO: al ? +al.ampOld.toFixed(4) : null, aN: al ? +al.ampNew.toFixed(4) : null, tsP: tsP === null ? null : +tsP.toFixed(4), tsG: +tsG.toFixed(4), tIn: +tIn.toFixed(4), t0: +t0.toFixed(4), fadeEnd: +fadeEnd.toFixed(4) });
  // nouvelle note : fondu d'entrée, creux commun, écart de niveau fondu (plus vite quand elle monte)
  const Tdyn = Math.abs(Math.log(ratio)) < 0.06 ? 0 : Math.min(ratio < 1 ? 0.1 : 0.22, Math.max(0.03, nv.dur * 0.4));
  const dyn = tau => (Tdyn ? ratio + (1 - ratio) * ease3(clamp01((tau - tc) / Tdyn)) : 1);
  const tA = Math.max(fadeEnd, plan.dipEnd, tc + Tdyn, t0 + 0.004) + 0.002;
  return { t0, tIn, tA, dskip: al ? al.dskip : 0, r, gainAt: tau => legatoMute === 'new' ? 0 : legatoMute === 'old' ? 1 : dyn(tau) * plan.dipAt(tau) * fadeOld(-xOf(tau)), mNew: plan.mNew, pitchEnd: plan.D > 0 ? Math.max(t0 + 0.006, plan.pitchEnd) : 0 };
}

// Point d'entrée d'une note liée dans l'échantillon : le premier instant où le son atteint 70 % de son niveau
// établi (fin de l'attaque, mesurée une fois par échantillon), borné par le profil de la famille.
// 3.17.4 : point d'entrée « au niveau établi ». Avant, la note liée entrait dès 49 % du maximum : sur les
// échantillons à attaque lente (cuivres, cordes d'ensemble), elle arrivait en plein crescendo de l'échantillon et
// chaque note « pompait » (jusqu'à +8 dB mesurés après 100 ms sur les cors). On vise maintenant le niveau tenu
// (75e centile de la suite de l'échantillon), stable sur 150 ms, et l'écart restant est compensé.
function legatoEntry(s, base) {
  if (s.legEntry) return s.legEntry;
  let at = base, comp = 1;
  try {
    const d = s.buf.getChannelData(0), sr = s.buf.sampleRate, win = Math.round(sr * 0.01);
    const n = Math.min(Math.floor(Math.min(1.6, s.buf.duration * 0.7) * sr / win), 160), env = new Float32Array(n);
    for (let k = 0; k < n; k++) { let q = 0; const o = k * win; for (let j = 0; j < win; j += 2) q += d[o + j] * d[o + j]; env[k] = Math.sqrt(q / (win / 2)); }
    const tail = Array.from(env.slice(Math.floor(n * 0.35))).sort((x, y) => x - y), ref = tail[Math.floor(tail.length * 0.75)] || 0;
    if (ref > 0) {
      const avg = (k, m) => { let q = 0, c = 0; for (let i = k; i < Math.min(n, k + m); i++) { q += env[i]; c++; } return c ? q / c : 0; };
      // le point d'entrée dont les 250 ms suivantes restent le plus près du niveau tenu (ni crescendo ni bosse de
      // l'échantillon), avec une petite préférence pour les entrées précoces ; entre 50 et 600 ms
      let best = Infinity, k = 5;
      for (let c = 5; c <= Math.min(60, n - 26); c++) {
        let dev = 0; for (let i = c; i < c + 25; i++) dev += Math.abs(Math.log(Math.max(1e-6, env[i]) / ref));
        const cost = dev / 25 + 0.25 * c * 0.01;
        if (cost < best) { best = cost; k = c; }
      }
      at = Math.min(0.6, k * 0.01);
      comp = Math.max(0.75, Math.min(1.35, ref / Math.max(1e-6, avg(Math.round(at * 100), 20))));
    }
  } catch (_) { /* échantillon en flux : profil par défaut */ }
  if (Number.isFinite(s.loopStart) && s.loopStart > 0.1) at = Math.min(at, s.loopStart - 0.05);
  s.legEntry = { skip: Math.max(0, at), comp };
  return s.legEntry;
}

// 3.17.4 : les échantillons tenus intégrés (General MIDI surtout) ont des bosses de volume de 6 à 10 dB toutes les
// demi-secondes (souffle, archet, vibrato enregistrés). Rejouées à l'identique à chaque note d'une ligne liée, elles
// sonnent mécaniques. Profil mesuré une fois par échantillon (RMS 40 ms, lissé 100 ms, interpolé) : un gain inverse
// en aplanit 90 %, borné entre −8 et +8 dB ; le phrasé de la ligne (gonflement des notes tenues) remplace ces bosses.
function flattenProfile(s) {
  if (s.flat !== undefined) return s.flat;
  try {
    const d = s.buf.getChannelData(0), sr = s.buf.sampleRate, hop = Math.round(sr * 0.02), win = hop * 2, n = Math.floor((d.length - win) / hop);
    if (n < 20) { s.flat = null; return null; }
    const raw = new Float32Array(n);
    for (let k = 0; k < n; k++) { let q = 0; const o = k * hop; for (let j = 0; j < win; j += 2) q += d[o + j] * d[o + j]; raw[k] = Math.sqrt(q / (win / 2)); }
    const env = new Float32Array(n);
    for (let k = 0; k < n; k++) { let q = 0, c = 0; for (let i = Math.max(0, k - 2); i <= Math.min(n - 1, k + 2); i++) { q += raw[i]; c++; } env[k] = q / c; }
    const mid = Array.from(env.slice(Math.floor(n * 0.15), Math.floor(n * 0.9))).sort((x, y) => x - y), ref = mid[Math.floor(mid.length / 2)] || 0;
    if (!(ref > 0)) { s.flat = null; return null; }
    // 3.17.5 : jusqu'à +12 dB (au lieu de +8) : 299 des 936 échantillons tenus ont des trous de plus de 8 dB
    // (chœur « ooh » : 15 dB à 0,6 s et à 1,55 s), que l'aplanissement ne comblait qu'à moitié
    const envAt = pos => { const x = pos * sr / hop, k0 = Math.max(0, Math.min(n - 1, Math.floor(x))), k1 = Math.min(n - 1, k0 + 1); return env[k0] + (env[k1] - env[k0]) * Math.max(0, Math.min(1, x - k0)); };
    const gainAt = pos => Math.max(0.3, Math.min(4, Math.pow(ref / Math.max(1e-6, envAt(pos)), 0.9)));
    // creux qui reste après aplanissement (dB, positif = trou) ; durée utile de l'échantillon
    s.flat = { ref, gainAt, residual: pos => Math.max(0, 20 * Math.log10(ref / Math.max(1e-6, envAt(pos) * gainAt(pos)))), length: (n * hop + win) / sr };
  } catch (_) { s.flat = null; }
  return s.flat;
}

function spanEntry(flat, base, span, maxAt, loop) {
  const cost = c => {
    let q = 0, m = 0;
    for (let x = 0; x < span; x += 0.02) { let pos = c + x; if (loop && pos > loop[1] && loop[1] > loop[0]) pos = loop[0] + ((pos - loop[0]) % (loop[1] - loop[0])); if (pos > flat.length) break; const r = flat.residual(pos); q += r * r; m++; }
    return (m ? q / m : 0) + 4 * Math.abs(c - base); // 1 dB² de creux moyen ≈ 0,25 s d'écart à l'entrée stable
  };
  let best = base, bc = cost(base);
  if (bc < 0.05) return base; // rien à éviter
  for (let c = 0.05; c <= maxAt + 1e-9; c += 0.02) { const k = cost(c); if (k < bc - 1e-9) { bc = k; best = c; } }
  return best;
}

// 3.17.5 : lignes liées homogènes. Les banques intégrées ont été enregistrées note par note à des niveaux inégaux
// (jusqu'à 9 dB d'écart entre deux notes voisines des solistes VSCO, une marche de 9 dB au milieu du chœur « ooh »).
// Le niveau tenu de chaque échantillon est mesuré une fois pour toutes (manifeste, « lv ») ; on en tire la pente
// naturelle du registre (ajustement robuste du 2e degré selon la hauteur, les notes aberrantes comptent peu) et
// chaque échantillon d'une ligne liée est ramené à 85 % vers cette pente (±7 dB au plus). Mesuré : pire marche
// entre notes voisines de 7-13 dB à 1-3 dB. Les notes détachées ne changent pas.
const normCache = new Map();
function polyFit(xs, ys, ws, deg) {
  const m = deg + 1, A = Array.from({ length: m }, () => new Float64Array(m + 1));
  for (let i = 0; i < xs.length; i++) { const p = [1, xs[i], xs[i] * xs[i]]; for (let r = 0; r < m; r++) { for (let c = 0; c < m; c++) A[r][c] += ws[i] * p[r] * p[c]; A[r][m] += ws[i] * p[r] * ys[i]; } }
  for (let c = 0; c < m; c++) { // élimination de Gauss avec pivot
    let piv = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    if (Math.abs(A[c][c]) < 1e-9) return null;
    for (let r = 0; r < m; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k]; }
  }
  const co = A.map((row, i) => row[m] / row[i]);
  return x => co[0] + (m > 1 ? co[1] * x : 0) + (m > 2 ? co[2] * x * x : 0);
}
function levelNorm(name, key) {
  let T = normCache.get(name);
  if (T === undefined) {
    T = null;
    const e = levelTable(name);
    if (e && e.keys.length >= 3) {
      const ks = e.keys, ys = e.lv, mean = ks.reduce((s, k) => s + k, 0) / ks.length, xs = ks.map(k => (k - mean) / 12), deg = ks.length >= 6 ? 2 : 1;
      let ws = ks.map(() => 1), fit = null;
      for (let it = 0; it < 6; it++) {
        const f = polyFit(xs, ys, ws, deg); if (!f) break; fit = f;
        const res = ys.map((y, i) => y - fit(xs[i])), mad = Math.max(1, [...res].map(Math.abs).sort((a, b) => a - b)[Math.floor(res.length / 2)] / 0.6745);
        ws = res.map(r => { const u = r / (4.685 * mad); return Math.abs(u) >= 1 ? 1e-6 : (1 - u * u) * (1 - u * u); });
      }
      if (fit) T = new Map(ks.map((k, i) => [k, Math.pow(10, Math.max(-7, Math.min(7, 0.85 * (fit(xs[i]) - ys[i]))) / 20)]));
    }
    normCache.set(name, T);
  }
  return (T && T.get(key)) || 1;
}
export const legatoLevelGain = (name, key) => levelNorm(name, key); // tests
// Timbre : voir samples.js (bakeTone, 3.18.0) ; la brillance des échantillons voisins est rendue homogène dans
// l'échantillon décodé lui-même.
// 3.17.7 : vibrato vivant (pistes au jeu expressif). Les échantillons intégrés n'ont presque pas de vibrato (mesuré :
// 2 à 4 centièmes sur les cordes et les solistes) : une note tenue sonnait figée. Comme chez un musicien, il arrive
// après l'attaque (0,2 à 0,35 s), s'installe en 0,45 s, plus ample quand on joue fort, avec une vitesse qui flotte un
// peu (5,2 à 6,2 Hz) et une ampleur qui respire ; les notes brèves n'en ont pas (fini avant qu'il commence) et il
// continue à travers une liaison (l'ancienne note le garde pendant son glissé). Ampleur selon l'instrument :
// clarinette, cor, tuba, orgue et nappes n'en ont pas, comme à l'orchestre.
function vibDepth(name, kind) {
  // pupitres (Ensemble, Chambre, trémolos) : pas de vibrato commun, voir setTrackSection ; solistes seulement
  if (kind === 'strings') return /^string_ensemble|^vs_(vln|vla|vc|cb)_(sus|trem)|_trem/.test(name) ? 0 : /^(vs_cb|contrabass)/.test(name) ? 5 : 10;
  if (kind === 'winds') return /clarinet|recorder|bagpipe|ocarina|harmonica|accordion|blown_bottle|whistle/.test(name) ? 0 : /sax/.test(name) ? 9 : /bassoon|vs_bn/.test(name) ? 5 : 8;
  if (kind === 'brass') return /french_horn|vs_hn|tuba|brass_section/.test(name) ? 0 : /trombone|vs_tb/.test(name) ? 5 : 6;
  if (kind === 'choir') return /synth_choir/.test(name) ? 0 : 6;
  return 0;
}
function vibratoOf(name, kind, midi, t, dur, vel) {
  const depth = vibDepth(name, kind) * (0.8 + 0.4 * clamp01(vel));
  if (!depth) return null;
  const h = noteHash(midi, t, 7), h2 = noteHash(midi, t, 8), delay = 0.2 + 0.08 * (1 - clamp01(vel)) + 0.06 * (h + 1) / 2, rise = 0.45;
  const from = t + delay, to = t + Math.min(dur + 0.6, 12);
  if (to - from < 0.12) return null;
  const f0 = 5.7 + 0.5 * h, ph0 = Math.PI * (h2 + 1);
  // phase intégrée (vitesse qui flotte de ±4 % à 0,3 Hz) ; ampleur qui respire de ±15 % à 0,7 Hz
  const mult = tau => {
    const x = tau - from; if (x <= 0) return 1;
    const env = ease3(clamp01(x / rise)) * (1 + 0.15 * Math.sin(2 * Math.PI * 0.7 * x + ph0));
    const phase = 2 * Math.PI * f0 * x - (0.04 * f0 / 0.3) * Math.cos(2 * Math.PI * 0.3 * x + ph0) + (0.04 * f0 / 0.3) * Math.cos(ph0);
    return Math.pow(2, depth * env * Math.sin(phase) / 1200);
  };
  return { from, to, mult };
}
function tuneOf(name, key, kind) {
  if (kind !== 'strings' && kind !== 'winds' && kind !== 'brass' && kind !== 'choir') return 0;
  const e = levelTable(name), i = e && Array.isArray(e.tn) && e.tn.length === e.keys.length ? e.keys.indexOf(key) : -1;
  return i < 0 || !(Math.abs(e.tn[i]) >= 3) ? 0 : Math.max(-40, Math.min(40, e.tn[i]));
}

function playSampleVoice(v, s, name, midi, key, t, dur, vel, opts) {
  if (opts.reverse) return playReverseVoice(v, s, name, midi, key, t, dur, vel, opts);
  if(sampleMeta(name)?.mapped)return playMappedVoice(v,s,name,midi,t,dur,vel,opts);
  const P = {...sampleProfile(name),...(s.region?.art==='pizz'?{kind:'ring'}:{})};
  const region=s.region;
  const legFrom = v.legFrom; v.legFrom = null;
  const plan = legFrom && !region && LEGATO[P.kind] ? legatoPlan(legFrom, midi, P.kind, v.legMode, t, dur, vel, opts.emotional) : null;
  const legIn = plan ? legatoEntry(s, plan.skip) : null;
  if(region?.art && region.art!=='sus')opts={...opts,art:null};
  const va = opts.variant;
  // 3.29.25 : nuance continue. Sur une piste dont la modulation (CC1) dessine la nuance, ou au clavier quand la roue de
  // modulation agit en « nuance », la note joue ses deux couches enregistrées (douce et forte, même note) en fondu à
  // puissance constante : un crescendo passe vraiment du timbre doux au timbre fort au lieu de seulement monter le volume.
  const xfArt = ['fall', 'scoop', 'doit', 'bend', 'vib', 'flutter', 'pont', 'flaut', 'cuivre'].includes(opts.art) || (va === 'epique' && P.kind === 'strings');
  const xfLive = !!opts.liveHeld && busMod[opts.bus]?.mode === 'nuance';
  const xfName = !region && !legFrom && !opts.reverse && !s.stream && !xfArt && !opts.legato && P.kind !== 'ring' && P.kind !== 'drum' && !isDecaying(name) && (opts.layerCurve || xfLive) && !isFixed(name) && hitShift(name, midi) === null ? layerPartner(name, key) : null;
  const xfS = xfName ? getSample(xfName, key, offline) : null;
  if (xfName && !xfS) loadSample(ctx, xfName, key).catch(() => {}); // prête pour la note suivante
  const xfReady = !!xfS && !xfS.stream && (!ctx.__native || !ctx.isBufferReady || ctx.isBufferReady(xfS.buf));
  // 3.29.25 : moteur natif : source et filtre de nuance portés par la voix elle-même (un nœud au lieu de trois), pour les
  // notes à chaîne simple ; les autres gardent leurs nœuds, branchés sur la voix comme sur un GainNode
  const fused = !!v.out.isPupitreVoice && !s.stream && !xfReady && !xfArt && !opts.legato && !legFrom;
  const src = s.stream?chunkSource(ctx,s):fused?v.out.source:ctx.createBufferSource();
  if (fused) stats.fusedVoices = (stats.fusedVoices || 0) + 1;
  src.buffer = s.buf;
  // sons sans hauteur : joués tels quels ; percussions à hauteur libre : légèrement plus graves dans les octaves basses
  const shift = isFixed(name) ? 0 : hitShift(name, midi);
  const instrumentObj = v.instId ? inst(v.instId) : null;
  const isPerc = P.kind === 'drum' || shift !== null || !!instrumentObj?.kit || !!instrumentObj?.drum || instrumentObj?.fam === 'percu';
  const semitoneDelta = shift === null ? midi - key : 0;
  // 3.29.41 (Lot 6) : Micro-Round-Robin synthétique sur les sons non-percussifs sans alternance multi-prises
  const mrr = !faithfulPlayback() && variation && !region && !plan && !isPerc
    ? microRoundRobin({ seqLength: 1, isPercussion: false, velocity: vel })
    : { active: false, detuneCents: 0, cutoffJitter: 1, startOffsetMs: 0 };
  // variation de justesse : ±2,5 centièmes (sons tenus), ±2 (résonants), ±10 (percussions sans hauteur)
  const cents = (mrr.active ? mrr.detuneCents : (!faithfulPlayback() && variation && !region && !plan ? noteHash(midi, t, 1) * (P.kind === 'drum' || shift !== null ? 10 : P.kind === 'ring' || P.kind === 'piano' ? 2 : 2.5) : 0))
    + (opts.doubling && shift === null ? (opts.doubling % 2 ? 1 : -1) * (3 + 2 * Math.abs(noteHash(midi, t, 9))) : 0); // 3.29.25 : doublure
  // 3.17.6 : justesse des échantillons mesurée hors ligne (manifeste « tn », centièmes) : chœur « aah » de −2 à −18
  // d'une note à l'autre, flûte jusqu'à +21 dans l'aigu, trombones graves +25 ; les marches de hauteur entre
  // échantillons s'entendaient comme une ondulation dans les lignes rapides
  const tune = shift === null && !region ? tuneOf(name, key, P.kind) : 0;
  src.playbackRate.value = Math.pow(2, (shift === null ? midi - key : shift) / 12 + (cents - tune) / 1200);
  const sustained = !isDecaying(name);
  const rate = src.playbackRate.value;
  // 3.29.41 (Lot 12) : Key-to-Pan acoustique subtil (±16 % max) placé après v.out pour préserver fused
  const kPan = !faithfulPlayback() && !isPerc ? keyToPan(midi, instrumentObj, { isMonophonic: !!opts.legato }) : 0;
  if (Math.abs(kPan) > 1e-4) applyVoicePan(v, kPan);
  // note plus longue que l'échantillon : on boucle la partie tenue
  if (sustained && Number.isFinite(s.loopStart) && s.loopEnd>s.loopStart && dur * rate > (s.duration||s.buf.duration) - 0.45) { src.loop = true; src.loopStart = s.loopStart; src.loopEnd = s.loopEnd; }
  let xf = null;
  if (xfReady && (!src.loop || (Number.isFinite(xfS.loopStart) && xfS.loopEnd > xfS.loopStart))) {
    const xs = ctx.createBufferSource(); xs.buffer = xfS.buf;
    const tune2 = tuneOf(xfName, key, P.kind), rate2 = Math.pow(2, (midi - key) / 12 + (cents - tune2) / 1200);
    xs.playbackRate.value = rate2;
    if (src.loop) { xs.loop = true; xs.loopStart = xfS.loopStart; xs.loopEnd = xfS.loopEnd; }
    xf = { src: xs, rate: rate2, soft: !name.endsWith('__p') };
  }
  // 3.29.41 / 3.31.1 : couplage doux vélocité → passe-bas sur les sons intégrés historiques (plancher 1800 Hz pour ne pas étouffer les anciens projets)
  let cutoff = !faithfulPlayback() && !region && !isPerc && vel < .7 && (sustained || ((P.kind === 'ring' || P.kind === 'piano') && !/__p$/.test(name)))
    ? velocityFilterCutoff(vel / .7, { fMin: 3200, fMax: 20000 }) * (mrr.cutoffJitter || 1)
    : 20000;
  if (va === 'sourdine' && P.kind === 'strings') cutoff = Math.min(cutoff, 2400);
  if (va === 'sourdine' && P.kind === 'brass') cutoff = Math.min(cutoff, 2000);
  if (va === 'feutre') cutoff = 1400 + 1800 * vel;
  if (va === 'mmm') cutoff = 900;
  if (va === 'doux') cutoff = 1500;
  if (va === 'grosse') cutoff = 600;
  const sh = opts.shape;
  if (sh && sh.bright) cutoff = sustained ? cutoff * Math.pow(2, sh.bright * 2.2) : (sh.bright < 0 ? 20000 * Math.pow(2, sh.bright * 4) : 20000);
  const art = opts.art;
  if (art === 'tasto') cutoff = Math.min(cutoff, 1300);
  if (art === 'flaut') cutoff = Math.min(cutoff, 3800);
  if (art === 'mute') cutoff = Math.min(cutoff, 1100);
  const dynTimbreArt = ['cresc', 'swell', 'sfz', 'fp'].includes(art) && P.kind !== 'ring' && P.kind !== 'drum';
  const clampedCutoff = Math.max(200, Math.min(20000, cutoff));
  const tone = cutoff < 16000 || dynTimbreArt || (va === 'epique' && P.kind === 'strings') ? (fused ? v.out.lowpass(clampedCutoff, BUTTERWORTH_LP_Q_DB) : voiceLowpass(clampedCutoff)) : null;
  if (tone && !fused) v.cleanup = (v.cleanup || []).concat(tone);
  // l'enveloppe est portée directement par la sortie de la voix : un nœud de moins par note (export ~2× plus rapide)
  const g = v.out;
  // 3.31.2 : dynamique équilibrée (−26 dB) + marge propre (−1,7 dB) sur les sons intégrés historiques pour éviter toute saturation sur les tuttis
  let lvl = P.lvl * velocityGain(vel, { dynamicRangeDb: 22, gamma: .62 }) * (NAME_GAIN[name.replace('__p', '')] || (sampleMeta(name) || {}).gain || 1);
  if (!faithfulPlayback() && !region && P.kind === 'strings' && midi < 55) lvl *= 1.45; // le grave des cordes sonne plus faible dans les échantillons
  if (va === 'feutre') lvl *= 1.15;
  if (va === 'doux' || va === 'mmm') lvl *= 0.75;
  if (sh) lvl *= sh.gain;
  if (!faithfulPlayback() && variation && !region) lvl *= Math.pow(10, noteHash(midi, t, 2) * (P.kind === 'drum' ? 0.9 : 0.5) / 20); // ±0,5 dB (±0,9 dB percussions)
  if (art === 'tasto') lvl *= 0.85;
  if (art === 'flaut') lvl *= 0.78;
  if (art === 'pont') lvl *= 1.15;
  if (art === 'cuivre') lvl *= 1.18;
  if (art === 'ten') lvl *= 1.04;
  let att = !faithfulPlayback() && !region && P.kind === 'strings' ? P.att + (1 - vel) * 0.12 : P.att;
  if (region || P.kind !== 'strings') att = velocityAttackSeconds(att, vel, { isPercussion: isPerc, semitoneDelta });
  if (sh && P.kind !== 'ring' && P.kind !== 'drum') att = Math.min(2.5, Math.max(0.002, att * sh.att * (sh.att > 1.05 ? 3 : 1)));
  if (art === 'leg'&&!faithfulPlayback()) att = Math.max(att, 0.06);
  if (art === 'ten') att = Math.max(att, 0.035);
  if (art === 'portato') att = Math.max(att, 0.045);
  if (art === 'tasto') att *= 1.4;
  if (art === 'flaut') att = Math.max(att * 1.6, 0.09);
  if (art === 'cuivre') att = Math.min(att, 0.018);
  const held = P.kind !== 'ring' && P.kind !== 'drum';
  // 3.17.5 : ligne jouée « Lié » ou « Portamento » : niveaux des échantillons rendus homogènes (levelNorm) et
  // volume propre de l'échantillon aplani (flattenProfile)
  const legLine = !!opts.legato && held && !region && sustained;
  if (legLine && !faithfulPlayback()) lvl *= levelNorm(name, key); // 3.18.0 : le timbre est corrigé dans l'échantillon (samples.js, bakeTone)
  const flat = legLine && !faithfulPlayback() ? flattenProfile(s) : null;
  if (plan && !flat && !faithfulPlayback()) lvl *= legIn.comp;
  // départ dans l'échantillon : après le coup d'archet / de langue quand la note est liée (note répétée : un peu
  // avant, pour garder une ré-articulation douce)
  const sampleDur = s.duration || s.buf.duration;
  const maxSkip = Math.min(sampleDur * 0.4, src.loop ? s.loopStart - 0.05 : Infinity);
  let skip = plan && !faithfulPlayback() ? Math.max(0, Math.min(legIn.skip * (plan.repeat ? 0.35 : 1), maxSkip)) : (mrr.active && mrr.startOffsetMs > 0 ? Math.min(maxSkip, mrr.startOffsetMs / 1000) : 0);
  // 3.17.5 : entrée choisie pour toute la durée que la note va jouer (et non ses 250 premières ms) : on évite de
  // traverser un trou de l'échantillon que l'aplanissement ne comble pas, en restant près de l'entrée stable
  if (plan && flat && !plan.repeat) skip = spanEntry(flat, skip, Math.min(1.6, dur * rate), Math.min(0.6, maxSkip), src.loop ? [s.loopStart, s.loopEnd] : null);
  const pitchArt = ['fall', 'scoop', 'doit', 'bend', 'vib', 'flutter'].includes(art);
  // note liée : elle entre (en phase) pendant que la précédente glisse et s'efface, sans nouvelle attaque
  const leg = plan ? legatoCommit(plan, { buf: s.stream ? null : s.buf, rate, skip, loop: src.loop ? [s.loopStart, s.loopEnd] : null, flat, ref: flat ? flat.ref : null, lvl, dur, t, unknown: !!s.stream || pitchArt }) : null;
  const t0 = leg ? leg.t0 : t; // une note liée peut partir un peu avant son temps (glissé anticipé)
  if (leg) skip = Math.max(0, skip + leg.dskip);
  // 3.18.1 : gain propre de la voix à zéro avant tout. Un départ entre deux échantillons laisse sortir un échantillon
  // de la source juste avant t0, au gain par défaut (1) : sur une note liée, qui entre au milieu de l'échantillon,
  // c'était une impulsion d'un échantillon (mesurée : +0,07, un clic net dans une ligne de violons)
  g.gain.value = 0;
  g.gain.setValueAtTime(0, t0);
  let endLvl = lvl;
  if (leg) att = Math.max(0.01, leg.tA - t + 0.001); // après la fin de la courbe d'entrée
  const shaped = !leg && art && (held || ['accent', 'fall', 'doit', 'marc', 'spic', 'mute'].includes(art)) ? shapeEnvelope(g.gain, art, t, t + dur, lvl) : null;
  if (leg) g.gain.setValueCurveAtTime(curveOf(64, x => lvl * leg.gainAt(leg.tIn + x * (leg.tA - leg.tIn))), leg.tIn + 0.0002, leg.tA - leg.tIn);
  else if (shaped === null) g.gain.linearRampToValueAtTime(lvl, t + att); else endLvl = shaped;
  // glissés : chute à la fin de la note, attaque par en dessous
  if (art === 'fall') { const fs = t + dur - Math.min(0.4, dur * 0.5); src.playbackRate.setValueAtTime(rate, Math.max(t, fs)); src.playbackRate.exponentialRampToValueAtTime(rate * Math.pow(2, -7 / 12), t + dur); }
  if (art === 'scoop') { src.playbackRate.setValueAtTime(rate * Math.pow(2, -4 / 12), t); src.playbackRate.exponentialRampToValueAtTime(rate, t + 0.14); }
  if (art === 'doit') { const ds = t + dur - Math.min(0.3, dur * 0.4); src.playbackRate.setValueAtTime(rate, Math.max(t, ds)); src.playbackRate.exponentialRampToValueAtTime(rate * Math.pow(2, 5 / 12), t + dur); }
  if (art === 'bend') { const bs = t + Math.min(0.3, dur * 0.25); src.playbackRate.setValueAtTime(rate, bs); src.playbackRate.exponentialRampToValueAtTime(rate * Math.pow(2, 2 / 12), bs + 0.16); }
  // note liée : seconde partie de la courbe de hauteur commune (elle part de la hauteur où se trouve l'ancienne)
  const legPitch = leg && leg.pitchEnd > t0 + 0.004;
  if (legPitch) { src.playbackRate.value = rate * leg.mNew(t0); src.playbackRate.setValueAtTime(rate * leg.mNew(t0), t0); src.playbackRate.setValueCurveAtTime(curveOf(48, x => rate * leg.mNew(t0 + x * (leg.pitchEnd - t0))), t0 + 0.0002, leg.pitchEnd - t0); }
  const vib = !faithfulPlayback() && opts.expr && held && !region && sustained && !pitchArt && !s.stream ? vibratoOf(name, P.kind, midi, t, dur, vel) : null;
  if (vib && legPitch && vib.from < leg.pitchEnd + 0.002) vib.from = leg.pitchEnd + 0.002;
  if (vib && vib.to - vib.from > 0.1) { const n = Math.ceil((vib.to - vib.from) * 100) + 1; src.playbackRate.setValueAtTime(rate, vib.from); src.playbackRate.setValueCurveAtTime(curveOf(n, x => rate * vib.mult(vib.from + x * (vib.to - vib.from))), vib.from + 0.0002, vib.to - vib.from - 0.0002); stats.vibrato = (stats.vibrato || 0) + 1; }
  else if (vib) vib.to = 0;
  if (xf && vib && vib.to) { const n = Math.ceil((vib.to - vib.from) * 100) + 1; xf.src.playbackRate.setValueAtTime(xf.rate, vib.from); xf.src.playbackRate.setValueCurveAtTime(curveOf(n, x => xf.rate * vib.mult(vib.from + x * (vib.to - vib.from))), vib.from + 0.0002, vib.to - vib.from - 0.0002); }
  if (dynTimbreArt && tone && tone.frequency && typeof tone.frequency.exponentialRampToValueAtTime === 'function') {
    shapeFilter(tone.frequency, art, t, t + dur, Math.min(14000, clampedCutoff));
  }
  let rel = P.rel;
  if (opts.taper) rel *= 1.35; // fin de phrase : on laisse sonner
  if (va === 'cinema') rel = 1.6;
  if (sh) rel = Math.min(5, rel * sh.rel);
  if (art === 'spic' || art === 'mute') rel = Math.min(rel, 0.08);
  if (art === 'marc') rel = Math.min(rel, 0.25);
  if (art === 'leg' || art === 'ten') rel *= 1.3;
  if (art === 'portato') rel = Math.min(rel, 0.22);
  if (art === 'flaut') rel *= 1.4;
  const end = t + dur;
  let stopAt;
  if (P.kind === 'ring' || P.kind === 'drum') {
    // instruments qui résonnent : on laisse la note s'éteindre seule
    stopAt = t + ((sampleDur - skip) / rate) + 0.05;
    if (art === 'spic' || art === 'mute' || art === 'marc') { g.gain.setTargetAtTime(0, end, art === 'marc' ? 0.12 : 0.03); stopAt = Math.min(stopAt, end + 0.8); }
    else if (P.kind === 'ring' && dur < 0.6) { g.gain.setTargetAtTime(0, end + 0.25, 0.35); }
  } else {
    // 3.17.4 : phrasé des lignes liées. Une note tenue d'une ligne jouée « Lié » ou « Portamento » respire : léger
    // gonflement (+1 à +1,5 dB au milieu, comme l'archet qui avance) au lieu d'un niveau figé, variable d'une note à
    // l'autre. Notes de moins de 0,8 s et notes tenues au clavier : inchangées.
    const swellFrom = t + att + 0.001, swellTo = end - 0.004;
    let base = () => endLvl;
    // 3.17.7 : dernière note d'une phrase (jeu expressif) : elle s'éteint doucement sur sa seconde moitié (−4 dB)
    // 3.18.1 : avec le jeu expressif, la piste entière suit sa courbe d'expression (moteur d'expression) : plus de
    // gonflement note par note, qui se serait ajouté
    const swellOn = opts.legato && !opts.expr && shaped === null && dur >= 0.8 && dur < 30 && swellTo - swellFrom > 0.3;
    const taperOn = opts.taper && shaped === null && dur < 30 && swellTo - swellFrom > 0.2;
    if (swellOn || taperOn) {
      const amt = swellOn ? (opts.taper ? 0.08 : 0.13) + 0.05 * noteHash(midi, t, 4) : 0;
      const sw = x => (1 + amt * Math.pow(Math.sin(Math.PI * (opts.taper ? Math.min(x, 0.5) : x)), 1.4)) * (taperOn ? 1 - (opts.expr ? 0.25 : 0.37) * ease3(clamp01((x - 0.45) / 0.55)) : 1);
      g.gain.setValueCurveAtTime(curveOf(64, x => lvl * sw(x)), swellFrom, swellTo - swellFrom);
      const last = sw(1);
      base = tau => tau <= swellFrom ? lvl : tau >= swellTo ? lvl * last : lvl * sw((tau - swellFrom) / (swellTo - swellFrom));
      if (taperOn) endLvl = lvl * last;
    }
    const holdEnd = Math.max(t + att, end), relT = rel / 3;
    // niveau programmé à chaque instant (entrée liée, phrasé, relâchement) : la note suivante s'y raccorde
    v.levelAt = tau => (leg && tau < leg.tA ? lvl * leg.gainAt(tau) : base(tau)) * (tau > holdEnd ? Math.exp(-(tau - holdEnd) / relT) : 1);
    g.gain.setValueAtTime(endLvl, holdEnd);
    g.gain.setTargetAtTime(0, holdEnd, relT);
    stopAt = holdEnd + rel * 1.8 + 0.05; // −47 dB : inaudible, et des voix plus courtes (moins de calcul)
    if (!src.loop) stopAt = Math.min(stopAt, t0 + (sampleDur - skip) / rate + 0.05);
  }
  // chaîne : source → filtre de nuance → [compensation transposition] → [ponticello] → [frullato] → volume
  let dest = g;
  const extra = [];
  if (art === 'flutter') {
    const am = ctx.createGain(); am.gain.value = 0.6; am.connect(dest); dest = am;
    const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 23; depth.gain.value = 0.4;
    lfo.connect(depth); depth.connect(am.gain); lfo.start(t); extra.push(lfo);
    v.cleanup = (v.cleanup || []).concat(am, depth);
  }
  if (art === 'pont') {
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900; hp.Q.value = BUTTERWORTH_LP_Q_DB;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 3200; pk.Q.value = 1.2; pk.gain.value = 7;
    hp.connect(pk); pk.connect(dest); dest = hp;
    v.cleanup = (v.cleanup || []).concat(hp, pk);
  }
  if (art === 'flaut') {
    // Flautando : grave allégé + souffle cristallin vers 3,4 kHz
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320; hp.Q.value = BUTTERWORTH_LP_Q_DB;
    const air = ctx.createBiquadFilter(); air.type = 'peaking'; air.frequency.value = 3400; air.Q.value = 0.9; air.gain.value = 3.5;
    hp.connect(air); air.connect(dest); dest = hp;
    v.cleanup = (v.cleanup || []).concat(hp, air);
  }
  if (art === 'cuivre') {
    // Cuivré orchestral : formant métallique vers 1,9 kHz + légère brillance d'harmoniques supérieures
    const brassPk = ctx.createBiquadFilter(); brassPk.type = 'peaking'; brassPk.frequency.value = 1900; brassPk.Q.value = 1.6; brassPk.gain.value = 5.5;
    const edge = ctx.createBiquadFilter(); edge.type = 'highshelf'; edge.frequency.value = 3800; edge.gain.value = 3.5;
    brassPk.connect(edge); edge.connect(dest); dest = brassPk;
    v.cleanup = (v.cleanup || []).concat(brassPk, edge);
  }
  if (art === 'vib') {
    // vibrato qui s'installe après l'attaque (environ ±20 centièmes de ton)
    const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 5.6;
    depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(rate * 0.012, t + Math.min(0.5, 0.15 + dur * 0.3));
    lfo.connect(depth); depth.connect(src.playbackRate); lfo.start(t); extra.push(lfo);
    v.cleanup = (v.cleanup || []).concat(depth);
  }
  // 3.29.41 (Lot 9) : compensation timbrale selon l'écart de transposition (> +2 st / < -3 st)
  if (!fused && !faithfulPlayback() && !isPerc) {
    const tComp = transpositionCompensation(semitoneDelta);
    if (tComp.highShelfDb < -0.1) {
      const hs = ctx.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = tComp.highShelfHz; hs.gain.value = tComp.highShelfDb;
      hs.connect(dest); dest = hs; v.cleanup = (v.cleanup || []).concat(hs);
    } else if (tComp.presenceDb > 0.1) {
      const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = tComp.presenceHz; pk.Q.value = tComp.presenceQ; pk.gain.value = tComp.presenceDb;
      pk.connect(dest); dest = pk; v.cleanup = (v.cleanup || []).concat(pk);
    }
  }
  // 3.17.4 : lignes liées : le volume propre de l'échantillon est aplani (voir flattenProfile) pour laisser la place
  // au phrasé ; un nœud de gain de plus, seulement pour ces notes
  let head = src;
  if (flat) {
    const fl = ctx.createGain(), tEnd = Math.min(stopAt, t0 + 12), n = Math.max(2, Math.ceil((tEnd - t0) * 40));
    const ls = src.loop ? s.loopStart : 0, le = src.loop ? s.loopEnd : 0;
    const posAt = tau => { let pos = skip + (tau - t0) * rate; if (src.loop && le > ls && pos > le) pos = ls + (pos - ls) % (le - ls); return pos; };
    const curve = curveOf(n, x => Math.pow(flat.gainAt(posAt(t0 + x * (tEnd - t0))),performanceOn()&&P.kind==='strings'?.4:1));
    fl.gain.value = curve[0];
    try { fl.gain.setValueCurveAtTime(curve, t0, Math.max(0.01, tEnd - t0)); stats.flattened = (stats.flattened || 0) + 1; } catch (e) { stats.flatErrors = (stats.flatErrors || 0) + 1; }
    src.connect(fl); head = fl; v.cleanup = (v.cleanup || []).concat(fl);
  }
  if (xf) {
    // deux couches, deux gains : poids d'après la nuance (courbe de modulation de la piste, ou roue en direct)
    const gA = ctx.createGain(), gB = ctx.createGain(), into = tone || dest;
    const weights = d => { const x = clamp01((d - 0.15) / 0.7), loud = Math.sin(x * Math.PI / 2), soft = Math.cos(x * Math.PI / 2); return xf.soft ? [loud, soft] : [soft, loud]; };
    if (opts.layerCurve && !xfLive) {
      const span = Math.max(0.05, Math.min(dur, 30)), n = Math.max(8, Math.min(256, Math.ceil(span * 20)));
      const a = new Float32Array(n), b = new Float32Array(n);
      for (let i = 0; i < n; i++) { const [wa, wb] = weights(curveValue(opts.layerCurve, i / (n - 1) * span / Math.max(dur, 1e-3), vel)); a[i] = wa; b[i] = wb; }
      gA.gain.value = a[0]; gB.gain.value = b[0];
      gA.gain.setValueCurveAtTime(a, t0, span); gB.gain.setValueCurveAtTime(b, t0, span);
    } else {
      const [wa, wb] = weights(busMod[opts.bus]?.value ?? 1);
      gA.gain.value = wa; gB.gain.value = wb;
      v.perfBus = opts.bus;
      v.perfControls = (v.perfControls || []).concat(value => { const now = ctx.currentTime, [x, y] = weights(value); gA.gain.setTargetAtTime(x, now, 0.03); gB.gain.setTargetAtTime(y, now, 0.03); });
    }
    head.connect(gA); head = gA; xf.src.connect(gB); gB.connect(into);
    v.cleanup = (v.cleanup || []).concat(gA, gB);
    stats.layerFades = (stats.layerFades || 0) + 1;
  }
  if (!tone) head.connect(dest); else head.connect(tone);
  if (tone) tone.connect(dest);

  const sources=[src, ...extra, ...(xf ? [xf.src] : [])];
  if (va === 'epique' && P.kind === 'strings') {
    // cordes épiques : le pupitre est doublé à l'octave grave
    const s2 = ctx.createBufferSource(); s2.buffer = s.buf; s2.playbackRate.value = rate / 2;
    if (src.loop) { s2.loop = true; s2.loopStart = s.loopStart; s2.loopEnd = s.loopEnd; }
    if (legPitch) { s2.playbackRate.value = rate / 2 * leg.mNew(t0); s2.playbackRate.setValueAtTime(rate / 2 * leg.mNew(t0), t0); s2.playbackRate.setValueCurveAtTime(curveOf(48, x => rate / 2 * leg.mNew(t0 + x * (leg.pitchEnd - t0))), t0 + 0.0002, leg.pitchEnd - t0); }
    if (vib && vib.to) { const n = Math.ceil((vib.to - vib.from) * 100) + 1; s2.playbackRate.setValueAtTime(rate / 2, vib.from); s2.playbackRate.setValueCurveAtTime(curveOf(n, x => rate / 2 * vib.mult(vib.from + x * (vib.to - vib.from))), vib.from + 0.0002, vib.to - vib.from - 0.0002); }
    const g2 = ctx.createGain(); g2.gain.value = 0.45;
    s2.connect(g2); g2.connect(tone || dest); s2.start(t0, skip); s2.stop(stopAt); sources.push(s2);
    v.cleanup = (v.cleanup || []).concat(g2); // 3.17.5 : sans écraser le nœud d'aplanissement
  }
  if (skip) src.start(t0, skip); else src.start(t0);
  if (xf) { if (skip) xf.src.start(t0, skip); else xf.src.start(t0); }
  // de quoi lier la note suivante (legato de jeu)
  v.kind = P.kind; v.lvl = endLvl; v.sampleStarted = true; v.bankId = name;
  v.legSrcs = sources.filter(n => n.playbackRate).map(n => ({ node: n, rate: n === src ? rate : rate / 2 }));
  v.vibMult = vib && vib.to ? vib.mult : null;
  // 5.5 (Lot 0.2.5) : relâchement clavier fidèle à la durée rel de l'instrument intégré (au lieu de la coupe à 300 ms dans holdNote).
  if (held) {
    const relT = Math.max(0.015, rel / 3);
    v.liveRelease = now => {
      if (v.supersededByLegato || v.sampleReleasedAt != null || now >= v.end) return;
      v.sampleReleasedAt = now;
      const minOff = Number.isFinite(v.scheduledStart) ? v.scheduledStart : 0;
      v.noteOff = Math.max(minOff, Math.min(v.noteOff ?? now, now));
      v.endCause = 'release';
      const cur = v.levelAt ? v.levelAt(now) : endLvl;
      try { holdGain(g.gain, now); g.gain.setValueAtTime(cur, now); g.gain.setTargetAtTime(0, now, relT); } catch (_) {}
      let stop = now + rel * 1.8 + 0.05;
      if (!src.loop) stop = Math.min(stop, t0 + (sampleDur - skip) / rate + 0.05);
      if (stop > now + 0.01) fadeVoiceEnd(g.gain, now, stop, w => cur * Math.exp(-(w - now) / relT));
      for (const n of sources) try { n.stop(stop + 0.01); } catch (_) {}
      v.end = Math.min(v.end, stop);
    };
  }
  // position de lecture dans l'échantillon au fil du temps : pour raccorder la note suivante en phase
  v.pos = held && !region ? { buf: s.stream ? null : s.buf, t0, skip, rate, v0: legPitch ? rate * leg.mNew(t0) : rate, loop: src.loop ? [s.loopStart, s.loopEnd] : null, segs: (legPitch ? [{ a: t0, b: leg.pitchEnd, f: tau => rate * leg.mNew(tau) }] : []).concat(vib && vib.to ? [{ a: vib.from, b: vib.to, f: tau => rate * vib.mult(tau) }] : []), unknown: !!s.stream || pitchArt, flat, ref: flat ? flat.ref : null } : null;
  finish(v, sources, stopAt);
}

// Voix sans son (note abandonnée) : retirée proprement
function dropVoice(v) {
  v.end = 0;
  v.stopSympathy?.(v.context.currentTime); active.delete(v);releasePolyphony(v);
  try { v.out.disconnect(); if (v.pan) v.pan.disconnect(); } catch (_) { /* déjà débranchée */ }
}
// ---------- 3.19.0 : souffle avant la note (réverbération inversée) ----------
// Le même échantillon joué à l'envers juste avant la note : la résonance monte et finit sur l'attaque, comme le
// « souffle » aspiré des bandes-annonces (Horreur, Rêve, Mystère). Possible parce que la partition est connue à
// l'avance : seulement en lecture et à l'export, pas au clavier. La copie inversée est gardée avec le son.
const revBufs = new WeakMap();
function reversedBuf(buf) {
  let r = revBufs.get(buf);
  if (r) return r;
  r = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) { const a = buf.getChannelData(c), b = r.getChannelData(c), n = a.length; for (let i = 0; i < n; i++) b[i] = a[n - 1 - i]; }
  revBufs.set(buf, r);
  return r;
}
function playReverseVoice(v, s, name, midi, key, t, dur, vel, opts) {
  if (s.stream || !s.buf) { dropVoice(v); return; }
  const P = sampleProfile(name);
  const shift = isFixed(name) ? 0 : hitShift(name, midi);
  const tune = shift === null ? tuneOf(name, key, P.kind) : 0;
  const rate = Math.pow(2, (shift === null ? midi - key : shift) / 12 - tune / 1200);
  const span = Math.min(dur, s.buf.duration / rate - 0.02);
  if (span < 0.15) { dropVoice(v); return; }
  const src = ctx.createBufferSource(); src.buffer = reversedBuf(s.buf); src.playbackRate.value = rate;
  const t0 = t + dur - span, end = t0 + span;
  // la copie inversée peut prendre quelques millisecondes à calculer : un départ passé est ramené à maintenant (le
  // navigateur avancerait sinon la courbe d'enveloppe, qui chevaucherait la fin du souffle)
  const a0 = Math.max(t0, ctx.currentTime + 0.003), rise = end - 0.03 - a0, full = Math.max(0.05, span - 0.03);
  if (rise < 0.08) { dropVoice(v); return; }
  const sh = opts.shape;
  const lvl = P.lvl * (0.18 + 0.82 * Math.pow(vel, 1.3)) * (NAME_GAIN[name.replace('__p', '')] || (sampleMeta(name) || {}).gain || 1) * (sh ? sh.gain : 1) * (opts.revK || 0.6);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200 + 3200 * vel; lp.Q.value = 0.5;
  const g = v.out;
  g.gain.value = 0; g.gain.setValueAtTime(0, a0);
  g.gain.setValueCurveAtTime(curveOf(32, x => lvl * Math.pow(Math.min(1, (a0 - t0 + x * rise) / full), 1.7)), a0 + 0.0002, rise);
  g.gain.linearRampToValueAtTime(0, end + 0.012);
  src.connect(lp); lp.connect(g);
  src.start(a0, Math.max(0, s.buf.duration - (end - a0) * rate));
  v.cleanup = [lp];
  stats.reverse = (stats.reverse || 0) + 1;
  finish(v, [src], end + 0.05);
}
// ---------- 3.19.0 : bruits de jeu ----------
// Très bas (environ −32 dB sous la note) : frottement d'archet, souffle des vents (qui part juste avant la note),
// mécanique du piano (marteau, étouffoir), doigt sur la corde pincée, respiration avant une phrase chantée. Du bruit
// filtré, une voix « auxiliaire » par note : arrêtée avec la lecture, sans compter dans la polyphonie de la piste.
const auxActive = new Set();
function auxVoice(busId, end) {
  const out = ctx.createGain(); out.gain.value = 0; out.connect(busFor(busId));
  const v = { out, pan: null, end, aux: true,context:ctx,busId }; if (transportTag != null) v.transportAt = transportTag;
  if (!offline) auxActive.add(v);
  return v;
}
function finishAux(v, nodes, end) {
  v.end = end; v.nodes = nodes;
  let pending = nodes.length;v.pendingSources=pending;
  nodes.forEach(n => { try { n.stop(end + 0.05); } catch (_) { /* déjà programmé */ } n.onended = () => { v.pendingSources=--pending;if (pending <= 0) { try { v.out.disconnect(); } catch (_) { /* rien */ } (v.cleanup || []).forEach(x => { try { x.disconnect(); } catch (_) { /* rien */ } }); auxActive.delete(v);retirePreview(v); } }; });
}
const LIFE = {
  bow: { type: 'bandpass', f: 3300, q: 0.9, att: 0.05, peak: 1, sus: 0.55, pre: 0, rel: 0.12 },
  breath: { type: 'bandpass', f: 1700, q: 0.7, att: 0.08, peak: 1.6, sus: 0.3, pre: 0.07, rel: 0.1 },
  brass: { type: 'bandpass', f: 1100, q: 0.8, att: 0.06, peak: 0.9, sus: 0.15, pre: 0.05, rel: 0.08 },
  pluck: { type: 'bandpass', f: 3600, q: 1.2, att: 0.004, peak: 1.8, sus: 0, pre: 0, rel: 0.02, burst: 0.025 },
  piano: { type: 'lowpass', f: 300, q: 0.7, att: 0.003, peak: 2.4, sus: 0, pre: 0, rel: 0.03, burst: 0.035, off: { type: 'highpass', f: 2600, level: 0.7, len: 0.05 } },
  voice: { type: 'bandpass', f: 2200, q: 0.8, att: 0.18, peak: 1.4, sus: 0, pre: 0.3, rel: 0.05, startOnly: true },
};
// Bruit filtré d'avance, un par sorte de bruit : une voix de bruit n'est plus qu'une source et un gain (pas de filtre
// par note) ; la hauteur du filtre varie d'une note à l'autre par la vitesse de lecture (même effet). Boucle sans
// raccord (filtrage circulaire), tirée d'une graine fixe : un export redonne toujours le même son.
const lifeBufs = new Map();
function lifeBuf(spec) {
  const sr = ctx.sampleRate, q = spec.q || 0.7, key = sr + ':' + spec.type + ':' + spec.f + ':' + q;
  let buf = lifeBufs.get(key);
  if (buf) return buf;
  const n = Math.round(sr * 2), x = new Float32Array(n), y = new Float32Array(n);
  let seed = (Math.round(spec.f) * 2654435761) | 0;
  for (let i = 0; i < n; i++) { seed = (seed + 0x6D2B79F5) | 0; let r = Math.imul(seed ^ (seed >>> 15), 1 | seed); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; x[i] = (((r ^ (r >>> 14)) >>> 0) / 4294967296) * 2 - 1; }
  // coefficients des filtres de Web Audio (Q en dB pour les passe-bas et passe-haut)
  const w = 2 * Math.PI * Math.min(spec.f, sr * 0.45) / sr, cw = Math.cos(w), sw = Math.sin(w);
  let b0, b1, b2, a1, a2, a0;
  if (spec.type === 'bandpass') { const al = sw / (2 * q); b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else {
    const al = sw / (2 * Math.pow(10, q / 20)); a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al;
    if (spec.type === 'lowpass') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; } else { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
  }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; if (pass) y[i] = v; }
  buf = ctx.createBuffer(1, n, sr); buf.copyToChannel(y, 0);
  lifeBufs.set(key, buf);
  return buf;
}
// Enveloppe d'un bruit (mêmes courbes que l'automation de la voix de bruit jouée en direct)
function lifeEnv(e, t) {
  if (t < e.t0) return 0;
  const tA = Math.max(e.t0 + 0.002, e.at + e.att), tR = Math.max(e.at + e.att + 0.004, e.at + e.len);
  if (t < tA) return e.peak * (t - e.t0) / (tA - e.t0);
  if (t < tR) return e.sus > 0 ? e.sus + (e.peak - e.sus) * Math.exp(-(t - tA) / 0.08) : e.peak;
  return (e.sus > 0 ? e.sus : e.peak) * Math.exp(-(t - tR) / e.rel);
}
// Export : tout est programmé avant le rendu, et des centaines de petites voix de bruit attendant leur tour coûtaient
// plus que le reste de l'ambiance. Les bruits d'une piste sont donc joués par une seule source par sorte de bruit,
// avec l'enveloppe de toutes ses notes (somme en puissance : comme des bruits indépendants qui se chevauchent).
let lifeQueue = [];
function flushLife() {
  const groups = new Map();
  lifeQueue.forEach(e => { const k = e.busId + '|' + e.key; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); });
  lifeQueue = [];
  const R = 1000; // enveloppe calculée à la milliseconde (attaque la plus courte : 3 ms)
  for (const list of groups.values()) {
    list.sort((p, q) => p.t0 - q.t0);
    const from = list[0].t0, to = list.reduce((m, e) => Math.max(m, e.end + 0.05), 0);
    const n = Math.max(2, Math.ceil((to - from) * R) + 1), pw = new Float32Array(n);
    for (const e of list) {
      const i0 = Math.max(0, Math.floor((e.t0 - from) * R)), i1 = Math.min(n - 1, Math.ceil((e.end + 0.05 - from) * R));
      for (let i = i0; i <= i1; i++) { const v = lifeEnv(e, from + i / R); pw[i] += v * v; }
    }
    for (let i = 0; i < n; i++) pw[i] = Math.sqrt(pw[i]);
    pw[n - 1] = 0;
    const src = ctx.createBufferSource(); src.buffer = list[0].buf; src.loop = true;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(g); g.connect(busFor(list[0].busId));
    g.gain.setValueCurveAtTime(pw, from, (n - 1) / R);
    list.forEach(e => src.playbackRate.setValueAtTime(e.rate, e.t0));
    src.start(from, list[0].off);
    src.stop(to + 0.01);
    src.onended = () => { try { g.disconnect(); } catch (_) { /* rien */ } };
  }
}
function lifeNoise(busId, life, t, dur, vel, midi) {
  const L = LIFE[life.kind];
  if (!L || !(life.k > 0.01)) return;
  if (L.startOnly && !life.start) return;
  if (dur < 0.1 && !L.burst) return;
  const lvl = 0.016 * Math.pow(Math.max(0.05, vel), 1.1) * life.k;
  const one = (spec, at, len, peak, sus, att, rel, pre) => {
    const t0 = Math.max(ctx.currentTime + 0.003, at - pre), end = at + len + rel * 3;
    const buf = lifeBuf(spec), rate = Math.pow(2, noteHash(midi, at, 7) * 0.15), off = (noteHash(midi, at, 8) * 0.5 + 0.5) * (buf.duration - 0.5);
    if (offline) { lifeQueue.push({ busId, key: spec.type + spec.f, buf, t0, at, len, att, rel, end, rate, off, peak: lvl * peak, sus: lvl * sus }); return; }
    const v = auxVoice(busId, end);
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = rate;
    src.connect(v.out);
    const g = v.out.gain;
    g.setValueAtTime(0, t0);
    g.linearRampToValueAtTime(lvl * peak, Math.max(t0 + 0.002, at + att));
    if (sus > 0) { g.setTargetAtTime(lvl * sus, at + att, 0.08); g.setValueAtTime(lvl * sus, Math.max(at + att + 0.01, at + len)); }
    g.setTargetAtTime(0, Math.max(at + att + 0.004, at + len), rel);
    src.start(t0, off);
    finishAux(v, [src], end);
  };
  // touche tenue au clavier (durée inconnue) : seulement le bruit de l'attaque
  const held = dur >= 119;
  one(L, t, L.burst || (held ? 0.2 : dur), L.peak, held ? 0 : L.sus, L.att, L.rel, L.pre);
  if (L.off && !held) one({ type: L.off.type, f: L.off.f }, t + dur, L.off.len, L.off.level, 0, 0.004, 0.02, 0);
  stats.life = (stats.life || 0) + 1;
}
// ---------- Variations naturelles (3.16) ----------
// Un vrai musicien ne rejoue jamais deux fois exactement la même note. Notes répétées : alternance avec
// l'échantillon voisin ; chaque note : écart de justesse de quelques centièmes et de niveau de quelques dixièmes
// de dB. Valeurs pseudo-aléatoires tirées de la note et de son instant : un export redonne toujours le même son.
let variation = true;
export function setVariation(on) { variation = on !== false; }
export const variationActive = () => variation;
const repeatHistories = new WeakMap();
function repeatAlt(name, midi, key, t, bus) {
  let map = repeatHistories.get(ctx);
  if (!map) { map = new Map(); repeatHistories.set(ctx, map); }
  const k = (bus || '') + ':' + name + ':' + midi, last = map.get(k);
  const n = last && t - last.t < 2.5 && t >= last.t ? last.n + 1 : 0;
  map.set(k, { t, n });
  if (map.size > 512) map.delete(map.keys().next().value);
  return n % 2 ? altKey(name, midi, key) : null;
}
function mappedRepeatGuard(name, selection, midi, vel, t, bus) {
  let map = repeatHistories.get(ctx);
  if (!map) { map = new Map(); repeatHistories.set(ctx, map); }
  const k = 'm:' + (bus || '') + ':' + name + ':' + (selection.micBus ?? 'all') + ':' + midi;
  const last = map.get(k);
  const rapid = !!last && t >= last.t && (t - last.t) < 0.25;
  const n = rapid ? last.n + 1 : 0;
  map.set(k, { t, n });
  if (map.size > 512) map.delete(map.keys().next().value);
  if (!rapid) return null;
  if (n % 2 === 1) {
    const meta = sampleMeta(name);
    const v127 = Math.round(Math.max(0, Math.min(1, vel)) * 127);
    const regions = meta?.regions || [];
    for (const delta of [1, -1]) {
      const cand = regions.find(r =>
        r && r.id !== selection.id &&
        !r.recordedInterval && !r.decentChoke &&
        (r.trigger || 'attack') === (selection.trigger || 'attack') &&
        (r.micBus ?? null) === (selection.micBus ?? null) &&
        (r.art || '') === (selection.art || '') &&
        (r.lokey ?? 0) <= midi + delta && (r.hikey ?? 127) >= midi + delta &&
        (r.lovel ?? 0) <= v127 && (r.hivel ?? 127) >= v127 &&
        Math.abs((r.root ?? midi + delta) - midi) <= 2 &&
        !!getPlaybackSample(ctx, name, r.id, true)
      );
      if (cand) return { region: cand, ampMicroDb: 0, pitchMicroCents: 0 };
    }
  }
  return {
    region: null,
    ampMicroDb: noteHash(midi, t, 41 + n) * 0.35,
    pitchMicroCents: noteHash(midi, t, 43 + n) * 1.5,
  };
}
function noteHash(midi, t, salt) {
  let x = (Math.round(t * 1000) * 374761393 + midi * 668265263 + salt * 2246822519) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16;
  return ((x >>> 0) / 4294967296) * 2 - 1; // −1..1
}

function tryPerformanceVoice(v,name,meta,midi,t,dur,vel,opts){
 const voiceContext=ctx;
 const choices=v.perfChoices||(v.perfChoices=selectPerformance(name,midi,vel/(opts.velK||1),{...opts,liveDynamics:!offline&&dur>=119}));
 if(!choices.length){dropVoice(v);return true;}
 const start=loaded=>{
  if(v.cancelled||v.releasedAt||ctx!==voiceContext||sampleMeta(name)!==meta){dropVoice(v);return;}
  // 3.29.5 : sons pas encore dans le moteur natif : envoyés par morceaux avant le départ de la note (pas d'envoi d'un bloc)
  if(!offline&&ctx.__native&&ctx.isBufferReady&&!v.coldTried){
   const pick=c=>{const r=c.region,rate=meta.fixed?1:2**((midi-r.root)/12+(r.tune||0)/1200),i=c.prepared?.info;return i&&c.prepared.loop?.buffer&&dur*rate+(i.bodyStart||0)>i.bodyEnd?c.prepared.loop.buffer:c.sample.buf;};
   const cold=loaded.map(pick).filter(b=>b&&b.length*b.numberOfChannels>262144&&!ctx.isBufferReady(b));
   if(cold.length){v.coldTried=true;stats.coldNotes=(stats.coldNotes||0)+1;Promise.all(cold.map(b=>voiceContext.prepareBuffer(b,{urgent:true}))).then(()=>start(loaded)).catch(()=>dropVoice(v));return;}
  }
  const now=ctx.currentTime,at=Math.max(t,now+.002),late=Math.max(0,at-t);
  if(!offline&&dur<119&&late>.35){stats.late++;dropVoice(v);return;}
  nativeVoice(ctx,v,loaded,meta,name,midi,at,Math.max(.02,dur-late),vel,{...opts,bankLevel:voiceBankGain(name,v)},finish);
 };
 const run=()=>{
  if(v.cancelled||v.releasedAt||ctx!==voiceContext){dropVoice(v);return;}
  const loaded=choices.map(c=>({...c,sample:getSample(name,c.region.id,true)}));
  if(loaded.some(c=>!c.sample)){dropVoice(v);return;}
  const held=!meta.decay&&!['pizz','stac'].includes(choices[0].region.art);
  if(offline||!held){start(loaded);return;}
  const ready=loaded.map(c=>({...c,prepared:preparedSustain(c.sample.buf)}));
  if(ready.every(c=>c.prepared)){start(ready);return;}
  Promise.all(ready.map(async c=>({...c,prepared:c.prepared||await prepareSustain(voiceContext,c.sample.buf,10)}))).then(start).catch(e=>{dropVoice(v);document.dispatchEvent(new CustomEvent('audio-error',{detail:e.message}));});
 };
 if(choices.every(c=>getSample(name,c.region.id,true)))run();
 else if(offline)throw Error('Source Présence non préchargée : '+name);
 else Promise.all(choices.map(c=>loadSample(ctx,name,c.region.id,true))).then(run).catch(e=>{dropVoice(v);document.dispatchEvent(new CustomEvent('audio-error',{detail:e.message}));});
 return true;
}

function trySample(v, instId, midi, t, dur, vel, opts, fallback = null) {
 v.instId=instId;v.midi=midi;
  if (engine !== 'hd' || !manifestReady()) return false;
  const t0 = t;
  // 3.18.0 : couche douce ou forte choisie d'après la nuance écrite (le phrasé, opts.velK, ne fait pas changer de
  // timbre au milieu d'une phrase)
  const name = layerName(sampleName(instId, opts.variant, {...opts,noteMidi:midi}), vel / (opts.velK || 1), midi);
  if (!name) return false;
  const pe=sampleMeta(name);
  if(pe?.mark&&!buses[v.busId]?.mark){
    if(offline)throw Error('Effets Mark non préchargés');
    const c=ctx,held=dur>=119,maxLate=held?15:.8;
    loadSample(c,name,pe.mark.irId,true).then(async ir=>{if(!ir)throw Error('IR Mark indisponible');await prepareMarkIR(c,ir.buf);if(v.cancelled||c!==ctx||held&&v.releasedAt){dropVoice(v);return;}const start=Math.max(t,c.currentTime+.005),late=start-t;if(late>maxLate){stats.late++;dropVoice(v);return;}const graph=markGraphFor(inst(instId),v.busId,opts.external||{}),out=v.pan||v.out;out.disconnect();out.connect(graph.input);trySample(v,instId,midi,start,Math.max(.05,dur-late),vel,opts,fallback);}).catch(e=>{dropVoice(v);document.dispatchEvent(new CustomEvent('audio-error',{detail:e.message}));});
    return true;
  }
  if(pe?.mark&&opts.external&&!trackExternal[v.busId])buses[v.busId]?.mark?.apply(opts.external);
  if(performanceOn()&&performancePlayable(pe)&&!opts.reverse){return tryPerformanceVoice(v,name,pe,midi,t,dur,vel,opts);}
  if(sampleMeta(name)?.mapped)attachReleaseEvent(v,name,instId,midi,t,dur,vel,opts);
  if(!v.selection&&sampleMeta(name)?.mapped){
    if(!opts.trigger&&setSampleKeyswitch(name,midi)){dropVoice(v);return true;}
    let prevVoice=null;
    const busList=busVoices.get(v.busId)||active;
    for(const x of busList){if(x!==v&&!x.cancelled&&x.busId===v.busId&&x.instId===instId&&Number.isFinite(x.midi)&&x.midi!==midi&&(x.scheduledStart??Infinity)<t&&(x.releasedAt!=null?x.releasedAt>=t-.03:(x.noteOff??x.end)>=t-.06)&&(!prevVoice||x.scheduledStart>prevVoice.scheduledStart))prevVoice=x;}
    const isLegato=!!(opts.legato||opts.art==='leg'||prevVoice),fromMidi=prevVoice?.midi;
    const selected=selectRegions(name,midi,vel/(opts.velK||1),{...opts,isLegato,fromMidi,bankControls:trackControls[opts.bus]});
    if(selected.length&&!faithfulPlayback()&&performanceOn()&&!opts.trigger&&!opts.reverse&&!opts.stac&&!opts.pizz&&!opts.trem&&!opts._releaseSample&&
       !pe.recordedLegato&&!selected.some(r=>r.decentChoke||r.recordedInterval||r.loopMode==='one_shot')&&
       ['sustain','choir','wind','organ'].includes(pe.importRole)){
      if(!phrases.has(ctx))phrases.set(ctx,new Map());
      const gesture=phraseGesture(phrases.get(ctx),JSON.stringify([v.busId,name,opts.art]),{at:t,midi,duration:dur,velocity:vel,
       legato:!!(opts.legato||opts.art==='leg')&&!opts.perfChord,phrase:strength('phrase'),humanize:strength('humanize'),repeat:variation&&!selected.some(r=>r.rrLength>1)});
      opts={...opts,gesture};
    }
    const event=selected.some(r=>r.decentChoke)?decentNoteEvent(selected,t):null;v.decentEvent=event;
    if(selected.length>1){
      const entries=selected.map((r,index)=>{
        const c=r.ctl?regionControls(r,v.busId,opts.ctlCurve):null;
        const bg=r.behavior?behaviorGain(r.behavior,midi,vel/(opts.velK||1),trackControls[v.busId]):1;
        const hasCurve=!!(c?.curved?.length||(r.behavior&&opts.ctlCurve&&Object.keys(opts.ctlCurve).length));
        const weight=c?.layerOn<.5?0:(c?.gain??1)*bg*10**((r.volume||0)/20);
        const ready=!offline&&!!getPlaybackSample(ctx,name,r.id,true);
        return {r,index,weight,hasCurve,ready,micBus:r.micBus??null,pan:r.pan||0};
      });
      const keepSilent=offline||selected.length<=4||(!!opts.liveHeld&&selected.length<=8&&!lightActive()&&nativeGuard.load<.75);
      const maxLayers=offline||faithfulPlayback()?Infinity:(lightActive()||active.size>=56||nativeGuard.load>=.85)?2:(active.size>=32||nativeGuard.load>=.65)?4:6;
      const pruned=pruneNoteLayers(entries,{maxLayers,keepSilent});
      if(pruned.silentSkipped)stats.silentLayersSkipped=(stats.silentLayersSkipped||0)+pruned.silentSkipped;
      if(pruned.capped)stats.layerCapped=(stats.layerCapped||0)+pruned.capped;
      const kept=pruned.kept;
      if(!kept.length){dropVoice(v);return true;}
      if(pe.pack&&kept.length>1){
        const distinctMics=new Set(kept.map(x=>x.micBus).filter(m=>m!=null)).size>1;
        const distinctPans=new Set(kept.map(x=>Math.round((x.pan||0)*10))).size>1;
        opts={...opts,importTrim:layerTrim(kept.map(x=>x.weight),{uncorrelated:distinctMics||distinctPans})};
        if(opts.importTrim<1)stats.importLayerTrims=(stats.importLayerTrims||0)+1;
      }
      if(kept.length===1){v.selection=kept[0].r;}
      else{
        const group=[];dropVoice(v);for(const {r} of kept){const child=voiceOut(inst(instId),t,opts.bus||null,null,group,{midi,vel});child.joinParent=v;child.noteGroup=group;child.liveHeld=!!opts.liveHeld;child.noteRelease=v.noteRelease;child.scheduledStart=t;child.noteOff=t+dur;child.instId=instId;child.selection=r;child.decentEvent=event;trySample(child,instId,midi,t,dur,vel,opts,fallback);group.push(child);}v.group=group;return true;
      }
    }
    if(!selected.length){if(!offline&&dur>=119){const rs=sampleMeta(name).regions.filter(r=>!r.recordedInterval);document.dispatchEvent(new CustomEvent('sample-note-unmapped',{detail:'Note MIDI '+midi+' · vélocité '+Math.round(vel*127)+' sans zone dans cette banque'+(rs.length?' (notes '+Math.min(...rs.map(r=>r.lokey))+'–'+Math.max(...rs.map(r=>r.hikey))+')':'')}));}dropVoice(v);return true;}if(!v.selection)v.selection=selected[0];
  }
  let selection=v.selection || selectRegion(name,midi,vel/(opts.velK||1),opts);
  if(!faithfulPlayback()&&selection&&sampleMeta(name)?.pack&&variation&&!opts.trigger&&!opts._releaseSample&&!(selection.rrLength>1)&&!(selection.seqLength>1)&&!selection.recordedInterval&&!selection.decentChoke){
    const rep=mappedRepeatGuard(name,selection,midi,vel/(opts.velK||1),t,opts.bus);
    if(rep?.region){selection=rep.region;}
    else if(rep){opts={...opts,_repeatAmpMicroDb:rep.ampMicroDb,_repeatPitchMicro:rep.pitchMicroCents};}
  }
  if(selection)v.selection=selection;
  let key=selection?selection.id:nearestKey(name,midi);
  // notes répétées : une fois sur deux, l'échantillon voisin (s'il est prêt) pour éviter l'effet « mitraillette »
  if(!faithfulPlayback()&&!selection&&key!==null&&variation){const alt=repeatAlt(name,midi,key,t,opts.bus);if(alt!==null&&getSample(name,alt,offline||['fall','scoop','doit','bend','vib'].includes(opts.art)||opts.variant==='epique'))key=alt;}
  if (name === 'vc_suscym' && opts.variant === 'roll') {
    // cymbale suspendue : on choisit le crescendo (2 s, 4 s ou 7,5 s) qui culmine à la fin de la note
    const opts2 = [[62, 2], [60, 4], [64, 7.5]].filter(([, L]) => L <= dur + 0.3);
    const [k, L] = opts2.length ? opts2[opts2.length - 1] : [62, 2];
    key = k; t += Math.max(0, dur - L);
  }
  if (key === null) {if(selection){dropVoice(v);return true;}return false;}
  if(opts.reverse&&(sampleMeta(name)?.mapped||selection)){dropVoice(v);return true;}
  const needsFull=offline||opts.reverse||sampleMeta(name)?.mapped||['fall','scoop','doit','bend','vib'].includes(opts.art)||opts.variant==='epique';
  const s = getPlaybackSample(ctx,name,key,needsFull),tail=selection?.tailId?getSample(name,selection.tailId,true):true;
  // 3.29.5 : son chargé mais pas encore dans le moteur natif (moteur recréé, note hors de la zone préparée) : le
  // jouer tout de suite l'envoyait d'un seul bloc et figeait l'appli (plusieurs secondes pour un son de 30 Mio).
  // Il est envoyé par morceaux, l'interface reste vivante, et la note part dès qu'il est prêt.
  const nb = !offline && ctx.__native && ctx.isBufferReady && s && !s.stream ? (s.mappedLoop?.buffer || s.buf) : null;
  const cold = !!nb && nb.length * nb.numberOfChannels > 262144 && !ctx.isBufferReady(nb);
  if (cold) stats.coldNotes = (stats.coldNotes || 0) + 1;
  if (!s||!tail||cold) {
    if (offline) { if(sampleMeta(name)?.regions)throw Error('Échantillon non préchargé : '+name+'/'+key);loadSample(ctx,name,key);return false; }
    // Pas encore chargé : on attend le vrai son (quelques dizaines de millisecondes) au lieu de jouer la synthèse
    // de secours, qui sortait avant l'instrument quand on touchait une note pour la première fois.
    // Note jouée à l'instant (touche, éditeur) : on l'attend jusqu'à 0,8 s ; note de la partition : 0,35 s.
    const live = t - ctx.currentTime < 0.06, held=opts.liveHeld || (live&&dur>=119), maxLate = held ? 15 : live ? 0.8 : 0.35;
    const c0=ctx;
    Promise.all([s&&cold?c0.prepareBuffer(nb,{urgent:true}).then(()=>c0===ctx?s:null):loadPlaybackSample(ctx,name,key,needsFull),...(selection?.tailId?[loadSample(ctx,name,selection.tailId,true)]:[])]).then(([s2,tail2=true])=>{if(!tail2)s2=null;
      if (v.cancelled || ctx !== c0 || sampleMeta(name) !== pe) { dropVoice(v); return; }
      // A held key may wait for a large sample. A key released during loading
      // must never reappear as a ghost note once its file has decoded.
      if(held&&v.releasedAt!=null){dropVoice(v);return;}
      if(!s2&&sampleMeta(name)?.regions){dropVoice(v);return;}
      if (!s2) { if (fallback) fallback(); else dropVoice(v); return; } // aucun échantillon : synthèse
      const now = ctx.currentTime, start = Math.max(t, now + 0.005), late = start - t;
      if (late > maxLate) { stats.late++; dropVoice(v); return; } // trop tard : on la laisse passer plutôt que la jouer à contretemps
      // touche déjà relâchée pendant le chargement : note courte
      const d2 = held ? 120 : v.releasedAt != null ? Math.max(0.15, v.releasedAt - t) : Math.max(0.05, dur - late);
      trySample(v, instId, midi, t0 + late, d2, vel, opts, fallback);
    }).catch(err => { if (typeof console !== 'undefined') console.warn('trySample:', name, key, err); dropVoice(v); });
    return true;
  }
  if (opts.roll && !/roll|suscym/.test(name)) {
    // roulement : frappes rapprochées, en crescendo si demandé
    for (let x = 0; x < dur; x += 0.07) {
      const vv = vel * (0.5 + 0.2 * Math.random()) * (opts.cresc ? 0.45 + 0.55 * (x / dur) : 1);
      const v2 = voiceOut(inst(instId), t + x + 0.2, opts.bus || null);
      playSampleVoice(v2, s, name, midi, selection?.root ?? key, t + x, 0.2, vv, {});
    }
    try { v.out.disconnect(); if (v.pan) v.pan.disconnect(); } catch (e) { /* inutile */ }
    active.delete(v);auxActive.delete(v);releasePolyphony(v);retirePreview(v);
    return true;
  }
  v.instId = instId;
  // 3.29.25 : doublure (même prise, même note, même instant sur une autre piste) : légèrement décalée et désaccordée
  // (même en lecture fidèle : chaque note garde sa prise intacte, seule la copie exacte d'une piste à l'autre disparaît)
  const dbl = !selection && !opts.reverse && !opts.legato ? doublingOf(name, midi, t, opts.bus) : 0;
  if (dbl) { t += 0.006 + 0.008 * (noteHash(midi, t, 10) * 0.5 + 0.5) * Math.min(dbl, 2); opts = { ...opts, doubling: dbl }; stats.doublings = (stats.doublings || 0) + 1; }
  playSampleVoice(v, s, name, midi, selection?.root ?? key, t, dur, vel, opts);
  return true;
}
// 3.29.25 : doublures. Deux pistes qui jouent la même note au même instant avec le même jeu d'échantillons rejouaient
// exactement la même prise, au même écart de justesse (le hasard ne dépendait que de la note et du temps) : les deux
// s'additionnaient en phase (+6 dB) sans élargir le pupitre. Rang de la doublure : 0 pour la première piste.
const doublingMaps = new WeakMap();
function doublingOf(name, midi, t, bus) {
  let m = doublingMaps.get(ctx);
  if (!m) { m = new Map(); doublingMaps.set(ctx, m); }
  if (m.size > 4000) m.clear();
  const key = name.replace(/__p$/, '') + ':' + midi + ':' + Math.round(t * 200);
  let list = m.get(key);
  if (!list) { list = []; m.set(key, list); }
  const id = bus || '';
  let i = list.indexOf(id);
  if (i < 0) { list.push(id); i = list.length - 1; }
  return i;
}

// Précharge toute la tessiture d'un instrument (douce et forte) en tâche de fond : quand on touche une note
// dans l'éditeur ou au clavier, le vrai son est déjà prêt. 2 chargements à la fois pour ne pas gêner la lecture.

let instrumentPreparation=null;
let keyboardPreparation = null;
let keyboardWarmup = { state: 'idle', notes: 0 };
export function cancelKeyboardPreload() { keyboardPreparation?.abort(); keyboardPreparation = null; if (keyboardWarmup.state === 'loading') keyboardWarmup.state = 'cancelled'; }
export async function preloadKeyboard(instId, variant = null, prefs = {}, opts = {}) {
  cancelKeyboardPreload(); cancelInstrumentPreload();
  if (engine !== 'hd' || !instId) return;
  const controller = new AbortController(), signal = controller.signal, c = ensureAudio();
  keyboardPreparation = controller;
  // Fenêtre d'une octave autour du centre affiché, une seule vélocité ; jamais les 88 touches et toutes leurs couches.
  const base = Number.isFinite(prefs.base) ? prefs.base : 48, span = [1, 2, 3, 4].includes(prefs.span) ? prefs.span : 2;
  const center = Math.min(121, Math.max(6, Math.round(base + span * 6)));
  const offsets = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6];
  const events = offsets.map(offset => ({inst:instId, midi:center + offset, beat:0, vel:prefs.velocity ?? .8, opts:{...opts, variant}}));
  keyboardWarmup = { state:'loading', notes:events.length, center };
  try {
    await preloadEvents(c, events, variants, 0, false, 0, { signal, pin:false, nativeWarmBytes:64 * 1024 * 1024 });
    if (!signal.aborted && c === ctx) keyboardWarmup = { state:'ready', notes:events.length, center };
  } catch (e) {
    if (!signal.aborted && c === ctx) keyboardWarmup = { state:'incomplete', notes:events.length, center, error:e.message };
  } finally { if (keyboardPreparation === controller) keyboardPreparation = null; }
  return {...keyboardWarmup};
}
export function cancelInstrumentPreload(){instrumentPreparation?.abort();instrumentPreparation=null;}
export async function preloadInstrument(instId, variant = null, opts = {}) {
  cancelInstrumentPreload();const controller=new AbortController();instrumentPreparation=controller;const signal=controller.signal;
  if (engine !== 'hd' || !instId) return;
  ensureAudio();
  await loadManifest();if(signal.aborted)return;
  const I = inst(instId);
  const va=variant||variants[instId]||null,selected=sampleMeta(sampleName(instId,va,opts));
  if(selected?.regions){const ev=[];const source=extensionInstrument(instId,va)||I,c=Math.round((source.comfort[0]+source.comfort[1])/2);for(let m=c-6;m<=c+6;m++)for(const vel of [.2,.55,.9])ev.push({inst:instId,midi:m,vel,opts:{...opts,variant:va}});await preloadEvents(ctx,ev,variants,2500,false,0,{signal,pin:false});return;}
  const members = I && I.stack ? I.stack.map(m => [m.inst, m.variant || null]) : [[instId, variant || variants[instId] || null]];
  const ids = new Set();
  members.forEach(([id, va]) => {
    for (let m = 24; m <= 103; m++) for (const vel of [0.3, 0.8]) {
      const name = layerName(sampleName(id, va, {...opts,noteMidi:m}), vel, m);
      if (!name) continue;
      const k = nearestKey(name, m);
      if (k !== null) ids.add(name + '/' + k);
    }
  });
  const todo = [...ids].filter(id => !getSample(...id.split('/')));
  const queue = todo.slice();
  const worker = async () => { while(queue.length&&!signal.aborted){const[n,k]=queue.shift().split('/');await loadSample(ctx,n,+k,false,0,{signal}); } };
  await Promise.all([worker(), worker()]);
}

// Précharge les échantillons d'une partition (à attendre avant de lancer la lecture)
export async function preload(events, limitMs = 3000, priority=0,options={}) {
  ensureAudio();
  const c=ctx,reverbs=[...Object.values(trackRack).flat(),...masterFx,...rackList(),...(sendRoomParams?[{type:'spaceverb',params:sendRoomParams}]:[])].filter(f=>f.on!==false&&f.type==='spaceverb');
  await Promise.all([prepareAssets([...new Set(events.filter(e=>e.audio).map(e=>e.audio.assetId))],c),...reverbs.map(f=>prepareStudioReverb(c,f.params,fxEnv))]);
  await prepareTempo(events,c);
  if (engine === 'hd') await preloadEvents(ctx, expandStacks(events.filter(e=>!e.audio&&!e.auto&&!e.click)), variants, limitMs,false,priority,options);
  // 3.19.0 : copies inversées du souffle avant la note préparées avant la lecture (pas de calcul pendant le jeu)
  if (engine === 'hd') events.forEach(e => { if (!e.opts || !e.opts.reverse) return; const name = layerName(sampleName(e.inst, e.opts.variant || variants[e.inst], e.opts), (e.vel ?? 0.75) / (e.opts.velK || 1), e.midi), key = name ? nearestKey(name, e.midi) : null, sm = key !== null ? getSample(name, key, true) : null; if (sm && sm.buf && !sm.stream) reversedBuf(sm.buf); });
  if(c.__native&&!options.signal?.aborted){
    const buffers=new Set();
    for(const e of events){if(e.beat>=4)continue;if(e.audio){const b=getBuffer(e.audio.assetId);if(b)buffers.add(b);}else if(e.opts?.reverse){const name=layerName(sampleName(e.inst,e.opts.variant||variants[e.inst],e.opts),(e.vel??.75)/(e.opts.velK||1),e.midi),key=name?nearestKey(name,e.midi):null,sm=key!==null?getSample(name,key,true):null;if(sm?.buf&&!sm.stream)buffers.add(reversedBuf(sm.buf));}}
    const urgent = priority >= 10;
    if (buffers.size) await Promise.all([...buffers].map(b => (options.signal?.aborted || ctx !== c) ? null : c.prepareBuffer(b, { urgent }).catch(() => {})));
  }
}

// Source audio préparée en amont : pitch et vitesse inchangés, routage identique aux notes MIDI.
import {prepareStretch,stretchedAudio} from './native-audio.js';
async function prepareTempo(events,c){
 for(const {audio:a} of events)if(a?.sourceBpm&&a.playbackRate!==1)await prepareStretch(c,getBuffer(a.assetId),a.playbackRate);
}
export function samplerOutput(){ensureAudio();return dryBus;}
export function playAudio(event,when) {
  const a=event.audio,buffer=getBuffer(a.assetId);
  if(!buffer)throw new Error('Son non préparé');
  const rate=Math.max(0.25,Math.min(4,Number.isFinite(a.playbackRate)?a.playbackRate:1));
  const srcDuration=Math.min(a.duration,buffer.duration-a.offset);
  if(srcDuration<=0)return;
  const playDuration=srcDuration/rate;
  const at=Math.max(ctx.currentTime+.005,when),end=at+playDuration;
  const v=voiceOut({id:event.opts?.bus||a.assetId,pan:0},at,event.opts?.bus),source=ctx.createBufferSource();
  triggerDucking(event.opts?.bus,at);
  const pitched=a.sourceBpm&&rate!==1;
  source.buffer=pitched?stretchedAudio(buffer,rate):buffer;
  if(!source.buffer)throw Error('Tempo du clip non préparé');
  if(rate!==1&&!pitched)source.playbackRate.value=rate;
  // 3.26.30 : accompagnement préparé en 4 canaux : 1-2 = son direct (vers la console, comme les pistes), 3-4 = retours
  // des salles partagées (vers le master, comme en direct) ; une seule source, pas de copie du rendu
  if(a.split4&&buffer.numberOfChannels>=4){const sp=ctx.createChannelSplitter(4),dry=ctx.createChannelMerger(2),wet=ctx.createChannelMerger(2),wg=ctx.createGain();source.connect(sp);sp.connect(dry,0,0);sp.connect(dry,1,1);sp.connect(wet,2,0);sp.connect(wet,3,1);dry.connect(v.out);wet.connect(wg);wg.connect(returnBus(busFor(event.opts.bus),event.opts.bus).input);const m=Math.min(.003,playDuration/4);wg.gain.setValueAtTime(0,at);wg.gain.linearRampToValueAtTime(1,at+m);wg.gain.setValueAtTime(1,at+playDuration-m);wg.gain.linearRampToValueAtTime(0,at+playDuration);source.addEventListener('ended',()=>{[sp,dry,wet,wg].forEach(n=>{try{n.disconnect();}catch(_){}});});}
  else source.connect(v.out);
  if(a.masterReturn){v.out.disconnect();v.out.connect(returnBus(busFor(event.opts.bus),event.opts.bus).input);}
  const total=a.total??playDuration,elapsed=a.elapsed||0,fi=Math.min(a.fadeIn||0,total/2),fo=Math.min(a.fadeOut||0,total/2);
  const clipGain=Number.isFinite(a.gainDb)?Math.pow(10,Math.max(-36,Math.min(18,a.gainDb))/20):(a.gain??1);
  const envelope=x=>Math.max(0,Math.min(1,fi?x/fi:1,fo?(total-x)/fo:1))*clipGain;
  // 3.26.26 : anti-clic. Un clip coupé (découpe, rognage, lecture lancée en plein milieu) commençait ou finissait au
  // milieu d'une onde : clic. Fondus de 3 ms au début et à la fin de ce qui est joué, en plus des fondus choisis.
  const m=Math.min(.003,playDuration/4),g=v.out.gain;
  g.setValueAtTime(0,at);g.linearRampToValueAtTime(envelope(elapsed+m),at+m);
  const points=[fi,total-fo].filter(x=>x>elapsed+m&&x<elapsed+playDuration-m).sort((x,y)=>x-y);
  points.forEach(x=>g.linearRampToValueAtTime(envelope(x),at+x-elapsed));
  g.linearRampToValueAtTime(envelope(elapsed+playDuration-m),end-m);g.linearRampToValueAtTime(0,end);
  source.start(at,pitched?a.offset/rate:a.offset,pitched?playDuration:srcDuration);finish(v,[source],end);
  return v;
}

// Joue une note. when = temps absolu du contexte audio (0 = maintenant)
// Gamme en cours : sert à choisir la note voisine d'une trille
let scaleSet = new Set([0, 2, 4, 5, 7, 9, 11]);
export function setScalePcs(pcs) { if (pcs && pcs.length) { scaleSet = new Set(pcs); tuneResonance([...scaleSet]); } }
function trillStep(midi) { for (const d of [1, 2]) if (scaleSet.has((midi + d) % 12)) return d; return 2; }
// Articulations qui modèlent le volume : courbe multiplicative appliquée à la voix
function shapeEnvelope(param, art, t, end, lvl) {
  const dur = Math.max(0.05, end - t);
  if (art === 'cresc') { param.linearRampToValueAtTime(lvl * 0.15, t + 0.04); param.linearRampToValueAtTime(lvl * 1.15, end); return lvl * 1.15; }
  if (art === 'swell') { param.linearRampToValueAtTime(lvl * 0.15, t + 0.04); param.linearRampToValueAtTime(lvl * 1.1, t + dur * 0.55); param.linearRampToValueAtTime(lvl * 0.12, end); return lvl * 0.12; }
  if (art === 'sfz') { param.linearRampToValueAtTime(lvl * 1.4, t + 0.012); param.linearRampToValueAtTime(lvl * 0.28, t + Math.min(0.32, dur * 0.5)); if (dur > 0.7) { param.linearRampToValueAtTime(lvl, end); return lvl; } return lvl * 0.28; }
  if (art === 'accent') { param.linearRampToValueAtTime(lvl * 1.35, t + 0.01); param.linearRampToValueAtTime(lvl * 0.8, t + Math.min(0.22, dur * 0.6)); return lvl * 0.8; }
  if (art === 'fall') { const fs = end - Math.min(0.4, dur * 0.5); param.linearRampToValueAtTime(lvl, t + 0.015); param.setValueAtTime(lvl, Math.max(t + 0.02, fs)); param.linearRampToValueAtTime(lvl * 0.08, end); return lvl * 0.08; }
  if (art === 'doit') { const ds = end - Math.min(0.3, dur * 0.4); param.linearRampToValueAtTime(lvl, t + 0.015); param.setValueAtTime(lvl, Math.max(t + 0.02, ds)); param.linearRampToValueAtTime(lvl * 0.05, end); return lvl * 0.05; }
  if (art === 'marc') { param.linearRampToValueAtTime(lvl * 1.5, t + 0.008); param.linearRampToValueAtTime(lvl * 0.75, t + Math.min(0.15, dur * 0.5)); param.linearRampToValueAtTime(lvl * 0.6, end); return lvl * 0.6; }
  if (art === 'fp') { param.linearRampToValueAtTime(lvl * 1.35, t + 0.012); param.linearRampToValueAtTime(lvl * 0.3, t + Math.min(0.2, dur * 0.4)); return lvl * 0.3; }
  if (art === 'spic') { param.linearRampToValueAtTime(lvl * 1.1, t + 0.005); param.linearRampToValueAtTime(lvl * 0.5, end); return lvl * 0.5; }
  if (art === 'mute') { param.linearRampToValueAtTime(lvl, t + 0.004); param.linearRampToValueAtTime(lvl * 0.25, end); return lvl * 0.25; }
  if (art === 'leg') { param.linearRampToValueAtTime(lvl * 0.85, t + 0.07); param.linearRampToValueAtTime(lvl, t + Math.min(0.25, dur)); return lvl; }
  if (art === 'ten') { param.linearRampToValueAtTime(lvl * 1.05, t + Math.min(0.06, dur * 0.25)); param.linearRampToValueAtTime(lvl * 0.96, end); return lvl * 0.96; }
  if (art === 'portato') {
    // Louré : entrée douce, cœur soutenu, légère retombée respirante en fin de note
    const mid = t + dur * 0.45;
    param.linearRampToValueAtTime(lvl * 0.65, t + Math.min(0.05, dur * 0.2));
    param.linearRampToValueAtTime(lvl * 1.04, mid);
    param.linearRampToValueAtTime(lvl * 0.45, end);
    return lvl * 0.45;
  }
  if (art === 'flaut') {
    param.linearRampToValueAtTime(lvl * 0.9, t + Math.min(0.18, dur * 0.35));
    param.linearRampToValueAtTime(lvl * 0.72, end);
    return lvl * 0.72;
  }
  if (art === 'cuivre') {
    param.linearRampToValueAtTime(lvl * 1.28, t + Math.min(0.025, dur * 0.15));
    param.linearRampToValueAtTime(lvl * 1.02, t + Math.min(0.18, dur * 0.5));
    param.linearRampToValueAtTime(lvl * 1.12, end);
    return lvl * 1.12;
  }
  return null;
}
// 5.6 : ouverture/fermeture du filtre couplée à la dynamique (crescendo, soufflet, sfz, fp) pour un vrai souffle orchestral
function shapeFilter(freqParam, art, t, end, peakHz) {
  const dur = Math.max(0.06, end - t);
  const hi = Math.max(900, Math.min(18000, peakHz));
  const lo = Math.max(380, Math.min(hi * 0.42, 1600));
  if (art === 'cresc') {
    freqParam.setValueAtTime(lo, t);
    freqParam.exponentialRampToValueAtTime(hi, end);
  } else if (art === 'swell') {
    freqParam.setValueAtTime(lo, t);
    freqParam.exponentialRampToValueAtTime(hi, t + dur * 0.55);
    freqParam.exponentialRampToValueAtTime(Math.max(360, lo * 0.9), end);
  } else if (art === 'sfz') {
    freqParam.setValueAtTime(Math.min(18000, hi * 1.15), t);
    freqParam.exponentialRampToValueAtTime(lo, t + Math.min(0.32, dur * 0.5));
    if (dur > 0.7) freqParam.exponentialRampToValueAtTime(hi, end);
  } else if (art === 'fp') {
    freqParam.setValueAtTime(Math.min(18000, hi * 1.1), t);
    freqParam.exponentialRampToValueAtTime(lo, t + Math.min(0.22, dur * 0.45));
  }
}

export function playNote(instId, midi, when = 0, dur = 0.5, vel = 0.7, opts = {}) {
  ensureAudio();
  if(!Number.isFinite(vel)||vel<=0)return null;
  const instrument = inst(instId);
  if (!instrument) return;
  // 3.19.0 : doublures discrètes de l'ambiance (octave grave, nappe, bourdon, chœur…), jouées sur le même bus avec
  // leur propre polyphonie ; bruits de jeu (archet, souffle, mécanique) à côté de la note
  if (opts.layer && opts.layer.length) { // doublures conservées en mode économie
    const main = playNote(instId, midi, when, dur, vel, { ...opts, layer: null });
    const group = [main];
    opts.layer.forEach((L, i) => {
      if(L.emotionBass&&(!buses[opts.bus]?.cinema||!emotions.get(opts.bus)?.frisson||(!offline&&(lightActive()||active.size>=voiceCap()*.72))))return;
      const lo = { bus: opts.bus, emotionBass:L.emotionBass, variant: L.variant || undefined, layGain: L.gain, layAtt: L.att || 1, polyKey: (opts.bus || instId) + '~' + i, toneAt: opts.toneAt };
      // octave du même instrument sur une ligne liée : la doublure est liée elle aussi (sa propre ligne)
      if (L.inst === instId && opts.legato) { lo.legato = opts.legato; lo.legKey = '~L' + i; lo.variant = opts.variant; }
      group.push(playNote(L.inst, midi + (L.shift || 0), when, dur, vel, lo));
      stats.layers = (stats.layers || 0) + 1;
    });
    return { group: group.filter(Boolean) };
  }
  if (opts.life && opts.bus && !instrument.hits && !instrument.drum && !(performanceOn() && engine === 'hd' && !instrument.hybrid && !instrument.kit)) lifeNoise(opts.bus, opts.life, Math.max(ctx.currentTime + 0.005, when || ctx.currentTime + 0.01), dur, vel, midi);
  if (opts.reverse && (instrument.hits || instrument.drum || instrument.kit || instrument.hybrid || instrument.stack || engine !== 'hd')) return null;
  // trille : alternance rapide avec la note voisine de la gamme
  if (opts.art === 'trill' && dur > 0.18 && !instrument.hits) {
    const base = Math.max(ctx.currentTime + 0.005, when || ctx.currentTime + 0.01);
    const up = trillStep(midi), step = 0.075, n = Math.min(160, Math.max(2, Math.floor(dur / step)));
    const group = [];
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      group.push(playNote(instId, i % 2 ? midi + up : midi, base + i * step, last ? Math.max(step, dur - i * step) : step * 1.25, vel * (i % 2 ? 0.82 : 0.92), { ...opts, art: null, life: null }));
    }
    return { group: group.filter(Boolean) };
  }
  // appoggiature : la note voisine de la gamme, très brève, juste avant la note
  if (opts.art === 'grace' && dur > 0.12 && !instrument.hits) {
    const base = Math.max(ctx.currentTime + 0.005, when || ctx.currentTime + 0.01), gl = 0.07;
    const a = playNote(instId, midi + trillStep(midi), base, gl * 1.3, vel * 0.8, { ...opts, art: null, life: null });
    const b = playNote(instId, midi, base + gl, dur - gl, vel, { ...opts, art: null, life: null });
    return { group: [a, b].filter(Boolean) };
  }
  if (opts.art === 'accent') vel = Math.min(1, vel * 1.2 + 0.06);
  if (opts.art === 'marc') { vel = Math.min(1, vel * 1.25 + 0.08); dur = Math.max(0.08, dur * 0.8); }
  if (opts.art === 'spic') { vel = Math.min(1, vel * 1.05); dur = Math.min(dur * 0.5, 0.16); }
  if (opts.art === 'mute') dur = Math.min(dur, 0.22);
  if (opts.art === 'leg') dur += 0.06;
  // instruments « superposés » (sons épiques) : plusieurs instruments joués ensemble, chacun à son octave
  if (instrument.stack) {
    // One score note, several physical voices. Keep each octave on its own legato lane.
    const stackGroup=opts.stackGroup||[];
    const group = instrument.stack.map((m,i) => playNote(m.inst, m.midi ?? (midi + (m.shift || 0)), when, dur, vel * (m.gain ?? 1),
      { ...opts, stackGroup,legKey:(opts.legKey||"")+"~stack"+i,life: null, variant: m.variant || undefined, ...(m.opts || {}) })).filter(Boolean);
    return { group };
  }
  const t = Math.max(ctx.currentTime + 0.005, when || ctx.currentTime + 0.01);
  if (opts.bus&&!opts.emotionBass) { triggerDucking(opts.bus, t, vel); }
  const v = voiceOut(instrument, t, opts.bus || null, opts.polyKey || (opts.reverse ? (opts.bus || instId) + '~rev' : null), opts.stackGroup||null, { midi, vel });
  v.scheduledStart=t;v.noteOff = t + Math.max(0.05, dur);
  if(opts.bus)updateAutoClarity(t);
  const p = PRESETS[instrument.preset] || PRESETS.strings;
  let o = variants[instId] && !opts.variant ? { ...opts, variant: variants[instId] } : opts;
  let sh = shapeFor(instrument, opts.bus, opts);
  const scene=buses[opts.bus]?.cinema;
  if(scene&&!o.reverse&&!o.layGain&&!o.trigger&&!o._releaseSample){
    const overloaded=!offline&&(lightActive()||active.size>=voiceCap()*.78);
    const touch=!offline&&controllerTouches.has(opts.bus+':emotion');
    const n=scene.perform(midi,t,dur,vel,touch?null:o.emotional,overloaded,o.perfChord);
    if(n.amount>0){
      const melodic=!instrument.hits&&!instrument.kit&&!instrument.drum&&!o.pizz&&!o.trem&&!o.stac&&!o.roll&&!o.perfChord&&(!o.art||['vib','leg'].includes(o.art));
      const canSing=melodic&&!n.chord&&!['claviers','pincees','percu'].includes(instrument.fam);
      if(!canSing||n.agility>.65)v.skipBusVibrato=true;
      sh={...sh,att:(sh?.att??1)*(melodic?n.attack:1),rel:(sh?.rel??1)*(melodic?n.release:1),
          gain:(sh?.gain??1)*n.level,bright:(sh?.bright??0)+n.shine*.55};
      o={...o,emotional:n};
      if(canSing&&!o.legato)o.legato=n.glide?'port':'leg';
    }
  }
  if (sh) o = { ...o, shape: sh };
  const mappedMeta=sampleMeta(sampleName(instId,o.variant,{...o,noteMidi:midi})),recorded=!!mappedMeta?.recordedLegato,tagLegato=!!mappedMeta?.regions?.some(r=>r.decentChoke);
  // Legato de jeu (3.16) : la note qui suit sans silence glisse depuis la précédente au lieu d'être rejouée
  const legMode = o.reverse ? null : o.legato || (o.art === 'leg' ? 'leg' : null);
  if (legMode && !o.perfChord && !recorded && !tagLegato && !instrument.hits && !o.pizz && !o.stac && !o.trem && !o.roll && (!o.art || o.art === 'leg' || o.art === 'vib')) {
    const prev = linkLegato((opts.bus || 'live') + (opts.legKey || '') + ':' + instId + ':' + (o.variant || ''), midi, t, Math.max(0.05, dur), v);
    if (prev) { v.legFrom = prev; v.legMode = legMode === 'port' ? 'port' : 'leg'; }
  }
  if(!o.reverse&&(recorded||instrument.recordedLegato||extensionInstrument(instId,o.variant)?.recordedLegato)){const linked=linkRecordedNote(ctx,(opts.bus||'keyboard')+':'+instId+':'+(o.variant||''),midi,t,Math.max(.05,dur),v,recorded&&(!o.art||o.art==='rleg'||o.art==='leg'));if(linked){o={...o,fromMidi:linked.midi};v.legatoPrevious=linked.voice;}}
  const d = Math.max(0.05, dur), ve = Math.max(1/127, Math.min(1, vel));
  const synth = () => {
    if(engine==='hd'&&faithfulPlayback()&&!instrument.hybrid&&!instrument.kit&&sampleName(instId,o.variant,{...o,noteMidi:midi})){
      dropVoice(v);stats.missingSource=(stats.missingSource||0)+1;
      document.dispatchEvent(new CustomEvent('audio-error',{detail:'Source enregistrée indisponible : '+instrument.nom+'. Aucun son synthétique substitué.'}));return;
    }
    if (v.cancelled) { dropVoice(v); return; }
    const ts = Math.max(t, ctx.currentTime + 0.002), ds = v.releasedAt ? Math.max(0.15, v.releasedAt - t) : d;
    if(instrument.hybrid){const h=cinematicSynth(ctx,v,instrument.hybrid,mtof(midi),ts,ds,ve,sh,currentBpm);finish(v,h.sources,h.end);return;}
    if(instrument.kit){const h=kitSynth(ctx,v,midi,ts,ds,ve);finish(v,h.sources,h.end);return;}
    p(v, mtof(midi), ts, ds, ve, o);
    // synthèse : la courbe d'articulation s'applique à la sortie de la voix
    if (o.art && o.art !== 'scoop') { v.out.gain.setValueAtTime(o.art === 'cresc' || o.art === 'swell' ? 0.15 : 1, ts); shapeEnvelope(v.out.gain, o.art, ts, ts + ds, 1); }
    if (o.art === 'flutter') {
      const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 23; depth.gain.value = 0.4;
      lfo.connect(depth); depth.connect(v.out.gain); lfo.start(ts); lfo.stop(ts + ds + 0.4);
    }
  };
  if (o.reverse) { if (!trySample(v, instId, midi, t, d, ve, o, null)) dropVoice(v); return v; }
  if (!trySample(v, instId, midi, t, d, ve, o, synth)) synth();
  startSympatheticNote(v,instrument,midi,t,t+d,o);
  return v;
}

// Note tenue tant que le doigt reste appuyé : renvoie une fonction qui la relâche
export function holdNote(instId, midi, vel = 0.75, opts = {}) {
  // The keyboard has no score lookahead. Use the actual preceding attack for the accent.
  if(!offline&&opts.bus&&emotions.has(opts.bus)&&!opts.layer?.length){
    ensureAudio();const bus=busFor(opts.bus),cfg=emotions.get(opts.bus),now=ctx.currentTime;
    const prev=bus.liveCrest,gap=prev?now-prev.at:Infinity;
    if(gap>.035){
      const amount=cfg.frisson&&gap<1.6&&vel>.81?nuance(null,midi,now,1,vel,cfg.amount,cfg.scene,false,false,Math.min(1,Math.max(0,vel-prev.vel)*3.6)).octave:0;
      if(amount>=.28&&now-(bus.lastAccent??-10)>.55&&midi>=48&&midi<=93&&cfg.family!=='percu'&&!opts.pizz&&!opts.stac&&!opts.trem&&!opts.roll){
        opts={...opts,layer:[{inst:'vc',shift:-12,gain:.115*amount,att:1.55,emotionBass:true}]};
        bus.lastAccent=now;
      }
      bus.liveCrest={at:now,vel};
    }
  }
  const v0 = playNote(instId, midi, 0, 120, vel, { ...opts, liveHeld: true });
  let released=false;
  const all=()=>{const flat=[];const walk=v=>{if(!v)return;if(v.noteRelease)flat.push(v);if(v.group)v.group.forEach(walk);else if(!flat.includes(v))flat.push(v);};walk(v0);return flat;};
  const keyUp=()=>{if(!ctx)return;v0?.stopSympathy?.(ctx.currentTime);for(const e of new Set(all().map(v=>v.noteRelease).filter(Boolean)))e.keyUp(ctx.currentTime);};
  const release=()=>{if(released)return;released=true;if(!v0||!ctx)return;keyUp();const now=ctx.currentTime,flat=all();for(const e of new Set(flat.map(v=>v.noteRelease).filter(Boolean)))e.release(now);for(const v of flat){if(v.group||v.supersededByLegato)continue;v.releasedAt=now;if(v.liveRelease){v.liveRelease(now);continue;}for(const n of v.nodes||[])try{n.stop(now+.3);}catch(_){}try{holdGain(v.out.gain,now);v.out.gain.setTargetAtTime(0,now,.08);}catch(_){}}};release.keyUp=keyUp;return release;
}
// Les instruments superposés sont remplacés par leurs membres pour le préchargement
function expandStacks(events) {
 const out=[];const visit=(e,depth=0)=>{if(depth>8)throw Error('Superposition cyclique');const I=e.inst&&inst(e.inst),o=e.opts||{},vel=e.vel??.75;
 if(o.art==='trill'){visit({...e,vel:vel*.92,opts:{...o,art:null}},depth+1);visit({...e,midi:e.midi+trillStep(e.midi),vel:vel*.82,opts:{...o,art:null}},depth+1);return;}
 if(o.art==='grace'){visit({...e,opts:{...o,art:null}},depth+1);visit({...e,midi:e.midi+trillStep(e.midi),vel:vel*.8,opts:{...o,art:null}},depth+1);return;}
 const v=o.art==='accent'?Math.min(1,vel*1.2+.06):o.art==='marc'?Math.min(1,vel*1.25+.08):o.art==='spic'?Math.min(1,vel*1.05):vel;
 if(o.layer&&o.layer.length){visit({...e,opts:{...o,layer:null}},depth+1);o.layer.forEach(L=>visit({...e,inst:L.inst,midi:e.midi+(L.shift||0),opts:{bus:o.bus,variant:L.inst===e.inst&&o.legato?o.variant:L.variant||undefined}},depth+1));return;} // 3.19.0 : une doublure « self » liée joue la variante de la piste (playNote) : même échantillon préchargé
 if(I?.stack)I.stack.forEach(m=>visit({...e,inst:m.inst,midi:m.midi??(e.midi+(m.shift||0)),vel:v*(m.gain??1),opts:{...o,variant:m.variant||undefined,...(m.opts||{})}},depth+1));else out.push({...e,vel:v});};events.forEach(e=>visit(e));return out;
}

export function playChord(instId, midis, dur = 1.2, vel = 0.62) {
  ensureAudio();
  const t = ctx.currentTime + 0.02;
  midis.forEach((m, i) => playNote(instId, m, t + i * 0.004, dur, vel));
}

// Manual transport stop releases sounding recordings and cancels future notes.
// Emergency silence remains a separate immediate-fade operation.
export function releaseTransportVoices(){
 if(!ctx)return;const now=ctx.currentTime;
 clearRecordedLegato(ctx);clearPerformanceVoices(ctx);legatoHistories.delete(ctx);phrases.delete(ctx);chords.delete(ctx);
 for(const v of [...active,...auxActive]){
  if(v.retiringAt!=null){
   const stop=Math.min(v.end,now+.025);
   try{holdGain(v.out.gain,now);v.out.gain.linearRampToValueAtTime(0,now+.018);}catch(_){}
   for(const node of v.nodes||[])try{node.stop(stop);}catch(_){}
   v.end=stop;continue;
  }
  if(v.cancelled)continue;
  if((v.scheduledStart??now)>now||!v.nodes?.length){v.endCause='explicit_stop';v.noteRelease?.cancelIfUnstarted(now);v.cancelled=true;for(const n of v.nodes||[])try{n.stop(now);}catch(_){}try{holdGain(v.out.gain,now);v.out.gain.setValueAtTime(0,now);}catch(_){}continue;}
  if(v.releasedAt!=null||v.mappedReleasedAt!=null)continue;
  v.endCause='explicit_stop';v.noteRelease?.release(now);v.releasedAt=now;
  if(v.liveRelease){v.liveRelease(now);continue;}
  try{holdGain(v.out.gain,now);v.out.gain.linearRampToValueAtTime(0,now+.12);}catch(_){}
  for(const n of v.nodes||[])try{n.stop(now+.13);}catch(_){}
 }
}
export function silence(fade = 0.08) {
  if (!ctx) return;
  clearRecordedLegato(ctx);clearPerformanceVoices(ctx);
  legatoHistories.delete(ctx);phrases.delete(ctx);chords.delete(ctx);
  const c = ctx, now = c.currentTime;
  [...active, ...auxActive].forEach(v => {
    v.endCause='explicit_stop';
    v.noteRelease?.cancel();v.cancelled = true;
    v.releasedAt = v.releasedAt ?? now;
    v.end = Math.min(Number.isFinite(v.end) ? v.end : Infinity, now + fade + 0.08);
    (v.nodes||[]).forEach(n=>{try{n.stop(now+fade+.05);}catch(_){/* source terminée */}});
    try { holdGain(v.out.gain, now); v.out.gain.linearRampToValueAtTime(0, now + fade); } catch (e) { /* voix terminée */ }
  });
  for(const b of Object.values(buses)){b.sustainOn=false;resetSympathy(b,now);}
  if (!offline) setTimeout(() => { if (ctx === c) reapStaleVoices(c.currentTime + 0.5); }, Math.round((fade + 0.22) * 1000));
}

// Clic de métronome, envoyé directement en sortie (sans effets)
export function playClick(at, accent = false) {
  ensureAudio();
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = accent ? 1760 : 1175;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(accent ? 0.32 : 0.2, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0005, at + 0.06);
  o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + 0.08);
  if (transportTag != null) transportClicks.push({ o, g, at });
}

// ---------- Transport ----------
// events : [{ beat, dur, midi, inst, vel, opts }] en temps (noires)

export const transport = {
  playing: false,
  events: [],
  bpm: 84,
  length: 16,
  loop: true,
  start: 0,
  idx: 0,
  cycle: 0,
  timer: null,
  onEnd: null,
  id: 0,
  autoCycle: -1,
  stoppedBeat: 0,
  map: null,        // carte du tempo { bt, tb } si le tempo change pendant le morceau, sinon tempo fixe
  mapFactory: null, // bpm → carte (pour changer le tempo de départ pendant la lecture)
  // conversions temps (noires depuis le début de la partition) ↔ secondes
  secOf(b) { return this.map ? this.map.bt(b) : b * 60 / this.bpm; },
  beatOf(sec) { return this.map ? this.map.tb(sec) : sec * this.bpm / 60; },
  cycleSec() { return this.secOf(this.length); },
  // cycle et temps local (dans le cycle) à l'instant t du contexte audio
  locate(t) {
    const el = Math.max(0, t - this.start);
    if (!this.loop) return { cycle: 0, beat: this.beatOf(el) };
    const cs = this.cycleSec(), c = cs > 0 ? Math.floor(el / cs) : 0;
    return { cycle: c, beat: this.beatOf(el - c * cs) };
  },
  absolutePosition() {
    if (!(this.playing && ctx)) return this.stoppedBeat;
    const { cycle, beat } = this.locate(ctx.currentTime);
    return cycle * this.length + beat;
  },

  // Les rampes sont programmées entièrement avant le début du cycle.
  scheduleAutomation(cycle, from = 0) {
    const startAt = this.start + cycle * this.cycleSec();
    this.events.filter(e => e.auto && e.beat >= from).forEach(ev => automate(ev.bus, ev.param, ev.value, startAt + this.secOf(ev.beat), ev.set, ev.inst, ev.variant));
    this.autoCycle = cycle;
  },

  play(events, { bpm = 84, length = 16, loop = true, onEnd = null, map = null, mapFactory = null } = {}) {
    ensureAudio();
    this.stop(null);
    this.lastPlayArgs = { events, bpm, length, loop, onEnd, map, mapFactory };
    this.events = events.slice().sort((a, b) => a.beat - b.beat);
    this.bpm = bpm;
    this.map = map; this.mapFactory = map ? mapFactory : null;
    setTempoFx(bpm);
    this.length = length;
    this.loop = loop;
    this.onEnd = onEnd;
    this.start = ctx.currentTime + transportStartLead(ctxHint, ctx.baseLatency, !!ctx.__native);
    retimeRacks(); // effets calés sur la mesure (gate) : recalés sur ce départ
    this.idx = 0;
    this.cycle = 0;
    this.playing = true;
    observePlayback(capturePlaybackHealth,active.size);
    this.scheduleAutomation(0);
    this.id++;
    laLastTick = 0;laExtra=0;
    resetRenderLoad(true);
    discontinuityGuard.reset();
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
    document.dispatchEvent(new CustomEvent('transport', { detail: { playing: true } }));
  },

  resumeFromBeat(beat, args = this.lastPlayArgs) {
    if (!args || !Array.isArray(args.events)) return false;
    const { events, bpm = 84, length = 16, loop = true, onEnd = null, map = null, mapFactory = null } = args;
    const rawBeat = Number.isFinite(beat) && beat > 0 ? beat : 0;
    if (!loop && rawBeat >= length) return false;
    const targetBeat = loop && length > 0 ? ((rawBeat % length) + length) % length : Math.min(length, rawBeat);
    const cycle = loop && length > 0 ? Math.max(0, Math.floor(rawBeat / length)) : 0;
    ensureAudio();
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.lastPlayArgs = args;
    this.events = events.slice().sort((a, b) => a.beat - b.beat);
    this.bpm = bpm;
    this.map = map; this.mapFactory = map ? mapFactory : null;
    setTempoFx(bpm);
    this.length = length;
    this.loop = loop;
    this.onEnd = onEnd;
    const lead = transportStartLead(ctxHint, ctx.baseLatency, !!ctx.__native);
    this.start = ctx.currentTime + lead - cycle * this.cycleSec() - this.secOf(targetBeat);
    retimeRacks();
    const nextIdx = this.events.findIndex(e => e.beat >= targetBeat - 1e-6);
    this.idx = nextIdx < 0 ? this.events.length : nextIdx;
    this.cycle = cycle;
    this.playing = true;
    observePlayback(capturePlaybackHealth, active.size);
    this.rescheduleAutomation();
    this.id++;
    laLastTick = 0; laExtra = 0;
    resetRenderLoad(true);
    discontinuityGuard.reset();
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
    document.dispatchEvent(new CustomEvent('transport', { detail: { playing: true, resumed: true } }));
    return true;
  },

  spb() { return 60 / this.bpm; },

  tick() {
    if (!this.playing) return;
    const tickStarted=performance.now();
    const clock=readAudioClock(ctx);
    if(!offline && !rec && discontinuityGuard.observe(clock.wallMs,clock.contextTime,clock.state)){
      void resyncOutput(ctx,'Discontinuité de l’horloge avant programmation');
      return;
    }
    try{trackTickGap();pollRenderLoad();pollHeadroom();
    const la = lookAhead(), ahead = ctx.currentTime + la; if (la > sequencerStats.maxAheadS) sequencerStats.maxAheadS = +la.toFixed(3);
    const cs = this.cycleSec();
    // A busy UI can miss whole cycles while the audio clock stays healthy. Skip
    // expired cycles directly, without replaying their notes or automations.
    if(this.loop&&cs>0){const current=Math.max(0,Math.floor((ctx.currentTime-this.start-.15)/cs));if(current>this.cycle){this.cycle=current;this.idx=0;this.scheduleAutomation(current);}}
    for (;;) {
      if (this.idx >= this.events.length) {
        const cycleEnd = this.start + (this.cycle + 1) * cs;
        if (this.loop) {
          if (cycleEnd < ahead) { this.cycle++; this.idx = 0; this.scheduleAutomation(this.cycle); continue; }
        } else if (ctx.currentTime > cycleEnd + 0.6) {
          const cb = this.onEnd;
          this.stop(false,true);
          if (cb) cb();
        }
        break;
      }
      const ev = this.events[this.idx];
      const s0 = this.secOf(ev.beat);
      const at = this.start + this.cycle * cs + s0;
      if (at > ahead) break;
      if(nativeLong()&&deferForVoices(at-ctx.currentTime,active.size,voiceCap(),pageHidden,
         this.idx>0&&this.events[this.idx-1].beat===ev.beat)){
        schedulerHealth.pressureWaits++;
        break; // idx stays on the first deferred event
      }
      if(!ev.auto&&at<ctx.currentTime){const lag=(ctx.currentTime-at)*1000;schedulerHealth.maxLatenessMs=Math.max(schedulerHealth.maxLatenessMs,lag);if(lag>2){schedulerHealth.lateEvents++;markDuration('scheduler.lateness',performance.now()-lag);}if(lag>150)schedulerHealth.missedEvents++;}
      // note un peu en retard (fil principal occupé) : jouée tout de suite plutôt que perdue
      if (at >= ctx.currentTime - 0.15) {
        const when = Math.max(at, ctx.currentTime + 0.002), late = when - at;
        transportTag = when;if(ctx.__native)ctx.scoreEvent=true;
        try {
          if (ev.click) playClick(when, ev.accent);
          else if (ev.auto) { /* déjà programmé par scheduleAutomation */ }
          else if(ev.audio)playAudio(ev,at);
          else playNote(ev.inst, ev.midi, when, Math.max(0.03, this.secOf(ev.beat + ev.dur) - s0 - late), ev.vel, ev.opts || {});
        } catch (e) { /* une note impossible à jouer ne doit pas arrêter la lecture */ } finally { transportTag = null;if(ctx?.__native)ctx.scoreEvent=false; }
      }
      this.idx++;
    }}finally{markDuration('scheduler.tick',tickStarted);}
  },

  // Remplace la partition en cours de lecture sans couper le son
  swap(events, length) {
    if (!this.playing) return;
    // 3.29.27 : avance longue (moteur natif) : les notes confiées au-delà de 0,5 s sont reprises avec la nouvelle partition
    if (nativeLong() && lookAhead() > NATIVE_AHEAD + 0.25) {
      this.events = events.slice().sort((a, b) => a.beat - b.beat);
      if (length && length !== this.length) this.length = length;
      this.rewindTo(ctx.currentTime + NATIVE_AHEAD);
      this.rescheduleAutomation();
      return;
    }
    const localAt = t => this.beatOf(t - this.start - this.cycle * this.cycleSec());
    const pos = localAt(ctx.currentTime + lookAhead());
    this.events = events.slice().sort((a, b) => a.beat - b.beat);
    if (length && length !== this.length) {
      this.length = length;
      this.cycle = this.loop ? this.locate(ctx.currentTime).cycle : 0;
    }
    const local = localAt(ctx.currentTime + lookAhead());
    const p = Math.max(pos, local);
    this.idx = this.events.findIndex(e => e.beat >= p);
    if (this.idx < 0) this.idx = this.events.length;
    this.rescheduleAutomation();
  },

  // 3.29.27 : rend la main sur les notes programmées après `keep` et reprend la partition à cet instant
  rewindTo(keep) {
    cancelTransportAfter(keep);
    const { cycle, beat } = this.locate(keep);
    if (this.loop) this.cycle = cycle;
    this.idx = this.events.findIndex(e => e.beat >= beat - 1e-9);
    if (this.idx < 0) this.idx = this.events.length;
    sequencerStats.rewinds++;
  },

  rescheduleAutomation() {
    if (!this.playing) return;
    const now = ctx.currentTime;
    const beat = Math.max(0, this.beatOf(now - this.start - this.cycle * this.cycleSec()));
    const groups = new Map();
    this.events.filter(e => e.auto).forEach(ev => {
      const k = ev.bus + ':' + ev.param;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(ev);
    });
    resetAutomation();
    groups.forEach(list => {
      let prev = list[0], next = null;
      for (const ev of list) { if (ev.beat <= beat) prev = ev; else { next = ev; break; } }
      const value = typeof prev.value === 'number' && next && !next.set && next.beat > prev.beat ? prev.value + (next.value - prev.value) * Math.max(0, beat - prev.beat) / (next.beat - prev.beat) : prev.value;
      automate(prev.bus, prev.param, value, now, true);
    });
    this.scheduleAutomation(this.cycle, beat + 1e-6);
  },

  setBpm(bpm) {
    setTempoFx(bpm);
    if (!this.playing) { this.bpm = bpm; return; }
    const now = ctx.currentTime, { cycle, beat } = this.locate(now);
    // 3.29.27 : notes déjà confiées au moteur à l'ancien tempo : reprises au nouveau (au-delà de 0,5 s)
    const keep = nativeLong() ? now + NATIVE_AHEAD : null;
    if (keep != null) cancelTransportAfter(keep);
    this.bpm = bpm;
    if (this.mapFactory) this.map = this.mapFactory(bpm);
    this.start = now - cycle * this.cycleSec() - this.secOf(beat);
    this.cycle = cycle;
    if (keep != null) { const k = this.locate(keep); if (this.loop) this.cycle = k.cycle; this.idx = this.events.findIndex(e => e.beat >= k.beat - 1e-9); if (this.idx < 0) this.idx = this.events.length; sequencerStats.rewinds++; }
    this.rescheduleAutomation();
  },

  // Position en noires dans la boucle courante
  position(delay = 0) {
    if (!this.playing || !ctx) return -1;
    const now = displayTime() - delay;
    if (now < this.start) return 0;
    const { beat } = this.locate(now);
    return this.loop ? Math.min(beat, this.length) % this.length : Math.min(beat, this.length);
  },

  stop(fire = true, naturalEnd = false) {
    if(this.playing)ctx?.clearSequence?.();
    this.id++;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const was = this.playing;
    if (was) this.stoppedBeat = this.absolutePosition();
    this.playing = false;
    // Natural completion must not replace every authored release with a 120 ms fade.
    // Scheduled sources and shared effects finish on their own; manual stop still cuts promptly.
    if(naturalEnd)controllerTouches.clear();else{if(ctx)cancelTransportAfter(ctx.currentTime);releaseTransportVoices();resetAutomation();}
    if (was && fire !== null) document.dispatchEvent(new CustomEvent('transport', { detail: { playing: false } }));
  },
};

// 3.26.3 : horloge d'affichage lissée. Avec un tampon de 100 ms, ctx.currentTime avance par marches de 100 ms (le
// moteur calcule un paquet entier d'un coup). La tête de lecture, recalée 4 fois par seconde sur cette horloge,
// reculait alors de quelques dizaines de millisecondes à chaque recalage (« petits retours en arrière »). Entre deux
// marches, l'horloge d'affichage avance au rythme de l'horloge murale, sans jamais dépasser d'un paquet la dernière
// valeur connue, et ne recule jamais. Sert à l'affichage et à la position entendue ; jamais à la programmation des notes.
const smoothClk = { c: null, raw: 0, wall: 0, est: 0 };
export function displayTime() {
  if (!ctx) return 0;
  const raw = ctx.currentTime;
  if (offline || ctx.state !== 'running') return raw;
  const wall = performance.now() / 1000, S = smoothClk;
  if (S.c !== ctx || raw < S.raw - 1e-6 || Math.abs(raw - S.est) > 0.5) { S.c = ctx; S.raw = raw; S.wall = wall; S.est = raw; return raw; }
  if (raw !== S.raw) { S.raw = raw; S.wall = wall; }
  const step = Math.min(0.25, Math.max(0.003, ctx.baseLatency || 0));
  let e = raw + (wall - S.wall);
  if (e > raw + step) e = raw + step;
  if (e < S.est) e = S.est;
  S.est = e;
  return e;
}

// ---------- Rendu audio hors ligne (export WAV) ----------
// Rejoue la partition dans un OfflineAudioContext avec le même moteur, plus vite que le temps réel.
export const OFFLINE_LEAD_SECONDS = .05;
let offlineQueue=Promise.resolve();
const nativeBounceState = { disabled: false, cooldownUntil: 0, lastReason: '', notifiedReasons: new Set() };
const NATIVE_BOUNCE_COOLDOWN_MS = 5 * 60 * 1000;
const NATIVE_BOUNCE_PERMANENT_RE = /indisponible|hors limite|vide|incomplet|absent|refus[eé]|invalide|not\s*supported|ferm[eé]/i;
export function resetNativeBounceState() { nativeBounceState.disabled = false; nativeBounceState.cooldownUntil = 0; nativeBounceState.lastReason = ''; nativeBounceState.notifiedReasons.clear(); }
function shouldSkipNativeBounce(options, lengthBeats, bpm, sampleRate, map) {
  if (options.streamJob) return false;
  if (nativeBounceState.disabled || Date.now() < nativeBounceState.cooldownUntil) return true;
  // Background auto-preparation passes yieldWhile so it stays responsive during playback;
  // never run synchronous blocking JNI NativeBounce there.
  if (typeof options.yieldWhile === 'function') return true;
  const sec = map ? map.bt(lengthBeats) : lengthBeats * 60 / bpm;
  const maxFrames = globalThis.window?.PupitreEngine?.engineRenderOfflineFloat32 ? 48000 * 180 : 48000 * 90;
  if (Number.isFinite(sec) && sec * sampleRate > maxFrames) return true;
  return false;
}
export function renderOffline(...args){
 const requested={...performanceSettings(),...(args[5]?.performance||{})};
 const job=offlineQueue.then(async()=>{const state=captureSamplePlaybackState(),previous=performanceSettings();configurePerformance(requested);resetRoundRobin();try{
   const options=args[5]||{},bridge=globalThis.window?.PupitreEngine;
   const sr=args[3]??44100,map=args[4]??null;
   if((options.native24||options.freeze||options.exporting)&&(bridge?.engineRenderOfflineFloat32||bridge?.engineRenderOfflineWav24)&&nativeEngineAvailable()&&!shouldSkipNativeBounce(options,args[2],args[1],sr,map)){
     try{
       const params=[args[0],args[1],args[2],sr,map];
       const run=pair=>performOffline(...params,{...options,nativeBridge:bridge,pair});
       let first;
       try{first=await run(0);}finally{if(options.streamJob&&bridge.engineStreamEnd)bridge.engineStreamEnd();}
       if(!options.freeze){stats.nativeExports=(stats.nativeExports||0)+1;return first;}
       restoreSamplePlaybackState(state);resetRoundRobin();
       const wet=await run(1),all=new AudioBuffer({numberOfChannels:4,length:first.length,sampleRate:first.sampleRate});
       for(let ch=0;ch<4;ch++)all.copyToChannel((ch<2?first:wet).getChannelData(ch%2),ch);
       stats.nativeFreezes=(stats.nativeFreezes||0)+1;return all;
     }catch(e){
       if(options.streamJob)throw e;
       const reason=String(e.message||e);
       stats.lastBounceFallback=reason;
       nativeBounceState.lastReason=reason;
       if(!/dur[eé]e excessive/i.test(reason)){
         if(NATIVE_BOUNCE_PERMANENT_RE.test(reason))nativeBounceState.disabled=true;
         else nativeBounceState.cooldownUntil=Date.now()+NATIVE_BOUNCE_COOLDOWN_MS;
       }
       restoreSamplePlaybackState(state);resetRoundRobin();
       if(!nativeBounceState.notifiedReasons.has(reason)){
         nativeBounceState.notifiedReasons.add(reason);
         console.warn('Rendu de compatibilité',e);
         document.dispatchEvent(new CustomEvent('pupitre-bounce-fallback',{detail:reason}));
       }
     }
   }
   return await performOffline(...args);
 }finally{configurePerformance(previous);releaseExportPins();releaseFullSamples();restoreSamplePlaybackState(state);}});offlineQueue=job.catch(()=>{});return job;
}
async function performOffline(events, bpm, lengthBeats, sampleRate = 44100, map = null, { mastering = null, raw = false, console: useConsole = true, tailSeconds = null, unityBus = null, freeze = false, prepared = false, yieldWhile = null, onProgress = null, exporting = false, finish = null, nativeBridge = null, pair = 0, streamJob = null } = {}) {
  // 3.29.33 : étapes et avancement du rendu (export WAV : barre de progression)
  const report = x => { try { onProgress?.(x); } catch (_) {} };
  const sec = map ? b => map.bt(b) : b => b * 60 / bpm;
  ensureAudio();
  for(const e of events)if(e.inst&&inst(e.inst)?.missing)throw Error('Banque absente : '+e.inst);
  const expanded=expandStacks(events.filter(e=>!e.audio&&!e.auto&&!e.click));
  report({phase:'load'});
  if(engine==='hd')try{await preloadEvents(ctx,expanded,variants,0,true,0,{exporting:true});}catch(e){releaseFullSamples();throw e;}
  report({phase:'prepare'});
  let releaseTail=2;
  for(const e of expanded){
    const I=inst(e.inst);if(!I)continue;const shape=shapeFor(I,e.opts?.bus),scale=shape?.rel||1;
    if(I.hybrid){const program=PROGRAMS.find(p=>p[0]===I.hybrid);releaseTail=Math.max(releaseTail,Math.min(5,(program?.[3]||2)*scale));continue;}
    const name=layerName(sampleName(e.inst,e.opts?.variant||variants[e.inst],{...e.opts,noteMidi:e.midi}),(e.vel??.75)/(e.opts?.velK||1),e.midi);
    if(!name){releaseTail=Math.max(releaseTail,6);continue;}
    const mapped=sampleMeta(name)?.mapped;if(mapped)for(const r of regionPool(name,e.midi,(e.vel??.75)/(e.opts?.velK||1),e.opts||{})||[])releaseTail=Math.max(releaseTail,(r.release||.05)*scale*1.8+.1);
    if(sampleMeta(name)?.releaseTriggerVersion===1)for(const trigger of ['release','release_key'])for(const r of regionPool(name,e.midi,e.vel??.75,{...e.opts,trigger})||[]){const rate=2**(((e.midi-r.root)*(r.scaleTuning??100)+(r.tune||0))/1200);releaseTail=Math.max(releaseTail,((r.end??r.frames)-r.offset)/r.sampleRate/rate+(r.sampleDelay||0)+.1);}
    const P=sampleProfile(name);releaseTail=Math.max(releaseTail,Math.min(5,P.rel*scale)*1.8+.1);
    if(P.kind==='ring'||P.kind==='drum'){
      const m=sampleMeta(name),keys=m?.regions?m.regions.map(r=>r.id):m?.keys||[];
      for(const key of keys){const b=getSample(name,key,true);if(b)releaseTail=Math.max(releaseTail,b.buf.duration-(sec(e.beat+e.dur)-sec(e.beat)));}
    }
  }
  const fxTail=list=>effectTailSeconds(list,bpm);
  let trackTail=0;
  Object.keys(trackRack).forEach(id=>{trackTail=Math.max(trackTail,fxTail(trackRack[id]));});
  Object.values(trackAmb).forEach(A=>{trackTail=Math.max(trackTail,fxTail((A.shape.fx||[]).map((type,i)=>({type,params:A.fx[i]||{}}))));});
  const room=currentFx.reverb.on?currentFx.reverb.size:0;
  const echo=currentFx.delay.on?1.5+currentFx.delay.feedback*12:0;
  const hasSendFeed=Object.values(trackTone).some(t=>t.rev>0||t.dly>0)||Object.values(busStage).some(d=>d>0.02)||Object.keys(trackAmb).length>0;
  const sendRoomTail=sendRoomParams?(sendRoomParams.irSource==='custom'?12:(sendRoomParams.irSource==='stpauls'?3.8:Math.max(2.5,fxTail([{type:'spaceverb',params:sendRoomParams}])))):4;
  const sends=hasSendFeed?Math.min(12,sendRoomTail):0;
  const emotionTail=emotions.size?2.8:0;
  // 3.19.0 : queue des salles d'ambiance (la scintillante se prolonge par sa réinjection) et de la résonance
  const spaceTail=Object.values(trackAmb).reduce((m,A)=>Math.max(m,...A.shape.spaces.map(id=>{const S=SPACES[id];return !S?0:S.kind==='shimmer'?Math.min(10,S.rt*(1+3*(S.shimmer||.5))):S.rt+(S.pre||0)/1000;}),A.shape.reso?2.4:0),0);
  const markTail=expanded.reduce((n,e)=>{const m=sampleMeta(inst(e.inst)?.sample),ir=m?.mark&&getSample(inst(e.inst).sample,m.mark.irId,true);let t=ir?ir.buf.duration+2:0;if(m?.dfx)t=Math.max(t,effectParams(m.dfx.chain,inst(e.inst)?.controls||[],trackControls[e.opts?.bus]||{}).reduce((a,x)=>a+(x.type==='conv'?(getSample(inst(e.inst).sample,x.irId,true)?.buf.duration||3):x.type==='reverb'?.5+x.room*4.5:x.type==='delay'?x.time*8:0),1));return Math.max(n,t);},0);
  const sectionTail=Math.max(0,...Object.values(groupParams).map(g=>g.room>0?([0,.45,1,2.4][g.roomModel]||0)*1.6:0));
  const tail=releaseTail+Math.max(room,echo,sends,spaceTail,markTail,sectionTail,emotionTail)+trackTail+fxTail(masterFx)+fxTail(mastering||[])+.6;
  const seconds=sec(lengthBeats)+(tailSeconds==null?tail:Math.max(0,tailSeconds));
  // 3.26.4 : Préparer rend le morceau entier en un seul mixage stéréo (2 canaux, plafond 384 Mio ≈ 17 min à 48 kHz)
  const memCap=freeze||prepared||exporting?384:128;
  const stream=!!(streamJob&&nativeBridge?.engineStreamBegin&&globalThis.AndroidBridge?.beginExport);
  if(!stream&&seconds*sampleRate*(freeze?4:2)*4>memCap*1024*1024)throw Error('Rendu trop long pour la limite mémoire de '+memCap+' Mio. Réduis sa durée.');
  const OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  const maxNativeFrames = nativeBridge?.engineRenderOfflineFloat32 ? 48000 * 180 : 48000 * 90;
  if(nativeBridge&&!stream&&seconds*sampleRate>maxNativeFrames)throw Error('Durée excessive pour un lot Android');
  const off=nativeBridge?new NativeBounce(Math.ceil(seconds*sampleRate),sampleRate,nativeBridge):new OAC(freeze?4:2,Math.ceil(seconds*sampleRate),sampleRate);
  await prepareAssets([...new Set(events.filter(e=>e.audio).map(e=>e.audio.assetId))],off);
  await prepareTempo(events,off);
  for(const e of expanded){const meta=sampleMeta(inst(e.inst)?.sample),ir=meta?.mark&&getSample(inst(e.inst).sample,meta.mark.irId,true);if(ir)await prepareMarkIR(off,ir.buf);}
  for(const e of expanded){const I=inst(e.inst),name=I?.sample,m=sampleMeta(name);if(m?.dfx)for(const x of effectParams(m.dfx.chain,I.controls||[],trackControls[e.opts?.bus]||{}))if(x.type==='conv'){const s=getSample(name,x.irId,true)||await loadSample(off,name,x.irId,true);if(s)await prepareMarkIR(off,s.buf);}}
  await loadDsp(off);resetRoundRobin();
  if(stageMode==='measured')await prepareHall(off); // 3.29.25 : même salle mesurée à l'export (décodée à sa fréquence)
  // Preload St Paul's and custom user IRs for every active spaceverb onto the offline context.
  {
    const svList=[];
    if(sendRoomParams)svList.push(sendRoomParams);
    Object.values(trackRack).forEach(list=>(list||[]).forEach(f=>{if(f?.on!==false&&f.type==='spaceverb')svList.push(f.params);}));
    (masterFx||[]).forEach(f=>{if(f?.on!==false&&f.type==='spaceverb')svList.push(f.params);});
    (mastering||[]).forEach(f=>{if(f?.on!==false&&f.type==='spaceverb')svList.push(f.params);});
    Object.values(trackAmb).forEach(A=>(A.shape?.fx||[]).forEach((t,i)=>{if(t==='spaceverb')svList.push(A.fx[i]||{});}));
    for(const sv of svList){
      if(sv&&(sv.irSource==='stpauls'||(sv.irSource==='custom'&&sv.customIrId))){
        try{await prepareStudioReverb(off,sv,fxEnv);}catch(_){/* fallback handled by fx-studio */}
      }
    }
  }
  const saved = { ctx, busParams, trackRack, dryBus, chain, master, waves: { ...waves }, noiseBuf, currentBpm, buses, busVoices, masterMeter, sendRev, sendRevClean, sendDly, sendConv, dlyNode, masterIn, masterRack, masteringIn, sendMixBus, masteringRack, safety, outBus, spk, loud, sendDlyOn, sendDlyLive, sendRoomFx, headNode, hfNode };
  const savedFinish = rackIsFinish;
  // 3.18.1 : finition automatique de l'export en deux temps (volume du morceau entier, gain constant) : voir FINISH
  const wantFinish = finish === true || (finish === null && finishOn && !faithfulPlayback());
  const twoPass = !stream && useConsole && !raw && !freeze && !mastering && wantFinish && !masteringFx.some(f => f.on !== false);
  offline = true;
  lifeQueue = [];
  try {
    if(stream)off.beginStream(streamJob);
    ctx = off;isolated=freeze||unityBus!=null;
    if(unityBus!=null){
      busParams={...busParams,[unityBus]:{gain:1,pan:0}};
      // Analyse the manual rack, never feed last run's AutoMix EQ back into the measurement.
      trackRack={...trackRack,[unityBus]:(trackRack[unityBus]||[]).filter(f=>!String(f.id||'').startsWith('am_'))};
    }
    currentBpm = bpm;
    masteringOverride = mastering;
    finishExport = twoPass; hfRaw = !!(raw || freeze);
    try { build({ bypassConsole: !useConsole && !freeze }); } finally { finishExport = false; hfRaw = false; }
    // morceau masterisé : volume rendu tel quel (le limiteur fixe le plafond) ; sinon une petite marge
    master.gain.value = masteringActive() ? 1 : 0.95;
    // raw : signal juste avant le mastering, sans limiteur de sécurité (pour analyser puis masteriser à part) ;
    // finition en deux temps : égaliseur et colle compris, le garde-fou vient après le gain (finishRender)
    if (raw || twoPass) { master.disconnect(); master.gain.value = 1; master.connect(ctx.destination); }
    if(freeze&&nativeBridge){
      masterIn.disconnect();chain.output.disconnect();master.disconnect();master.gain.value=1;
      try{sendMixBus?.disconnect(masteringIn);}catch(_){}
      (pair?(sendMixBus||master):masterIn).connect(ctx.destination);
    }else if(freeze){
      // Dry stem before the global console; shared track-send returns isolated on channels 2-3.
      masterIn.disconnect();chain.output.disconnect();master.disconnect();master.gain.value=1;
      try{sendMixBus?.disconnect(masteringIn);}catch(_){}
      const dry=ctx.createChannelSplitter(2),wet=ctx.createChannelSplitter(2),merge=ctx.createChannelMerger(4);
      masterIn.connect(dry);(sendMixBus||master).connect(wet);dry.connect(merge,0,0);dry.connect(merge,1,1);wet.connect(merge,0,2);wet.connect(merge,1,3);merge.connect(ctx.destination);
    }
    for(const e of expanded){const I=inst(e.inst);if(sampleMeta(I?.sample)?.mark)markGraphFor(I,e.opts?.bus||I.id,e.opts?.external||{});}
    events.slice().sort((a, b) => a.beat - b.beat || (b.set ? 1 : 0) - (a.set ? 1 : 0)).forEach(ev => {
      if (ev.click) return;
      if (ev.auto) automate(ev.bus, ev.param, ev.value, OFFLINE_LEAD_SECONDS + sec(ev.beat), ev.set, ev.inst, ev.variant);
      else if(ev.audio)playAudio(ev,OFFLINE_LEAD_SECONDS+sec(ev.beat));
      else playNote(ev.inst, ev.midi, OFFLINE_LEAD_SECONDS + sec(ev.beat), sec(ev.beat + ev.dur) - sec(ev.beat), ev.vel, ev.opts || {});
    });
    flushLife();
  } catch(e) {disposeMarkContext(off);throw e;} finally {
    ({ ctx, busParams, trackRack, dryBus, chain, master, noiseBuf, currentBpm, buses, busVoices, masterMeter, sendRev, sendRevClean, sendDly, sendConv, dlyNode, masterIn, masterRack, masteringIn, sendMixBus, masteringRack, safety, outBus, spk, loud, sendDlyOn, sendDlyLive, sendRoomFx, headNode, hfNode } = saved);
    Object.assign(waves, saved.waves);
    masteringOverride = null;
    rackIsFinish = savedFinish;
    offline = false;isolated=false;
  }
  // 3.26.30 : rendu de fond (accompagnement préparé) : pause toutes les 4 s de son tant que la lecture tourne, pour ne
  // jamais disputer le processeur à l'écoute en direct
  if(!nativeBridge&&(typeof yieldWhile==='function'||onProgress)){const total=off.length/off.sampleRate,step=onProgress?Math.max(1,Math.min(4,total/60)):4;for(let t=step;t<total-.5;t+=step){const at=t;off.suspend(at).then(async()=>{report({phase:'render',p:at/total});if(typeof yieldWhile==='function')while(yieldWhile())await new Promise(r=>setTimeout(r,300));else await new Promise(r=>setTimeout(r,0));await off.resume();}).catch(()=>{});}}
  report({phase:'render',p:0});
  try{const out=await off.startRendering();report({phase:'render',p:1});if(twoPass)report({phase:'finish'});return twoPass?await finishRender(out):out;}finally{disposeMarkContext(off);releaseFullSamples();}
}

// Passe un rendu (sans mastering) dans une chaîne de mastering, hors ligne : bien plus rapide que de
// rejouer tout l'orchestre. Le résultat correspond à l'export du morceau avec cette chaîne.
export async function masterBuffer(buffer, list, bpm = currentBpm) {
  const bridge = globalThis.window?.PupitreEngine;
  if (nativeEngineAvailable() && bridge?.engineRenderOfflineFloat32 && buffer.length <= buffer.sampleRate * 180) {
    try {
      const off = new NativeBounce(buffer.length, buffer.sampleRate, bridge);
      const src = off.createBufferSource(); src.buffer = buffer;
      let node = src;
      (list || []).filter(f => f.on !== false).forEach(f => { const fx = createEffect(off, f.type, f.params, { bpm: () => bpm }); node.connect(fx.input); node = fx.output; });
      const saved = ctx; ctx = off;
      let guard;
      try { guard = makeSafety(); guard.apply(true); } finally { ctx = saved; }
      node.connect(guard.input); guard.output.connect(off.destination);
      src.start(0);
      return await off.startRendering();
    } catch (_) { /* repli WebAudio */ }
  }
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const off = new OAC(2, buffer.length, buffer.sampleRate);
  await loadDsp(off);
  const src = off.createBufferSource(); src.buffer = buffer;
  let node = src;
  (list || []).filter(f => f.on !== false).forEach(f => { const fx = createEffect(off, f.type, f.params, { bpm: () => bpm }); node.connect(fx.input); node = fx.output; });
  // garde-fou, comme à l'export
  const saved = ctx; ctx = off;
  let guard;
  try { guard = makeSafety(); guard.apply(true); } finally { ctx = saved; }
  node.connect(guard.input); guard.output.connect(off.destination);
  src.start(0);
  return off.startRendering();
}

// ---------- Enregistreur : capture tout ce qui sort (lecture, clavier, effets) ----------
let rec = null;
export function startCapture() {
  ensureAudio();
  if (rec) return;
  const sp = ctx.createScriptProcessor(4096, 2, 2);
  const chunks = [[], []];
  sp.onaudioprocess = e => {
    for (let c = 0; c < 2; c++) {
      chunks[c].push(new Float32Array(e.inputBuffer.getChannelData(c)));
      e.outputBuffer.getChannelData(c).fill(0);
    }
  };
  master.connect(sp);
  sp.connect(ctx.destination);
  rec = { sp, chunks, t0: ctx.currentTime };
}
export function captureTime() { return rec && ctx ? ctx.currentTime - rec.t0 : 0; }
export function isCapturing() { return !!rec; }
export function stopCapture() {
  if (!rec) return null;
  try { master.disconnect(rec.sp); } catch (e) { /* déjà débranché */ }
  rec.sp.disconnect();
  const { chunks } = rec;
  rec = null;
  if(nativeFallbackPending){nativeFallbackPending=false;setTimeout(()=>{if(!rec&&nativeGraphFailed)resetContext();},0);}
  const len = chunks[0].reduce((s, a) => s + a.length, 0);
  if (!len) return null;
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let o = 0;
    chunks[c].forEach(a => { d.set(a, o); o += a.length; });
  }
  return buf;
}
// Réécoute directe (les effets sont déjà dans l'enregistrement)
export function playBuffer(buf, onEnd) {
  ensureAudio();
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.connect(ctx.destination);
  s.onended = () => { if (onEnd) onEnd(); };
  s.start();
  return () => { try { s.stop(); } catch (e) { /* fini */ } };
}

setPcmPlaybackProbe(()=>!offline && (transport.playing || active.size>0));
