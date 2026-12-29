import {APP_VERSION} from './version.js';
import {playbackHistory,playbackWindowSummary} from './playback-health.js';
import {audioStats,ensureAudio,reinitializeAudioOutput,masterLevel,signalLevels,releaseSignalMeter} from './audio.js';
import {mediaStats} from './daw/assets.js';
import {installedPacks} from './packs.js';
import {sampleLoadErrors} from './samples.js';
import {h,sheet,bridge,toast} from './ui.js';
import {saveBlob,exportStats} from './file-export.js';
import {checkDevice,describeCheck,cleanOrphans} from './device-check.js';
import {state} from './state.js';
import {auditMix} from './daw/fx-audit.js';
import {lightRackInfo} from './audio.js';
import {markCutoffReport,noteEndHistory,cutoffReports} from './note-lifecycle.js';
import {setPeakWatchEnabled} from './peak-watch.js';
// 3.26.29 : résumé du morceau en cours pour le rapport : instruments, effets, ambiances, remarques de « Vérifier les
// effets ». Ni notes ni son : de quoi savoir quel traitement pèse, sans le projet.
function projectSummary(){
 try{const p=state.project,s=p?.song;if(!s)return null;const on=f=>f&&f.on!==false;
  const audit=auditMix(s,p);
  return{bpm:p.bpm,bars:s.bars,tracks:s.tracks.map(t=>({id:t.id,name:String(t.name||'').slice(0,40),inst:t.inst,legato:t.legato||null,type:t.type||'midi',mute:!!t.mute,prepared:!!t.prepared,freeze:!!t.freeze,notes:(t.clips||[]).reduce((n,c)=>n+(c.notes?.length||0),0),fx:(t.fx||[]).filter(on).map(f=>f.type),ambiance:t.preset||null,rev:t.tone?.rev||0,dly:t.tone?.dly||0,controls:t.instCtl?.v?Object.keys(t.instCtl.v).length:0,engine:lightRackInfo(t.id)})),
   masterFx:(s.masterFx||[]).filter(on).map(f=>f.type),mastering:s.mastering?.on!==false?(s.mastering?.fx||[]).filter(on).map(f=>f.type):[],console:Object.fromEntries(Object.entries(p.fx||{}).filter(([,v])=>v&&typeof v==='object').map(([k,v])=>[k,v.on===false?0:(v.mix??v.amount??1)])),sendRoom:s.sendRoom?.name||null,
   audit:{heavy:audit.heavy,issues:audit.issues.map(i=>({level:i.level,track:i.trackName,text:i.text.slice(0,200)}))}};
 }catch(e){return{error:String(e.message||e).slice(0,200)};}
}
const errors=[];
const CLOCK_LABELS={warming:'observation',healthy:'régulière',suspect:'à vérifier',unstable:'irrégulière',paused:'en pause',resynchronising:'resynchronisation',rechecking:'nouvelle vérification'};
function log(message){errors.push({at:new Date().toISOString(),message:String(message).slice(0,1500)});if(errors.length>60)errors.shift();}
window.addEventListener('error',e=>log(e.message));window.addEventListener('unhandledrejection',e=>log(e.reason?.message||e.reason));document.addEventListener('audio-error',e=>log(e.detail));document.addEventListener('native-engine-fallback',e=>log('Moteur natif : '+e.detail?.error));
async function deviceState(){
 let native=null;try{if(bridge?.deviceDiagnostics)native=JSON.parse(bridge.deviceDiagnostics());}catch(e){log(e.message);}
 let storage=null;try{storage=await navigator.storage?.estimate?.();}catch(_){}
 return {native,storage};
}
async function deviceText(){
 const {native,storage}=await deviceState();
 const size=n=>Number.isFinite(n)?(n/1073741824).toFixed(2)+' Gio':'indisponible';
 return ['RAM système disponible : '+size(native?.systemAvailableBytes),'RAM système totale : '+size(native?.systemTotalBytes),'Stockage WebView utilisé : '+size(storage?.usage)].join('\n');
}
export async function diagnosticSnapshot(){
 const {native,storage}=await deviceState();
 const a=audioStats();
 return{format:'pupitre-diagnostics',version:6,project:projectSummary(),appVersion:APP_VERSION,at:new Date().toISOString(),webView:{userAgent:navigator.userAgent},audio:a,noteHistory:noteEndHistory(128),cutoffReports:cutoffReports(),playbackHistory:playbackHistory(),recentWindow:playbackWindowSummary(),sampleErrors:sampleLoadErrors(),exports:exportStats(),signal:signalLevels(),media:mediaStats(),native,storage,jsHeap:performance.memory?{used:performance.memory.usedJSHeapSize,total:performance.memory.totalJSHeapSize,limit:performance.memory.jsHeapSizeLimit,approximate:true}:null,banks:installedPacks().map(p=>({id:p.id,bytes:p.bytes,version:p.version})),errors:[...errors],limits:{physicalLatencyMeasured:false,hardwareXrunsMeasured:false,dacBitDepthMeasured:false,cpuPercentMeasured:false,renderLoadEstimated:true}};
}
const CAUSE_LABELS={
 natural_end:'Fin naturelle',
 release:'Relâchement',
 author_choke:'Étouffement banque',
 legato_handoff:'Passage legato',
 voice_steal:'Voix volée (polyphonie)',
 late_start:'Retard de programmation',
 data_underrun:'Manque de données disque',
 clip_end:'Fin de clip',
 explicit_stop:'Arrêt manuel'
};
const ALERT_CAUSES=new Set(['voice_steal','late_start','data_underrun','clip_end','author_choke']);
export function summarizeNoteEnds(limit=128){
 const list=noteEndHistory(limit);
 const counts={};
 const alerts=[];
 for(const e of list){
  counts[e.cause]=(counts[e.cause]||0)+1;
  if(ALERT_CAUSES.has(e.cause))alerts.push(e);
 }
 return {total:list.length,counts,alerts:alerts.slice(-12),recent:list.slice(-10),reports:cutoffReports()};
}
export function openDiagnostics(){
 setPeakWatchEnabled(true);
 let timer=null,closed=false,previous=performance.now(),maxLag=0,ticks=0,observedPeak=0;
 sheet('Diagnostic de la tablette',(body)=>{
  const live=h('pre',{class:'fine',style:{whiteSpace:'pre-wrap'}}),snapshot=h('pre',{class:'fine',style:{whiteSpace:'pre-wrap'}});
  const cutoffBox=h('div',{class:'diag-cutoffs'});
  const checkBox=h('div',{class:'col-gap'});
  const renderCutoffs=()=>{
   const sum=summarizeNoteEnds(128);
   const pills=Object.entries(sum.counts).sort((a,b)=>(ALERT_CAUSES.has(b[0])?1:0)-(ALERT_CAUSES.has(a[0])?1:0)||b[1]-a[1]).map(([k,n])=>h('span',{class:'diag-pill'+(ALERT_CAUSES.has(k)?' warn':'')},`${CAUSE_LABELS[k]||k} : ${n}`));
   const rows=(sum.alerts.length?sum.alerts:sum.recent).slice(-8).reverse().map(e=>h('div',{class:'diag-row'+(ALERT_CAUSES.has(e.cause)?' warn':'')},
    h('b',{},CAUSE_LABELS[e.cause]||e.cause),
    h('span',{class:'mono'},`${e.bank||e.track||'voix'} · MIDI ${e.midi??'?'} · ${Number.isFinite(e.at)?e.at.toFixed(2)+' s':'—'}`)));
   const repRows=sum.reports.slice(-4).reverse().map(r=>h('div',{class:'diag-row warn'},
    h('b',{},`Signalement #${r.id} (${r.eventsCount} événements / ${r.windowSeconds} s)`),
    h('span',{class:'mono'},`t=${r.contextTime.toFixed(2)} s · ${r.markedAt.slice(11,19)}`)));
   cutoffBox.replaceChildren(
    h('p',{class:'sheet-label'},`Journal des coupures et fins de notes (${sum.total} enregistrées)`),
    pills.length?h('div',{class:'diag-pills'},...pills):h('p',{class:'fine'},'Aucune fin de note enregistrée pour l’instant. Lance une lecture ou joue au clavier.'),
    repRows.length?h('div',{class:'diag-list'},h('small',{class:'mini-label'},'Coupures signalées'),...repRows):null,
    rows.length?h('div',{class:'diag-list'},h('small',{class:'mini-label'},sum.alerts.length?'Dernières interruptions notables':'Dernières fins de notes'),...rows):null
   );
  };
  body.append(h('p',{class:'sheet-text'},'Le rapport conserve aussi les 60 dernières secondes d’activité audio, même si ce panneau était fermé. Le rapport distingue les mesures disponibles des valeurs matérielles non mesurées.'),h('button',{class:'btn primary',onclick:()=>{try{const r=markCutoffReport(ensureAudio().currentTime,10);renderCutoffs();toast('Coupure marquée ('+r.eventsCount+' fins de notes sur les 10 dernières secondes).');}catch(e){toast(e.message);}}},'Signaler une coupure'),cutoffBox,live,h('button',{class:'btn',onclick:()=>{try{reinitializeAudioOutput();toast('Sortie audio réinitialisée. Relance la lecture.');}catch(e){toast(e.message);}}},'Réinitialiser la sortie audio (arrête la lecture)'),h('button',{class:'btn',onclick:async()=>{snapshot.textContent=await deviceText();}},'Actualiser mémoire et stockage'),h('button',{class:'btn',onclick:async e=>{const btn=e.currentTarget;btn.disabled=true;checkBox.replaceChildren(h('p',{class:'fine'},'Mesure en cours (quelques secondes)…'));try{const c=await checkDevice(),d=describeCheck(c);checkBox.replaceChildren(h('pre',{class:'fine',style:{whiteSpace:'pre-wrap'}},d.text),...d.advice.map(t=>h('p',{class:'fine'},'• '+t)));if(c.media&&c.media.orphanFiles){let armed=false;const clean=h('button',{class:'btn',onclick:async()=>{if(!armed){armed=true;clean.textContent='Confirmer la suppression de '+c.media.orphanFiles+' sons inutilisés';return;}clean.disabled=true;try{const n=await cleanOrphans(c);toast(n+' sons inutilisés supprimés');clean.textContent='Supprimés';}catch(err){toast(err.message);clean.disabled=false;}}},'Supprimer les sons inutilisés ('+(c.media.orphanBytes/1048576).toFixed(0)+' Mo)');checkBox.append(clean);}}catch(err){checkBox.replaceChildren(h('p',{class:'fine'},err.message));}finally{btn.disabled=false;}}},'Vérifier la vitesse de la tablette'),checkBox,h('button',{class:'btn primary',onclick:async()=>{try{const report=await diagnosticSnapshot();report.observation={ticks,maxMainThreadLagMs:maxLag,sampledPeak:observedPeak,intervalMs:250};await saveBlob(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),'Pupitre-diagnostic-'+Date.now()+'.json','application/json');}catch(e){toast(e.message);}}},'Exporter le rapport de diagnostic'),h('p',{class:'fine'},'Les retards du fil d’interface et les lectures tardives de blocs sont observés. Ils ne constituent pas une mesure des décrochages matériels, du CPU audio ou de la latence tactile réelle.'),snapshot);
  const update=()=>{if(closed)return;const now=performance.now(),lag=Math.max(0,now-previous-250);previous=now;maxLag=Math.max(maxLag,lag);ticks++;if(ticks%4===1)renderCutoffs();const a=audioStats(false),levels=signalLevels(),peak=levels?.peak||0;observedPeak=Math.max(observedPeak,peak);const db=observedPeak?20*Math.log10(observedPeak):-Infinity;const incident=a.recentCuts?.at(-1),gap=a.diskGaps?.at(-1);live.textContent=`Préchargement disque · ${a.diskPreloadMs?a.diskPreloadMs+' ms':'inactif'}\nDernier manque disque · ${gap?gap.sample+' ('+gap.reads+' lectures manquées)':'aucun signalé'}\nDernière interruption · ${incident?incident.instrument+' · note '+incident.midi+' · '+incident.reason:'aucune signalée'}\nVoix : ${a.voices}/${a.voiceLimit}\nVoix remplacées à la limite de polyphonie : ${a.stolen||0}\nTransitions enregistrées programmées (jeu et rendus) : ${a.recordedLegato?.transitions||0}\nIntervalles hors couverture (attaque ordinaire) : ${a.recordedLegato?.unavailableIntervals||0}\nCache échantillons : ${(a.cache.bytes/1048576).toFixed(1)} Mio\nCache de boucles tenues : ${((a.sustainPreparation?.bytes||0)/1048576).toFixed(1)} Mio / 96 Mio\nPréparations en attente : ${a.sustainPreparation?.queue?.pending||0}\nCache blocs : ${((a.cache.streaming?.blockCacheBytes||0)/1048576).toFixed(1)} Mio\nNotes programmées en retard : ${a.scheduler?.lateEvents||0}\nÉvénements dépassés (>150 ms) : ${a.scheduler?.missedEvents||0}\nRetard maximal du programmateur : ${(a.scheduler?.maxTickGapMs||0).toFixed(1)} ms\nAvance de programmation : ${(a.scheduler?.lookAheadMs||0).toFixed(0)} ms\nTampon de sortie : ${a.output?.requestedBufferMs?a.output.requestedBufferMs+' ms demandés':a.output?.requestedLatencyHint||'?'} · ${a.output?.baseLatencyMs||0} ms obtenus\nFil de calcul : ${a.output?.dspEngine==='native'?'natif':'standard (AudioWorklet)'} · vitesse du moteur (horloge audio) : ${a.output?.clock?.ratio?Math.round(a.output.clock.ratio*100)+' % du temps réel'+(a.output.clock.ratio<.95?' ⚠ trop lent':''):'en observation'}\nLecture légère : ${a.output?.light?.active?'active ('+(a.output.light.mode==='on'?'forcée':'automatique')+', '+(a.lightStolen||0)+' fins de notes arrêtées)':'inactive ('+(a.output?.light?.mode||'auto')+')'}\nCharge du moteur audio (estimée) : ${a.output?.renderLoad?.now==null?'mesurée pendant la lecture':Math.round(a.output.renderLoad.now*100)+' % · max '+Math.round((a.output.renderLoad.peak||0)*100)+' %'}\nChargements échantillons : ${a.cache.loading?.active||0}/${a.cache.loading?.limit||2} actifs · ${a.cache.loading?.pending||0} en attente\nDécodages blocs FLAC : ${a.cache.streaming?.decoding?.active||0}/${a.cache.streaming?.decoding?.limit||2} actifs · ${a.cache.streaming?.decoding?.pending||0} en attente\nVoix progressives : ${a.cache.streaming?.pumpClock?.voices||0} · minuterie partagée ${a.cache.streaming?.pumpClock?.timerActive?"active":"arrêtée"}\nLectures de blocs trop tardives : ${a.cache.streaming?.underruns||0}\nErreurs de lecture : ${(a.cache.streaming?.errors||0)+sampleLoadErrors().length}\nRMS de la fenêtre stéréo : ${levels?.rms?(20*Math.log10(levels.rms)).toFixed(1):'−∞'} dBFS\nCrête observée avant sortie : ${Number.isFinite(db)?db.toFixed(1):'−∞'} dBFS\nRetard maximal du fil d’interface : ${maxLag.toFixed(1)} ms\nHorloge audio : ${CLOCK_LABELS[a.output.clock?.status]||'non observée'}${a.output.clock?.ratio!=null?' · '+a.output.clock.ratio.toFixed(3)+'× sur 5 s':''}\nResynchronisations de cette sortie : ${a.output.clock?.resyncs||0}\nDécrochages de lecture signalés par le navigateur : ${a.output.playback?.supported?(a.output.playback.underrunEvents??'non exposés'):'non disponibles'}\nFréquence du contexte : ${ensureAudio().sampleRate} Hz\nMoteur de lecture : ${a.output.nativeGraph?.active?'natif Android':'WebAudio'}\nDernier arrêt natif : ${a.output.nativeGraph?.lastFailure?.error||'aucun arrêt enregistré'}`;if(a.output.nativeStats){const n=a.output.nativeStats;live.textContent+=`\nTampon natif : ${n.buffer} trames · capacité ${n.bufferCapacity??'inconnue'} · agrandissements ${n.bufferAdjustments??0}\nAdaptation de la sortie : ${n.bufferRecovering?'remplissage après agrandissement':'surveillance'}\nDécrochages signalés par le flux natif : ${n.xruns>=0?n.xruns:'non exposés'}\nRappels ayant dépassé leur durée audio : ${n.callbackOverruns??'non mesurés'}\nPic de calcul d’un rappel : ${n.callbackPeakLoad!=null?n.callbackPeakLoad.toFixed(2)+'× sa durée audio':'non mesuré'}`;};const recent=playbackWindowSummary();live.textContent+=`\nRessources : ${a.resources.buses} bus · ${a.resources.spaces} salles · ${a.resources.trackRacks+a.resources.ambianceRacks+a.resources.masterRack+a.resources.masteringRack} effets\nRetard UI récent : médiane ${recent.mainThreadLag?.p50Ms?.toFixed(1)??'—'} ms · p95 ${recent.mainThreadLag?.p95Ms?.toFixed(1)??'—'} ms\nPréparations de salles : ${a.roomPreparation.queue.active} active · ${a.roomPreparation.queue.pending} en attente`;timer=setTimeout(update,250);};renderCutoffs();timer=setTimeout(update,250);deviceText().then(text=>{if(!closed)snapshot.textContent=text;});
 },{onClose:()=>{closed=true;clearTimeout(timer);releaseSignalMeter();setPeakWatchEnabled(false);}});
}

