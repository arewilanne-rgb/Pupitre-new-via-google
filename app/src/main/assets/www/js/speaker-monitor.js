// Output-only listening EQ. Conservative starting point for the Tab S8 Ultra,
// requiring listening tests on the physical tablet. No change to export or headphone paths.
export function speakerProfile({profile,amount}={}){
 const x=Math.max(0,Math.min(1,Number.isFinite(+amount)?+amount:.5));
 const name=['clarity','s8u'].includes(profile)?profile:'source';
 return {profile:name,amount:x,levels:name==='s8u'?[-2.8*x,1.35*x,-1*x]:[name==='clarity'?-4*x:0,0,0]};
}
export function speakerMonitor(context,config={}){
 const input=context.createGain(),output=context.createGain(),dry=context.createGain(),wet=context.createGain();
 const eq=[[330,.7],[1950,.85],[4700,1.15]].map(([hz,q])=>{
  const f=context.createBiquadFilter();f.type='peaking';f.frequency.value=hz;f.Q.value=q;f.gain.value=0;return f;
 });
 input.connect(dry);dry.connect(output);wet.gain.value=0;
 let attached=false,timer=null,disposed=false,current;
 const nodes=[input,output,dry,wet,...eq];
 function apply(next,immediate=false){
  if(disposed)return;
  current=speakerProfile(next);
  clearTimeout(timer);
  const on=current.profile!=='source'&&current.amount>0,at=context.currentTime;
  const adjust=(p,v)=>{if(immediate)p.value=v;else p.setTargetAtTime(v,at,.025);};
  if(on&&!attached){
   input.connect(eq[0]);eq[0].connect(eq[1]);eq[1].connect(eq[2]);eq[2].connect(wet);wet.connect(output);attached=true;
  }
  eq.forEach((f,i)=>adjust(f.gain,current.levels[i]));
  adjust(dry.gain,on?0:1);adjust(wet.gain,on?1:0);
  function detach(){
   if(!attached)return;
   input.disconnect(eq[0]);for(const n of [...eq,wet])n.disconnect();attached=false;
  }
  if(!on){if(immediate)detach();else timer=setTimeout(detach,250);}
 }
 apply(config,true);
 return {input,output,nodes,apply,info:()=>({...current,filterConnected:attached,cutDb:current.levels[0],frequency:330}),
  dispose(){disposed=true;clearTimeout(timer);for(const n of nodes)try{n.disconnect();}catch(_){}}};
}
