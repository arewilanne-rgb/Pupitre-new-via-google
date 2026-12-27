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
 float dc[2]={};
 explicit StudioSVF(Engine& e):StudioBase(e,NodeType::SVF,1,1){add(6000,30,22000);add(.7,.3,12);add(0,0,1);}
 void process(int64_t frame)override{
  computeParams(frame);auto& in=inputBus[0];auto& o=outputBus[0];
  const float g=std::tan(kPi*std::min(.45,v(0)/eng.sampleRate)),k=1/v(1),d=v(2);
  const float dcA=d>0?1.f-std::exp(-2.f*float(kPi)*12.f/float(eng.sampleRate)):0.f;
  o.channels=std::min(2,in.channels);o.silent=false;
  for(int c=0;c<o.channels;c++)for(int i=0;i<kQ;i++){
   auto& f=state[c];f.tick(in.silent?0:in.ch[c][i],g,k);
   if(d>0){
    f.s1/=std::sqrt(1.f+d*f.s1*f.s1);
    const float x=f.low,asym=x+0.12f*d*x*x;
    dc[c]+=dcA*(asym-dc[c]);
    o.ch[c][i]=asym-dc[c];
   }else{
    o.ch[c][i]=f.low;
   }
  }
 }
};
struct StudioDynamics final:StudioBase {
 const bool eq;
 float lp[2]={},power=0,env=0,gain=1;
 StateVariable bands[2],keys[2];
 std::vector<float> history;
 int pos=0;
 StudioDynamics(Engine& e,bool dynamic):StudioBase(e,dynamic?NodeType::Dynamic:NodeType::Pro,2,1),eq(dynamic),history(std::max(1,int(e.sampleRate*.01)),0){
  add(-16,-72,0);add(2,1,20);add(25,.2,200);add(110,10,2000);add(110,20,250);add(0,0,1);
  add(2200,30,18000);add(1,.2,8);add(2.5,0,18);add(0,0,1);add(0,0,1);
 }
 void process(int64_t frame)override{
  computeParams(frame);
  auto& in=inputBus[0];auto& o=outputBus[0];auto& key=inputBus[v(10)>.5?1:0];
  o.channels=std::min(2,in.channels);o.silent=false;
  const float sr=eng.sampleRate,alpha=1-std::exp(-2*kPi*v(4)/sr);
  const float g=std::tan(kPi*std::min(.45f,v(6)/sr)),k=1/v(7);
  const bool opt=v(5)>.5, shelf=v(9)>.5;
  const float up=1-std::exp(-1000/(sr*(opt?15:v(2)))),down=1-std::exp(-1000/(sr*v(3)));
  const float threshold=std::pow(10.f,v(0)/20),slope=1-1/v(1),floorGain=std::pow(10.f,-v(8)/20);
  for(int i=0;i<kQ;i++){
   float pk=0;
   for(int c=0;c<std::min(2,key.channels);c++){
    float x=key.silent?0:key.ch[c][i];
    if(eq){keys[c].tick(x,g,k);x=shelf?keys[c].low:keys[c].band;}
    else{lp[c]+=alpha*(x-lp[c]);x-=lp[c];}
    pk=std::max(pk,std::abs(x));
   }
   power+=pk*pk-history[pos];history[pos]=pk*pk;if(++pos==int(history.size()))pos=0;
   float level=.35f*pk+.65f*std::sqrt(std::max(0.f,power/history.size()));
   env+=(level-env)*(level>env?up:down*(opt?(env>threshold*2?1.5f:.29f):1));
   float target=env<=threshold?1:std::pow(threshold/env,slope);
   if(eq)target=std::max(floorGain,target);
   gain+=(target-gain)*.07f;
   for(int c=0;c<o.channels;c++){
    const float x=in.silent?0:in.ch[c][i];
    if(eq){auto& b=bands[c];b.tick(x,g,k);o.ch[c][i]=x+(gain-1)*(shelf?b.low:b.band);}
    else o.ch[c][i]=x*gain;
   }
  }
 }
};
struct StudioRoom final:StudioBase {
 static constexpr int kLines=16;
 static constexpr int kErTaps=6;
 struct Line {
  std::vector<float> buf;
  int pos=0,delay=0;
  float lpLow=0,lpHigh=0,phase=0,step=0;
  float read(float d) const {
   const int sz=int(buf.size());
   const int a=int(d);
   int j=pos-a;if(j<0)j+=sz;
   const int j1=j?j-1:sz-1;
   return buf[j]+(d-a)*(buf[j1]-buf[j]);
  }
  void put(float x){buf[pos]=x;if(++pos==int(buf.size()))pos=0;}
 };
 Line line[kLines],ap[2][4],pre[2];
 std::vector<float> erBuf[2];
 int erPos=0,erTap[2][kErTaps]={};
 float erGain[2][kErTaps]={};
 float erLp[2]={},hpState[2]={},sideHp=0,preDelaySmooth=0;
 int remaining=0;
 explicit StudioRoom(Engine& e):StudioBase(e,NodeType::Room,1,1){
  // Param indices 0/1/2 kept identical to 8-line version for backward compatibility.
  add(1,.2,12);add(.55,.1,1);add(.5,0,1);
  add(0,0,120);add(.80,.3,1.3);add(.35,0,1);add(1.0,0,1.4);add(120,20,600);
  const double sr=e.sampleRate;
  auto isPrime=[](int x){if(x<2)return false;for(int d=2;d*d<=x;d++)if(x%d==0)return false;return true;};
  // 16 distinct prime (pairwise coprime) delay lines spanning ~29 ms to ~89 ms.
  int prev=0;
  for(int i=0;i<kLines;i++){
   auto& l=line[i];
   const double ms=29.0*std::pow(89.0/29.0,double(i)/double(kLines-1));
   int n=std::max({8,prev+1,int(std::lround(sr*ms*0.001))});
   while(!isPrime(n))++n;
   prev=n;
   l.delay=n;
   l.buf.assign(n+int(std::ceil(sr*0.0015))+4,0.f);
   l.phase=float(2.0*kPi*i/kLines);
   l.step=float(2.0*kPi*(0.27+0.043*i)/sr);
  }
  for(int c=0;c<2;c++){
   for(int m=0;m<4;m++){
    const int an=std::max(8,int(sr*(0.0023+0.00117*m+0.00017*c)));
    ap[c][m].buf.assign(an,0.f);
   }
   pre[c].buf.assign(std::max(16,int(std::ceil(sr*0.130))+4),0.f);
   erBuf[c].assign(std::max(16,int(std::ceil(sr*0.048))+4),0.f);
  }
  // Asymmetric 6-tap L / 6-tap R wall+ceiling early reflections (7..43 ms).
  static constexpr float kErMsL[kErTaps]={7.3f,12.7f,19.1f,25.3f,32.9f,40.7f};
  static constexpr float kErMsR[kErTaps]={8.9f,14.3f,21.7f,28.1f,35.7f,42.9f};
  static constexpr float kErGL[kErTaps]={0.52f,-0.44f,0.36f,-0.30f,0.24f,-0.18f};
  static constexpr float kErGR[kErTaps]={-0.50f,0.42f,-0.34f,0.28f,-0.22f,0.16f};
  const int erMax=int(erBuf[0].size())-2;
  for(int t=0;t<kErTaps;t++){
   erTap[0][t]=std::clamp(int(std::lround(sr*kErMsL[t]*0.001)),1,erMax);
   erTap[1][t]=std::clamp(int(std::lround(sr*kErMsR[t]*0.001)),1,erMax);
   erGain[0][t]=kErGL[t];
   erGain[1][t]=kErGR[t];
  }
 }
 void process(int64_t frame)override{
  computeParams(frame);const auto& in=inputBus[0];auto& o=outputBus[0];
  const float sr=eng.sampleRate;
  const float rt=std::clamp(v(0),0.2f,12.f);
  const float high=std::clamp(v(1),0.1f,1.f);
  const float depth=0.0006f*sr*std::clamp(v(2),0.f,1.f);
  const float predelayMs=std::clamp(v(3),0.f,120.f);
  const float lowDecay=std::clamp(v(4),0.3f,1.3f);
  const float early=std::clamp(v(5),0.f,1.f);
  const float width=std::clamp(v(6),0.f,1.4f);
  const float lowcutHz=std::clamp(v(7),20.f,600.f);
  const float rtLow=std::clamp(rt*lowDecay,0.15f,16.f);
  const float maxRt=std::max(rt,rtLow);
  if(!in.silent)remaining=int((maxRt*1.6f+predelayMs*0.001f+0.30f)*sr);
  if(remaining<=0){o.setSilent(2);return;}
  remaining-=kQ;o.channels=2;o.silent=false;
  float gMid[kLines],gLow[kLines],offset[kLines],inc[kLines];
  for(int j=0;j<kLines;j++){
   auto& l=line[j];
   gMid[j]=std::pow(0.001f,l.delay/(rt*sr));
   gLow[j]=std::pow(0.001f,l.delay/(rtLow*sr));
   offset[j]=depth*std::sin(l.phase);
   l.phase+=l.step*kQ;
   if(l.phase>=float(2.0*kPi))l.phase-=float(2.0*kPi);
   inc[j]=(depth*std::sin(l.phase)-offset[j])/kQ;
  }
  const float hpAlpha=1.f-std::exp(-2.f*float(kPi)*lowcutHz/sr);
  const float aLow=1.f-std::exp(-2.f*float(kPi)*250.f/sr);
  const float fcHigh=std::min(sr*0.45f,1600.f+high*10400.f);
  const float aHigh=1.f-std::exp(-2.f*float(kPi)*fcHigh/sr);
  const float highDampGain=0.25f+0.70f*high;
  const float erAlpha=1.f-std::exp(-2.f*float(kPi)*4800.f/sr);
  const float sideHpAlpha=1.f-std::exp(-2.f*float(kPi)*120.f/sr);
  const float preMax=float(pre[0].buf.size()-4);
  const float preTarget=std::clamp(predelayMs*0.001f*sr,0.f,preMax);
  const float preStep=(preTarget-preDelaySmooth)/kQ;
  const int erSz=int(erBuf[0].size());
  const float erScale=0.45f*early;
  for(int i=0;i<kQ;i++){
   preDelaySmooth+=preStep;
   const float pd=std::clamp(preDelaySmooth,0.f,preMax);
   const int pdA=int(pd);
   const float pdFrac=pd-pdA;
   float dry[2];
   for(int c=0;c<2;c++){
    const float raw=in.silent?0.f:in.ch[std::min(c,in.channels-1)][i];
    hpState[c]+=hpAlpha*(raw-hpState[c]);
    const float hp=raw-hpState[c];
    auto& pr=pre[c];
    const int pSz=int(pr.buf.size());
    pr.buf[pr.pos]=hp;
    int j0=pr.pos-pdA;if(j0<0)j0+=pSz;
    const int j1=j0?j0-1:pSz-1;
    const float px=pr.buf[j0]+pdFrac*(pr.buf[j1]-pr.buf[j0]);
    if(++pr.pos==pSz)pr.pos=0;
    erBuf[c][erPos]=px;
    float x=px;
    for(auto& d:ap[c]){const float z=d.buf[d.pos]-0.6f*x;d.put(x+0.6f*z);x=z;}
    dry[c]=x;
   }
   float erSum[2]={};
   if(erScale>0.f){
    for(int t=0;t<kErTaps;t++){
     int jL=erPos-erTap[0][t];if(jL<0)jL+=erSz;
     int jR=erPos-erTap[1][t];if(jR<0)jR+=erSz;
     erSum[0]+=erGain[0][t]*erBuf[0][jL];
     erSum[1]+=erGain[1][t]*erBuf[1][jR];
    }
    erLp[0]+=erAlpha*(erSum[0]-erLp[0]);
    erLp[1]+=erAlpha*(erSum[1]-erLp[1]);
    const float eL=erLp[0],eR=erLp[1];
    erSum[0]=erScale*(0.85f*eL+0.15f*eR);
    erSum[1]=erScale*(0.85f*eR+0.15f*eL);
   }
   if(++erPos==erSz)erPos=0;
   float y[kLines],damped[kLines];
   for(int j=0;j<kLines;j++){
    auto& l=line[j];
    const float x=l.read(l.delay+offset[j]);
    offset[j]+=inc[j];
    y[j]=x;
    // 2-band shelving split: lo (<250 Hz), mid (250..fcHigh), hi (>fcHigh).
    l.lpLow+=aLow*(x-l.lpLow);
    const float lo=l.lpLow;
    const float rest=x-lo;
    l.lpHigh+=aHigh*(rest-l.lpHigh);
    const float mid=l.lpHigh;
    const float hi=rest-mid;
    damped[j]=gLow[j]*lo+gMid[j]*(mid+highDampGain*hi);
   }
   const float outL=0.35f*(y[0]+y[2]-y[4]-y[6]+y[8]-y[10]-y[12]+y[14])+erSum[0];
   const float outR=0.35f*(y[1]-y[3]+y[5]-y[7]-y[9]+y[11]-y[13]+y[15])+erSum[1];
   // M/S stereo width with bass mono coherence (HPF on Side at ~120 Hz).
   const float m=0.5f*(outL+outR);
   const float s=0.5f*(outL-outR);
   sideHp+=sideHpAlpha*(s-sideHp);
   const float sCoh=(s-sideHp)*width;
   o.ch[0][i]=m+sCoh;
   o.ch[1][i]=m-sCoh;
   // Orthogonal 16x16 Fast Walsh-Hadamard Transform (4 butterfly stages, scale 0.25f).
   for(int h=1;h<kLines;h<<=1){
    for(int a=0;a<kLines;a+=h<<1){
     for(int j=a;j<a+h;j++){
      const float u=damped[j],w=damped[j+h];
      damped[j]=u+w;
      damped[j+h]=u-w;
     }
    }
   }
   for(int j=0;j<kLines;j++){
    const float sign=(j&2)?-0.25f:0.25f;
    line[j].put(0.25f*damped[j]+sign*dry[j&1]);
   }
  }
 }
};
