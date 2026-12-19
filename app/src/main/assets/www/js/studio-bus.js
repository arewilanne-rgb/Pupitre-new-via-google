const graphs=new WeakMap();
const num=(v,min,max,d=0)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):d;
const chain=(a,b)=>{a.connect(b);return b;};
function eq(ctx,last,type,hz,gain){
 const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=type==='highpass'?-3:.85;f.gain.value=num(gain,-9,9);
 return chain(last,f);
}
function shape(ctx,last,drive,protect){
 const n=ctx.createWaveShaper(),scale=4,pad=ctx.createGain(),out=ctx.createGain();
 n.oversample="2x";pad.gain.value=1/scale;out.gain.value=1;
 n.curve=Float32Array.from({length:4097},(_,i)=>{
   const x=(i/2048-1)*scale;
   const y=x+drive*x*x/(1+x*x);
   const a=Math.abs(y);
   return protect&&a>.78?Math.sign(y)*(.78+.18*Math.tanh((a-.78)/.18)):y;
 });
 chain(chain(chain(last,pad),n),out);
 return drive?eq(ctx,out,'highpass',18,0):out;
}
function group(ctx,master,id,p,zone){
 let groups=graphs.get(ctx);if(!groups)graphs.set(ctx,groups=new Map());
 let g=groups.get(id);
 if(!g){
  const input=ctx.createGain(),output=ctx.createGain();output.connect(master);
  g={input,output,refs:0,groups,id};groups.set(id,g);
 }
 const sig=JSON.stringify([p.hp,p.body,p.presence,p.glue,p.drive,p.room,p.zone,p.scHpfHz,p.opto,p.roomModel]);
 if(g.sig!==sig){
  g.sig=sig;g.input.disconnect();g.last?.disconnect();g.send?.disconnect();g.room?.disconnect();g.room=null;g.send=null;
  let x=g.input;
  if(p.hp>0)x=eq(ctx,x,'highpass',num(p.hp,20,180),0);
  if(p.body)x=eq(ctx,x,'peaking',200,p.body);
  if(p.presence)x=eq(ctx,x,'peaking',3200,p.presence);
  if(p.glue){
   const pro=ctx.supports?.('studio45'), c=pro?ctx.studioProcessor('pro'):ctx.createDynamicsCompressor();
   if(pro){c.hpf.value=num(p.scHpfHz,20,250,110);c.opto.value=p.opto?1:0;}
   else{c.threshold.value=-16;c.ratio.value=2;c.attack.value=.025;c.release.value=.11;c.knee.value=6;}
   x=chain(x,c);
  }
  if(p.drive>0)x=shape(ctx,x,num(p.drive,0,.15),true);
  g.last=x;x.connect(g.output);
  if(p.room>0){
   const send=ctx.createGain();send.gain.value=num(p.room,0,.5);x.connect(send);
   if(p.roomModel&&ctx.supports?.('studio45')){
    const room=g.room=ctx.studioProcessor('room');
    room.decay.value=[1,.45,1,2.4][p.roomModel]||1;
    room.high.value=p.roomModel===2?.41:.62;
    chain(send,room).connect(master);
   }else send.connect(zone(Math.round(num(p.zone,0,2,1))).input);
   g.send=send;
  }
 }
 return g;
}
export function unlinkStrip(b){
 const r=b?.stripRoute;if(!r)return;
 r.detach?.();b.strip.disconnect();r.cinema?.output.disconnect();r.last.disconnect();
 if(r.g&&!--r.g.refs){const g=r.g;g.input.disconnect();g.last.disconnect();g.output.disconnect();g.send?.disconnect();g.room?.disconnect();g.room=null;g.groups.delete(g.id);}
 b.stripRoute=null;
}
export function routeStrip(ctx,b,master,id,p,settings,zone,feed){
 const sig=JSON.stringify([id,settings,!!b.cinema]);
 const g=id?group(ctx,master,id,p,zone):null;
 if(b.stripRoute?.sig===sig&&b.stripRoute.g===g)return;
 if(g)g.refs++;
 unlinkStrip(b);
 let x=b.strip,detach;
 if(b.cinema){x.connect(b.cinema.input);x=b.cinema.output;}
 if(ctx.supports?.('studio45')){
  if(settings.zdfHz>0){
   const f=ctx.studioProcessor('svf');f.frequency.value=num(settings.zdfHz,40,18000);
   f.q.value=num(settings.zdfQ,.3,8,.7);f.drive.value=num(settings.zdfDrive,0,1);x=chain(x,f);
  }
  const key=settings.dynamicKey;
  if(key&&feed&&key.sourceId){
   const n=ctx.studioProcessor('dynamic'),source=feed(key.sourceId);
   n.external.value=1;n.frequency.value=num(key.frequency,35,16000,2200);n.depth.value=num(key.depth,0,9,2.5);
   n.q.value=1.1;n.threshold.value=-38;n.ratio.value=4;n.attackMs.value=6;n.releaseMs.value=140;
   source.connect(n,0,1);detach=()=>source.disconnect(n);x=chain(x,n);
  }
 }
 const modes=[null,[110,223,445,879,1756],[98,196,283,494,977],[175,351,706,1050,2100]][settings.bodyIR];
 if(modes&&settings.bodyMix>0){
  const sr=ctx.sampleRate,ir=ctx.createBuffer(2,Math.round(sr*.021),sr);
  for(let c=0;c<2;c++){
   const a=ir.getChannelData(c);let weight=0;
   for(let i=0;i<a.length;i++){
    a[i]=Math.exp(-6*i/a.length)*modes.reduce((s,f,j)=>s+Math.sin(2*Math.PI*f*(1+c*.003)*i/sr)/(1+j),0);
    weight+=Math.abs(a[i]);
   }
   for(let i=0;i<a.length;i++)a[i]/=weight||1;
  }
  const conv=ctx.createConvolver(),wet=ctx.createGain(),sum=ctx.createGain();
  conv.normalize=false;conv.buffer=ir;wet.gain.value=num(settings.bodyMix,0,.25);
  chain(chain(x,conv),wet).connect(sum);x.connect(sum);x=sum;
 }
 for(const [name,hz] of [['body',200],['presence',3200],['air',8000]])
  if(settings[name])x=eq(ctx,x,name==='air'?'highshelf':'peaking',hz,settings[name]);
 if((settings.attack||settings.sustain)&&ctx.supports?.('transient')){
  const t=ctx.createTransientShaper();t.attackGainDb.value=num(settings.attack,-6,6);t.sustainGainDb.value=num(settings.sustain,-6,6);x=chain(x,t);
 }
 if(settings.protect)x=shape(ctx,x,0,true);
 x.connect(g?.input||master);b.stripRoute={g,sig,last:x,detach,cinema:b.cinema};
}
