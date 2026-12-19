// The same musical controls feed the live bus, sequencer and native bounce.
const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
const lin=db=>10**(db/20);
export const SCENES=Object.freeze({
 richter:['Richter','Intime, feutré, avec un vibrato tardif',.8,.34,.36,.15,.65,.1],
 nord:['Épopée nordique','Grave ample, ensemble sombre et profond',.45,.85,.77,-.44,.44,.95],
 wonder:['Émerveillement','Attaques douces, espace lumineux',.62,.65,.94,1,.45,.25],
 drama:['Tragédie','Archet tendu et glissés chantants',1,.53,.74,.3,1,.46],
 cathedral:['Cathédrale','Réflexions lointaines et longue résonance',.46,.57,1,.48,.45,.48],
 hero:['Héroïque','Attaque franche, section large et brillante',.54,.95,.6,.77,.32,.72],
 dark:['Obscurité','Matière sombre et tension dans le grave',.4,.69,.83,-1,.58,.84],
 fragile:['Fragilité','Soliste très proche et nuances délicates',.68,.22,.21,-.37,.7,.06],
 peak:['Apothéose','Grande section, scène ouverte et graves au sommet',.85,1,.98,.85,.63,1]
});
export const sceneKey=k=>Object.hasOwn(SCENES,k)?k:'richter';
export function emotionConfig(t,family){
 const l=t.live&&t.live.inst===t.inst?t.live:{};
 if(t.type==='audio'||t.freeze||l.emotionBypass)return null;
 const amount=unit(l.emotion),lane=!!t.auto?.emotion?.length;
 if(!amount&&!lane)return null;
 return {
  amount,lane,scene:sceneKey(l.scene),family:family||'autre',
  frisson:l.frisson!==false,
  frissonBass:l.frissonBass!==false,
  detached:t.legato==='off'||t.art==='stac'||t.art==='pizz',
  solo:!!t.solo,
  role:t.role||null
 };
}
export function nuance(prev,midi,at,duration,velocity,amount,scene,chord=false,ending=false,climax=0,detached=false){
 const e=unit(amount),gap=prev?at-prev.at:Infinity;
 const delta=gap>.035&&gap<1.38&&!chord&&!prev?.chord?midi-prev.midi:0;
 const connected=!detached&&!!delta&&Math.abs(delta)<=9&&at<=prev.end+.048&&gap>=.075;
 const dir=Math.tanh(delta/4),slow=unit((gap-.12)/.5),long=unit((duration-.16)/.85);
 const [, ,vib,wide,space,air,bow,bass]=SCENES[sceneKey(scene)];
 const lift=unit(.33*velocity+.26*long+.23*Math.max(0,dir)+.32*climax);
 return {amount:e,chord,delta,connected,ending,climax,slow,dir,
  glide:connected&&Math.abs(delta)<=4&&slow>.3&&bow*e>.29,
  attack:Math.max(.63,1+e*(connected?.24*bow:gap>1?.17-.34*bass:-.16*velocity)),
  release:1+e*(ending?.4*space:connected?.16:.06),
  level:lin(e*(.78*dir+.5*lift-.6*climax-.32)),
  shine:e*(.85*dir+lift*.9+air*.38),swell:e*long*(.45+.55*vib),
  depth:unit(e*(.38+.45*space+.12*wide)),octave:e*bass*climax};
}
export function joinShape(n,gap,dur,interval){
 const distance=Math.abs(interval);
 return Math.max(.009,Math.min(.094,gap*.41,dur*.45,
  (.024+.055*Math.min(.95,gap))*(1+n.amount*(distance===0?-.22:distance<=4?.3:-.1))));
}
// 5.5 (Frisson 2.0, Lot 4 item 19) : score déterministe indépendant de l'ordre des pistes.
const FAMILY_WEIGHT={cordes:.22,voix:.2,bois:.16,cuivres:.12,claviers:.06,pincees:.04,synthe:.05,autre:.05};
function frissonCandidateScore(cand){
 const {e,n,cfg,t}=cand;
 const roleBonus=t.role==='lead'?.45:t.role==='counter'?.22:t.solo?.2:0;
 const regBonus=e.midi>=55&&e.midi<=76?.22:e.midi>=48&&e.midi<=84?.1:0;
 const lineBonus=n.chord?0:.22;
 const famBonus=FAMILY_WEIGHT[cfg.family]??.05;
 const durBonus=Math.min(.18,e.dur*.08);
 return n.octave*1.6+e.vel*.35+roleBonus+regBonus+lineBonus+famBonus+durBonus;
}
// Note onsets remain absolute until the transport subtracts the region start.
// Evaluate the written score in beat order, even when clips were inserted out of order.
export function scoreEmotion(events,song,resolve,valueAt){
 const tracks=new Map(),energy=new Map(),groups=new Map();
 for(const t of song.tracks){
  if(!t.live?.emotion&&!t.auto?.emotion?.length)continue;
  const cfg=emotionConfig(t,resolve(t.inst)?.fam);
  if(cfg)tracks.set(t.id,{t,cfg});
 }
 if(!tracks.size)return events;
 const solo=song.tracks.some(t=>t.solo);
 const audible=new Set(song.tracks.filter(t=>!t.mute&&(!solo||t.solo)&&t.vol!==0).map(t=>t.id));
 for(const e of events){
  if(e.opts?.reverse||!Number.isFinite(e.midi))continue;
  const id=e.opts?.bus,bar=Math.floor(e.beat);
  if(audible.has(id))energy.set(bar,(energy.get(bar)||0)+e.vel**2*Math.min(1,e.dur+.35));
  if(!tracks.has(id))continue;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(e);
 }
 let top=.1;for(const x of energy.values())top=Math.max(top,x);
 const candidatesByBar=new Map();
 for(const [id,notes] of groups){
  const {t,cfg}=tracks.get(id);
  notes.sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
  let prev=null;
  for(let i=0;i<notes.length;i++){
   const e=notes[i],beat=e.beat,bar=Math.floor(beat);
   const v=unit(valueAt(t.auto?.emotion||[],beat,cfg.amount));
   const chord=Math.abs(notes[i-1]?.beat-e.beat)<.024||Math.abs(notes[i+1]?.beat-e.beat)<.024;
   const now=energy.get(bar)||0,prior=((energy.get(bar-1)||0)+(energy.get(bar-2)||0))*.5;
   const crest=cfg.frisson&&audible.has(id)&&bar>0?unit((now/top-.52)*2.1)*unit((now-prior)/top*2.7)*unit((e.vel-.48)*2.4):0;
   const last=!(notes[i+1]?.beat<=e.beat+e.dur+.25);
   const n=nuance(prev,e.midi,beat,e.dur,e.vel,v,cfg.scene,chord,last,crest,cfg.detached);
   e.opts.emotional=n;
   prev={midi:e.midi,at:beat,end:beat+e.dur,chord};
   if(!cfg.frissonBass||n.octave<.28||e.midi<48||e.midi>93||e.dur<.4||e.opts.layer?.length||e.opts.stac||e.opts.pizz||cfg.family==='percu')continue;
   if(!resolve('vc'))continue;
   if(!candidatesByBar.has(bar))candidatesByBar.set(bar,[]);
   candidatesByBar.get(bar).push({id:String(id),e,n,cfg,t,score:frissonCandidateScore({e,n,cfg,t})});
  }
 }
 // Classement global par mesure : indépendant de l'ordre des pistes dans song.tracks.
 for(const list of candidatesByBar.values()){
  list.sort((a,b)=>b.score-a.score||b.e.midi-a.e.midi||a.e.beat-b.e.beat||a.id.localeCompare(b.id));
  const best=list[0];
  best.e.opts.layer=[{inst:'vc',shift:-12,gain:.115*best.n.octave,att:1.55,emotionBass:true}];
 }
 return events;
}
export function colors(config,amount){
 const [, ,vib,wide,space,air,,bass]=SCENES[sceneKey(config.scene)],x=unit(amount);
 const strings=['cordes','voix'].includes(config.family),drum=config.family==='percu';
 const wind=['bois','cuivres'].includes(config.family),keys=['claviers','pincees'].includes(config.family);
 const width=wide*x**1.4;
 return {width,vibrato:x*vib*(drum||keys?0:strings?10:wind?6:3),
  warmth:x*(.6+1.6*bass),presence:x*(air*1.6+(wind?.8:strings?.46:0)),air:x*(2*air+.4),
  harmonics:x*(wind?.21:keys?.12:.16),room:x*space*(drum?.14:.25),
  dry:lin(-x*(1.15+.95*wide+.7*bass+.7*Math.max(0,air)))};
}
