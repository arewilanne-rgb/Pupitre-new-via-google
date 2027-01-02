// Preallocated filters and detector states. No allocations on the audio thread.
struct StudioBase : Node {
 using Node::Node;
 void add(float value,float lo,float hi){params.emplace_back(new Param(value,lo,hi,true));params.back()->owner=this;}
 float v(int i){return params[i]->values[0];}
};
struct StateVariable {
 float s1=0,s2=0,low=0,band=0;
 void tick(float x,float g,float k){
  const float a=1/(1+g*(g+k)),b=a*(s1+g*(x-s2));
  low=s2+g*b;s1=2*b-s1;s2=2*low-s2;band=k*b;
 }
};
struct StudioSVF final:StudioBase {
 StateVariable state[2];
 explicit StudioSVF(Engine& e):StudioBase(e,NodeType::SVF,1,1){add(6000,30,22000);add(.7,.3,12);add(0,0,1);}
 void process(int64_t frame)override{
  computeParams(frame);auto& in=inputBus[0];auto& o=outputBus[0];
  const float g=std::tan(kPi*std::min(.45,v(0)/eng.sampleRate)),k=1/v(1),d=v(2);
  o.channels=std::min(2,in.channels);o.silent=false;
  for(int c=0;c<o.channels;c++)for(int i=0;i<kQ;i++){
   auto& f=state[c];f.tick(in.silent?0:in.ch[c][i],g,k);
   if(d>0)f.s1/=std::sqrt(1+d*f.s1*f.s1);
   o.ch[c][i]=f.low;
  }
 }
};
struct StudioDynamics final:StudioBase {
 const bool eq;
 float lp[2]={},power=0,env=0,gain=1;
 StateVariable bands[2],keys[2];
 std::vector<float> history;
 int pos=0,silentFrames=0,settleFrames=1;
 float kneeDb=0.f,peakBlend=0.35f;
 std::atomic<float> lastGrDb{0.f};
 float cTh=1e9f,cRat=-1.f,cAtk=-1.f,cRel=-1.f,cHp=-1.f,cOpt=-1.f,cFreq=-1.f,cQ=-1.f,cRng=-1.f;
 float alpha=0.f,g=0.f,k=1.f,up=0.f,down=0.f,threshold=1.f,slope=0.f,floorGain=1.f;
 StudioDynamics(Engine& e,bool dynamic):StudioBase(e,dynamic?NodeType::Dynamic:NodeType::Pro,2,1),eq(dynamic),history(std::max(1,int(e.sampleRate*.01)),0),settleFrames(std::max(1,int(e.sampleRate*.5))){
  add(-16,-72,0);add(2,1,20);add(25,.2,200);add(110,10,2000);add(110,20,250);add(0,0,1);
  add(2200,30,18000);add(1,.2,8);add(2.5,0,18);add(0,0,1);add(0,0,1);
 }
 void process(int64_t frame)override{
  computeParams(frame);
  auto& in=inputBus[0];auto& o=outputBus[0];auto& key=inputBus[v(10)>.5?1:0];
  const int nch=std::min(2,in.channels);
  if(in.silent&&key.silent){
   silentFrames+=kQ;
   if(silentFrames>=settleFrames&&env<1e-5f&&std::abs(gain-1.f)<1e-4f){lastGrDb.store(0.f,std::memory_order_relaxed);o.setSilent(nch);return;}
  }else{silentFrames=0;}
  o.channels=nch;o.silent=false;
  const float sr=eng.sampleRate,pTh=v(0),pRat=v(1),pAtk=v(2),pRel=v(3),pHp=v(4),pOpt=v(5),pFreq=v(6),pQ=v(7),pRng=v(8);
  const bool opt=pOpt>.5f, shelf=v(9)>.5f;
  const float kDb=kneeDb,pBlend=peakBlend,rBlend=1.f-pBlend;
  if(pHp!=cHp){cHp=pHp;alpha=1-std::exp(-2*kPi*pHp/sr);}
  if(pFreq!=cFreq){cFreq=pFreq;g=std::tan(kPi*std::min(.45f,pFreq/sr));}
  if(pQ!=cQ){cQ=pQ;k=1/pQ;}
  if(pAtk!=cAtk||pOpt!=cOpt){cAtk=pAtk;cOpt=pOpt;up=1-std::exp(-1000/(sr*(opt?15:pAtk)));}
  if(pRel!=cRel){cRel=pRel;down=1-std::exp(-1000/(sr*pRel));}
  if(pTh!=cTh){cTh=pTh;threshold=std::pow(10.f,pTh/20);}
  if(pRat!=cRat){cRat=pRat;slope=1-1/pRat;}
  if(pRng!=cRng){cRng=pRng;floorGain=std::pow(10.f,-pRng/20);}
  float minGain=1.f;
  for(int i=0;i<kQ;i++){
   float pk=0;
   for(int c=0;c<std::min(2,key.channels);c++){
    float x=key.silent?0:key.ch[c][i];
    if(eq){keys[c].tick(x,g,k);x=shelf?keys[c].low:keys[c].band;}
    else{lp[c]+=alpha*(x-lp[c]);x-=lp[c];}
    pk=std::max(pk,std::abs(x));
   }
   power+=pk*pk-history[pos];history[pos]=pk*pk;if(++pos==int(history.size()))pos=0;
   const float level=pBlend*pk+rBlend*std::sqrt(std::max(0.f,power/history.size()));
   env+=(level-env)*(level>env?up:down*(opt?(env>threshold*2?1.5f:.29f):1));
   float target=1.f;
   if(kDb<=.05f){
    target=env<=threshold?1.f:std::pow(threshold/env,slope);
   }else{
    const float envDb=20.f*std::log10(std::max(1e-9f,env));
    const float over=envDb-pTh,halfK=.5f*kDb;
    if(over<=-halfK)target=1.f;
    else if(over<halfK){const float d=over+halfK;target=std::pow(10.f,-slope*d*d/(40.f*kDb));}
    else target=std::pow(10.f,-slope*over/20.f);
   }
   if(eq)target=std::max(floorGain,target);
   gain+=(target-gain)*.07f;
   if(gain<minGain)minGain=gain;
   for(int c=0;c<o.channels;c++){
    const float x=in.silent?0:in.ch[c][i];
    if(eq){auto& b=bands[c];b.tick(x,g,k);o.ch[c][i]=x+(gain-1)*(shelf?b.low:b.band);}
    else o.ch[c][i]=x*gain;
   }
  }
  lastGrDb.store(minGain<.9999f?20.f*std::log10(std::max(1e-6f,minGain)):0.f,std::memory_order_relaxed);
 }
};
struct StudioRoom final:StudioBase {
 struct Line {
  std::vector<float> buf;int pos=0;float low=0,cs=1,sn=0,dcs=1,dsn=0;int delay=0;
  float read(float d){
   int a=int(d),j=pos-a;if(j<0)j+=buf.size();
   return buf[j]+(d-a)*(buf[j?j-1:buf.size()-1]-buf[j]);
  }
  void put(float x){buf[pos]=x;if(++pos==int(buf.size()))pos=0;}
 };
 Line line[8],ap[2][4];int remaining=0;
 float cachedRt=-1.f,cachedFeedback[8]{};
 explicit StudioRoom(Engine& e):StudioBase(e,NodeType::Room,1,1){
  add(1,.2,10);add(.55,.1,1);add(.5,0,1);
  const double sr=e.sampleRate;
  for(int i=0;i<8;i++){
   auto& l=line[i];int n=int(sr*(.024+.0037*i));
   auto prime=[](int x){for(int i=2;i*i<=x;i++)if(x%i==0)return false;return true;};
   while(!prime(n))++n;
   const float phase=.785398f*i,step=float(2*kPi*(.30+.07*i)/sr);
   l.delay=n;l.buf.resize(n+int(sr*.001)+4);
   l.cs=std::cos(phase);l.sn=std::sin(phase);
   l.dcs=std::cos(step*kQ);l.dsn=std::sin(step*kQ);
   auto& d=ap[i/4][i%4];d.buf.resize(int(sr*(.0023+.00117*(i%4)+.00013*(i/4))));
  }
 }
 void process(int64_t frame)override{
  computeParams(frame);const auto& in=inputBus[0];auto& o=outputBus[0];
  const float sr=eng.sampleRate,rt=v(0),damp=v(1),depth=.0006f*sr*v(2);
  if(!in.silent)remaining=int((rt*1.6f+.25f)*sr);
  if(remaining<=0){o.setSilent(2);return;}
  remaining-=kQ;o.channels=2;o.silent=false;
  if(std::abs(rt-cachedRt)>1e-3f){
   cachedRt=rt;
   for(int j=0;j<8;j++)cachedFeedback[j]=std::pow(.001f,line[j].delay/(rt*sr));
  }
  const float* feedback=cachedFeedback;
  float offset[8],inc[8];
  const float invQ=1.f/float(kQ);
  for(int j=0;j<8;j++){
   auto& l=line[j];
   const float s0=l.sn;
   const float ncs=l.cs*l.dcs-l.sn*l.dsn;
   const float nsn=l.sn*l.dcs+l.cs*l.dsn;
   const float renorm=1.5f-.5f*(ncs*ncs+nsn*nsn);
   l.cs=ncs*renorm;l.sn=nsn*renorm;
   offset[j]=depth*s0;
   inc[j]=depth*(l.sn-s0)*invQ;
  }
  const float a=1-std::exp(-2*kPi*3500/sr);
  for(int i=0;i<kQ;i++){
   float dry[2],y[8],sum=0;
   for(int c=0;c<2;c++){
    float x=in.silent?0:in.ch[std::min(c,in.channels-1)][i];
    for(auto& d:ap[c]){float z=d.buf[d.pos]-.6f*x;d.put(x+.6f*z);x=z;}dry[c]=x;
   }
   for(int j=0;j<8;j++){
    auto& l=line[j];float x=l.read(l.delay+offset[j]);offset[j]+=inc[j];l.low+=a*(x-l.low);
    y[j]=l.low+damp*(x-l.low);sum+=y[j];
   }
   o.ch[0][i]=.35f*(y[0]+y[2]-y[4]-y[6]);o.ch[1][i]=.35f*(y[1]-y[3]+y[5]-y[7]);
   // Householder reflection I - 2*11'/8.
#if defined(__aarch64__)
   for(int j=0;j<8;j+=4)vst1q_f32(y+j,vmulq_f32(vld1q_f32(feedback+j),vsubq_f32(vld1q_f32(y+j),vdupq_n_f32(sum*.25f))));
#else
   for(int j=0;j<8;j++)y[j]=feedback[j]*(y[j]-.25f*sum);
#endif
   for(int j=0;j<8;j++)line[j].put(y[j]+(j&2?-.4f:.4f)*dry[j&1]);
  }
 }
};
