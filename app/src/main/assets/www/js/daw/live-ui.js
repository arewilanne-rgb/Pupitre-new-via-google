import {readyToPlay} from './live-ready.js';
import {expressionProfile,mapExpression,midiPickup,padSettings,bankExpressionFacts} from '../bank-expression.js';
import {h} from '../ui.js';
import {ART_INFO} from '../instruments.js';
import {SCENES,sceneKey} from '../emotion.js';
import {expressionCandidates,liveState,liveTargets,liveMacros,liveValue,liveArts,unit,liveTimbres,timbreAbsence,colorRoleName} from './live-model.js';

const el=(tag,attrs,...kids)=>h(tag,attrs,...kids.filter(k=>k!==null&&k!==undefined&&k!==false));

export function livePanel({track,instrument,meta,write,gesture,commit,onArt,onRecord,isRecording=()=>false,layout='deck',onLayout=null,full=false,onFull=null,pane=0,onPane=null}){
 const targets=liveTargets(instrument,meta),macros=liveMacros(instrument,targets,track()),timbres=liveTimbres(targets);
 if(timbres.some(c=>c.id===liveState(track()).timbre))macros.timbre=liveState(track()).timbre;
 let dead=false,pending=null,frame=0,morph=0,morphEnd=0,activePointer=null,midiCommit=0,padOrigin=null,returnFrame=0,settingsOpen=false,stageOpen=false;
 const pickup=new Map(),rows=new Map();

 const root=el('section',{class:'live-panel live-layout-'+layout,'data-layout':layout,'aria-label':'Jeu live'});
 const status=el('p',{class:'live-status','aria-live':'polite'});
 const exists=target=>targets.some(c=>c.id===target),value=target=>liveValue(track(),target,targets);
 const targetLabel=id=>targets.find(c=>c.id===id)?.label||id;
 const set=(target,v)=>{if(dead||!exists(target))return;write(target,unit(v));gesture(target,unit(v),targets.find(c=>c.id===target)?.record);refreshValues();};
 const finish=()=>{if(!dead)commit();};
 const learn=target=>{pending=pending===target?null:target;status.textContent=pending?'Bouge un contrôleur MIDI · CC64 réservé à la pédale':'Apprentissage annulé';refreshMidiButtons();};

 // Tactile vertical/horizontal fader strip synced with accessible range input
 const faderStrip=(title,shortTitle,target)=>{
  if(!target){
   rows.delete(title);
   return el('div',{class:'live-fader-col live-unavailable'},
    el('span',{class:'live-fader-title'},shortTitle||title),
    el('div',{class:'live-fader-empty'},el('small',{},title==='Nuance / matière'?'À l’attaque : utilise Force.':'Non fourni par cette banque'))
   );
  }
  const c=targets.find(x=>x.id===target);
  const out=el('output',{class:'live-fader-val'});
  const input=el('input',{type:'range',min:0,max:1,step:.005,value:value(target),'aria-label':'Live · '+title,class:'live-fader-range'});
  const fill=el('i',{class:'live-fader-fill'});
  const thumb=el('b',{class:'live-fader-thumb'});
  const trackEl=el('div',{class:'live-fader-track',role:'presentation'},el('span',{class:'live-fader-ticks'}),fill,thumb);
  let faderPtr=null;
  const applyFromY=clientY=>{
   const r=trackEl.getBoundingClientRect();
   const next=unit(1-(clientY-r.top)/Math.max(1,r.height));
   cancelAnimationFrame(returnFrame);pickup.clear();cancelMorph();
   set(target,next);
  };
  trackEl.addEventListener('pointerdown',e=>{
   if(faderPtr!==null)return;
   e.preventDefault();faderPtr=e.pointerId;
   try{trackEl.setPointerCapture(e.pointerId);}catch(_){}
   trackEl.classList.toggle('dragging',true);
   applyFromY(e.clientY);
  });
  trackEl.addEventListener('pointermove',e=>{if(faderPtr===e.pointerId){e.preventDefault();applyFromY(e.clientY);}});
  const endTrack=e=>{
   if(faderPtr!==e.pointerId)return;
   faderPtr=null;trackEl.classList.toggle('dragging',false);finish();
  };
  trackEl.addEventListener('pointerup',endTrack);
  trackEl.addEventListener('pointercancel',endTrack);
  trackEl.addEventListener('lostpointercapture',endTrack);
  trackEl.addEventListener('dblclick',()=>{
   if(target==='$velocity'){write('$velocity',null);finish();refreshValues();}
   else{set(target,c.d??c.default??1);finish();}
  });
  input.addEventListener('input',()=>{cancelAnimationFrame(returnFrame);pickup.clear();cancelMorph();set(target,+input.value);});
  input.addEventListener('change',finish);input.addEventListener('pointercancel',finish);

  const metaTag=c.cc!==undefined?'CC'+c.cc:(c.held?'Tenue':'Attaque');
  const followBtn=target==='$velocity'?el('button',{type:'button',class:'live-chip',onclick:e=>{e.preventDefault();write('$velocity',null);finish();refreshValues();status.textContent='Force : suit la frappe du clavier';}},'Clavier'):null;
  rows.set(title,{target,input,out,fill,thumb,trackEl});
  return el('div',{class:'live-fader-col'},
   el('div',{class:'live-fader-head'},el('b',{class:'live-fader-title',title:c.label},shortTitle||title),out),
   trackEl,
   el('label',{class:'live-control-inline'},input),
   el('div',{class:'live-fader-foot'},el('small',{class:'live-fader-meta',title:c.label+(c.record?' · enregistrable':' · direct')},metaTag),followBtn)
  );
 };

 // Secondary compact horizontal row used inside the Settings drawer (other preset controls)
 const drawerRow=(title,target)=>{
  if(!target)return null;
  const c=targets.find(x=>x.id===target),out=el('output'),input=el('input',{type:'range',min:0,max:1,step:.005,value:value(target),'aria-label':'Live · '+title});
  input.addEventListener('input',()=>{cancelAnimationFrame(returnFrame);pickup.clear();cancelMorph();set(target,+input.value);});
  input.addEventListener('change',finish);input.addEventListener('pointercancel',finish);
  rows.set('drawer:'+title,{target,input,out});
  return el('label',{class:'live-control'},
   el('span',{},el('b',{},title),out),
   input,
   el('small',{},c.held?'Pendant la tenue':'Prochaine attaque',c.record?' · enregistrable':' · direct seulement'),
   el('button',{type:'button',class:'btn small',onclick:e=>{e.preventDefault();learn(target);}},'MIDI…')
  );
 };

 // Expressive Émotion bar (always reachable + 1-tap return to Pad Émotion)
 const initLive=liveState(track());
 const emoOn=el('input',{type:'checkbox',checked:!initLive.emotionBypass?true:null,'aria-label':'Activer l’émotion'});
 emoOn.onchange=()=>{
  write('$emotionBypass',!emoOn.checked);finish();refreshValues();
  status.textContent=emoOn.checked?'Émotion active':'Émotion en pause';
 };
 const emoToggle=el('label',{class:'live-emo-toggle',title:'Activer ou couper l’interprétation expressive'},emoOn,el('span',{},'Émotion'));
 const currentScene=sceneKey(initLive.scene);
 const sceneSel=el('select',{class:'live-emo-scene','aria-label':'Interprétation',title:SCENES[currentScene]?.[1]||''},...Object.entries(SCENES).map(([k,[name,desc]])=>el('option',{value:k,title:desc,selected:k===currentScene?true:null},name)));
 sceneSel.onchange=()=>{
  const entry=SCENES[sceneSel.value];
  sceneSel.title=entry?.[1]||'';
  write('$scene',sceneSel.value);finish();refreshValues();
  status.textContent=entry?entry[0]+' · '+entry[1]:'Interprétation : '+sceneSel.value;
 };
 const frissonBtn=el('button',{type:'button',class:'live-chip live-emo-frisson'+(initLive.frisson!==false?' on':''),'aria-label':'Frisson','aria-pressed':String(initLive.frisson!==false),title:'Climax orchestral : ouverture stéréo, halo harmonique et octave au sommet',onclick:()=>{
  const next=!(liveState(track()).frisson!==false);
  write('$frisson',next);finish();refreshValues();
  status.textContent=next?'Frisson activé : climax expressifs':'Frisson coupé';
 }},'Frisson');
 const emoOut=el('output',{class:'live-emo-val'});
 const emoInput=el('input',{type:'range',min:0,max:1,step:.005,value:value('$emotion'),'aria-label':'Live · Émotion',class:'live-emo-range'});
 emoInput.addEventListener('input',()=>{cancelAnimationFrame(returnFrame);pickup.clear();cancelMorph();set('$emotion',+emoInput.value);});
 emoInput.addEventListener('change',finish);emoInput.addEventListener('pointercancel',finish);
 const emoMidiBtn=el('button',{type:'button',class:'live-chip live-emo-midi','aria-label':'Apprendre MIDI pour Émotion',onclick:e=>{e.preventDefault();learn('$emotion');}},'MIDI');
 rows.set('Émotion',{target:'$emotion',input:emoInput,out:emoOut});
 const emoSlider=el('label',{class:'live-emo-slider'},emoInput,emoOut,emoMidiBtn);

 const colorBox=el('div',{class:'live-fader-slot live-color'});
 const colorChoice=timbres.length>1?el('select',{'aria-label':'Commande de couleur',class:'live-mini-select'},...timbres.map(c=>el('option',{value:c.id,selected:c.id===macros.timbre?true:null},c.label+' · '+colorRoleName[c.colorRole]))):null;
 const drawColor=()=>{
  colorBox.replaceChildren();
  rows.delete('Timbre auteur');
  if(colorChoice)colorBox.append(colorChoice);
  if(macros.timbre&&macros.timbre===macros.expression){
   colorBox.append(el('div',{class:'live-fader-col live-shared'},el('span',{class:'live-fader-title'},'Timbre'),el('div',{class:'live-fader-empty'},el('small',{},'Lié à Expression ('+targetLabel(macros.timbre)+')'))));
  } else {
   colorBox.append(faderStrip('Timbre auteur','Timbre',macros.timbre));
  }
 };
 if(colorChoice)colorChoice.addEventListener('change',()=>{cancelMorph();macros.timbre=colorChoice.value;write('$timbre',macros.timbre);finish();drawColor();drawNuance();refreshValues();});
 drawColor();

 const expressionChoices=expressionCandidates(targets);
 const exprChoice=el('select',{'aria-label':'Source de l’expression'},...expressionChoices.map(c=>el('option',{value:c.id,selected:c.id===macros.expression?true:null},c.label+(c.id==='$gain'?' · volume uniquement':' · preset'))));
 const expressionBox=el('div',{class:'live-fader-slot'});
 function drawExpression(){expressionBox.replaceChildren(faderStrip('Expression','Expression',macros.expression));}
 exprChoice.addEventListener('change',()=>{cancelMorph();pickup.clear();macros.expression=exprChoice.value;write('$expression',macros.expression);finish();drawExpression();drawColor();drawNuance();refreshValues();status.textContent='Expression : '+targetLabel(macros.expression);});
 drawExpression();

 const nuanceBox=el('div',{class:'live-fader-slot'});
 function drawNuance(){
  rows.delete('Nuance / matière');nuanceBox.replaceChildren();
  if(macros.nuance&&(macros.nuance===macros.expression||macros.nuance===macros.timbre)){
   nuanceBox.append(el('div',{class:'live-fader-col live-shared'},el('span',{class:'live-fader-title'},'Nuance'),el('div',{class:'live-fader-empty'},el('small',{},'Suit « '+targetLabel(macros.nuance)+' »'))));
  } else {
   nuanceBox.append(faderStrip('Nuance / matière','Nuance',macros.nuance));
  }
 }
 drawNuance();

 const velocityBox=el('div',{class:'live-fader-slot'},faderStrip('Force des notes','Force','$velocity'));
 const fadersDeck=el('div',{class:'live-faders-grid'},expressionBox,nuanceBox,colorBox,velocityBox);

 // XY Pad with live crosshair, axis readouts & 1-tap Relative/Return tactile chips
 let profile=expressionProfile(liveState(track()).profile),padPrefs=padSettings(liveState(track()).pad);
 const axes={...{x:macros.x||macros.nuance||macros.timbre||'$velocity',y:macros.y||macros.expression},...(liveState(track()).axes||{})};
 for(const a of ['x','y'])if(!exists(axes[a]))axes[a]=a==='x'?'$velocity':macros.expression;

 const dot=el('i',{class:'live-xy-dot'});
 const crossH=el('i',{class:'live-xy-cross-h'});
 const crossV=el('i',{class:'live-xy-cross-v'});
 const hudY=el('span',{class:'live-xy-hud live-xy-hud-y'});
 const hudX=el('span',{class:'live-xy-hud live-xy-hud-x'});
 const pad=el('div',{class:'live-xy',tabindex:0,role:'group','aria-label':'Pad XY expressif'},hudY,hudX,crossH,crossV,dot);
 const selectors=el('div',{class:'live-axis-selects'});
 const axisSelects={};
 for(const axis of ['x','y']){
  const select=el('select',{'aria-label':'Axe '+axis.toUpperCase()},...targets.map(c=>el('option',{value:c.id,selected:axes[axis]===c.id?true:null},c.label)));
  select.addEventListener('change',()=>{axes[axis]=select.value;write('$axes',{...axes});finish();refreshValues();});
  axisSelects[axis]=select;
  selectors.append(el('label',{},el('span',{},axis.toUpperCase()),select));
 }

 const relChip=el('button',{type:'button',class:'live-chip'+(padPrefs.relative?' on':''),'aria-pressed':String(padPrefs.relative),title:'Glisser depuis la valeur actuelle sans saut',onclick:()=>{padPrefs.relative=!padPrefs.relative;write('$pad',{...padPrefs});finish();syncPadPrefsUi();}},'Relatif');
 const retChip=el('button',{type:'button',class:'live-chip'+(padPrefs.returnOnRelease?' on':''),'aria-pressed':String(padPrefs.returnOnRelease),title:'Revenir à la position de départ au relâchement',onclick:()=>{padPrefs.returnOnRelease=!padPrefs.returnOnRelease;write('$pad',{...padPrefs});finish();syncPadPrefsUi();}},'Retour');
 const padFoot=el('div',{class:'live-xy-foot'},selectors,el('div',{class:'live-xy-modes'},relChip,retChip));

 const cancelDrag=()=>{activePointer=null;padOrigin=null;pad.classList.toggle('active',false);};
 const move=e=>{
  const box=pad.getBoundingClientRect();
  if(padPrefs.relative&&padOrigin){
   set(axes.x,padOrigin.x+(e.clientX-padOrigin.clientX)/Math.max(1,box.width));
   set(axes.y,padOrigin.y-(e.clientY-padOrigin.clientY)/Math.max(1,box.height));
  } else {
   set(axes.x,(e.clientX-box.left)/Math.max(1,box.width));
   set(axes.y,1-(e.clientY-box.top)/Math.max(1,box.height));
  }
 };
 pad.addEventListener('pointerdown',e=>{
  if(activePointer!==null)return;
  e.preventDefault();cancelMorph();cancelAnimationFrame(returnFrame);
  activePointer=e.pointerId;
  padOrigin={clientX:e.clientX,clientY:e.clientY,x:value(axes.x),y:value(axes.y),velocityFollow:liveState(track()).velocity==null};
  try{pad.setPointerCapture(e.pointerId);}catch(_){}
  pad.classList.toggle('active',true);
  if(!padPrefs.relative)move(e);
 });
 pad.addEventListener('pointermove',e=>{if(activePointer===e.pointerId){e.preventDefault();move(e);}});
 const up=e=>{
  if(activePointer!==e.pointerId)return;
  activePointer=null;pad.classList.toggle('active',false);
  const origin=padOrigin;padOrigin=null;
  if(padPrefs.returnOnRelease&&origin){
   const from={x:value(axes.x),y:value(axes.y)},start=performance.now();
   const back=now=>{
    if(dead)return;
    const u=unit((now-start)/160);
    set(axes.x,from.x+(origin.x-from.x)*u);set(axes.y,from.y+(origin.y-from.y)*u);
    if(u<1)returnFrame=requestAnimationFrame(back);
    else{returnFrame=0;if(origin.velocityFollow&&(axes.x==='$velocity'||axes.y==='$velocity')){write('$velocity',null);refreshValues();}finish();}
   };
   returnFrame=requestAnimationFrame(back);
  } else finish();
 };
 pad.addEventListener('pointerup',up);pad.addEventListener('pointercancel',up);pad.addEventListener('lostpointercapture',up);
 pad.addEventListener('keydown',e=>{const a={ArrowLeft:['x',-.03],ArrowRight:['x',.03],ArrowUp:['y',.03],ArrowDown:['y',-.03]}[e.key];if(a){e.preventDefault();set(axes[a[0]],value(axes[a[0]])+a[1]);finish();}});

 // 3 Instant Scene Positions + Tactile Articulation Pads
 const slots=el('div',{class:'live-slots'});
 function drawSlots(){
  slots.replaceChildren();
  ['Retenu','Ouvert','Intense'].forEach((name,i)=>{
   const snap=liveState(track()).slots?.[i];
   const recallBtn=el('button',{type:'button',class:'live-slot-recall'+(snap?' saved':''),disabled:!snap,onclick:()=>{recall(snap);status.textContent='Position « '+name+' » rappelée';}},el('i',{class:'live-slot-dot'}),el('span',{},name));
   const saveBtn=el('button',{type:'button',class:'live-slot-save','aria-label':'Mémoriser '+name,title:'Mémoriser '+name,onclick:()=>{
    const values=Object.fromEntries(targets.map(c=>[c.id,c.id==='$velocity'&&liveState(track()).velocity==null?null:value(c.id)]));
    const saved=[...(liveState(track()).slots||[])];saved[i]={values};write('$slots',saved);finish();drawSlots();
    status.textContent='Position « '+name+' » mémorisée';
   }},'Mém.');
   slots.append(el('div',{class:'live-slot-pair'},recallBtn,saveBtn));
  });
 }
 function cancelMorph(){cancelAnimationFrame(morph);morph=0;if(morphEnd){clearTimeout(morphEnd);morphEnd=0;}}
 function recall(snap){
  cancelMorph();const start=performance.now();let last=0;
  const initial=Object.fromEntries(targets.map(c=>[c.id,value(c.id)]));
  const run=at=>{
   if(dead)return;
   if(at-last<32){morph=requestAnimationFrame(run);return;}
   last=at;const u=unit((at-start)/240);
   for(const c of targets)if(Number.isFinite(snap.values?.[c.id]))set(c.id,initial[c.id]+(snap.values[c.id]-initial[c.id])*u);
   if(u<1)morph=requestAnimationFrame(run);
   else{morph=0;if(snap.values?.$velocity===null)write('$velocity',null);finish();}
  };
  morph=requestAnimationFrame(run);
 }

 const artList=liveArts(instrument,meta);
 const arts=el('div',{class:'live-arts'});
 for(const art of artList){
  const active=(track().art||meta?.defaultArt)===art;
  arts.append(el('button',{type:'button',class:'live-art-pad'+(active?' on':''),'data-art':art,'aria-label':'Articulation '+art,'aria-pressed':String(active),onclick:()=>{
   onArt(art);
   for(const b of arts.children){b.classList.toggle('on',b.dataset?.art===art);b.setAttribute('aria-pressed',String(b.dataset?.art===art));}
   status.textContent='Articulation '+(ART_INFO[art]?.nom||art);
  }},ART_INFO[art]?.nom||art));
 }

 // Collapsible Settings Drawer (keeps playing surface 100% clutter-free!)
 const saveProfile=()=>{pickup.clear();write('$profile',{...profile});finish();};
 const settingsDrawer=el('div',{class:'live-settings',hidden:true});
 const plan=readyToPlay(instrument,meta,track()),ready=el('div',{class:'live-ready'});let previousSetup=null;
 const refreshSetup=()=>{
  exprChoice.value=macros.expression;drawExpression();drawColor();drawNuance();
  for(const axis of ['x','y']){if(axisSelects[axis])axisSelects[axis].value=axes[axis];}
  pickup.clear();refreshValues();
 };
 const undoReady=el('button',{type:'button',class:'btn small',hidden:true,onclick:()=>{
  if(!previousSetup)return;
  cancelMorph();macros.expression=previousSetup.expression;Object.assign(axes,previousSetup.axes);
  write('$expression',macros.expression);write('$routes',previousSetup.routes);write('$axes',{...axes});
  previousSetup=null;undoReady.hidden=true;finish();refreshSetup();status.textContent='Configuration précédente rétablie.';
 }},'Annuler la configuration');
 ready.append(
  el('b',{},'Prêt à jouer'),
  el('small',{},plan.description.join(' · ')),
  el('div',{class:'live-ready-actions'},
   el('button',{type:'button',class:'btn small primary',onclick:()=>{
    cancelMorph();cancelAnimationFrame(returnFrame);
    previousSetup={expression:macros.expression,axes:{...axes},routes:{...(liveState(track()).routes||{})}};
    macros.expression=plan.expression;Object.assign(axes,plan.axes);
    write('$expression',macros.expression);write('$routes',{...plan.routes});write('$axes',{...axes});
    finish();refreshSetup();undoReady.hidden=false;status.textContent='Commandes conseillées appliquées.';
   }},'Utiliser les commandes conseillées'),
   undoReady
  )
 );

 const midiLearnRow=el('div',{class:'live-midi-row'},el('b',{},'Apprentissage MIDI'));
 const midiButtons=[{btn:emoMidiBtn,target:'$emotion'}];
 function refreshMidiButtons(){
  for(const {btn,target} of midiButtons)btn.classList.toggle('on',pending===target);
 }
 const learnList=el('div',{class:'live-midi-chips'});
 for(const [lbl,tid] of [['Émotion','$emotion'],['Expression',macros.expression],['Nuance',macros.nuance],['Timbre',macros.timbre],['Force','$velocity']]){
  if(!tid)continue;
  const btn=el('button',{type:'button',class:'btn small',onclick:()=>learn(tid)},lbl+' · MIDI…');
  midiButtons.push({btn,target:tid});learnList.append(btn);
 }
 midiLearnRow.append(learnList);

 const profileBox=el('details',{open:true},el('summary',{},'Adapter mon geste MIDI & Pad'));
 profileBox.append(el('label',{class:'live-option'},'Commande principale',exprChoice));
 for(const [key,label]of [['min','Minimum MIDI'],['max','Maximum MIDI']]){
  const input=el('input',{type:'range',min:0,max:1,step:.01,value:profile[key],'aria-label':label});
  const out=el('output',{},Math.round(profile[key]*100)+' %');
  input.addEventListener('input',()=>{profile[key]=key==='min'?Math.min(+input.value,profile.max):Math.max(+input.value,profile.min);input.value=profile[key];out.textContent=Math.round(profile[key]*100)+' %';});
  input.addEventListener('change',()=>{profile=expressionProfile(profile);saveProfile();});
  profileBox.append(el('label',{class:'live-control'},el('span',{},label,out),input));
 }
 const curve=el('select',{'aria-label':'Courbe d’expression MIDI'},...['linear','gentle','direct'].map((v,i)=>el('option',{value:v,selected:profile.curve===v?true:null},['Linéaire','Progressive','Réponse rapide'][i])));
 curve.addEventListener('change',()=>{profile.curve=curve.value;saveProfile();});
 profileBox.append(el('label',{class:'live-option'},'Courbe du geste',curve));
 let relCheck=null,retCheck=null;
 const toggle=(label,checked,change)=>{const input=el('input',{type:'checkbox',checked:checked?true:null});input.addEventListener('change',()=>change(input.checked));return {el:el('label',{class:'live-option'},input,label),input};};
 const tInv=toggle('Inverser le geste MIDI',profile.invert,v=>{profile.invert=v;saveProfile();});
 const tPick=toggle('Reprise douce MIDI (pickup)',profile.pickup,v=>{profile.pickup=v;saveProfile();});
 const tRel=toggle('Pad relatif · aucun saut au premier contact',padPrefs.relative,v=>{padPrefs.relative=v;write('$pad',{...padPrefs});finish();syncPadPrefsUi();});
 const tRet=toggle('Pad · revenir au départ au relâchement',padPrefs.returnOnRelease,v=>{padPrefs.returnOnRelease=v;write('$pad',{...padPrefs});finish();syncPadPrefsUi();});
 relCheck=tRel.input;retCheck=tRet.input;
 function syncPadPrefsUi(){
  relChip.classList.toggle('on',padPrefs.relative);relChip.setAttribute('aria-pressed',String(padPrefs.relative));
  retChip.classList.toggle('on',padPrefs.returnOnRelease);retChip.setAttribute('aria-pressed',String(padPrefs.returnOnRelease));
  if(relCheck)relCheck.checked=padPrefs.relative;
  if(retCheck)retCheck.checked=padPrefs.returnOnRelease;
 }
 profileBox.append(tInv.el,tPick.el,tRel.el,tRet.el);

 const used=new Set([macros.expression,macros.nuance,macros.timbre]);
 const extraTargets=targets.filter(c=>c.id[0]!=='$'&&!used.has(c.id));
 const other=extraTargets.length?el('details',{},el('summary',{},'Autres commandes du preset ('+extraTargets.length+')'),...extraTargets.map(c=>drawerRow(c.label,c.id))):null;

 const facts=bankExpressionFacts(instrument,meta);
 const sourceBox=el('details',{},el('summary',{},'Ce que permet cette banque'),el('p',{class:'fine'},facts.status),el('p',{class:'fine'},facts.transition),el('p',{class:'fine'},facts.release),el('p',{class:'fine'},facts.effects));
 for(const issue of facts.issues)sourceBox.append(el('p',{class:'fine'},issue));
 for(const c of targets.filter(c=>c.id[0]!=='$'))sourceBox.append(el('p',{class:'fine'},c.label+' · '+(c.held?'agit pendant la tenue':'prochaines notes uniquement')+(c.cc!==undefined?' · CC'+c.cc:'')));
 if(instrument.unsupportedCC?.length)sourceBox.append(el('p',{class:'fine'},'CC '+instrument.unsupportedCC.join(', ')+' indisponible · aucun effet substitué.'));

 // 2 open, unobstructed performance zones (XY Pad + 4 tactile Faders)
 const zoneXy=el('div',{class:'live-zone live-zone-xy','data-pane':'0'},pad,padFoot);
 const zoneFaders=el('div',{class:'live-zone live-zone-faders','data-pane':'1'},fadersDeck);
 const deck=el('div',{class:'live-deck'},zoneXy,zoneFaders);

 // Articulations & 3 Scene Positions
 const stageBackBtn=el('button',{type:'button',class:'btn small live-back-pad',onclick:()=>returnToPad()},'← Retour au Pad');
 const zoneStage=el('div',{class:'live-zone live-zone-stage live-stage-bar','data-pane':'2'},
  el('div',{class:'live-overlay-bar live-stage-head'},el('b',{},'Articulations & Positions'),stageBackBtn),
  artList.length?el('div',{class:'live-stage-group live-stage-arts'},el('span',{class:'live-zone-label'},'Art.'),arts):null,
  el('div',{class:'live-stage-group live-stage-slots'},el('span',{class:'live-zone-label'},'Pos.'),slots)
 );

 const drawerBackBtn=el('button',{type:'button',class:'btn small primary live-back-pad',onclick:()=>returnToPad()},'← Retour au Pad');
 settingsDrawer.append(...[
  el('div',{class:'live-overlay-bar'},el('b',{},'Réglages du jeu live'),drawerBackBtn),
  ready,midiLearnRow,profileBox,other,sourceBox,
  el('small',{class:'live-help'},'● enregistre émotion, expression et mélanges avec les notes. Pédale : « Tenir les notes » du clavier.')
 ].filter(Boolean));

 // Mobile/compact tab selector (hidden by CSS on wide tablet deck)
 const tabs=el('nav',{class:'live-tabs','aria-label':'Sections du jeu live'});
 const panes=[zoneXy,zoneFaders,zoneStage];
 let activePane=Math.max(0,Math.min(2,Number.isFinite(+pane)?+pane:0));

 const stageBtn=el('button',{type:'button',class:'btn small live-stage-btn','aria-label':'Articulations et positions','aria-expanded':'false',onclick:()=>{
  const next=!stageOpen;
  closeOverlays();
  if(next){
   stageOpen=true;
   root.classList.toggle('live-stage-open',true);
   stageBtn.classList.toggle('on',true);
   stageBtn.setAttribute('aria-expanded','true');
  }
  refreshEmotionButtons();
 }},'Artic. / Pos.');

 const settingsBtn=el('button',{type:'button',class:'btn small live-settings-btn','aria-label':'Réglages du jeu live','aria-expanded':'false','aria-pressed':'false',onclick:()=>{
  const next=!settingsOpen;
  closeOverlays();
  if(next){
   settingsOpen=true;
   settingsDrawer.hidden=false;
   deck.classList.toggle('dimmed',true);
   settingsBtn.classList.toggle('on',true);
   settingsBtn.setAttribute('aria-expanded','true');
   settingsBtn.setAttribute('aria-pressed','true');
  }
  refreshEmotionButtons();
 }},'⚙ Réglages');

 function closeOverlays(){
  if(settingsOpen){
   settingsOpen=false;
   settingsDrawer.hidden=true;
   deck.classList.toggle('dimmed',false);
   settingsBtn.classList.toggle('on',false);
   settingsBtn.setAttribute('aria-expanded','false');
   settingsBtn.setAttribute('aria-pressed','false');
  }
  if(stageOpen){
   stageOpen=false;
   root.classList.toggle('live-stage-open',false);
   stageBtn.classList.toggle('on',false);
   stageBtn.setAttribute('aria-expanded','false');
  }
 }

 const selectPane=i=>{
  closeOverlays();
  cancelDrag();
  activePane=Math.max(0,Math.min(2,i|0));
  root.setAttribute('data-pane',String(activePane));
  panes.forEach((p,j)=>p.classList.toggle('pane-active',j===activePane));
  [...tabs.children].forEach((b,j)=>{b.classList.toggle('on',j===activePane);b.setAttribute('aria-pressed',String(j===activePane));});
  onPane?.(activePane);
  refreshEmotionButtons();
 };
 const returnToPad=()=>{selectPane(0);};

 ['Pad XY','Curseurs','Artic. / Pos.'].forEach((label,i)=>tabs.append(el('button',{type:'button',class:'btn small',onclick:()=>selectPane(i)},label)));

 // 1-tap Pad Émotion button: closes any drawer/popover, assigns Y=$emotion, and returns directly to Pad XY
 const emoPadBtn=el('button',{type:'button',class:'live-chip live-emo-pad-btn','aria-label':'Pad Émotion',title:'Revenir immédiatement sur le Pad Émotion (Y = Émotion)',onclick:()=>{
  cancelMorph();cancelAnimationFrame(returnFrame);
  if(liveState(track()).emotionBypass)write('$emotionBypass',false);
  if(axes.y!=='$emotion'){
   if(axes.x==='$emotion')axes.x=macros.expression&&macros.expression!=='$emotion'?macros.expression:'$gain';
   axes.y='$emotion';
   write('$axes',{...axes});
   if(axisSelects.x)axisSelects.x.value=axes.x;
   if(axisSelects.y)axisSelects.y.value=axes.y;
  }
  finish();
  selectPane(0);
  refreshValues();
  status.textContent='Pad Émotion prêt · glisse vers le haut pour ouvrir l’expression';
 }},'✦ Pad Émotion');

 const emoBar=el('div',{class:'live-emo-bar'},
  emoToggle,
  sceneSel,
  frissonBtn,
  emoPadBtn,
  emoSlider
 );

 const rec=el('button',{type:'button',class:'btn small live-rec-btn','aria-label':'Enregistrer les gestes live',onclick:onRecord},'● Gestes');
 const layoutBtn=onLayout?el('button',{type:'button',class:'btn small live-layout-btn','aria-label':'Changer la disposition du jeu live',onclick:()=>onLayout()},layout==='deck'?'⇄ Côté':'⇅ Console'):null;
 const fullBtn=onFull?el('button',{type:'button',class:'btn small live-full-btn','aria-label':'Plein écran du jeu live',onclick:()=>onFull(!full)},full?'↙ Réduire':'⤢ Plein écran'):null;

 const header=el('header',{class:'live-head'},
  el('div',{class:'live-head-left'},el('span',{class:'live-badge'},el('i'),el('b',{},'Jeu live')),status),
  el('div',{class:'live-head-actions'},rec,stageBtn,layoutBtn,fullBtn,settingsBtn)
 );

 root.append(header,emoBar,tabs,deck,zoneStage,settingsDrawer);
 selectPane(activePane);

 function refreshEmotionButtons(){
  const s=liveState(track());
  const emoActive=!s.emotionBypass;
  emoOn.checked=emoActive;
  emoBar.classList.toggle('is-bypass',!emoActive);
  sceneSel.value=sceneKey(s.scene);
  const frOn=s.frisson!==false;
  frissonBtn.classList.toggle('on',frOn);
  frissonBtn.setAttribute('aria-pressed',String(frOn));
  const onEmoPad=emoActive&&(axes.x==='$emotion'||axes.y==='$emotion')&&activePane===0&&!settingsOpen&&!stageOpen;
  emoPadBtn.classList.toggle('on',onEmoPad);
  emoPadBtn.setAttribute('aria-pressed',String(onEmoPad));
  pad.classList.toggle('is-emotion',emoActive&&(axes.x==='$emotion'||axes.y==='$emotion'));
 }

 function refreshValues(){
  for(const r of rows.values()){
   const target=r.target,v=value(target),pct=Math.round(v*100);
   r.input.value=String(v);
   r.out.textContent=target==='$velocity'&&liveState(track()).velocity==null?'Clavier':pct+' %';
   if(r.fill)r.fill.style.height=(v*100)+'%';
   if(r.thumb)r.thumb.style.bottom='calc('+(v*100)+'% - 9px)';
  }
  const vx=value(axes.x),vy=value(axes.y);
  const px=(vx*100)+'%',py=(vy*100)+'%';
  dot.style.left=px;dot.style.bottom=py;
  crossH.style.bottom=py;crossV.style.left=px;
  hudY.textContent='Y ↑ '+targetLabel(axes.y)+' · '+Math.round(vy*100)+' %';
  hudX.textContent='X → '+targetLabel(axes.x)+' · '+Math.round(vx*100)+' %';
  rec.classList.toggle('on',isRecording());
  refreshEmotionButtons();
 }

 root.setLayout=next=>{
  closeOverlays();
  cancelDrag();
  root.setAttribute('data-layout',next);
  root.classList.toggle('live-layout-deck',next==='deck');
  root.classList.toggle('live-layout-side',next==='side');
  if(layoutBtn)layoutBtn.textContent=next==='deck'?'⇄ Côté':'⇅ Console';
  selectPane(activePane);
 };
 root.selectPane=selectPane;
 root.returnToPad=returnToPad;

 root.midi=msg=>{
  if(msg.type!=='cc'||msg.cc===64||msg.cc>=120)return false;
  if(pending){
   const routes={...(liveState(track()).routes||{})};
   for(const cc in routes)if(routes[cc]===pending)delete routes[cc];
   routes[msg.cc]=pending;write('$routes',routes);
   status.textContent='CC'+msg.cc+' → '+targetLabel(pending);
   pending=null;refreshMidiButtons();finish();return true;
  }
  const target=liveState(track()).routes?.[msg.cc],bound=exists(target)?[target]:targets.filter(c=>c.cc===msg.cc).map(c=>c.id);
  if(!bound.length&&(msg.cc===11||msg.cc===1)&&!instrument.unsupportedCC?.includes(msg.cc))bound.push(macros.expression);
  if(!bound.length){if(msg.cc===1&&!macros.nuance){status.textContent='Nuance au déclenchement : utilise la vélocité.';return true;}return false;}
  for(const key of bound){
   const v=key===macros.expression?mapExpression(msg.val,profile):unit(msg.val),id=msg.cc+':'+key,old=pickup.get(id),current=value(key);
   const ready=!profile.pickup||midiPickup(old?.value,v,current,old?.latched&&Math.abs(current-old?.output)<.04);
   pickup.set(id,{value:v,latched:ready,output:ready?v:current});
   if(ready)set(key,v);else status.textContent='Rejoins '+Math.round(current*100)+' % · '+targetLabel(key);
  }
  clearTimeout(midiCommit);midiCommit=setTimeout(finish,180);return true;
 };
 root.refresh=refreshValues;
 root.cancel=()=>{pending=null;refreshMidiButtons();cancelAnimationFrame(returnFrame);cancelDrag();closeOverlays();cancelMorph();clearTimeout(midiCommit);finish();};
 root.destroy=()=>{clearTimeout(midiCommit);cancelMorph();cancelAnimationFrame(frame);cancelAnimationFrame(returnFrame);dead=true;pending=null;};
 drawSlots();refreshValues();return root;
}
