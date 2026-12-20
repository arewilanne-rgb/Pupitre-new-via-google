import {readyToPlay} from './live-ready.js';
import {expressionProfile,mapExpression,midiPickup,padSettings,bankExpressionFacts} from '../bank-expression.js';
import {h} from '../ui.js';
import {ART_INFO} from '../instruments.js';
import {expressionCandidates,liveState,liveTargets,liveMacros,liveValue,liveArts,unit,liveTimbres,timbreAbsence,colorRoleName} from './live-model.js';

export function livePanel({track,instrument,meta,write,gesture,commit,onArt,onRecord,isRecording=()=>false,layout='deck',onLayout=null,full=false,onFull=null}){
 const targets=liveTargets(instrument,meta),macros=liveMacros(instrument,targets,track()),timbres=liveTimbres(targets);
 if(timbres.some(c=>c.id===liveState(track()).timbre))macros.timbre=liveState(track()).timbre;
 let dead=false,pending=null,frame=0,morph=0,morphEnd=0,activePointer=null,midiCommit=0,padOrigin=null,returnFrame=0,settingsOpen=false;
 const pickup=new Map(),rows=new Map();

 const root=h('section',{class:'live-panel live-layout-'+layout,'data-layout':layout,'aria-label':'Jeu live'});
 const status=h('p',{class:'live-status','aria-live':'polite'});
 const exists=target=>targets.some(c=>c.id===target),value=target=>liveValue(track(),target,targets);
 const targetLabel=id=>targets.find(c=>c.id===id)?.label||id;
 const set=(target,v)=>{if(dead||!exists(target))return;write(target,unit(v));gesture(target,unit(v),targets.find(c=>c.id===target)?.record);refreshValues();};
 const finish=()=>{if(!dead)commit();};
 const learn=target=>{pending=pending===target?null:target;status.textContent=pending?'Bouge un contrôleur MIDI · CC64 réservé à la pédale':'Apprentissage annulé';refreshMidiButtons();};

 // Tactile vertical/horizontal fader strip synced with accessible range input
 const faderStrip=(title,shortTitle,target)=>{
  if(!target){
   rows.delete(title);
   return h('div',{class:'live-fader-col live-unavailable'},
    h('span',{class:'live-fader-title'},shortTitle||title),
    h('div',{class:'live-fader-empty'},h('small',{},title==='Nuance / matière'?'À l’attaque : utilise Force.':'Non fourni par cette banque'))
   );
  }
  const c=targets.find(x=>x.id===target);
  const out=h('output',{class:'live-fader-val'});
  const input=h('input',{type:'range',min:0,max:1,step:.005,value:value(target),'aria-label':'Live · '+title,class:'live-fader-range'});
  const fill=h('i',{class:'live-fader-fill'});
  const thumb=h('b',{class:'live-fader-thumb'});
  const trackEl=h('div',{class:'live-fader-track',role:'presentation'},h('span',{class:'live-fader-ticks'}),fill,thumb);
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
   trackEl.classList.add('dragging');
   applyFromY(e.clientY);
  });
  trackEl.addEventListener('pointermove',e=>{if(faderPtr===e.pointerId){e.preventDefault();applyFromY(e.clientY);}});
  const endTrack=e=>{
   if(faderPtr!==e.pointerId)return;
   faderPtr=null;trackEl.classList.remove('dragging');finish();
  };
  trackEl.addEventListener('pointerup',endTrack);
  trackEl.addEventListener('pointercancel',endTrack);
  trackEl.addEventListener('lostpointercapture',endTrack);
  trackEl.addEventListener('dblclick',()=>{
   if(target==='$velocity'){write('$velocity',null);finish();refreshValues();}
   else{set(target,c.default??1);finish();}
  });
  input.addEventListener('input',()=>{cancelAnimationFrame(returnFrame);pickup.clear();cancelMorph();set(target,+input.value);});
  input.addEventListener('change',finish);input.addEventListener('pointercancel',finish);

  const metaTag=c.cc!==undefined?'CC'+c.cc:(c.held?'Tenue':'Attaque');
  const followBtn=target==='$velocity'?h('button',{type:'button',class:'live-chip',onclick:e=>{e.preventDefault();write('$velocity',null);finish();refreshValues();status.textContent='Force : suit la frappe du clavier';}},'Clavier'):null;
  rows.set(title,{target,input,out,fill,thumb,trackEl});
  return h('div',{class:'live-fader-col'},
   h('div',{class:'live-fader-head'},h('b',{class:'live-fader-title',title:c.label},shortTitle||title),out),
   trackEl,
   h('label',{class:'live-control-inline'},input),
   h('div',{class:'live-fader-foot'},h('small',{class:'live-fader-meta',title:c.label+(c.record?' · enregistrable':' · direct')},metaTag),followBtn)
  );
 };

 // Secondary compact horizontal row used inside the Settings drawer (other preset controls)
 const drawerRow=(title,target)=>{
  if(!target)return null;
  const c=targets.find(x=>x.id===target),out=h('output'),input=h('input',{type:'range',min:0,max:1,step:.005,value:value(target),'aria-label':'Live · '+title});
  input.addEventListener('input',()=>{cancelAnimationFrame(returnFrame);pickup.clear();cancelMorph();set(target,+input.value);});
  input.addEventListener('change',finish);input.addEventListener('pointercancel',finish);
  rows.set('drawer:'+title,{target,input,out});
  return h('label',{class:'live-control'},
   h('span',{},h('b',{},title),out),
   input,
   h('small',{},c.held?'Pendant la tenue':'Prochaine attaque',c.record?' · enregistrable':' · direct seulement'),
   h('button',{type:'button',class:'btn small',onclick:e=>{e.preventDefault();learn(target);}},'MIDI…')
  );
 };

 const colorBox=h('div',{class:'live-fader-slot live-color'});
 const colorChoice=timbres.length>1?h('select',{'aria-label':'Commande de couleur',class:'live-mini-select'},...timbres.map(c=>h('option',{value:c.id,selected:c.id===macros.timbre?true:null},c.label+' · '+colorRoleName[c.colorRole]))):null;
 const drawColor=()=>{
  colorBox.replaceChildren();
  rows.delete('Timbre auteur');
  if(colorChoice)colorBox.append(colorChoice);
  if(macros.timbre&&macros.timbre===macros.expression){
   colorBox.append(h('div',{class:'live-fader-col live-shared'},h('span',{class:'live-fader-title'},'Timbre'),h('div',{class:'live-fader-empty'},h('small',{},'Lié à Expression ('+targetLabel(macros.timbre)+')'))));
  } else {
   colorBox.append(faderStrip('Timbre auteur','Timbre',macros.timbre));
  }
 };
 if(colorChoice)colorChoice.addEventListener('change',()=>{cancelMorph();macros.timbre=colorChoice.value;write('$timbre',macros.timbre);finish();drawColor();drawNuance();refreshValues();});
 drawColor();

 const expressionChoices=expressionCandidates(targets);
 const exprChoice=h('select',{'aria-label':'Source de l’expression'},...expressionChoices.map(c=>h('option',{value:c.id,selected:c.id===macros.expression?true:null},c.label+(c.id==='$gain'?' · volume uniquement':' · preset'))));
 const expressionBox=h('div',{class:'live-fader-slot'});
 function drawExpression(){expressionBox.replaceChildren(faderStrip('Expression','Expression',macros.expression));}
 exprChoice.addEventListener('change',()=>{cancelMorph();pickup.clear();macros.expression=exprChoice.value;write('$expression',macros.expression);finish();drawExpression();drawColor();drawNuance();refreshValues();status.textContent='Expression : '+targetLabel(macros.expression);});
 drawExpression();

 const nuanceBox=h('div',{class:'live-fader-slot'});
 function drawNuance(){
  rows.delete('Nuance / matière');nuanceBox.replaceChildren();
  if(macros.nuance&&(macros.nuance===macros.expression||macros.nuance===macros.timbre)){
   nuanceBox.append(h('div',{class:'live-fader-col live-shared'},h('span',{class:'live-fader-title'},'Nuance'),h('div',{class:'live-fader-empty'},h('small',{},'Suit « '+targetLabel(macros.nuance)+' »'))));
  } else {
   nuanceBox.append(faderStrip('Nuance / matière','Nuance',macros.nuance));
  }
 }
 drawNuance();

 const velocityBox=h('div',{class:'live-fader-slot'},faderStrip('Force des notes','Force','$velocity'));
 const fadersDeck=h('div',{class:'live-faders-grid'},expressionBox,nuanceBox,colorBox,velocityBox);

 // XY Pad with live crosshair, axis readouts & 1-tap Relative/Return tactile chips
 let profile=expressionProfile(liveState(track()).profile),padPrefs=padSettings(liveState(track()).pad);
 const axes={...{x:macros.x||macros.nuance||macros.timbre||'$velocity',y:macros.y||macros.expression},...(liveState(track()).axes||{})};
 for(const a of ['x','y'])if(!exists(axes[a]))axes[a]=a==='x'?'$velocity':macros.expression;

 const dot=h('i',{class:'live-xy-dot'});
 const crossH=h('i',{class:'live-xy-cross-h'});
 const crossV=h('i',{class:'live-xy-cross-v'});
 const hudY=h('span',{class:'live-xy-hud live-xy-hud-y'});
 const hudX=h('span',{class:'live-xy-hud live-xy-hud-x'});
 const pad=h('div',{class:'live-xy',tabindex:0,role:'group','aria-label':'Pad XY expressif'},hudY,hudX,crossH,crossV,dot);
 const selectors=h('div',{class:'live-axis-selects'});
 for(const axis of ['x','y']){
  const select=h('select',{'aria-label':'Axe '+axis.toUpperCase()},...targets.map(c=>h('option',{value:c.id,selected:axes[axis]===c.id?true:null},c.label)));
  select.addEventListener('change',()=>{axes[axis]=select.value;write('$axes',{...axes});finish();refreshValues();});
  selectors.append(h('label',{},h('span',{},axis.toUpperCase()),select));
 }

 const relChip=h('button',{type:'button',class:'live-chip'+(padPrefs.relative?' on':''),'aria-pressed':String(padPrefs.relative),title:'Glisser depuis la valeur actuelle sans saut',onclick:()=>{padPrefs.relative=!padPrefs.relative;write('$pad',{...padPrefs});finish();syncPadPrefsUi();}},'Relatif');
 const retChip=h('button',{type:'button',class:'live-chip'+(padPrefs.returnOnRelease?' on':''),'aria-pressed':String(padPrefs.returnOnRelease),title:'Revenir à la position de départ au relâchement',onclick:()=>{padPrefs.returnOnRelease=!padPrefs.returnOnRelease;write('$pad',{...padPrefs});finish();syncPadPrefsUi();}},'Retour');
 const padFoot=h('div',{class:'live-xy-foot'},selectors,h('div',{class:'live-xy-modes'},relChip,retChip));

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
  pad.classList.add('active');
  if(!padPrefs.relative)move(e);
 });
 pad.addEventListener('pointermove',e=>{if(activePointer===e.pointerId){e.preventDefault();move(e);}});
 const up=e=>{
  if(activePointer!==e.pointerId)return;
  activePointer=null;pad.classList.remove('active');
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
 const slots=h('div',{class:'live-slots'});
 function drawSlots(){
  slots.replaceChildren();
  ['Retenu','Ouvert','Intense'].forEach((name,i)=>{
   const snap=liveState(track()).slots?.[i];
   const recallBtn=h('button',{type:'button',class:'live-slot-recall'+(snap?' saved':''),disabled:!snap,onclick:()=>{recall(snap);status.textContent='Position « '+name+' » rappelée';}},h('i',{class:'live-slot-dot'}),h('span',{},name));
   const saveBtn=h('button',{type:'button',class:'live-slot-save','aria-label':'Mémoriser '+name,title:'Mémoriser '+name,onclick:()=>{
    const values=Object.fromEntries(targets.map(c=>[c.id,c.id==='$velocity'&&liveState(track()).velocity==null?null:value(c.id)]));
    const saved=[...(liveState(track()).slots||[])];saved[i]={values};write('$slots',saved);finish();drawSlots();
    status.textContent='Position « '+name+' » mémorisée';
   }},'Mém.');
   slots.append(h('div',{class:'live-slot-pair'},recallBtn,saveBtn));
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
 const arts=h('div',{class:'live-arts'});
 for(const art of artList){
  const active=(track().art||meta?.defaultArt)===art;
  arts.append(h('button',{type:'button',class:'live-art-pad'+(active?' on':''),'data-art':art,'aria-label':'Articulation '+art,'aria-pressed':String(active),onclick:()=>{
   onArt(art);
   for(const b of arts.children){b.classList.toggle('on',b.dataset.art===art);b.setAttribute('aria-pressed',String(b.dataset.art===art));}
   status.textContent='Articulation '+(ART_INFO[art]?.nom||art);
  }},ART_INFO[art]?.nom||art));
 }

 // Collapsible Settings Drawer (keeps playing surface 100% clutter-free!)
 const saveProfile=()=>{pickup.clear();write('$profile',{...profile});finish();};
 const settingsDrawer=h('div',{class:'live-settings',hidden:true});
 const plan=readyToPlay(instrument,meta,track()),ready=h('div',{class:'live-ready'});let previousSetup=null;
 const refreshSetup=()=>{
  exprChoice.value=macros.expression;drawExpression();drawColor();drawNuance();
  for(const axis of ['x','y']){const sel=selectors.querySelector('[aria-label="Axe '+axis.toUpperCase()+'"]');if(sel)sel.value=axes[axis];}
  pickup.clear();refreshValues();
 };
 const undoReady=h('button',{type:'button',class:'btn small',hidden:true,onclick:()=>{
  if(!previousSetup)return;
  cancelMorph();macros.expression=previousSetup.expression;Object.assign(axes,previousSetup.axes);
  write('$expression',macros.expression);write('$routes',previousSetup.routes);write('$axes',{...axes});
  previousSetup=null;undoReady.hidden=true;finish();refreshSetup();status.textContent='Configuration précédente rétablie.';
 }},'Annuler la configuration');
 ready.append(
  h('b',{},'Prêt à jouer'),
  h('small',{},plan.description.join(' · ')),
  h('div',{class:'live-ready-actions'},
   h('button',{type:'button',class:'btn small primary',onclick:()=>{
    cancelMorph();cancelAnimationFrame(returnFrame);
    previousSetup={expression:macros.expression,axes:{...axes},routes:{...(liveState(track()).routes||{})}};
    macros.expression=plan.expression;Object.assign(axes,plan.axes);
    write('$expression',macros.expression);write('$routes',{...plan.routes});write('$axes',{...axes});
    finish();refreshSetup();undoReady.hidden=false;status.textContent='Commandes conseillées appliquées.';
   }},'Utiliser les commandes conseillées'),
   undoReady
  )
 );

 const midiLearnRow=h('div',{class:'live-midi-row'},h('b',{},'Apprentissage MIDI'));
 const midiButtons=[];
 function refreshMidiButtons(){
  for(const {btn,target} of midiButtons)btn.classList.toggle('on',pending===target);
 }
 const learnList=h('div',{class:'live-midi-chips'});
 for(const [lbl,tid] of [['Expression',macros.expression],['Nuance',macros.nuance],['Timbre',macros.timbre],['Force','$velocity']]){
  if(!tid)continue;
  const btn=h('button',{type:'button',class:'btn small',onclick:()=>learn(tid)},lbl+' · MIDI…');
  midiButtons.push({btn,target:tid});learnList.append(btn);
 }
 midiLearnRow.append(learnList);

 const profileBox=h('details',{open:true},h('summary',{},'Adapter mon geste MIDI & Pad'));
 profileBox.append(h('label',{class:'live-option'},'Commande principale',exprChoice));
 for(const [key,label]of [['min','Minimum MIDI'],['max','Maximum MIDI']]){
  const input=h('input',{type:'range',min:0,max:1,step:.01,value:profile[key],'aria-label':label});
  const out=h('output',{},Math.round(profile[key]*100)+' %');
  input.addEventListener('input',()=>{profile[key]=key==='min'?Math.min(+input.value,profile.max):Math.max(+input.value,profile.min);input.value=profile[key];out.textContent=Math.round(profile[key]*100)+' %';});
  input.addEventListener('change',()=>{profile=expressionProfile(profile);saveProfile();});
  profileBox.append(h('label',{class:'live-control'},h('span',{},label,out),input));
 }
 const curve=h('select',{'aria-label':'Courbe d’expression MIDI'},...['linear','gentle','direct'].map((v,i)=>h('option',{value:v,selected:profile.curve===v?true:null},['Linéaire','Progressive','Réponse rapide'][i])));
 curve.addEventListener('change',()=>{profile.curve=curve.value;saveProfile();});
 profileBox.append(h('label',{class:'live-option'},'Courbe du geste',curve));
 let relCheck=null,retCheck=null;
 const toggle=(label,checked,change)=>{const input=h('input',{type:'checkbox',checked});input.addEventListener('change',()=>change(input.checked));return {el:h('label',{class:'live-option'},input,label),input};};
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
 const other=extraTargets.length?h('details',{},h('summary',{},'Autres commandes du preset ('+extraTargets.length+')'),...extraTargets.map(c=>drawerRow(c.label,c.id))):null;

 const facts=bankExpressionFacts(instrument,meta);
 const sourceBox=h('details',{},h('summary',{},'Ce que permet cette banque'),h('p',{class:'fine'},facts.status),h('p',{class:'fine'},facts.transition),h('p',{class:'fine'},facts.release),h('p',{class:'fine'},facts.effects));
 for(const issue of facts.issues)sourceBox.append(h('p',{class:'fine'},issue));
 for(const c of targets.filter(c=>c.id[0]!=='$'))sourceBox.append(h('p',{class:'fine'},c.label+' · '+(c.held?'agit pendant la tenue':'prochaines notes uniquement')+(c.cc!==undefined?' · CC'+c.cc:'')));
 if(instrument.unsupportedCC?.length)sourceBox.append(h('p',{class:'fine'},'CC '+instrument.unsupportedCC.join(', ')+' indisponible · aucun effet substitué.'));

 settingsDrawer.append(ready,midiLearnRow,profileBox,other,sourceBox,h('small',{class:'live-help'},'● enregistre expression et mélanges avec les notes. Pédale : « Tenir les notes » du clavier.'));

 // 2 open, unobstructed performance zones (XY Pad + 4 tactile Faders) — NO crowded right sidebar!
 const zoneXy=h('div',{class:'live-zone live-zone-xy','data-pane':'0'},pad,padFoot);
 const zoneFaders=h('div',{class:'live-zone live-zone-faders','data-pane':'1'},fadersDeck);
 const deck=h('div',{class:'live-deck'},zoneXy,zoneFaders);

 // Articulations & 3 Scene Positions live in a sleek single-line horizontal strip below the deck
 // (and open as a clean popover in compact height mode so nothing crowds the faders or keyboard!)
 const zoneStage=h('div',{class:'live-zone live-zone-stage live-stage-bar','data-pane':'2'},
  artList.length?h('div',{class:'live-stage-group live-stage-arts'},h('span',{class:'live-zone-label'},'Art.'),arts):null,
  h('div',{class:'live-stage-group live-stage-slots'},h('span',{class:'live-zone-label'},'Pos.'),slots)
 );

 // Mobile/compact tab selector (hidden by CSS on wide tablet deck)
 const tabs=h('nav',{class:'live-tabs','aria-label':'Sections du jeu live'});
 const panes=[zoneXy,zoneFaders,zoneStage];
 let activePane=0;
 const selectPane=i=>{
  activePane=i;
  root.setAttribute('data-pane',String(i));
  panes.forEach((p,j)=>p.classList.toggle('pane-active',j===i));
  [...tabs.children].forEach((b,j)=>{b.classList.toggle('on',j===i);b.setAttribute('aria-pressed',String(j===i));});
 };
 ['Pad XY','Curseurs','Artic. / Pos.'].forEach((label,i)=>tabs.append(h('button',{type:'button',class:'btn small',onclick:()=>selectPane(i)},label)));

 // Compact Performance Header
 let stageOpen=false;
 const stageBtn=h('button',{type:'button',class:'btn small live-stage-btn','aria-label':'Articulations et positions','aria-expanded':'false',onclick:()=>{
  if(settingsOpen){settingsOpen=false;settingsDrawer.hidden=true;settingsBtn.classList.remove('on');settingsBtn.setAttribute('aria-expanded','false');settingsBtn.setAttribute('aria-pressed','false');}
  stageOpen=!stageOpen;
  root.classList.toggle('live-stage-open',stageOpen);
  stageBtn.classList.toggle('on',stageOpen);
  stageBtn.setAttribute('aria-expanded',String(stageOpen));
 }},'Artic. / Pos.');
 const rec=h('button',{type:'button',class:'btn small live-rec-btn','aria-label':'Enregistrer les gestes live',onclick:onRecord},'● Gestes');
 const layoutBtn=onLayout?h('button',{type:'button',class:'btn small live-layout-btn','aria-label':'Changer la disposition du jeu live',onclick:()=>onLayout()},layout==='deck'?'⇄ Côté':'⇅ Console'):null;
 const fullBtn=onFull?h('button',{type:'button',class:'btn small live-full-btn','aria-label':'Plein écran du jeu live',onclick:()=>onFull(!full)},full?'↙ Réduire':'⤢ Plein écran'):null;
 const settingsBtn=h('button',{type:'button',class:'btn small live-settings-btn','aria-label':'Réglages du jeu live','aria-expanded':'false','aria-pressed':'false',onclick:()=>{
  if(stageOpen){stageOpen=false;root.classList.remove('live-stage-open');stageBtn.classList.remove('on');stageBtn.setAttribute('aria-expanded','false');}
  settingsOpen=!settingsOpen;
  settingsDrawer.hidden=!settingsOpen;
  deck.classList.toggle('dimmed',settingsOpen);
  settingsBtn.classList.toggle('on',settingsOpen);
  settingsBtn.setAttribute('aria-expanded',String(settingsOpen));
  settingsBtn.setAttribute('aria-pressed',String(settingsOpen));
 }},'⚙ Réglages');

 const header=h('header',{class:'live-head'},
  h('div',{class:'live-head-left'},h('span',{class:'live-badge'},h('i'),h('b',{},'Jeu live')),status),
  h('div',{class:'live-head-actions'},rec,stageBtn,layoutBtn,fullBtn,settingsBtn)
 );

 root.append(header,tabs,deck,zoneStage,settingsDrawer);
 selectPane(0);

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
 }

 root.setLayout=next=>{
  root.setAttribute('data-layout',next);
  root.classList.toggle('live-layout-deck',next==='deck');
  root.classList.toggle('live-layout-side',next==='side');
  if(layoutBtn)layoutBtn.textContent=next==='deck'?'⇄ Côté':'⇅ Console';
 };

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
 root.cancel=()=>{pending=null;refreshMidiButtons();cancelAnimationFrame(returnFrame);activePointer=null;padOrigin=null;cancelMorph();clearTimeout(midiCommit);finish();};
 root.destroy=()=>{clearTimeout(midiCommit);cancelMorph();cancelAnimationFrame(frame);cancelAnimationFrame(returnFrame);dead=true;pending=null;};
 drawSlots();refreshValues();return root;
}
