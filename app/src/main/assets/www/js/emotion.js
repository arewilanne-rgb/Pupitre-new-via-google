// The same musical controls feed the live bus, sequencer and native bounce.
// 5.6 : High-Fidelity Organic Acoustic Emotion Engine — zero nonlinear waveshaper, zero Doppler
// delay bending, real acoustic diffusion/convolution staging, speed-adaptive transitions
// (held-note -> fast-note with zero dip), and phrase-scale cantabile breathing.
const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
const lin=db=>10**(db/20);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const smoothstep=(e0,e1,x)=>{const t=clamp((x-e0)/(e1-e0||1e-6),0,1);return t*t*(3-2*t);};

// [name, desc, vib, wide, space, air, bow, bass] — preserved tuple shape for UI and tests.
export const SCENES=Object.freeze({
 richter:['Richter','Chambre de bois, micro ruban proche, archet chaleureux et vibrato tardif',.72,.38,.36,.10,.86,.26],
 nord:['Épopée nordique','Grande salle nordique, assise grave profonde et réverbération veloutée',.44,.82,.78,-.45,.56,.94],
 wonder:['Émerveillement','Salle lumineuse, soie aérienne, halo cristallin et phrasé suspendu',.58,.78,.86,.95,.54,.18],
 drama:['Tragédie','Soliste au premier plan, présence d’archet tendue et vibrato passionné',.92,.56,.68,.30,.96,.48],
 cathedral:['Cathédrale','Nef de pierre monumentale, pré-délai clair et longue résonance sacrée',.40,.70,1,.48,.48,.52],
 hero:['Héroïque','Scène de film au premier rang, attaque franche, poitrine ample et éclat',.52,.86,.52,.82,.36,.72],
 dark:['Obscurité','Clair-obscur cinématique, grave dense et timbre velouté sous tension',.38,.66,.76,-.88,.64,.90],
 fragile:['Fragilité','Micro tout proche, souffle nu, intimité sèche et toucher délicat',.52,.14,.18,-.10,.76,.06],
 peak:['Apothéose','Grande salle panoramique, rayonnement doré, ampleur et souffle au climax',.84,1,.92,.90,.72,1]
});

// Acoustic DNA per scene: natural studio/concert-hall microphone silhouette, smooth air-absorption tilt,
// human-scale vibrato phrasing, crossfaded acoustic room geometry, FDN/IR hall tail, and phrase contour.
export const SCENE_PROFILES=Object.freeze({
 richter:Object.freeze({
  bodyMul:.96,bodyDb:1.8,bodyQ:.72,
  focusMul:.98,focusDb:.6,focusQ:.85,
  airDb:.4,veilHz:11200,veilLift:3200,
  vibRate:4.35,vibDelay:.40,vibPeak:.92,
  tapL:.015,tapR:.024,tapLp:5600,roomScale:.64,
  fdnDecay:1.60,fdnHigh:.48,fdnMotion:.24,irSize:1.15,irTone:.44,
  driftHz:.14,driftMul:.48,roomGain:.22,harmonics:0,
  attackMul:1.22,releaseMul:1.30,duckDb:.16,glideMin:.22,
  colorShift:.08
 }),
 nord:Object.freeze({
  bodyMul:.80,bodyDb:3.0,bodyQ:.68,
  focusMul:.90,focusDb:-.7,focusQ:.80,
  airDb:-1.6,veilHz:4600,veilLift:3600,
  vibRate:4.05,vibDelay:.30,vibPeak:.78,
  tapL:.034,tapR:.054,tapLp:3400,roomScale:1.24,
  fdnDecay:3.25,fdnHigh:.34,fdnMotion:.30,irSize:2.34,irTone:.28,
  driftHz:.12,driftMul:.82,roomGain:.34,harmonics:0,
  attackMul:1.16,releaseMul:1.36,duckDb:.22,glideMin:.28,
  colorShift:-.18
 }),
 wonder:Object.freeze({
  bodyMul:1.04,bodyDb:.3,bodyQ:.78,
  focusMul:1.10,focusDb:1.5,focusQ:.78,
  airDb:3.1,veilHz:16400,veilLift:1800,
  vibRate:4.85,vibDelay:.24,vibPeak:.84,
  tapL:.028,tapR:.046,tapLp:8600,roomScale:1.15,
  fdnDecay:3.05,fdnHigh:.76,fdnMotion:.36,irSize:2.20,irTone:.72,
  driftHz:.20,driftMul:.78,roomGain:.33,harmonics:0,
  attackMul:1.22,releaseMul:1.32,duckDb:.16,glideMin:.26,
  colorShift:.28
 }),
 drama:Object.freeze({
  bodyMul:.96,bodyDb:1.8,bodyQ:.80,
  focusMul:1.00,focusDb:2.6,focusQ:1.00,
  airDb:1.2,veilHz:12000,veilLift:3800,
  vibRate:5.45,vibDelay:.09,vibPeak:1.12,
  tapL:.025,tapR:.041,tapLp:5400,roomScale:.96,
  fdnDecay:2.40,fdnHigh:.52,fdnMotion:.30,irSize:1.73,irTone:.50,
  driftHz:.18,driftMul:.64,roomGain:.27,harmonics:0,
  attackMul:.94,releaseMul:1.20,duckDb:.20,glideMin:.16,
  colorShift:.16
 }),
 cathedral:Object.freeze({
  bodyMul:.92,bodyDb:1.6,bodyQ:.70,
  focusMul:1.02,focusDb:.9,focusQ:.78,
  airDb:1.6,veilHz:12400,veilLift:2600,
  vibRate:4.20,vibDelay:.36,vibPeak:.76,
  tapL:.044,tapR:.068,tapLp:6200,roomScale:1.56,
  fdnDecay:5.10,fdnHigh:.66,fdnMotion:.28,irSize:3.60,irTone:.58,
  driftHz:.13,driftMul:.72,roomGain:.42,harmonics:0,
  attackMul:1.20,releaseMul:1.54,duckDb:.22,glideMin:.30,
  colorShift:.12
 }),
 hero:Object.freeze({
  bodyMul:1.06,bodyDb:2.2,bodyQ:.78,
  focusMul:1.02,focusDb:2.4,focusQ:.88,
  airDb:2.2,veilHz:16000,veilLift:2000,
  vibRate:5.05,vibDelay:.15,vibPeak:.90,
  tapL:.021,tapR:.035,tapLp:7200,roomScale:.94,
  fdnDecay:1.95,fdnHigh:.64,fdnMotion:.26,irSize:1.40,irTone:.62,
  driftHz:.22,driftMul:.76,roomGain:.23,harmonics:0,
  attackMul:.78,releaseMul:1.04,duckDb:.18,glideMin:.38,
  colorShift:.22
 }),
 dark:Object.freeze({
  bodyMul:.78,bodyDb:3.2,bodyQ:.68,
  focusMul:.84,focusDb:-1.4,focusQ:.92,
  airDb:-2.8,veilHz:3050,veilLift:4800,
  vibRate:3.82,vibDelay:.32,vibPeak:.74,
  tapL:.040,tapR:.064,tapLp:2600,roomScale:1.20,
  fdnDecay:3.10,fdnHigh:.26,fdnMotion:.26,irSize:2.23,irTone:.22,
  driftHz:.10,driftMul:.70,roomGain:.33,harmonics:0,
  attackMul:1.16,releaseMul:1.34,duckDb:.24,glideMin:.26,
  colorShift:-.28
 }),
 fragile:Object.freeze({
  bodyMul:1.02,bodyDb:.2,bodyQ:.84,
  focusMul:.98,focusDb:.4,focusQ:.88,
  airDb:.6,veilHz:13400,veilLift:1800,
  vibRate:4.58,vibDelay:.44,vibPeak:.60,
  tapL:.010,tapR:.016,tapLp:4600,roomScale:.48,
  fdnDecay:.85,fdnHigh:.44,fdnMotion:.16,irSize:.75,irTone:.44,
  driftHz:.12,driftMul:.20,roomGain:.10,harmonics:0,
  attackMul:1.28,releaseMul:1.14,duckDb:.08,glideMin:.24,
  colorShift:.04
 }),
 peak:Object.freeze({
  bodyMul:.90,bodyDb:2.0,bodyQ:.72,
  focusMul:1.04,focusDb:1.8,focusQ:.84,
  airDb:2.8,veilHz:17000,veilLift:1400,
  vibRate:5.35,vibDelay:.12,vibPeak:1.06,
  tapL:.032,tapR:.052,tapLp:7800,roomScale:1.34,
  fdnDecay:3.55,fdnHigh:.72,fdnMotion:.34,irSize:2.56,irTone:.68,
  driftHz:.19,driftMul:.92,roomGain:.35,harmonics:0,
  attackMul:.88,releaseMul:1.36,duckDb:.24,glideMin:.18,
  colorShift:.26
 })
});

// Fine-grained acoustic archetype per instrument so solo strings, cello, horn, piano, choir, etc.
// receive natural, idiomatic EQ centers, human-scale vibrato depth, veil ceilings, and room proportions.
const ARCHETYPES=Object.freeze({
 violin:  {bodyHz:210,focusHz:2750,airHz:9800,veilBase:6400,vibDepth:5.2,vibRateMul:1.08,warmMul:.95,presMul:1.00,airMul:1.00,roomMul:1.00,widthMul:1.00},
 viola:   {bodyHz:175,focusHz:1950,airHz:8200,veilBase:5800,vibDepth:4.8,vibRateMul:1.00,warmMul:1.04,presMul:.98,airMul:.95,roomMul:1.00,widthMul:.98},
 cello:   {bodyHz:128,focusHz:1650,airHz:7600,veilBase:5400,vibDepth:4.6,vibRateMul:.92,warmMul:1.12,presMul:1.04,airMul:.92,roomMul:1.02,widthMul:1.00},
 bass:    {bodyHz:82,focusHz:980,airHz:5800,veilBase:4200,vibDepth:2.6,vibRateMul:.80,warmMul:1.15,presMul:.88,airMul:.75,roomMul:.74,widthMul:.58},
 flute:   {bodyHz:290,focusHz:3600,airHz:9000,veilBase:8800,vibDepth:4.0,vibRateMul:1.04,warmMul:.82,presMul:.94,airMul:1.10,roomMul:1.06,widthMul:.92},
 reed:    {bodyHz:235,focusHz:1950,airHz:7600,veilBase:7000,vibDepth:3.6,vibRateMul:.98,warmMul:.94,presMul:1.04,airMul:.95,roomMul:1.00,widthMul:.92},
 lowwood: {bodyHz:115,focusHz:1150,airHz:5600,veilBase:4800,vibDepth:2.4,vibRateMul:.86,warmMul:1.12,presMul:.92,airMul:.80,roomMul:.86,widthMul:.74},
 horn:    {bodyHz:265,focusHz:1650,airHz:7000,veilBase:6000,vibDepth:2.2,vibRateMul:.82,warmMul:1.12,presMul:1.02,airMul:.90,roomMul:1.12,widthMul:1.12},
 trumpet: {bodyHz:330,focusHz:2650,airHz:8600,veilBase:7600,vibDepth:2.8,vibRateMul:.96,warmMul:.92,presMul:1.06,airMul:1.00,roomMul:1.02,widthMul:1.02},
 lowbrass:{bodyHz:105,focusHz:1450,airHz:5400,veilBase:5200,vibDepth:1.6,vibRateMul:.76,warmMul:1.16,presMul:.98,airMul:.76,roomMul:.92,widthMul:.80},
 piano:   {bodyHz:185,focusHz:2350,airHz:8800,veilBase:6800,vibDepth:0,vibRateMul:1,warmMul:1.06,presMul:.96,airMul:.98,roomMul:1.00,widthMul:.92},
 organ:   {bodyHz:140,focusHz:2200,airHz:9400,veilBase:8000,vibDepth:0,vibRateMul:1,warmMul:1.12,presMul:1.00,airMul:1.04,roomMul:1.18,widthMul:1.14},
 plucked: {bodyHz:220,focusHz:3400,airHz:10400,veilBase:8800,vibDepth:0,vibRateMul:1,warmMul:.92,presMul:1.02,airMul:1.08,roomMul:1.04,widthMul:.96},
 voice:   {bodyHz:210,focusHz:2850,airHz:9600,veilBase:8200,vibDepth:4.4,vibRateMul:.97,warmMul:1.04,presMul:1.06,airMul:1.08,roomMul:1.18,widthMul:1.16},
 synth:   {bodyHz:160,focusHz:2600,airHz:9600,veilBase:7800,vibDepth:2.2,vibRateMul:.88,warmMul:1.02,presMul:.94,airMul:1.04,roomMul:1.16,widthMul:1.18},
 drum:    {bodyHz:92,focusHz:3100,airHz:8800,veilBase:9200,vibDepth:0,vibRateMul:1,warmMul:1.10,presMul:.98,airMul:.92,roomMul:.54,widthMul:.64},
 generic: {bodyHz:180,focusHz:2450,airHz:9000,veilBase:7000,vibDepth:2.5,vibRateMul:.96,warmMul:1.00,presMul:1.00,airMul:1.00,roomMul:1.00,widthMul:.96}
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
 // Name/ID matching handles imported SFZ/Decent banks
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

export function emotionConfig(t,family,extra={}){
 const l=t.live&&t.live.inst===t.inst?t.live:{};
 if(t.type==='audio'||t.freeze||l.emotionBypass)return null;
 const globalAmt=Number.isFinite(extra.globalAmount)?unit(extra.globalAmount):0;
 const explicit=l.emotion!==undefined&&l.emotion!==null;
 const amount=explicit?unit(l.emotion):globalAmt;
 const lane=!!t.auto?.emotion?.length;
 if(!amount&&!lane)return null;
 const hasAmbiance=!!t.ambiance||(Number(t.rev)||0)>0.18;
 return {
  amount,lane,scene:sceneKey(l.scene),family:family||'autre',
  inst:t.inst||'',name:t.name||'',
  frisson:l.frisson!==false,
  frissonBass:l.frissonBass!==false,
  detached:t.legato==='off'||t.art==='stac'||t.art==='pizz',
  solo:!!t.solo,
  role:t.role||null,
  hasRoom:!!(extra.hasRoom||hasAmbiance||extra.hasBankReverb),
  hasAuthorVibrato:!!extra.hasAuthorVibrato
 };
}

const NO_GLIDE_FAMILIES=new Set(['claviers','piano','keys','organ','pincees','harp','plucked','percu','drum']);

export function nuance(prev,midi,at,duration,velocity,amount,scene,chord=false,ending=false,climax=0,detached=false,family=''){
 const e=unit(amount),gap=prev?at-prev.at:Infinity;
 const silence=prev&&Number.isFinite(prev.end)?at-prev.end:gap;
 // Real overlap continuity: smoothstep window aligned up to 90 ms (eliminates 0.065 vs 0.085 cliff).
 const overlapped=!!prev&&silence<=.09&&gap>.018;
 const nearInTime=gap>.018&&gap<1.38;
 const delta=(overlapped||nearInTime)&&!chord&&!prev?.chord?midi-prev.midi:0;
 const canLink=!detached&&!!delta&&Math.abs(delta)<=12&&gap>=.018;
 const connectedAmount=canLink?round3(1-smoothstep(.025,.09,Math.max(0,silence))):0;
 const connected=connectedAmount>.15;
 const knownDur=duration<60;
 const prevHeldLen=prev?Math.max(0,Math.min(gap,Number.isFinite(prev.end)?prev.end-prev.at:gap)):0;
 // Continuous speed/agility index (0 = lyrical/cantabile ... 1 = fast/virtuosic)
 const noteFast=knownDur?unit((.34-duration)/.22):0;
 const rollingGap=Number.isFinite(prev?.cadence)?Math.min(gap,prev.cadence):gap;
 const paceFast=unit((.30-rollingGap)/.18);
 const heldToFast=overlapped&&prevHeldLen>=.65&&(noteFast>.15||!knownDur);
 const agility=clamp(Math.max(noteFast,paceFast*.9,heldToFast&&!knownDur?.45:0),0,1);
 const lyric=1-agility;

 const dir=Math.tanh(delta/4),slow=unit((gap-.12)/.5),long=unit((duration-.16)/.85);
 const cantabile=lyric*(knownDur?long:.65);
 const key=sceneKey(scene),[, ,vib,wide,space,air,bow,bass]=SCENES[key],P=SCENE_PROFILES[key];
 const lift=unit(.34*velocity+.26*cantabile+.22*Math.max(0,dir)+.32*climax);

 // Adaptive attack: crisp and immediate in agile/fast passages and held-to-fast handoffs;
 // tender cantabile bow/breath entry only on sustained slow notes or true phrase openings.
 const slowPhraseOpen=(!connected&&silence>.18);
 const lyricalAttack=connected
  ?.18*bow*lyric*connectedAmount
  :(slowPhraseOpen?(P.attackMul-1)*.72+.10-.18*bass:(P.attackMul-1)*.45-.14*velocity);
 const agileAttack=-.16*agility;
 const attack=Math.max(.68,1+e*(lyricalAttack*lyric+agileAttack));

 // Release: tidy in fast runs so consecutive notes stay articulate; blooming on lyrical endings.
 const release=1+e*(ending&&lyric>.4?.46*space+(P.releaseMul-1)*.5:connected?.12*lyric+.04:.06*lyric);

 // Strict family guard + continuous glideAmount [0..1] (smoothstep over interval, gap, duration, agility).
 const famKey=String(typeof family==='object'&&family?family.family||family.archetype||'':family||'').toLowerCase();
 const noGlide=NO_GLIDE_FAMILIES.has(famKey);
 const absDelta=Math.abs(delta);
 const distSmooth=absDelta>=1?(1-smoothstep(3.5,5.5,absDelta)):0;
 const gapSmooth=smoothstep(.14,.32,gap);
 const durSmooth=knownDur?smoothstep(.24,.38,duration):1;
 const agilitySmooth=1-smoothstep(.15,.35,agility);
 const bowSmooth=smoothstep(.22,.36,bow*e);
 const glideAmount=noGlide?0:round3(connectedAmount*distSmooth*gapSmooth*durSmooth*agilitySmooth*bowSmooth);
 const glide=!noGlide&&glideAmount>.25&&absDelta<=4;

 return {amount:e,chord,delta,connected,connectedAmount,ending,climax,slow,dir,agility,cantabile,heldToFast,
  glide,glideAmount,
  attack,
  release,
  // Keep direct note level proud and responsive; subtle phrase arc without onset ducking
  level:lin(e*(.86*dir*lyric+.62*lift+.55*climax-P.duckDb*.24*lyric)),
  shine:e*(.80*dir*lyric+lift*.90+air*.30+P.colorShift*.24),
  swell:e*cantabile*(.58+.58*vib),
  filterLift:e*P.veilLift*(.42*lift+.58*climax+.28*Math.max(0,dir)*lyric),
  vibDelay:P.vibDelay*(1-.48*connectedAmount),
  vibPeak:P.vibPeak*(chord?.04:Math.max(.08,1-agility*.90)),
  vibRate:P.vibRate,
  depth:unit(e*(.38+.46*space+.16*wide)),
  octave:e*bass*climax*lyric};
}

export function joinShape(n,gap,dur,interval){
 const distance=Math.abs(interval);
 const agility=unit(n?.agility??0);
 const liveProvisional=dur>=60;
 // In live play (provisional dur=120 s) or held-to-fast transitions, never allow a 98 ms sluggish
 // crossfade calculated from how long the PREVIOUS note was held!
 const effDur=liveProvisional?(n?.heldToFast?.18:.28):dur;
 const base=(.018+.036*Math.min(.65,gap))*(1-.52*agility);
 const styled=base*(1+(n?.amount||0)*(distance===0?-.18:distance<=4?.22*(1-agility):-.08));
 const ceiling=liveProvisional?.034:(.058-.030*agility);
 return Math.max(.010,Math.min(ceiling,gap*.38,effDur*.24,styled));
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
export function scoreEmotion(events,song,resolve,valueAt,bpm=null,map=null){
 const tracks=new Map(),energy=new Map(),groups=new Map();
 for(const t of song.tracks){
  if(!t.live?.emotion&&!t.auto?.emotion?.length&&!(song.emotionGlobal>0))continue;
  const cfg=emotionConfig(t,resolve(t.inst)?.fam,{globalAmount:song.emotionGlobal||0});
  if(cfg)tracks.set(t.id,{t,cfg});
 }
 if(!tracks.size)return events;
 const effBpm=Number.isFinite(+bpm)&&+bpm>0?+bpm:Number.isFinite(+song?.bpm)&&+song.bpm>0?+song.bpm:120;
 const toSec=b=>(map&&typeof map.bt==='function')?map.bt(b):(b*60/effBpm);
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
   const atSec=toSec(beat),durSec=Math.max(.001,toSec(beat+e.dur)-atSec);
   const v=unit(valueAt(t.auto?.emotion||[],beat,cfg.amount));
   const prevDt=notes[i-1]?Math.abs(atSec-toSec(notes[i-1].beat)):Infinity;
   const nextDt=notes[i+1]?Math.abs(toSec(notes[i+1].beat)-atSec):Infinity;
   // True simultaneous chord only (< 18 ms) so grace notes, trills and fast arpeggios keep phrasing.
   const chord=prevDt<.018||nextDt<.018;
   const now=energy.get(bar)||0,prior=((energy.get(bar-1)||0)+(energy.get(bar-2)||0))*.5;
   const crest=cfg.frisson&&audible.has(id)&&bar>0?unit((now/top-.52)*2.1)*unit((now-prior)/top*2.7)*unit((e.vel-.48)*2.4):0;
   const last=!(notes[i+1]&&toSec(notes[i+1].beat)<=atSec+durSec+.25);
   const n=nuance(prev,e.midi,atSec,durSec,e.vel,v,cfg.scene,chord,last,crest,cfg.detached,cfg.family);
   n.fromScore=true;
   e.opts.emotional=n;
   const gap=prev?atSec-prev.at:1;
   const cadence=prev?prev.cadence*.55+Math.min(1.5,gap)*.45:Math.min(1.5,durSec);
   prev={midi:e.midi,at:atSec,end:atSec+durSec,chord,cadence};
   if(!cfg.frissonBass||n.octave<.28||e.midi<48||e.midi>93||durSec<.2||e.opts.layer?.length||e.opts.stac||e.opts.pizz||cfg.family==='percu')continue;
   if(!resolve('vc'))continue;
   if(!candidatesByBar.has(bar))candidatesByBar.set(bar,[]);
   candidatesByBar.get(bar).push({id:String(id),e,n,cfg,t,score:frissonCandidateScore({e,n,cfg,t})});
  }
 }
 // Classement global par mesure : indépendant de l'ordre des pistes dans song.tracks.
 for(const list of candidatesByBar.values()){
  list.sort((a,b)=>b.score-a.score||b.e.midi-a.e.midi||a.e.beat-b.e.beat||a.id.localeCompare(b.id));
  const best=list[0];
  best.e.opts.layer=[{inst:'vc',shift:-12,gain:.24*best.n.octave,att:1.35,emotionBass:true}];
 }
 return events;
}

export function colors(config,amount){
 const key=sceneKey(config.scene),[, ,vib,wide,space,air,,bass]=SCENES[key],P=SCENE_PROFILES[key];
 const archKey=instrumentArchetype(config),A=ARCHETYPES[archKey];
 const x=unit(amount);
 const noVib=['claviers','pincees','percu'].includes(config.family)||A.vibDepth===0;
 // Respect banks that already carry author vibrato or expressive solo recordings to avoid double-vibrato warble
 const hint=`${config.inst||''} ${config.name||''}`.toLowerCase();
 const expressiveSolo=/slinky|solo|spurs|expressive/.test(hint);
 const vibScale=config.hasAuthorVibrato?.22:(expressiveSolo?.72:1);
 // Smoothly morph upper air-absorption ceiling from transparent 18.5 kHz to the scene's sculpted acoustic silhouette
 const targetVeil=clamp(Math.min(P.veilHz,P.veilHz*(A.veilBase/6400)),2400,17800);
 const veilHz=x<=0?18500:Math.round(18500*Math.pow(targetVeil/18500,x));
 // Anti-double-reverb: when track already has Ambiance or bank convolution reverb, keep phrasing & mic tone
 // full while gently trimming redundant room wash so two reverbs never smear into a synthetic tunnel.
 const roomScaleExisting=config.hasRoom?.48:1;
 const widthScaleExisting=config.hasRoom?.48:1;
 const width=round3(clamp(wide*x**1.12*.34*A.widthMul*P.driftMul*widthScaleExisting,0,.34));
 const warmth=x*clamp(P.bodyDb*A.warmMul,-2.5,3.8);
 const presence=x*clamp(P.focusDb*A.presMul,-2.4,3.0);
 const airDb=x*clamp(P.airDb*A.airMul,-3.5,3.4);
 // Zero WaveShaper harmonics: 100% pure acoustic path with zero electronic saturation or chord IMD
 const harmonics=0;
 const room=round3(x*clamp(Math.max(space*P.roomGain,P.roomGain*.82)*A.roomMul*roomScaleExisting,.04,.44));
 // Equal-power acoustic space blend between close wooden chamber (0) and grand concert hall (1) — zero Doppler
 const spaceBlend=clamp((P.roomScale-.48)/1.08,0,1);
 const chamberMix=round3(Math.cos(spaceBlend*Math.PI*.5));
 const hallMix=round3(Math.sin(spaceBlend*Math.PI*.5));
 // Loudness compensation: cap direct dry attenuation to <= 0.38 dB so raising Emotion never makes a track recede.
 const eqHeadroom=Math.max(0,warmth)*.04+Math.max(0,presence)*.04+Math.max(0,airDb)*.03;
 const wetHeadroom=.10+.16*width+.08*bass+.18*room;
 const dryDb=Math.min(0.38,x*(wetHeadroom+eqHeadroom));
 return {
  width,
  vibrato:noVib?0:round2(x*vib*A.vibDepth*vibScale),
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
  chamberMix,
  hallMix,
  tapL:P.tapL,
  tapR:P.tapR,
  tapLp:P.tapLp,
  fdnDecay:round2(P.fdnDecay),
  fdnHigh:P.fdnHigh,
  fdnMotion:P.fdnMotion,
  irSize:P.irSize,
  irTone:P.irTone,
  driftHz:P.driftHz,
  dry:x<=0?1:lin(-dryDb)
 };
}

const round2=v=>Math.round(v*100)/100;
const round3=v=>Math.round(v*1000)/1000;
