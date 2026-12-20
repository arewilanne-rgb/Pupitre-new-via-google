// One gesture per performed note, shared by every microphone and velocity layer.
export function phraseGesture(history,key,{at,midi,duration,velocity,legato=false,phrase=0,humanize=0,repeat=true}) {
  const prior=history.get(key);
  const gap=prior?at-prior.at:Infinity;
  const chord=Math.abs(gap)<.004;
  const connected=gap>.004&&gap<1.6&&!prior?.chord&&prior?.end>=at-.055;
  const interval=prior?Math.abs(midi-prior.midi):0;
  const count=repeat&&gap>.004&&gap<.65&&!interval&&!prior?.chord?prior.count+1:0;
  if(gap>=0)history.set(key,{at,midi,end:at+duration,count,chord});
  if(history.size>512)history.delete(history.keys().next().value);
  const link=legato&&connected&&interval>0&&interval<=12;
  const speed=Math.max(0,1-gap/.55);
  const soften=link?(1-interval/16)*(.2+.34*speed):connected&&interval ? .09 : 0;
  const bow=count?[0,-.045,.025,-.018][count%4]:0;
  // A slow common accent per ensemble, sampled at the note onset. No random pitch shifts.
  const breath=.012*Math.sin(2*Math.PI*at/5.6)*humanize;
  return {attack:1-phrase*soften+bow*humanize*2,gain:1+breath+bow*humanize,
    release:1+phrase*(Math.min(1,duration/1.5)*.23-.1+(velocity-.5)*.1),
    linked:link,count};
}

export function phraseEnvelope(base,r,gesture){
  if(!gesture||r.authorAdsr==null||r.ampEnvelope===false||r.ctl?.some(q=>q.p.startsWith('ENV_')))return base;
  return {...base,attack:base.attack*((r.authorAdsr&1)?1:gesture.attack),
    release:base.release*((r.authorAdsr&8)?1:gesture.release)};
}

export function victimScore(v,now,sameNote=false){
  const at=v.scheduledStart??v.startedAt??now;
  const off=v.releasedAt??v.noteOff??Infinity;
  const tail=off<=now&&!v.ignoreNoteOff;
  if(v.cancelled||v.end<=now)return -100;
  if(at>now+.002)return 10;
  const age=Math.max(0,now-at);
  const gain=v.envelopeAt?.(now);
  const energy=Number.isFinite(gain)?Math.abs(gain):Math.max(.05,v.vel??.7)*(tail?Math.exp(-(now-off)*4):1);
  if(v.end<=now+.012)return -10+energy;
  if(v.isReleaseSample&&age<.09)return 4+energy;
  if(tail||v.isReleaseSample)return Math.min(1,energy)+(tail&&now-off<.06 ? .5 : 0);
  const liveBonus = v.liveHeld ? 2.0 : 0;
  return 2+liveBonus+Math.min(1,energy)+(v.midi<48 ? .35 : 0)-(sameNote ? .3 : 0)-Math.min(.4,age*.1);
}

export function roomRecorded(meta){
  return !!(meta?.mark||meta?.dfx?.chain?.some(e=>['conv','reverb'].includes(e.type)&&(e.mix??e.wet??1)>.01)||
    meta?.dfx?.buses?.some(b=>b.effects?.some(e=>['convolution','reverb'].includes(e.type)))||
    /\b(room|ambient|distant|far|hall|cathedral|church)\b/i.test(String(meta?.source||'').replace(/[_-]/g,' ')));
}
