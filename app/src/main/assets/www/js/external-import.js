import {finalizeRegionBounds} from './import-region-bounds.js';
import {parseDecent,parseDecentXml,staticDecent,decentVariants} from './decent.js';
import {decodePresetText,coverThumb} from './decent-staged.js';
import {aiffToWav} from './aiff.js';
import {violinExperimentsProgram} from './mark-program.js';
import {parseSfz,expandSfz} from './sfz.js';
import {installStagedBank} from './packs.js';
import {externalWaveInfo} from './external-wave.js';
import {mappedRegions,guessedMapping} from './external-mapping.js';
import {externalInstrument} from './external-catalog.js';
import {findExternalEntry,resolveExternalPath} from './external-archive.js';
import {validateCapturePlan,captureRegions} from './external-capture.js';
const basename=s=>s.split('/').at(-1),base=s=>s.split('/').slice(0,-1).join('/');
const PROFILE_KIND={cordes:'strings',voix:'choir',claviers:'piano',cuivres:'brass',percu:'drum',bois:'winds',synthe:'pad'};
const profileKind=fam=>PROFILE_KIND[fam]||'ring';

export function parseStaticExternalDecent(text,{variant=null}={}){
 if(text.length>16*1048576||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Preset XML trop grand ou déclarations externes refusées');
 if(!(text.includes('Aggressive Bows')&&text.includes('Articulation'))){
  try{
   const st=staticDecent(text,{variant}),p=parseDecent(st.text);
   if(st.note)p.notices.unshift(st.note);
   const fidelity=st.fidelity?{...st.fidelity,...(st.unsupportedCC?.length?{ignored:[...st.fidelity.ignored,'Molettes CC '+st.unsupportedCC.join(', ')+' sans équivalent']}:{})}:null;
   return {
    ...p,
    format:'decent',
    removed:[],
    ...(st.controls?.length?{controls:st.controls}:{}),
    ...(st.ui?{ui:st.ui}:{}),
    ...(fidelity?{fidelity}:{}),
    ...(st.unsupportedCC?.length?{unsupportedCC:st.unsupportedCC}:{}),
    ...(st.fx?{fx:st.fx}:{}),
    ...(st.buses?{buses:st.buses}:{}),
    ...(st.polyphonic?{polyphonic:true}:{}),
    ...(st.variant?{variant:st.variant}:{})
   };
  }catch(e){}
 }
 const document=parseDecentXml(text);if(document.querySelector('parsererror')||document.documentElement.nodeName!=='DecentSampler'||document.querySelectorAll('*').length>150000)throw Error('Preset Decent Sampler invalide');
 if(document.querySelector('menu[parameterName="Articulation"]')&&text.includes('Aggressive Bows'))throw Error('Violin Experiments : utiliser le choix d’articulation dédié, sans supprimer ses bindings ni son loopCrossfade');
 const removed=[];for(const name of ['ui','effects','modulators','midi','buses']){const nodes=[...document.querySelectorAll(name)];if(nodes.length)removed.push(name);nodes.forEach(e=>e.remove());}
 for(const a of [...document.documentElement.attributes])if(!['minVersion','name'].includes(a.name))document.documentElement.removeAttribute(a.name);
 for(const el of document.querySelectorAll('[seqMode="random"]'))el.setAttribute('seqMode','round_robin');
 const bindings=[...document.querySelectorAll('binding,bindings')];if(bindings.length){removed.push('bindings');bindings.forEach(e=>e.remove());}
 const parsed=parseDecent(new XMLSerializer().serializeToString(document));
 if(removed.length)parsed.notices.push({name:'Conversion statique de secours',text:'Non reproduits : '+removed.join(', ')+'. Les valeurs audio écrites dans la cartographie sont utilisées ; les commandes et effets du lecteur d’origine n’ont pas pu être traduits pour ce preset. Choisis un autre preset ou les WAV si cet état ne convient pas.'});
 const fidelity={reproduced:['Cartographie des notes, nuances et enveloppes statiques'],approximated:[],ignored:removed.length?['Sections retirées en mode statique de secours : '+removed.join(', ')]:[]};
 return {...parsed,format:'decent',removed,fidelity};
}

async function readText(source,entry,encNotices=null){
 if(entry.size>16*1048576)throw Error('Preset texte trop volumineux');
 return decodePresetText(await (await source.read(entry)).arrayBuffer(),encNotices);
}

async function flattenIncludes(source,entry,path=[]){
 if(path.includes(entry.name)||path.length>=16)throw Error('SFZ : inclusion cyclique ou trop profonde');
 const text=await readText(source,entry);let out='';
 for(const line of text.split(/\r?\n/)){
  const m=/^\s*#include\s+"([^"]+)"/.exec(line);
  if(m){if(m[1].includes('$'))throw Error('SFZ : chemin #include avec variable non pris en charge ici');const child=findExternalEntry(source,resolveExternalPath(m[1],base(entry.name)));out+=await flattenIncludes(source,child,[...path,entry.name]);}
  else out+=line+'\n';
  if(out.length>8*1048576)throw Error('SFZ développé trop volumineux');
 }
 return out;
}

export async function analyseExternalPreset(source,entry,{choiceKey=null}={}){
 let parsed;const encNotices=[];
 if(/\.dspreset$/i.test(entry.name)){
  const text=await readText(source,entry,encNotices);
  const special=await violinExperimentsProgram(text,choiceKey);
  if(special){parsed=special;if(parsed.needsChoice)return parsed;}
  else{
   const variants=decentVariants(text);
   const selectedKey=variants.length>1?(variants.some(v=>v.key===choiceKey)?choiceKey:variants[0].key):null;
   parsed=parseStaticExternalDecent(text,{variant:selectedKey});
   if(variants.length>1){
    parsed={
     ...parsed,
     choices:variants.map(v=>({key:v.key,label:v.name})),
     choiceKey:selectedKey,
     name:(parsed.name||'Instrument Decent Sampler')+(parsed.variant?.name?' · '+parsed.variant.name:'')
    };
   }
  }
 }else if(/\.sfz$/i.test(entry.name)){
  const sf=parseSfz(await expandSfz(await flattenIncludes(source,entry)));
  const ctlCount=sf.controls?.length||0;
  const hasRelease=sf.regions.some(r=>r.trigger==='release'||r.trigger==='release_key');
  const rep=['Cartographie SFZ, nuances et prises alternées','Enveloppes et filtres de couche'];
  if(ctlCount)rep.push(ctlCount+' commande'+(ctlCount>1?'s':'')+' CC de l’auteur sur la piste ('+sf.controls.map(c=>c.label).slice(0,5).join(', ')+(ctlCount>5?'…':'')+')');
  if(hasRelease)rep.push('Sons de relâchement (trigger=release)');
  parsed={
   format:'sfz',
   name:sf.name,
   regions:sf.regions,
   ...(ctlCount?{controls:sf.controls}:{}),
   fidelity:{reproduced:rep,approximated:[],ignored:sf.ignored.slice(0,20)},
   notices:[{name:'Compatibilité SFZ',text:(ctlCount?ctlCount+' commande(s) CC conservée(s). ':'')+'Paramètres non reproduits : '+(sf.ignored.join(', ')||'aucun paramètre ignoré signalé')+'. Zones inactives dans les réglages source : '+((sf.dropped.ccOff||0)+(sf.dropped.silent||0))+'. Aucun allègement de nuances ou de prises n’est effectué.'}]
  };
 }else throw Error('Choisis une cartographie DSPRESET ou SFZ ; les NKI/NKX ne sont pas lus');

 if(encNotices.length)parsed.notices=[...(parsed.notices||[]),{name:'Encodage du preset',text:encNotices.join(' ; ')}];
 const fxBase=base(entry.name);
 const resolvedRegions=parsed.regions.map(r=>({...r,samplePath:resolveExternalPath(r.samplePath,fxBase)}));
 const regions=[],optionalMissing=[];
 const unique=new Set();
 for(const r of resolvedRegions){
  try{findExternalEntry(source,r.samplePath);regions.push(r);unique.add(r.samplePath);}
  catch(e){if(!r.optionalLayer)throw e;optionalMissing.push(r.layerName||'?');}
 }
 if(optionalMissing.length)parsed.notices=[...(parsed.notices||[]),{name:'Couches facultatives',text:'Couches de l’auteur sans leurs sons dans l’archive, non importées : '+[...new Set(optionalMissing)].join(', ')+'.'}];
 if(!regions.length)throw Error('Aucune zone audio trouvée dans l’archive pour ce preset');

 const mark=parsed.mark?{...parsed.mark,irPath:resolveExternalPath(parsed.mark.irPath,fxBase)}:null;
 if(mark)unique.add(mark.irPath);

 // Filtrage propre des IR manquantes dans les menus de salles (ex. éditions gratuites) + calcul exact du volume
 let fx=parsed.fx?parsed.fx.map(e=>({...e,...(e.irOptions?{irOptions:e.irOptions.map(q=>({...q}))}:{})})):null;
 let controls=parsed.controls?parsed.controls.map(c=>({...c})):null;
 if(fx){
  fx.forEach((e,ei)=>{
   if(e.type!=='conv')return;
   if(e.irOptions){
    const avail=e.irOptions.filter(q=>{
     const p=resolveExternalPath(q.ir,fxBase);
     try{findExternalEntry(source,p);unique.add(p);return true;}catch(_){return false;}
    });
    if(avail.length!==e.irOptions.length){
     const gone=e.irOptions.filter(q=>!avail.includes(q)).map(q=>q.name);
     parsed.notices=[...(parsed.notices||[]),{name:'Réverbération auteur',text:'Salles du menu absentes de l’archive, non proposées : '+gone.join(', ')+'.'}];
     const ci=(controls||[]).findIndex(c=>c.kind==='choice'&&c.fx?.i===ei&&c.fx?.k==='irChoice');
     if(!avail.length){delete e.irOptions;if(ci>=0)controls.splice(ci,1);return;}
     if(!avail.some(q=>q.ir===e.ir))e.ir=avail[0].ir;
     e.irOptions=avail;
     if(ci>=0){const c=controls[ci];c.options=avail.map(q=>q.name);c.d=avail.findIndex(q=>q.ir===e.ir)/Math.max(1,avail.length-1);}
    }
   }else if(e.ir){
    const p=resolveExternalPath(e.ir,fxBase);
    try{findExternalEntry(source,p);unique.add(p);}catch(_){}
   }
  });
 }

 let bytes=0;for(const path of unique)bytes+=findExternalEntry(source,path).size;
 const cleanName=parsed.name?.startsWith('Instrument ')?basename(entry.name).replace(/\.(sfz|dspreset)$/i,''):parsed.name;
 return {
  ...parsed,
  name:cleanName,
  regions,
  ...(controls?.length?{controls}:{controls:undefined}),
  ...(fx?{fx,fxBase}:{}),
  ...(mark?{mark}:{}),
  bytes,
  samples:unique.size,
  sourceName:entry.name
 };
}

export async function guessExternalRows(source,{filter='',middleC=4,onProgress=()=>{},signal=null}={}){
 const entries=source.entries.filter(e=>/\.(wav|flac)$/i.test(e.name)&&(!filter||e.name.toLowerCase().includes(filter.toLowerCase())));if(entries.length>50000)throw Error('Sélection trop grande : filtre un dossier ou une articulation');const rows=[];
 for(let i=0;i<entries.length;i++){if(signal?.aborted)throw new DOMException('Analyse annulée','AbortError');const e=entries[i],row=guessedMapping(e,middleC);if(row.root==null){const info=await externalWaveInfo(await source.read(e));if(info.root!=null)row.root=info.root;}rows.push({...row,size:e.size});if(i%10===0){onProgress(i/Math.max(1,entries.length));await new Promise(r=>setTimeout(r,0));}}
 return rows;
}

async function checkQuota(bytes){try{const s=await navigator.storage?.estimate?.();if(s&&Number.isFinite(s.quota)&&Number.isFinite(s.usage)&&bytes+16*1048576>s.quota-s.usage)throw Error('Stockage insuffisant pour cette sélection ('+(bytes/1073741824).toFixed(2)+' Gio). Choisis un preset, une articulation ou un micro moins volumineux. Aucun son n’a été supprimé pour réduire la banque.');}catch(e){if(e.message.startsWith('Stockage insuffisant'))throw e;}}

export async function importExternalProgram(profileId,source,program,{name='',onProgress=()=>{},signal=null}={}){
 const profile=externalInstrument(profileId),regions=program.regions.map(r=>({...r}));
 if(!regions.length||regions.length>50000)throw Error('De 1 à 50000 zones sont requises');
 const unique=new Set(regions.map(r=>r.samplePath));
 if(program.mark)unique.add(program.mark.irPath);
 const fxBase=program.fxBase??(program.sourceName?base(program.sourceName):'');
 if(program.fx){
  for(const e of program.fx){
   if(e.type!=='conv')continue;
   if(e.irOptions)for(const q of e.irOptions){const p=resolveExternalPath(q.ir,fxBase);try{findExternalEntry(source,p);unique.add(p);}catch(_){}}
   else if(e.ir){const p=resolveExternalPath(e.ir,fxBase);try{findExternalEntry(source,p);unique.add(p);}catch(_){}}
  }
 }
 let total=0;for(const path of unique)total+=findExternalEntry(source,path).size;await checkQuota(total);
 const notices=[...(program.notices||[])];
 return installStagedBank(async({id,stage,aborted})=>{
  const ident=id+'_i0',out=[],seen=new Map(),label=(name.trim()||profile.name+' · '+program.name).slice(0,100);let byteCount=0;
  for(let i=0;i<regions.length;i++){
   aborted();const original=regions[i],entry=findExternalEntry(source,original.samplePath),key=ident+'/r'+i;let saved=seen.get(entry.name),info,stored;
   if(saved){info=saved.info;stored=await stage(key,null,saved.key);}
   else{
    let blob=await source.read(entry);
    if(/\.aiff?$/i.test(entry.name)){const converted=aiffToWav(await blob.arrayBuffer());if(!converted)throw Error('AIFF PCM requis : '+entry.name);blob=new Blob([converted.bytes]);}
    info=await externalWaveInfo(blob);if(info.frames/info.sampleRate>600)throw Error('Dix minutes maximum par échantillon : '+entry.name);
    stored=await stage(key,blob);saved={key,info};seen.set(entry.name,saved);byteCount+=blob.size;
   }
   const r={...original,id:'r'+i,file:ident+'/r'+i+'.'+info.format,frames:info.frames,sampleRate:info.sampleRate,channels:info.channels,bitDepth:info.bitDepth,sha256:stored.sha,...(info.dataPadding?{wavPadding:info.dataPadding}:{})};delete r.samplePath;delete r.originalPath;
   if(r.decentImport){r.sampleDelay=(r.sampleDelay||0)+(r.sampleDelayFrames||0)/info.sampleRate;delete r.sampleDelayFrames;delete r.decentImport;if(r.loopMode.startsWith('loop_')){r.loopStart??=info.loopStart??0;r.loopEnd??=info.loopEnd??info.frames;}}
   if(!r.loopExplicit&&info.loopStart!=null){r.loopStart=info.loopStart;r.loopEnd=info.loopEnd;r.loopMode='loop_continuous';}
   finalizeRegionBounds(r,info,entry.name,notices);
   out.push(r);onProgress((i+1)/regions.length*.9);await new Promise(r=>setTimeout(r,0));
  }
  const keys=[...new Set(out.map(r=>r.root))].sort((a,b)=>a-b);
  const lo=Math.min(...out.map(r=>r.lokey)),hi=Math.max(...out.map(r=>r.hikey));
  const arts=[...new Set(out.map(r=>r.art))].filter(a=>a!=='sus'&&a!=='__ir');

  let mark=null;
  if(program.mark){
   const e=findExternalEntry(source,program.mark.irPath);let blob=await source.read(e);
   if(/\.aiff?$/i.test(e.name)){const conv=aiffToWav(await blob.arrayBuffer());if(!conv)throw Error('Réponse AIFF non prise en charge : '+e.name);blob=new Blob([conv.bytes]);}
   const info=await externalWaveInfo(blob);aborted();const key=ident+'/r'+out.length,stored=await stage(key,blob),irId='r'+out.length;byteCount+=blob.size;
   out.push({id:irId,file:ident+'/'+irId+'.'+info.format,frames:info.frames,sampleRate:info.sampleRate,channels:info.channels,bitDepth:info.bitDepth,sha256:stored.sha,root:0,lokey:0,hikey:0,lovel:0,hivel:127,art:'__ir',seq:1,attack:.001,release:.05,hold:0,decay:0,delay:0,sustain:1,tune:0,volume:0,pan:0,offset:0,end:null,loopMode:'one_shot',loopStart:0,loopEnd:0});
   const {irPath,...settings}=program.mark;mark={...settings,irId};
  }

  let controls=program.controls?program.controls.map(c=>({...c})):null;
  let dfx=null;
  if(program.fx&&!mark){
   const chain=[];
   const saveIR=async relPath=>{
    const irPath=resolveExternalPath(relPath,fxBase);aborted();
    let entry;try{entry=findExternalEntry(source,irPath);}catch(_){const missing=Error('Réponse impulsionnelle de la banque absente : '+irPath);missing.irMissing=true;throw missing;}
    const key=ident+'/r'+out.length;let saved=seen.get('ir:'+entry.name),stored;
    if(saved)stored=await stage(key,null,saved.key);
    else{
     let blob=await source.read(entry);
     if(/\.aiff?$/i.test(entry.name)){const conv=aiffToWav(await blob.arrayBuffer());if(!conv)throw Error('Réponse AIFF non prise en charge : '+entry.name);blob=new Blob([conv.bytes]);}
     if(blob.size>32*1048576)throw Error('Réponse impulsionnelle de plus de 32 Mio : '+entry.name);
     const info=await externalWaveInfo(blob);stored=await stage(key,blob);saved={key,info};seen.set('ir:'+entry.name,saved);byteCount+=blob.size;
    }
    const info=saved.info,irId='r'+out.length;
    out.push({id:irId,file:ident+'/'+irId+'.'+info.format,frames:info.frames,sampleRate:info.sampleRate,channels:info.channels,bitDepth:info.bitDepth,sha256:stored.sha,root:0,lokey:0,hikey:0,lovel:0,hivel:0,art:'__ir',seq:1,attack:.001,release:.05,hold:0,decay:0,delay:0,sustain:1,tune:0,volume:0,pan:0,offset:0,end:null,loopMode:'one_shot',loopStart:0,loopEnd:0});
    return irId;
   };
   for(const e of program.fx){
    if(e.type!=='conv'){chain.push(e);continue;}
    if(e.irOptions){
     const options=[],missing=[];let index=-1;
     for(const q of e.irOptions){
      try{options.push({name:q.name,irId:await saveIR(q.ir)});if(q.ir===e.ir)index=options.length-1;}
      catch(error){if(error.name==='AbortError'||!error.irMissing)throw error;missing.push(q.name);}
     }
     if(missing.length)notices.push({name:'Réverbération auteur',text:'Salles du menu absentes de l’archive, non proposées : '+missing.join(', ')+'.'});
     const ctl=(controls||[]).find(c=>c.kind==='choice'&&c.fx?.i===chain.length&&c.fx?.k==='irChoice');
     if(missing.length&&ctl){if(options.length){ctl.options=options.map(o=>o.name);ctl.d=Math.max(0,index)/Math.max(1,options.length-1);}else controls=controls.filter(c=>c!==ctl);}
     if(!options.length)chain.push({type:'other',name:'convolution'});
     else chain.push({type:'conv',mix:e.mix,irId:options[Math.max(0,index)].irId,irOptions:options,...(e.send!=null?{send:e.send}:{})});
    }else{
     try{chain.push({type:'conv',mix:e.mix,irId:await saveIR(e.ir),...(e.send!=null?{send:e.send}:{})});}
     catch(error){if(error.name==='AbortError'||!error.irMissing)throw error;chain.push({type:'other',name:'convolution'});notices.push({name:'Réverbération auteur',text:error.message});}
    }
   }
   if(program.buses||chain.some(e=>e.type!=='other'))dfx={version:1,chain,...(chain.some(e=>e.irOptions)?{preserveAuthorIR:true}:{}),...(program.buses?{buses:program.buses}:{})};
  }

  let ui=program.ui?{...program.ui}:null;
  if(ui){
   ui.controls=ui.controls.filter(q=>(controls||[]).some(c=>c.id===q.id));
   if(!ui.controls.length)ui=null;
  }
  if(ui?.bgImage){
   const bgPath=resolveExternalPath(ui.bgImage,fxBase);delete ui.bgImage;
   try{
    const imgEntry=findExternalEntry(source,bgPath);
    if(imgEntry.size<=16*1048576){const cover=await coverThumb(await source.read(imgEntry));if(cover)ui.cover=cover;}
   }catch(e){if(e.name==='AbortError')throw e;}
  }

  const hasRelease=out.some(r=>r.trigger==='release'||r.trigger==='release_key');
  const fam=profile.fam||'rares';
  const instDesc={
   id:ident,sample:ident,nom:label,court:label.slice(0,12),
   fam,...(profile.fam?{}:{cinematic:'Sound Design'}),
   range:[lo,hi],comfort:[lo,hi],weight:1,preset:'piano',gm:0,pan:0,arts,
   source:profile.maker,license:'Import utilisateur : licence de la source',
   role:'Instrument externe importé ; paramètres auteur et limites détaillés dans Source · qualité',
   ...(controls?.length?{controls}:{}),
   ...(program.unsupportedCC?.length?{unsupportedCC:program.unsupportedCC}:{}),
   ...(program.fidelity?{fidelity:program.fidelity}:{}),
   ...(ui?{ui}:{})
  };
  const manifestEntry={
   ...(program.format?{reader:{version:1,format:program.format}}:{}),
   bytes:byteCount,keys,regions:out,mapped:true,
   ...(hasRelease?{releaseTriggerVersion:1}:{}),
   defaultArt:out.find(r=>r.keyswitch===r.swDefault&&r.keyswitch!==undefined)?.art||out[0].art,
   ...(mark?{mark}:{}),
   ...(dfx?{dfx}:{}),
   format:'mixed',maxTranspose:127,source:profile.maker,license:'Import utilisateur : licence de la source',
   profile:{kind:mark?'strings':profileKind(profile.fam),att:.001,rel:.05,lvl:.55}
  };
  const minEngine=dfx||controls?.length||ui||program.format?'3.29.24':(mark||out.some(r=>r.loopCrossfade)?'3.25.5':'3.14.0');
  onProgress(1);
  return {
   id,format:'pupitre-pack',version:3,minimumEngine:minEngine,nom:label,
   description:'Import personnel de '+profile.maker+' ; paramètres auteur compatibles (commandes, effets, interface) et fichiers audio conservés.',
   externalImport:{profileId,method:program.method||'static-map',source:program.sourceName||source.label,at:new Date().toISOString(),reader:'3.29.28',regions:out.length,samples:seen.size},
   notices,instruments:[instDesc],manifest:{[ident]:manifestEntry}
  };
 },onProgress,signal);
}

export function externalRowsProgram(rows,options={}){return {name:'sélection WAV',method:'wav-map',regions:mappedRegions(rows,options),notices:[{name:'Cartographie WAV vérifiée',text:'Notes et nuances confirmées dans l’assistant ; aucune détection automatique de hauteur à l’oreille. Seules les prises choisies sont importées ; aucune réduction supplémentaire ni normalisation.'}]};}
export async function importExternalCapture(profileId,planValue,blob,{offsetSeconds=0,name='',onProgress=()=>{},signal=null}={}){
 const plan=validateCapturePlan(planValue,profileId),info=await externalWaveInfo(blob),capture=captureRegions(plan,blob,info,offsetSeconds),source={label:'Rendu personnel',entries:[...capture.parts].map(([name,b])=>({name,size:b.size})),read:async e=>capture.parts.get(e.name)},program={name:'son échantillonné',method:'rendered-capture',regions:mappedRegions(capture.regions,{low:plan.low,high:plan.high,velocityTrack:0,release:.15}),notices:[{name:'Rendu échantillonné',text:'Prises issues d’un rendu fourni : '+plan.hold+' s de tenue et '+plan.tail+' s de relâchement enregistrés. Pas de tenue infinie ni de modulation du plugin original. Trames PCM découpées sans normalisation ni conversion de précision.'}]};return importExternalProgram(profileId,source,program,{name,onProgress,signal});
}
