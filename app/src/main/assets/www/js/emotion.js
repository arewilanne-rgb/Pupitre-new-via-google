// The same musical controls feed the live bus, sequencer and native bounce.
// 5.5.5 : Organic Acoustic Staging & Musical Expression Engine — concert-hall early reflections,
// ribbon/Decca-tree microphone tonal sculpting, natural phrase breathing, and human-scale vibrato.
const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
const lin=db=>10**(db/20);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

// [name, desc, vib, wide, space, air, bow, bass] — preserved tuple shape for UI and tests.
export const SCENES=Object.freeze({
 richter:['Richter','Chambre de bois, micro ruban proche, archet feutré et vibrato tardif',.72,.34,.36,-.18,.82,.26],
 nord:['Épopée nordique','Grande salle nordique, assise grave profonde et réverbération veloutée',.44,.82,.78,-.45,.56,.94],
 wonder:['Émerveillement','Salle lumineuse, soie aérienne, halo cristallin et phrasé suspendu',.58,.78,.86,.95,.54,.18],
 drama:['Tragédie','Soliste au premier plan, présence d’archet tendue et vibrato passionné',.92,.56,.68,.30,.96,.48],
 cathedral:['Cathédrale','Nef de pierre monumentale, pré-délai clair et longue résonance sacrée',.40,.70,1,.48,.48,.52],
 hero:['Héroïque','Scène de film au premier rang, attaque franche, poitrine ample et éclat',.52,.86,.52,.82,.36,.72],
 dark:['Obscurité','Clair-obscur cinématique, grave dense et timbre velouté sous tension',.38,.66,.76,-.88,.64,.90],
 fragile:['Fragilité','Micro tout proche, souffle nu, intimité sèche et toucher délicat',.52,.14,.18,-.10,.76,.06],
 peak:['Apothéose','Grande salle panoramique, rayonnement doré, ampleur et souffle au climax',.84,1,.92,.90,.72,1]
});

// Acoustic DNA per scene: natural studio/concert-hall microphone silhouette, smooth air-absorption veil,
// human-scale vibrato phrasing, early-reflection geometry, FDN hall tail, and expressive dynamic contour.
export const SCENE_PROFILES=Object.freeze({
 richter:Object.freeze({
  bodyMul:.96,bodyDb:2.2,bodyQ:.72,
  focusMul:.94,focusDb:-.8,focusQ:.85,
  airDb:-1.8,veilHz:5800,veilLift:4400,
  vibRate:4.35,vibDelay:.40,vibPeak:.85,
  tapL:.015,tapR:.024,tapLp:3800,roomScale:.68,
  fdnDecay:1.60,fdnHigh:.40,fdnMotion:.28,
  driftHz:.14,driftMul:.42,roomGain:.22,harmonics:.024,
  attackMul:1.28,releaseMul:1.30,duckDb:.26,glideMin:.22,
  colorShift:-.10
 }),
 nord:Object.freeze({
  bodyMul:.80,bodyDb:3.0,bodyQ:.68,
  focusMul:.90,focusDb:-.7,focusQ:.80,
  airDb:-1.6,veilHz:6400,veilLift:4200,
  vibRate:4.05,vibDelay:.30,vibPeak:.78,
  tapL:.034,tapR:.054,tapLp:3400,roomScale:1.24,
  fdnDecay:3.25,fdnHigh:.34,fdnMotion:.36,
  driftHz:.12,driftMul:.82,roomGain:.34,harmonics:.030,
  attackMul:1.18,releaseMul:1.36,duckDb:.34,glideMin:.28,
  colorShift:-.18
 }),
 wonder:Object.freeze({
  bodyMul:1.04,bodyDb:.3,bodyQ:.78,
  focusMul:1.10,focusDb:1.5,focusQ:.78,
  airDb:3.1,veilHz:16400,veilLift:2200,
  vibRate:4.85,vibDelay:.24,vibPeak:.84,
  tapL:.028,tapR:.046,tapLp:8600,roomScale:1.15,
  fdnDecay:3.05,fdnHigh:.76,fdnMotion:.44,
  driftHz:.20,driftMul:.78,roomGain:.33,harmonics:.018,
  attackMul:1.24,releaseMul:1.32,duckDb:.24,glideMin:.26,
  colorShift:.28
 }),
 drama:Object.freeze({
  bodyMul:.96,bodyDb:1.8,bodyQ:.80,
  focusMul:1.00,focusDb:2.4,focusQ:1.02,
  airDb:1.0,veilHz:11200,veilLift:4600,
  vibRate:5.45,vibDelay:.09,vibPeak:1.12,
  tapL:.025,tapR:.041,tapLp:5400,roomScale:.98,
  fdnDecay:2.40,fdnHigh:.52,fdnMotion:.38,
  driftHz:.18,driftMul:.64,roomGain:.27,harmonics:.028,
  attackMul:.94,releaseMul:1.20,duckDb:.30,glideMin:.16,
  colorShift:.14
 }),
 cathedral:Object.freeze({
  bodyMul:.92,bodyDb:1.6,bodyQ:.70,
  focusMul:1.02,focusDb:.9,focusQ:.78,
  airDb:1.6,veilHz:12400,veilLift:3200,
  vibRate:4.20,vibDelay:.36,vibPeak:.76,
  tapL:.044,tapR:.068,tapLp:6200,roomScale:1.58,
  fdnDecay:5.10,fdnHigh:.66,fdnMotion:.34,
  driftHz:.13,driftMul:.72,roomGain:.42,harmonics:.016,
  attackMul:1.22,releaseMul:1.54,duckDb:.32,glideMin:.30,
  colorShift:.12
 }),
 hero:Object.freeze({
  bodyMul:1.06,bodyDb:2.2,bodyQ:.78,
  focusMul:1.02,focusDb:2.3,focusQ:.88,
  airDb:2.1,veilHz:16000,veilLift:2400,
  vibRate:5.05,vibDelay:.15,vibPeak:.92,
  tapL:.021,tapR:.035,tapLp:7200,roomScale:.94,
  fdnDecay:1.95,fdnHigh:.64,fdnMotion:.32,
  driftHz:.22,driftMul:.76,roomGain:.23,harmonics:.026,
  attackMul:.76,releaseMul:1.04,duckDb:.30,glideMin:.38,
  colorShift:.22
 }),
 dark:Object.freeze({
  bodyMul:.78,bodyDb:3.2,bodyQ:.68,
  focusMul:.84,focusDb:-1.4,focusQ:.92,
  airDb:-2.8,veilHz:3050,veilLift:5400,
  vibRate:3.82,vibDelay:.32,vibPeak:.74,
  tapL:.040,tapR:.064,tapLp:2600,roomScale:1.20,
  fdnDecay:3.10,fdnHigh:.26,fdnMotion:.32,
  driftHz:.10,driftMul:.70,roomGain:.33,harmonics:.032,
  attackMul:1.18,releaseMul:1.34,duckDb:.36,glideMin:.26,
  colorShift:-.28
 }),
 fragile:Object.freeze({
  bodyMul:1.02,bodyDb:.2,bodyQ:.84,
  focusMul:.98,focusDb:.4,focusQ:.88,
  airDb:.6,veilHz:13400,veilLift:2200,
  vibRate:4.58,vibDelay:.44,vibPeak:.62,
  tapL:.010,tapR:.016,tapLp:4600,roomScale:.48,
  fdnDecay:.85,fdnHigh:.44,fdnMotion:.20,
  driftHz:.12,driftMul:.20,roomGain:.10,harmonics:.010,
  attackMul:1.32,releaseMul:1.14,duckDb:.12,glideMin:.24,
  colorShift:.04
 }),
 peak:Object.freeze({
  bodyMul:.90,bodyDb:2.5,bodyQ:.72,
  focusMul:1.04,focusDb:2.0,focusQ:.84,
  airDb:2.6,veilHz:17000,veilLift:1600,
  vibRate:5.35,vibDelay:.12,vibPeak:1.06,
  tapL:.032,tapR:.052,tapLp:7800,roomScale:1.34,
  fdnDecay:3.55,fdnHigh:.72,fdnMotion:.42,
  driftHz:.19,driftMul:.92,roomGain:.35,harmonics:.028,
  attackMul:.88,releaseMul:1.36,duckDb:.36,glideMin:.18,
  colorShift:.26
 })
});

// Fine-grained acoustic archetype per instrument so Slinky Violin, Cello, Horn, Piano, Choir, etc.
// receive natural, idiomatic EQ centers, human-scale vibrato depth, veil ceilings, and room proportions.
const ARCHETYPES=Object.freeze({
 violin:  {bodyHz:210,focusHz:2750,airHz:9800,veilBase:6400,vibDepth:5.8,vibRateMul:1.08,warmMul:.95,presMul:1.00,airMul:1.00,harmMul:.80,roomMul:1.00,widthMul:1.00},
 viola:   {bodyHz:175,focusHz:1950,airHz:8200,veilBase:5800,vibDepth:5.4,vibRateMul:1.00,warmMul:1.04,presMul:.98,airMul:.95,harmMul:.88,roomMul:1.00,widthMul:.98},
 cello:   {bodyHz:128,focusHz:1650,airHz:7600,veilBase:5400,vibDepth:5.2,vibRateMul:.92,warmMul:1.12,presMul:1.04,airMul:.92,harmMul:.96,roomMul:1.02,widthMul:1.00},
 bass:    {bodyHz:82,focusHz:980,airHz:5800,veilBase:4200,vibDepth:3.0,vibRateMul:.80,warmMul:1.15,presMul:.88,airMul:.75,harmMul:1.00,roomMul:.74,widthMul:.58},
 flute:   {bodyHz:290,focusHz:3600,airHz:9000,veilBase:8800,vibDepth:4.4,vibRateMul:1.04,warmMul:.82,presMul:.94,airMul:1.10,harmMul:.75,roomMul:1.06,widthMul:.92},
 reed:    {bodyHz:235,focusHz:1950,airHz:7600,veilBase:7000,vibDepth:4.0,vibRateMul:.98,warmMul:.94,presMul:1.04,airMul:.95,harmMul:.92,roomMul:1.00,widthMul:.92},
 lowwood: {bodyHz:115,focusHz:1150,airHz:5600,veilBase:4800,vibDepth:2.8,vibRateMul:.86,warmMul:1.12,presMul:.92,airMul:.80,harmMul:.96,roomMul:.86,widthMul:.74},
 horn:    {bodyHz:265,focusHz:1650,airHz:7000,veilBase:6000,vibDepth:2.6,vibRateMul:.82,warmMul:1.12,presMul:1.02,airMul:.90,harmMul:1.00,roomMul:1.12,widthMul:1.12},
 trumpet: {bodyHz:330,focusHz:2650,airHz:8600,veilBase:7600,vibDepth:3.2,vibRateMul:.96,warmMul:.92,presMul:1.06,airMul:1.00,harmMul:.94,roomMul:1.02,widthMul:1.02},
 lowbrass:{bodyHz:105,focusHz:1450,airHz:5400,veilBase:5200,vibDepth:1.8,vibRateMul:.76,warmMul:1.16,presMul:.98,airMul:.76,harmMul:1.00,roomMul:.92,widthMul:.80},
 piano:   {bodyHz:185,focusHz:2350,airHz:8800,veilBase:6800,vibDepth:0,vibRateMul:1,warmMul:1.06,presMul:.96,airMul:.98,harmMul:.70,roomMul:1.00,widthMul:.92},
 organ:   {bodyHz:140,focusHz:2200,airHz:9400,veilBase:8000,vibDepth:0,vibRateMul:1,warmMul:1.12,presMul:1.00,airMul:1.04,harmMul:.78,roomMul:1.18,widthMul:1.14},
 plucked: {bodyHz:220,focusHz:3400,airHz:10400,veilBase:8800,vibDepth:0,vibRateMul:1,warmMul:.92,presMul:1.02,airMul:1.08,harmMul:.68,roomMul:1.04,widthMul:.96},
 voice:   {bodyHz:210,focusHz:2850,airHz:9600,veilBase:8200,vibDepth:4.8,vibRateMul:.97,warmMul:1.04,presMul:1.06,airMul:1.08,harmMul:.76,roomMul:1.18,widthMul:1.16},
 synth:   {bodyHz:160,focusHz:2600,airHz:9600,veilBase:7800,vibDepth:2.4,vibRateMul:.88,warmMul:1.02,presMul:.94,airMul:1.04,harmMul:.86,roomMul:1.16,widthMul:1.18},
 drum:    {bodyHz:92,focusHz:3100,airHz:8800,veilBase:9200,vibDepth:0,vibRateMul:1,warmMul:1.10,presMul:.98,airMul:.92,harmMul:.64,roomMul:.54,widthMul:.64},
 generic: {bodyHz:180,focusHz:2450,airHz:9000,veilBase:7000,vibDepth:2.8,vibRateMul:.96,warmMul:1.00,presMul:1.00,airMul:1.00,harmMul:.82,roomMul:1.00,widthMul:.96}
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
  attack:Math.max(.62,1+e*(connected?.24*bow:(gap>1?(P.attackMul-1)*.75+.12-.22*bass:(P.attackMul-1)*.5-.14*velocity))),
  release:1+e*(ending?.46*space+(P.releaseMul-1)*.5:connected?.18:.08),
  // Keep direct note level lively and expressive instead of compressing/ducking away acoustic impact
  level:lin(e*(.55*dir+.42*lift+.25*climax-P.duckDb*.45)),
  shine:e*(.85*dir+lift*.92+air*.32+P.colorShift*.28),
  swell:e*long*(.48+.54*vib),
  filterLift:e*P.veilLift*(.45*lift+.55*climax+.25*Math.max(0,dir)),
  vibDelay:P.vibDelay*(connected?.52:1),
  vibPeak:P.vibPeak*(chord?.06:duration<.24?.16:1),
  vibRate:P.vibRate,
  depth:unit(e*(.38+.46*space+.16*wide)),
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
 // Smoothly morph felt/air absorption ceiling from transparent 18.5 kHz down to the scene's sculpted acoustic ceiling
 const targetVeil=clamp(Math.min(P.veilHz,P.veilHz*(A.veilBase/6400)),2400,17800);
 const veilHz=x<=0?18500:Math.round(18500*Math.pow(targetVeil/18500,x));
 // Authentic concert-hall early-reflection staging level (0..0.36) — replaces the synthetic 1.45x chorus wash
 const width=round3(clamp(wide*x**1.12*.34*A.widthMul*P.driftMul,0,.36));
 const warmth=x*clamp(P.bodyDb*A.warmMul,-2.5,3.8);
 const presence=x*clamp(P.focusDb*A.presMul,-2.4,3.0);
 const airDb=x*clamp(P.airDb*A.airMul,-3.5,3.4);
 // Ultra-subtle wood/tape sympathetic warmth (<= 0.036) — zero harmonic buzz or chord IMD
 const harmonics=round3(x*clamp(P.harmonics*A.harmMul,.005,.036));
 const room=round3(x*clamp(Math.max(space*P.roomGain,P.roomGain*.82)*A.roomMul,.05,.46));
 // Preserve a proud, present direct acoustic instrument (dry stays 0.78..0.87 at full emotion)
 const eqHeadroom=Math.max(0,warmth)*.18+Math.max(0,presence)*.16+Math.max(0,airDb)*.12;
 const wetHeadroom=1.18+.85*width+.32*bass+.62*room;
 const dryDb=Math.min(2.15,x*(wetHeadroom+eqHeadroom));
 return {
  width,
  vibrato:noVib?0:round2(x*vib*A.vibDepth),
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
  roomScale:P.roomScale||1,
  tapL:P.tapL,
  tapR:P.tapR,
  tapLp:P.tapLp,
  fdnDecay:round2(P.fdnDecay),
  fdnHigh:P.fdnHigh,
  fdnMotion:P.fdnMotion,
  driftHz:P.driftHz,
  dry:x<=0?1:lin(-dryDb)
 };
}

const round2=v=>Math.round(v*100)/100;
const round3=v=>Math.round(v*1000)/1000;
