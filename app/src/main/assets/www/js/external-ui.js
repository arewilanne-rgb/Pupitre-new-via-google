import {h,sheet,toast,bridge} from './ui.js';
import {transport} from './audio.js';
import {installedPacks} from './packs.js';
import {EXTERNAL_INSTRUMENTS} from './external-catalog.js';
import {FREE_CATEGORIES,FREE_DISCOVERIES} from './free-instruments.js';
import {externalSource} from './external-archive.js';
import {analyseExternalPreset,guessExternalRows,externalRowsProgram,importExternalProgram,importExternalCapture} from './external-import.js';
import {capturePlan,captureMidi,captureInstructions,validateCapturePlan} from './external-capture.js';
import {zipBlob} from './zip-write.js';
import {saveBlob} from './file-export.js';
const mb=n=>(n/1048576).toFixed(1)+' Mo';
const field=(title,input)=>h('label',{class:'external-field'},h('span',{},title),input);
const number=(label,value,min,max,step=1)=>h('input',{class:'field',type:'number',value,min,max,step,'aria-label':label});

function authorSummaryBox(result){
 const lines=[];
 const ctls=result.controls||[];
 if(ctls.length){
  const ccList=ctls.filter(c=>c.cc!=null).map(c=>'CC'+c.cc+' ('+c.label.replace(/\s*·\s*CC\d+$/i,'')+')');
  const sampleLabels=ctls.slice(0,6).map(c=>c.label).join(', ')+(ctls.length>6?'…':'');
  lines.push('Commandes auteur ('+ctls.length+') : '+sampleLabels+(ccList.length?' · Molettes : '+ccList.slice(0,4).join(', '):''));
 }
 const fx=(result.fx||[]).filter(e=>e.type!=='other');
 if(fx.length||result.buses?.length){
  const parts=[];
  if(result.buses?.length)parts.push(result.buses.length+' bus de micros');
  const conv=fx.filter(e=>e.type==='conv');
  if(conv.length)parts.push(conv.some(e=>e.irOptions)?'réverbération IR + menu de salles':'réverbération à réponse impulsionnelle');
  if(fx.some(e=>e.type==='reverb'))parts.push('réverbération auteur');
  if(fx.some(e=>e.type==='delay'))parts.push('écho auteur');
  if(fx.some(e=>e.type==='lp'))parts.push('filtre passe-bas');
  lines.push('Effets & routage auteur : '+parts.join(', '));
 }
 if(result.ui?.controls?.length)lines.push('Interface auteur : '+result.ui.controls.length+' commande(s) placée(s)'+(result.ui.bgImage?' avec fond graphique':''));
 const ignored=result.fidelity?.ignored||[];
 if(ignored.length)lines.push('Non reproduit ('+ignored.length+') : '+ignored.slice(0,3).join(' ; ')+(ignored.length>3?'…':''));
 if(!lines.length)return null;
 return h('div',{class:'external-compat'},h('b',{},'Paramètres auteur détectés'),...lines.map(t=>h('p',{class:'fine'},t)));
}

export function openExternalInstruments(onInstalled=()=>{}){
 sheet('Instruments externes',body=>{
  const freeAll=EXTERNAL_INSTRUMENTS.filter(p=>p.price==='free');
  const paid=EXTERNAL_INSTRUMENTS.filter(p=>p.price==='paid');
  let activeCat='all';
  body.append(
   h('p',{class:'sheet-text'},freeAll.length+' banques gratuites sélectionnées (cinéma, cordes, voix, pianos feutrés, cuivres, percussions et rares) : télécharge la version Decent Sampler ou SFZ sur le site officiel, puis importe son archive ZIP ou .dslibrary ici.'),
   h('p',{class:'fine'},'Paramètres auteur vérifiés : Pupitre conserve les commandes auteur compatibles (CC1/CC11, filtres, enveloppes, couches, vibrato, micros), les effets (réverbération/IR, écho) et l’interface auteur quand le preset les fournit. Les écarts éventuels sont affichés avant l’installation.')
  );
  const filters=h('div',{class:'external-filters',role:'tablist','aria-label':'Filtrer les instruments gratuits'});
  const cards=h('div',{class:'external-cards'});
  function card(p){
   const count=installedPacks().filter(b=>b.externalImport?.profileId===p.id).length;
   const catLabel=FREE_CATEGORIES.find(c=>c.id===p.category)?.label;
   return h('section',{class:'external-card',dataset:{profile:p.id}},
    h('b',{},p.name),
    h('div',{class:'external-card-meta'},
     h('span',{class:'external-price '+p.price},p.price==='free'?'Gratuit · 0 €':'Payant · éditeur'),
     catLabel?h('span',{class:'fine'},catLabel):null
    ),
    h('span',{class:'fine'},p.maker+(count?' · '+count+' import(s) installé(s)':' · Sons à importer')),
    p.formats?h('span',{class:'fine'},'Format : '+p.formats.join(' / ')):null,
    h('p',{class:'fine'},p.help),
    h('a',{href:p.url,class:'external-link'},p.price==='free'?'Télécharger gratuitement sur le site officiel':'Voir le produit payant'),
    h('button',{class:'btn',onclick:()=>openExternalImport(p,()=>{renderCards();paidBox.replaceChildren(...paid.map(card));onInstalled();})},'Importer '+p.name)
   );
  }
  function renderFilters(){
   filters.replaceChildren(...FREE_CATEGORIES.map(c=>{
    const n=c.id==='all'?freeAll.length:freeAll.filter(p=>p.category===c.id).length;
    return h('button',{
     class:'external-filter'+(activeCat===c.id?' on':''),
     role:'tab',
     'aria-selected':activeCat===c.id?'true':'false',
     onclick:()=>{activeCat=c.id;renderFilters();renderCards();}
    },c.label+' ('+n+')');
   }));
  }
  function renderCards(){
   const shown=activeCat==='all'?freeAll:freeAll.filter(p=>p.category===activeCat);
   cards.replaceChildren(...shown.map(card));
  }
  renderFilters();renderCards();
  body.append(filters,cards);
  const extraDiscoveries=FREE_DISCOVERIES.filter(d=>!d.prepared);
  const discoveries=h('details',{class:'external-discoveries'},h('summary',{},'Autres pistes gratuites à découvrir ('+extraDiscoveries.length+')'),h('p',{class:'fine'},'Pistes complémentaires à essayer via l’import général SFZ / Decent Sampler ; leurs archives n’ont pas encore été validées individuellement dans Pupitre.'));
  for(const p of extraDiscoveries)discoveries.append(h('div',{class:'external-discovery'},h('a',{href:p.url},p.name),h('span',{class:'fine'},p.sound+' · '+p.formats)));
  const paidBox=h('div',{class:'external-cards'});paidBox.append(...paid.map(card));
  body.append(discoveries,h('details',{class:'external-paid'},h('summary',{},'Voir les '+paid.length+' instruments payants précédents'),h('p',{class:'fine'},'Ces produits nécessitent un achat ou une licence déjà possédée. Leurs fiches restent disponibles pour tes imports existants.'),paidBox));
 });
}

function openExternalImport(profile,onInstalled){
 let controller=null,disposed=false,busy=false;
 sheet(profile.name,(body)=>{
  const status=h('p',{class:'external-status fine',role:'status','aria-live':'polite'}),progress=h('progress',{max:1,value:0,'aria-label':'Progression de l’import',hidden:true}),cancel=h('button',{class:'btn ghost',hidden:true,onclick:()=>controller?.abort()},'Annuler l’import');
  const name=h('input',{class:'field',value:profile.name,'aria-label':'Nom du nouvel instrument',maxlength:90});
  const route=h('select',{class:'field','aria-label':'Méthode d’ajout'},h('option',{value:'preset'},'Preset DSPRESET / SFZ'),h('option',{value:'samples'},'WAV / FLAC accessibles'),h('option',{value:'capture'},'Rendu WAV + plan MIDI'));route.value=profile.route;
  const panel=h('div',{class:'external-workspace'});
  const controls=[];const lock=()=>{for(const el of controls)el.disabled=busy;route.disabled=busy;name.disabled=busy;};
  async function run(task,install=false){if(busy)return;if(transport.playing){status.textContent='Arrête la lecture avant de préparer ou d’importer une banque.';return;}busy=true;lock();controller=new AbortController();progress.hidden=!install;cancel.hidden=!install;progress.value=0;status.textContent=install?'Copie des fichiers audio…':'Analyse des fichiers…';
   try{const res=await task(controller.signal,n=>{if(!disposed){progress.value=n;status.textContent='Copie des fichiers audio : '+Math.round(n*100)+' %';}});if(install)onInstalled();if(disposed)return;if(install){status.textContent=res.skipped?'Cet instrument est déjà installé.':'Instrument installé : '+res.meta.nom;toast(status.textContent);}}
   catch(e){if(!disposed)status.textContent=controller.signal.aborted?'Import annulé. Aucun instrument partiel installé.':(e.message||'Import impossible');}
   finally{busy=false;controller=null;lock();cancel.hidden=true;progress.hidden=true;}
  }
  const button=(text,action)=>{const b=h('button',{class:'btn',onclick:action},text);controls.push(b);return b;};
  function draw(){panel.replaceChildren();controls.length=0;status.textContent='';
   if(route.value==='capture'){drawCapture();return;}
   let source=null,program=null,rows=[],page=0;
   const summary=h('div',{class:'fine external-summary'}),preview=h('div'),picker=h('input',{type:'file',accept:'.zip,.dslibrary',hidden:true,'aria-label':'Archive de l’instrument'});
   const preset=h('select',{class:'field','aria-label':'Preset à importer',hidden:true});
   const variant=h('select',{class:'field','aria-label':'Variante ou articulation du preset',hidden:true});
   const install=button('Installer cet instrument',()=>run(async(signal,onProgress)=>{
    if(route.value==='samples')program=externalRowsProgram(rows);
    if(!program||!source)throw Error('Choisis et analyse les fichiers avant l’installation');
    return importExternalProgram(profile.id,source,program,{name:name.value,onProgress,signal});
   },true));install.classList.add('primary');install.hidden=true;
   async function load(files){await run(async()=>{source=await externalSource(files);program=null;variant.replaceChildren();variant.hidden=true;rows=[];preview.replaceChildren();install.hidden=true;summary.textContent=source.entries.length+' fichiers repérés. Aucun son installé pour le moment.';
    if(route.value==='preset'){const candidates=source.entries.filter(e=>/\.(dspreset|sfz)$/i.test(e.name)&&!/(^|\/)(\._|__MACOSX\/)/.test(e.name));if(!candidates.length)throw Error('Aucun DSPRESET ou SFZ trouvé. Un NKI ou plugin ne se lit pas ici : utilise les WAV accessibles ou le rendu MIDI.');preset.replaceChildren(...candidates.map(e=>h('option',{value:e.name},e.name)));preset.hidden=false;await analyse();}
   });}
   async function analyse(){if(!source)return;program=null;install.hidden=true;const result=await analyseExternalPreset(source,source.entries.find(e=>e.name===preset.value),{choiceKey:variant.value||null});
    if(result.choices){const selected=result.choiceKey||'';variant.replaceChildren(...(result.needsChoice?[h('option',{value:''},'Choisir une articulation progressive ou une variante statique')]:[]),...result.choices.map(c=>h('option',{value:c.key},c.label)));variant.value=selected;variant.hidden=false;}else{variant.replaceChildren();variant.hidden=true;}
    const compat=result.needsChoice?null:authorSummaryBox(result);
    summary.replaceChildren(...(result.needsChoice?[]:[h('p',{},result.regions.length+' régions · '+result.samples+' fichiers audio · '+mb(result.bytes))]),...(compat?[compat]:[]),...result.notices.map(n=>h('p',{},n.name+' : '+n.text)));
    if(result.needsChoice){status.textContent='Lis les différences de rendu, puis choisis une variante.';return;}
    program=result;if(result.choiceKey&&(name.value===profile.name||name.dataset.autoVariant==='true')){name.value=result.name;name.dataset.autoVariant='true';}install.textContent=result.method==='violin-experiments-progressive'?'Installer cette articulation progressive':result.choiceKey?'Installer cette variante':'Installer cet instrument';install.hidden=false;status.textContent='Vérifie les paramètres auteur ci-dessous avant de l’installer.';}
   picker.addEventListener('change',()=>{if(picker.files?.length)load([...picker.files]);picker.value='';});
   preset.addEventListener('change',()=>{variant.replaceChildren();run(analyse);});variant.addEventListener('change',()=>run(analyse));controls.push(picker,preset,variant);
   panel.append(h('p',{class:'fine'},'Sur Android, choisis un ZIP ou DSLibrary conservant les dossiers du preset et des sons. Les fichiers sont lus un par un. WAV, FLAC et AIFF PCM (converti sans perte), mono ou stéréo ; 128 Mo maximum par échantillon. Aucun allègement automatique.'),picker,button('Choisir le ZIP / DSLibrary',()=>picker.click()));
   if(!bridge){const folder=h('input',{type:'file',webkitdirectory:true,multiple:true,hidden:true,'aria-label':'Dossier audio'});folder.addEventListener('change',()=>load([...folder.files]));const multi=h('input',{type:'file',accept:'.wav,.flac,.aif,.aiff,.sfz,.dspreset',multiple:true,hidden:true,'aria-label':'Fichiers audio'});multi.addEventListener('change',()=>load([...multi.files]));controls.push(folder,multi);panel.append(folder,multi,button('Dossier sur ordinateur',()=>folder.click()),button('Fichiers sur ordinateur',()=>multi.click()));}
   panel.append(preset,variant,summary);
   if(route.value==='samples'){
    const filter=h('input',{class:'field',placeholder:'Ex. pluck/mic1/','aria-label':'Filtrer les chemins audio'}),convention=h('select',{class:'field','aria-label':'Convention des notes'},h('option',{value:'4'},'Do central : C4 = MIDI 60'),h('option',{value:'3'},'Do central : C3 = MIDI 60'));controls.push(filter,convention);
    const mapping=h('div');function drawRows(){mapping.replaceChildren();const start=page*40,shown=rows.slice(start,start+40),table=h('table',{class:'external-table'},h('thead',{},h('tr',{},...['Garder','Fichier','Note MIDI','Vélocité','Prise RR'].map(x=>h('th',{},x))))),tb=h('tbody');
     for(const r of shown){const selected=h('input',{type:'checkbox',checked:r.selected,'aria-label':'Garder '+r.samplePath}),root=number('Note MIDI '+r.samplePath,r.root??'',0,127),vel=number('Vélocité '+r.samplePath,r.velocity??'',1,127),seq=number('Prise RR '+r.samplePath,r.seq,1,64);selected.onchange=()=>r.selected=selected.checked;root.oninput=()=>r.root=root.value===''?null:+root.value;vel.oninput=()=>r.velocity=vel.value===''?null:+r.velocity;seq.oninput=()=>r.seq=+seq.value;controls.push(selected,root,vel,seq);tb.append(h('tr',{},h('td',{},selected),h('td',{class:'external-path'},r.samplePath),h('td',{},root),h('td',{},vel),h('td',{},seq)));}table.append(tb);
     mapping.append(h('p',{class:'fine'},'Notes repérées dans les noms ou l’en-tête WAV : vérifie-les. Vélocité vide = couche unique. RR : prises numérotées de 1 sans trou. Sépare les micros et articulations ayant les mêmes notes.'),h('div',{class:'external-table-scroll'},table));
     const prev=button('Précédent',()=>{page--;drawRows();}),next=button('Suivant',()=>{page++;drawRows();});prev.hidden=page===0;next.hidden=start+40>=rows.length;mapping.append(h('div',{class:'external-pages'},prev,h('span',{},(start+1)+'–'+Math.min(start+40,rows.length)+' / '+rows.length),next));
    }
    panel.append(field('Une articulation et un micro : filtre du chemin',filter),field('Convention du nom des notes',convention),button('Analyser les WAV / FLAC',()=>run(async(signal)=>{if(!source)throw Error('Choisis d’abord les fichiers');rows=await guessExternalRows(source,{filter:filter.value,middleC:+convention.value,signal});if(!rows.length)throw Error('Aucun WAV/FLAC pour ce filtre');page=0;summary.textContent=rows.length+' fichiers · '+mb(rows.reduce((a,r)=>a+r.size,0));drawRows();install.hidden=false;status.textContent='Vérifie les notes et les couches avant l’installation.';})),mapping);
   }
   panel.append(preview,install);
  }
  function drawCapture(){
   const low=number('Note grave',36,0,127),high=number('Note aiguë',84,0,127),step=number('Espacement en demi-tons',3,1,12),hold=number('Tenue en secondes',4,.1,30,.1),tail=number('Relâchement en secondes',3,.05,30,.1),rr=number('Prises par note',1,1,8),vel=h('input',{class:'field',value:'32,80,120','aria-label':'Vélocités du kit'}),offset=number('Décalage du rendu en millisecondes',0,-5000,5000);
   const planFile=h('input',{type:'file',accept:'.json,application/json','aria-label':'Plan MIDI JSON'}),waveFile=h('input',{type:'file',accept:'.wav,audio/wav','aria-label':'Rendu WAV'});controls.push(low,high,step,hold,tail,rr,vel,offset,planFile,waveFile);
   const detail=h('p',{class:'fine'}),inputs=[['Note grave (MIDI)',low],['Note aiguë (MIDI)',high],['Espacement (demi-tons)',step],['Tenue (secondes)',hold],['Relâchement (secondes)',tail],['Prises par note / nuance',rr],['Vélocités séparées par des virgules',vel]];
   panel.append(h('p',{class:'sheet-text'},'Sur ordinateur : charge ton instrument dans ton DAW, importe le MIDI à 60 BPM et exporte un WAV depuis le début du projet. Le kit inclut les consignes et le plan de découpe. Le rendu conservera le son choisi et les nuances enregistrées ; les contrôles du plugin et la tenue infinie ne sont pas transférés.'),h('div',{class:'external-grid'},...inputs.map(([label,input])=>field(label,input))),button('Exporter le kit MIDI',()=>run(async()=>{const plan=capturePlan(profile.id,{low:+low.value,high:+high.value,step:+step.value,hold:+hold.value,tail:+tail.value,roundRobins:+rr.value,velocities:vel.value.split(',').map(v=>+v.trim())});await saveBlob(await zipBlob([{name:'Pupitre-capture.mid',data:captureMidi(plan)},{name:'Pupitre-capture.json',data:JSON.stringify(plan,null,2)},{name:'LISEZ-MOI.txt',data:captureInstructions(plan)}]),'Pupitre-'+profile.id+'-kit-MIDI.zip','application/zip');detail.textContent=plan.entries.length+' prises · rendu de '+(plan.duration/60).toFixed(1)+' minutes, début à zéro avec le silence initial.';status.textContent='Kit prêt. Rends le WAV sur ordinateur, puis choisis les deux fichiers ci-dessous.';})),detail,field('1. Plan Pupitre-capture.json du kit utilisé',planFile),field('2. Rendu WAV complet',waveFile),field('Décalage connu du WAV (ms ; normalement 0)',offset),button('Installer le rendu audio',()=>run(async(signal,onProgress)=>{const pf=planFile.files?.[0],wav=waveFile.files?.[0];if(!pf||!wav)throw Error('Choisis le plan JSON et le rendu WAV');if(pf.size>2*1048576)throw Error('Plan JSON trop volumineux');const plan=validateCapturePlan(JSON.parse(await pf.text()),profile.id);return importExternalCapture(profile.id,plan,wav,{offsetSeconds:+offset.value/1000,name:name.value,signal,onProgress});},true)));
  }
  name.addEventListener('input',()=>delete name.dataset.autoVariant);route.onchange=draw;body.append(h('p',{class:'fine'},profile.help),h('a',{href:profile.url,class:'external-link'},profile.price==='free'?'Télécharger la banque gratuite — fichiers non fournis':'Produit payant — page officielle'),field('Nom dans la palette',name),field('Méthode',route),panel,progress,cancel,status);draw();
 },{onClose:()=>{disposed=true;controller?.abort();}});
}
