// The same musical controls feed the live bus, sequencer and native bounce.
const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
const lin=db=>10**(db/20);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

// [name, desc, vib, wide, space, air, bow, bass] — preserved tuple shape for UI and tests.
export const SCENES=Object.freeze({
 richter:['Richter','Feutré, chambre chaude, vibrato tardif et velouté',.84,.38,.44,-.18,.78,.28],
 nord:['Épopée nordique','Grave massif, fjord sombre, ensemble ample et profond',.48,.92,.84,-.62,.52,.98],
 wonder:['Émerveillement','Soie lumineuse, halo flottant et attaques suspendues',.66,.80,.95,1,.50,.18],
 drama:['Tragédie','Archet tendu, vibrato intense immédiat et glissés chantants',1,.64,.76,.26,1,.52],
 cathedral:['Cathédrale','Nef monumentale, réflexions lointaines et longue résonance',.44,.72,1,.56,.46,.54],
 hero:['Héroïque','Poitrine franche, section large, attaque ciselée et brillante',.58,.96,.58,.86,.34,.74],
 dark:['Obscurité','Ombre dense, voile feutré bas et tension abyssale',.42,.74,.86,-1,.62,.94],
 fragile:['Fragilité','Soliste tout proche, souffle intime et frémissement délicat',.62,.16,.24,-.34,.74,.05],
 peak:['Apothéose','Scène panoramique, lumière dorée, climax et graves au sommet',.92,1,.98,.96,.68,1]
});

// Deep acoustic DNA per scene: EQ silhouette, felt veil filter, vibrato rate & delay,
// early reflections, FDN tail character, stereo chorus drift, and harmonic color.
export const SCENE_PROFILES=Object.freeze({
 richter:Object.freeze({
  bodyMul:.94,bodyDb:2.6,bodyQ:.72,
  focusMul:.92,focusDb:-1.6,focusQ:.90,
  airDb:-2.1,veilHz:4700,veilLift:3600,
  vibRate:4.35,vibDelay:.36,vibPeak:.92,
  tapL:.018,tapR:.029,tapLp:3200,
  fdnDecay:1.85,fdnHigh:.36,fdnMotion:.45,
  driftHz:.16,driftMul:.85,roomGain:.28,harmonics:.11,
  attackMul:1.22,releaseMul:1.26,duckDb:.42,glideMin:.22,
  colorShift:-.15
 }),
 nord:Object.freeze({
  bodyMul:.78,bodyDb:4.2,bodyQ:.65,
  focusMul:.86,focusDb:-1.8,focusQ:.82,
  airDb:-2.6,veilHz:3900,veilLift:3200,
  vibRate:4.05,vibDelay:.28,vibPeak:.86,
  tapL:.038,tapR:.062,tapLp:2700,
  fdnDecay:3.10,fdnHigh:.28,fdnMotion:.60,
  driftHz:.13,driftMul:1.30,roomGain:.36,harmonics:.15,
  attackMul:1.18,releaseMul:1.34,duckDb:.56,glideMin:.28,
  colorShift:-.25
 }),
 wonder:Object.freeze({
  bodyMul:1.05,bodyDb:-.5,bodyQ:.80,
  focusMul:1.12,focusDb:2.3,focusQ:.78,
  airDb:3.6,veilHz:14800,veilLift:3200,
  vibRate:4.95,vibDelay:.22,vibPeak:.95,
  tapL:.031,tapR:.052,tapLp:8200,
  fdnDecay:2.95,fdnHigh:.78,fdnMotion:.78,
  driftHz:.24,driftMul:1.18,roomGain:.38,harmonics:.13,
  attackMul:1.28,releaseMul:1.32,duckDb:.38,glideMin:.26,
  colorShift:.35
 }),
 drama:Object.freeze({
  bodyMul:.96,bodyDb:2.2,bodyQ:.85,
  focusMul:.98,focusDb:2.8,focusQ:1.15,
  airDb:1.1,veilHz:9200,veilLift:4800,
  vibRate:5.62,vibDelay:.09,vibPeak:1.22,
  tapL:.028,tapR:.047,tapLp:4700,
  fdnDecay:2.45,fdnHigh:.48,fdnMotion:.64,
  driftHz:.22,driftMul:1.06,roomGain:.31,harmonics:.16,
  attackMul:.96,releaseMul:1.18,duckDb:.48,glideMin:.16,
  colorShift:.12
 }),
 cathedral:Object.freeze({
  bodyMul:.90,bodyDb:2.0,bodyQ:.70,
  focusMul:1.04,focusDb:1.1,focusQ:.78,
  airDb:2.2,veilHz:11600,veilLift:3400,
  vibRate:4.20,vibDelay:.34,vibPeak:.84,
  tapL:.046,tapR:.074,tapLp:6200,
  fdnDecay:4.90,fdnHigh:.72,fdnMotion:.58,
  driftHz:.15,driftMul:1.12,roomGain:.46,harmonics:.10,
  attackMul:1.24,releaseMul:1.52,duckDb:.48,glideMin:.30,
  colorShift:.18
 }),
 hero:Object.freeze({
  bodyMul:1.08,bodyDb:2.4,bodyQ:.82,
  focusMul:1.02,focusDb:3.0,focusQ:.92,
  airDb:2.8,veilHz:15600,veilLift:2400,
  vibRate:5.15,vibDelay:.14,vibPeak:1.04,
  tapL:.022,tapR:.037,tapLp:6600,
  fdnDecay:2.05,fdnHigh:.66,fdnMotion:.56,
  driftHz:.26,driftMul:1.22,roomGain:.25,harmonics:.17,
  attackMul:.76,releaseMul:1.04,duckDb:.52,glideMin:.40,
  colorShift:.28
 }),
 dark:Object.freeze({
  bodyMul:.74,bodyDb:4.4,bodyQ:.68,
  focusMul:.80,focusDb:-2.5,focusQ:1.05,
  airDb:-4.2,veilHz:2850,veilLift:3800,
  vibRate:3.82,vibDelay:.30,vibPeak:.82,
  tapL:.045,tapR:.073,tapLp:2100,
  fdnDecay:3.45,fdnHigh:.22,fdnMotion:.50,
  driftHz:.11,driftMul:1.26,roomGain:.39,harmonics:.18,
  attackMul:1.20,releaseMul:1.36,duckDb:.58,glideMin:.26,
  colorShift:-.42
 }),
 fragile:Object.freeze({
  bodyMul:1.02,bodyDb:-.4,bodyQ:.88,
  focusMul:.95,focusDb:-.9,focusQ:.92,
  airDb:-1.2,veilHz:5200,veilLift:2600,
  vibRate:4.58,vibDelay:.42,vibPeak:.70,
  tapL:.011,tapR:.018,tapLp:3400,
  fdnDecay:.95,fdnHigh:.38,fdnMotion:.34,
  driftHz:.14,driftMul:.55,roomGain:.15,harmonics:.07,
  attackMul:1.32,releaseMul:1.12,duckDb:.22,glideMin:.24,
  colorShift:-.08
 }),
 peak:Object.freeze({
  bodyMul:.88,bodyDb:3.4,bodyQ:.72,
  focusMul:1.04,focusDb:2.6,focusQ:.86,
  airDb:3.5,veilHz:16600,veilLift:2000,
  vibRate:5.45,vibDelay:.11,vibPeak:1.20,
  tapL:.033,tapR:.057,tapLp:7200,
  fdnDecay:3.45,fdnHigh:.74,fdnMotion:.76,
  driftHz:.23,driftMul:1.36,roomGain:.38,harmonics:.17,
  attackMul:.88,releaseMul:1.34,duckDb:.62,glideMin:.18,
  colorShift:.32
 })
});

// Fine-grained acoustic archetype per instrument so Slinky Violin, Cello, Horn, Piano, Choir, etc.
// each receive natural, idiomatic EQ centers, vibrato physics, veil ceilings, and room proportions.
const ARCHETYPES=Object.freeze({
 violin:  {bodyHz:210,focusHz:2750,airHz:9800,veilBase:6200,vibDepth:11.5,vibRateMul:1.08,warmMul:1.0,presMul:1.05,airMul:1.05,harmMul:.90,roomMul:1.0,widthMul:1.05},
 viola:   {bodyHz:175,focusHz:1950,airHz:8200,veilBase:5400,vibDepth:10.5,vibRateMul:1.00,warmMul:1.08,presMul:1.00,airMul:.95,harmMul:.95,roomMul:1.0,widthMul:1.02},
 cello:   {bodyHz:128,focusHz:1650,airHz:7600,veilBase:5000,vibDepth:10.0,vibRateMul:.92,warmMul:1.22,presMul:1.05,airMul:.90,harmMul:1.05,roomMul:1.04,widthMul:1.06},
 bass:    {bodyHz:82,focusHz:980,airHz:5800,veilBase:3600,vibDepth:5.5,vibRateMul:.80,warmMul:1.25,presMul:.85,airMul:.70,harmMul:1.10,roomMul:.76,widthMul:.58},
 flute:   {bodyHz:290,focusHz:3600,airHz:9000,veilBase:8600,vibDepth:7.2,vibRateMul:1.04,warmMul:.80,presMul:.95,airMul:1.15,harmMul:.85,roomMul:1.08,widthMul:.92},
 reed:    {bodyHz:235,focusHz:1950,airHz:7600,veilBase:6800,vibDepth:6.8,vibRateMul:.98,warmMul:.95,presMul:1.08,airMul:.95,harmMul:1.12,roomMul:1.0,widthMul:.94},
 lowwood: {bodyHz:115,focusHz:1150,airHz:5600,veilBase:4400,vibDepth:4.8,vibRateMul:.86,warmMul:1.18,presMul:.92,airMul:.78,harmMul:1.10,roomMul:.88,widthMul:.76},
 horn:    {bodyHz:265,focusHz:1650,airHz:7000,veilBase:5600,vibDepth:4.2,vibRateMul:.82,warmMul:1.18,presMul:1.06,airMul:.88,harmMul:1.15,roomMul:1.16,widthMul:1.18},
 trumpet: {bodyHz:330,focusHz:2650,airHz:8600,veilBase:7200,vibDepth:5.4,vibRateMul:.96,warmMul:.92,presMul:1.12,airMul:1.05,harmMul:1.10,roomMul:1.04,widthMul:1.06},
 lowbrass:{bodyHz:105,focusHz:1450,airHz:5400,veilBase:4800,vibDepth:2.8,vibRateMul:.76,warmMul:1.25,presMul:1.00,airMul:.72,harmMul:1.18,roomMul:.94,widthMul:.82},
 piano:   {bodyHz:185,focusHz:2350,airHz:8800,veilBase:6400,vibDepth:0,vibRateMul:1,warmMul:1.12,presMul:.96,airMul:1.00,harmMul:.82,roomMul:1.02,widthMul:.95},
 organ:   {bodyHz:140,focusHz:2200,airHz:9400,veilBase:7800,vibDepth:0,vibRateMul:1,warmMul:1.20,presMul:1.02,airMul:1.08,harmMul:.90,roomMul:1.22,widthMul:1.20},
 plucked: {bodyHz:220,focusHz:3400,airHz:10400,veilBase:8400,vibDepth:0,vibRateMul:1,warmMul:.92,presMul:1.04,airMul:1.15,harmMul:.78,roomMul:1.06,widthMul:1.00},
 voice:   {bodyHz:210,focusHz:2850,airHz:9600,veilBase:7800,vibDepth:8.8,vibRateMul:.97,warmMul:1.08,presMul:1.08,airMul:1.12,harmMul:.88,roomMul:1.24,widthMul:1.26},
 synth:   {bodyHz:160,focusHz:2600,airHz:9600,veilBase:7400,vibDepth:3.8,vibRateMul:.88,warmMul:1.05,presMul:.95,airMul:1.10,harmMul:1.05,roomMul:1.22,widthMul:1.30},
 drum:    {bodyHz:92,focusHz:3100,airHz:8800,veilBase:8800,vibDepth:0,vibRateMul:1,warmMul:1.15,presMul:1.00,airMul:.92,harmMul:.72,roomMul:.56,widthMul:.68},
 generic: {bodyHz:180,focusHz:2450,airHz:9000,veilBase:6800,vibDepth:4.0,vibRateMul:.96,warmMul:1.0,presMul:1.0,airMul:1.0,harmMul:.95,roomMul:1.0,widthMul:1.0}
});

export function instrumentArchetype(config={}){
 const id=String(config.inst||'').toLowerCase();
 const nm=String(config.name||'').toLowerCase();
 const fam=String(config.family||'autre').toLowerCase();
 const hint=id+' '+nm;
 // Strict family guard: keyboards, plucked strings and percussion NEVER receive vibrato
 if(fam==='claviers')return /org|organ/.test(hint)?'organ':'piano';
 if(fam==='pincees')return 'plucked';
 if(fam==='percu')return 'drum';
 if(fam==='voix')return 'voice';
 if(fam==='synthe')return 'synth';
 // Name/ID matching handles imported SFZ/Decent banks (e.g., Slinky Violin, DK Solo Cello Spurs)
 if(/contra|double.?bass|upright|\bcb\b/.test(hint))return 'bass';
 if(/cello|violoncelle|\bvc\b/.test(hint))return 'cello';
 if(/viola|\bvla\b|\balto\b(?!.*(fl|sax))/.test(hint))return 'viola';
 if(/violin|violon|fiddle|slinky|\bvln/.test(hint))return 'violin';
 if(/flute|flûte|picc|recorder|\bfl\b/.test(hint))return 'flute';
 if(/bassoon|basson|contrabass|clb|\bbn\b|\bcbn\b/.test(hint))return 'lowwood';
 if(/oboe|hautbois|cor.?anglais|clarinet|sax|\bhb\b|\bca\b|\bcl\b/.test(hint))return 'reed';
 if(/trombone|tuba|euph|\btb\b|\btu\b/.test(hint))return 'lowbrass';
 if(/trumpet|trompette|bugle|cornet|\btp\b/.test(hint))return 'trumpet';
 if(/horn|\bcor\b/.test(hint))return 'horn';
 if(/choir|choeur|vocal|voice|voix|soprano/.test(hint))return 'voice';
 if(/harp|harpe|guit|lute|celest/.test(hint))return 'plucked';
 if(/piano|pno|felt|rhodes|keys/.test(hint))return 'piano';
 if(/orgue|organ/.test(hint))return 'organ';
 // Fallback by family
 if(fam==='cordes')return 'violin';
 if(fam==='bois')return 'reed';
 if(fam==='cuivres')return 'horn';
 return 'generic';
}

export const sceneKey=k=>Object.hasOwn(SCENES,k)?k:'richter';
export function sceneProfile(k){return SCENE_PROFILES[sceneKey(k)];}

export function emotionConfig(t,family){
 const l=t.live&&t.live.inst===t.inst?t.live:{};
 if(t.type==='audio'||t.freeze||l.emotionBypass)return null;
 const amount=unit(l.emotion),lane=!!t.auto?.emotion?.length;
 if(!amount&&!lane)return null;
 return {
  amount,lane,scene:sceneKey(l.scene),family:family||'autre',
  inst:t.inst||'',name:t.name||'',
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
 const key=sceneKey(scene),[, ,vib,wide,space,air,bow,bass]=SCENES[key],P=SCENE_PROFILES[key];
 const lift=unit(.34*velocity+.26*long+.22*Math.max(0,dir)+.32*climax);
 return {amount:e,chord,delta,connected,ending,climax,slow,dir,
  glide:connected&&Math.abs(delta)<=4&&slow>.3&&bow*e>.29,
  attack:Math.max(.60,1+e*(connected?.26*bow:(gap>1?(P.attackMul-1)*.75+.14-.28*bass:(P.attackMul-1)*.5-.16*velocity))),
  release:1+e*(ending?.46*space+(P.releaseMul-1)*.5:connected?.18:.08),
  level:lin(e*(.62*dir+.38*lift-.68*climax-P.duckDb*.65)),
  shine:e*(.95*dir+lift*.98+air*.40+P.colorShift*.32),
  swell:e*long*(.52+.60*vib),
  filterLift:e*P.veilLift*(.45*lift+.55*climax+.25*Math.max(0,dir)),
  vibDelay:P.vibDelay*(connected?.52:1),
  vibPeak:P.vibPeak*(duration<.2?.18:1),
  vibRate:P.vibRate,
  depth:unit(e*(.42+.46*space+.12*wide)),
  octave:e*bass*climax};
}

export function joinShape(n,gap,dur,interval){
 const distance=Math.abs(interval);
 return Math.max(.009,Math.min(.098,gap*.42,dur*.46,
  (.024+.056*Math.min(.95,gap))*(1+n.amount*(distance===0?-.22:distance<=4?.32:-.1))));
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
 const key=sceneKey(config.scene),[, ,vib,wide,space,air,,bass]=SCENES[key],P=SCENE_PROFILES[key];
 const archKey=instrumentArchetype(config),A=ARCHETYPES[archKey];
 const x=unit(amount);
 const noVib=['claviers','pincees','percu'].includes(config.family)||A.vibDepth===0;
 // Smoothly morph felt veil filter from transparent 18 kHz down to the scene's sculpted acoustic ceiling
 const targetVeil=clamp(Math.min(P.veilHz,P.veilHz*(A.veilBase/6400)),1950,17800);
 const veilHz=x<=0?18500:Math.round(18500*Math.pow(targetVeil/18500,x));
 const width=clamp(wide*x**1.2*1.12*A.widthMul*P.driftMul,0,1.45);
 const warmth=x*clamp(P.bodyDb*A.warmMul,-3.5,5.0);
 const presence=x*clamp(P.focusDb*A.presMul,-3.5,3.8);
 const airDb=x*clamp(P.airDb*A.airMul,-4.8,4.2);
 const harmonics=x*clamp(P.harmonics*A.harmMul,.04,.18);
 const room=x*clamp(Math.max(space*P.roomGain,P.roomGain*.85)*A.roomMul,.06,.52);
 const eqHeadroom=Math.max(0,warmth)*.28+Math.max(0,presence)*.24+Math.max(0,airDb)*.18;
 const wetHeadroom=1.0+1.15*width+.72*bass+.55*room;
 return {
  width,
  vibrato:noVib?0:x*vib*A.vibDepth,
  vibRate:round2(P.vibRate*A.vibRateMul),
  vibDelay:round3(P.vibDelay),
  vibPeak:round2(P.vibPeak),
  bodyHz:Math.round(clamp(A.bodyHz*P.bodyMul,62,480)),
  bodyQ:P.bodyQ,
  warmth,
  focusHz:Math.round(clamp(A.focusHz*P.focusMul,720,4400)),
  focusQ:P.focusQ,
  presence,
  airHz:A.airHz,
  air:airDb,
  veilHz,
  veilLift:Math.round(P.veilLift*x),
  harmonics,
  room,
  tapL:P.tapL,
  tapR:P.tapR,
  tapLp:P.tapLp,
  fdnDecay:round2(P.fdnDecay),
  fdnHigh:P.fdnHigh,
  fdnMotion:P.fdnMotion,
  driftHz:P.driftHz,
  dry:x<=0?1:lin(-x*(wetHeadroom+eqHeadroom))
 };
}

const round2=v=>Math.round(v*100)/100;
const round3=v=>Math.round(v*1000)/1000;
