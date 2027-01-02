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
 StateVariable state[2],osState[2];
 float dc[2]={};
 float prevG=0,prevK=1.428f,prevD=0;
 bool hasPrev=false;
 explicit StudioSVF(Engine& e):StudioBase(e,NodeType::SVF,1,1){add(6000,30,22000);add(.7,.3,12);add(0,0,1);}
 void process(int64_t frame)override{
  computeParams(frame);auto& in=inputBus[0];auto& o=outputBus[0];
  const int nch=std::min(2,std::max(1,in.channels));
  const float sr=float(eng.sampleRate);
  const float fc=std::min(sr*0.45f,std::max(20.f,v(0)));
  const float gT=std::tan(float(kPi)*std::min(0.45,double(fc)/double(sr)));
  const float kT=1.f/std::max(0.1f,v(1)),dT=std::clamp(v(2),0.f,1.f);
  if(!hasPrev){prevG=gT;prevK=kT;prevD=dT;hasPrev=true;}
  if(in.silent){
   float peak=0;
   for(int c=0;c<nch;c++){
    peak=std::max(peak,std::max(std::fabs(state[c].s1),std::fabs(state[c].s2)));
    peak=std::max(peak,std::max(std::fabs(osState[c].s1),std::fabs(osState[c].s2)));
    peak=std::max(peak,std::fabs(dc[c]));
   }
   if(peak<1e-7f){prevG=gT;prevK=kT;prevD=dT;o.setSilent(nch);return;}
  }
  const float gStep=(gT-prevG)/kQ,kStep=(kT-prevK)/kQ,dStep=(dT-prevD)/kQ;
  const float dcA=1.f-std::exp(-2.f*float(kPi)*12.f/sr);
  o.channels=nch;o.silent=false;
  for(int c=0;c<nch;c++){
   float g=prevG,k=prevK,d=prevD;
   auto& f=state[c];auto& f2=osState[c];
   const float g2Scale=0.5f;
   for(int i=0;i<kQ;i++){
    g+=gStep;k+=kStep;d+=dStep;
    const float xIn=in.silent?0.f:in.ch[c][i];
    if(d>1e-5f){
     // 2x oversampled TPT SVF with soft-bounded asymmetric waveshaper to curb aliasing.
     const float g2=g*g2Scale;
     float y=0.f;
     for(int s=0;s<2;s++){
      f2.tick(xIn,g2,k);
      f2.s1/=std::sqrt(1.f+d*f2.s1*f2.s1);
      const float xc=std::clamp(f2.low,-2.f,2.f);
      y+=std::tanh(xc+0.12f*d*xc*xc);
     }
     const float asym=0.5f*y;
     dc[c]+=dcA*(asym-dc[c]);
     o.ch[c][i]=asym-dc[c];
     f.s1=f2.s1;f.s2=f2.s2;f.low=f2.low;
    }else{
     dc[c]=0.f;
     f.tick(xIn,g,k);
     f2.s1=f.s1;f2.s2=f.s2;f2.low=f.low;
     o.ch[c][i]=f.low;
    }
   }
  }
  prevG=gT;prevK=kT;prevD=dT;
 }
};
struct StudioDynamics final:StudioBase {
 const bool eq;
 float lp[2]={},env=0,gain=1;
 double power=0.0;
 StateVariable bands[2],keys[2];
 std::vector<float> history;
 int pos=0,silentFrames=0,settleFrames=1;
 float kneeDb=6.f,peakBlend=0.35f;
 std::atomic<float> lastGrDb{0.f};
 float cTh=1e9f,cRat=-1.f,cAtk=-1.f,cRel=-1.f,cHp=-1.f,cOpt=-1.f,cFreq=-1.f,cQ=-1.f,cRng=-1.f;
 float alpha=0.f,g=0.f,k=1.f,up=0.f,down=0.f,threshold=1.f,slope=0.f,floorGain=1.f,smoothA=0.f;
 StudioDynamics(Engine& e,bool dynamic):StudioBase(e,dynamic?NodeType::Dynamic:NodeType::Pro,2,1),eq(dynamic),history(std::max(1,int(e.sampleRate*.01)),0),settleFrames(std::max(1,int(e.sampleRate*.5))){
  add(-16,-72,0);add(2,1,20);add(25,.2,200);add(110,10,2000);add(110,20,250);add(0,0,1);
  add(2200,30,18000);add(1,.2,8);add(2.5,0,18);add(0,0,1);add(0,0,1);
  smoothA=1.f-std::exp(-1000.f/(float(e.sampleRate)*0.35f));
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
  const float sr=float(eng.sampleRate),pTh=v(0),pRat=std::max(1.f,v(1)),pAtk=v(2),pRel=std::max(1.f,v(3)),pHp=v(4),pOpt=v(5),pFreq=v(6),pQ=std::max(0.1f,v(7)),pRng=v(8);
  const bool opt=pOpt>.5f, shelf=v(9)>.5f;
  const float kDb=kneeDb,halfK=.5f*kDb,pBlend=peakBlend,rBlend=1.f-pBlend;
  if(pHp!=cHp){cHp=pHp;alpha=1.f-std::exp(-2.f*float(kPi)*pHp/sr);}
  if(pFreq!=cFreq){cFreq=pFreq;g=std::tan(float(kPi)*std::min(.45f,pFreq/sr));}
  if(pQ!=cQ){cQ=pQ;k=1.f/pQ;}
  if(pAtk!=cAtk||pOpt!=cOpt){
   cAtk=pAtk;cOpt=pOpt;
   // Blend user attackMs gently in opto mode instead of hardcoding 15 ms.
   const float effAtt=opt?std::max(1.f,0.5f*pAtk+7.5f):std::max(0.2f,pAtk);
   up=1.f-std::exp(-1000.f/(sr*effAtt));
  }
  if(pRel!=cRel){cRel=pRel;down=1.f-std::exp(-1000.f/(sr*pRel));}
  if(pTh!=cTh){cTh=pTh;threshold=std::pow(10.f,pTh/20.f);}
  if(pRat!=cRat){cRat=pRat;slope=1.f-1.f/pRat;}
  if(pRng!=cRng){cRng=pRng;floorGain=std::pow(10.f,-pRng/20.f);}
  const int hSz=int(history.size());
  float minGain=1.f;
  for(int i=0;i<kQ;i++){
   float pk=0.f;
   for(int c=0;c<std::min(2,key.channels);c++){
    float x=key.silent?0.f:key.ch[c][i];
    if(eq){keys[c].tick(x,g,k);x=shelf?keys[c].low:keys[c].band;}
    else{lp[c]+=alpha*(x-lp[c]);x-=lp[c];}
    pk=std::max(pk,std::abs(x));
   }
   const double p2=double(pk)*double(pk);
   power+=p2-double(history[pos]);
   history[pos]=float(p2);
   if(++pos==hSz){
    pos=0;
    // Exact double recomputation once per window eliminates floating-point RMS drift forever.
    double exact=0.0;
    for(int h=0;h<hSz;h++)exact+=double(history[h]);
    power=exact;
   }
   const float level=pBlend*pk+rBlend*std::sqrt(float(std::max(0.0,power/double(hSz))));
   const float optRatio=std::clamp((env-threshold)/std::max(1e-5f,threshold),0.f,1.f);
   const float optMul=opt?(0.29f+1.21f*optRatio):1.f;
   env+=(level-env)*(level>env?up:down*optMul);
   float target=1.f;
   if(kDb<=.05f){
    target=env<=threshold?1.f:std::pow(threshold/env,slope);
   }else if(env>1e-7f){
    const float envDb=20.f*std::log10(env);
    const float over=envDb-pTh;
    float grDb=0.f;
    if(over>halfK)grDb=slope*over;
    else if(over>-halfK){const float t=over+halfK;grDb=slope*(t*t)/(2.f*kDb);}
    if(grDb>0.f)target=std::pow(10.f,-grDb/20.f);
   }
   if(eq)target=std::max(floorGain,target);
   gain+=(target-gain)*smoothA;
   if(gain<minGain)minGain=gain;
   for(int c=0;c<o.channels;c++){
    const float x=in.silent?0.f:in.ch[c][i];
    if(eq){auto& b=bands[c];b.tick(x,g,k);o.ch[c][i]=x+(gain-1.f)*(shelf?b.low:b.band);}
    else o.ch[c][i]=x*gain;
   }
  }
  lastGrDb.store(minGain<.9999f?20.f*std::log10(std::max(1e-6f,minGain)):0.f,std::memory_order_relaxed);
 }
};
struct StudioRoom final:StudioBase {
 static constexpr int kLines=16;
 static constexpr int kErTaps=6;
 struct Line {
  std::vector<float> buf;
  int pos=0,delay=0;
  float lpLow=0,lpHigh=0,cs=1,sn=0,dcs=1,dsn=0;
  // Stateless 4-point Catmull-Rom Hermite interpolation eliminates linear-interp HF flutter.
  float read(float d) const {
   const int sz=int(buf.size());
   const int a=int(d);
   const float f=d-float(a);
   int i0=pos-a;if(i0<0)i0+=sz;if(i0>=sz)i0-=sz;
   int im1=i0+1;if(im1>=sz)im1=0;
   int ip1=i0-1;if(ip1<0)ip1=sz-1;
   int ip2=ip1-1;if(ip2<0)ip2=sz-1;
   const float y0=buf[im1],y1=buf[i0],y2=buf[ip1],y3=buf[ip2];
   const float c0=y1;
   const float c1=0.5f*(y2-y0);
   const float c2=y0-2.5f*y1+2.f*y2-0.5f*y3;
   const float c3=0.5f*(y3-y0)+1.5f*(y1-y2);
   return ((c3*f+c2)*f+c1)*f+c0;
  }
  void put(float x){buf[pos]=x;if(++pos==int(buf.size()))pos=0;}
 };
 Line line[kLines],ap[2][4],pre[2];
 std::vector<float> erBuf[2];
 int erPos=0,erTap[2][kErTaps]={};
 float erBaseMs[2][kErTaps]={};
 float erGain[2][kErTaps]={};
 float erLp[2]={},hpState[2]={},sideHp=0,preDelaySmooth=0,earlySmooth=0.35f,widthSmooth=1.f;
 float cachedRt=-1.f,cachedLowDecay=-1.f,cachedHigh=-1.f;
 alignas(16) float gMid[kLines]{},gLow[kLines]{},gHigh[kLines]{};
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
   l.buf.assign(n+int(std::ceil(sr*0.0015))+8,0.f);
   const float phase=float(2.0*kPi*i/kLines);
   const float step=float(2.0*kPi*(0.27+0.043*i)/sr);
   l.cs=std::cos(phase);l.sn=std::sin(phase);
   l.dcs=std::cos(step*kQ);l.dsn=std::sin(step*kQ);
  }
  for(int c=0;c<2;c++){
   int prevAp=0;
   for(int m=0;m<4;m++){
    int an=std::max({prevAp+1,8,int(std::lround(sr*(0.0023+0.00117*m+0.00017*c)))});
    while(!isPrime(an))++an;
    prevAp=an;
    ap[c][m].buf.assign(an,0.f);
   }
   pre[c].buf.assign(std::max(16,int(std::ceil(sr*0.130))+4),0.f);
   erBuf[c].assign(std::max(16,int(std::ceil(sr*0.062))+4),0.f);
  }
  // Asymmetric 6-tap L / 6-tap R wall+ceiling early reflections (7..43 ms).
  static constexpr float kErMsL[kErTaps]={7.3f,12.7f,19.1f,25.3f,32.9f,40.7f};
  static constexpr float kErMsR[kErTaps]={8.9f,14.3f,21.7f,28.1f,35.7f,42.9f};
  static constexpr float kErGL[kErTaps]={0.52f,-0.44f,0.36f,-0.30f,0.24f,-0.18f};
  static constexpr float kErGR[kErTaps]={-0.50f,0.42f,-0.34f,0.28f,-0.22f,0.16f};
  const int erMax=int(erBuf[0].size())-2;
  for(int t=0;t<kErTaps;t++){
   erBaseMs[0][t]=kErMsL[t];erBaseMs[1][t]=kErMsR[t];
   erTap[0][t]=std::clamp(int(std::lround(sr*kErMsL[t]*0.001)),1,erMax);
   erTap[1][t]=std::clamp(int(std::lround(sr*kErMsR[t]*0.001)),1,erMax);
   erGain[0][t]=kErGL[t];
   erGain[1][t]=kErGR[t];
  }
 }
 void process(int64_t frame)override{
  computeParams(frame);const auto& in=inputBus[0];auto& o=outputBus[0];
  const float sr=float(eng.sampleRate);
  const float rt=std::clamp(v(0),0.2f,12.f);
  const float high=std::clamp(v(1),0.1f,1.f);
  const float depth=0.0006f*sr*std::clamp(v(2),0.f,1.f);
  const float predelayMs=std::clamp(v(3),0.f,120.f);
  const float lowDecay=std::clamp(v(4),0.3f,1.3f);
  const float early=std::clamp(v(5),0.f,1.f);
  const float width=std::clamp(v(6),0.f,1.4f);
  const float lowcutHz=std::clamp(v(7),20.f,600.f);
  const float rtLow=std::clamp(rt*lowDecay,0.15f,16.f);
  // Jot per-line HF RT60 scaling: all 16 lines decay highs uniformly per second (no 2s cap on 12s halls).
  const float rtHigh=std::clamp(rt*(0.18f+0.82f*high),0.10f,rt);
  const float maxRt=std::max(rt,rtLow);
  if(!in.silent)remaining=int((maxRt*1.6f+predelayMs*0.001f+0.30f)*sr);
  if(remaining<=0){o.setSilent(2);return;}
  remaining-=kQ;o.channels=2;o.silent=false;
  const float erSizeScale=std::clamp(0.75f+0.12f*rt,0.75f,1.25f);
  const int erMax=int(erBuf[0].size())-2;
  for(int t=0;t<kErTaps;t++){
   erTap[0][t]=std::clamp(int(std::lround(sr*erBaseMs[0][t]*erSizeScale*0.001f)),1,erMax);
   erTap[1][t]=std::clamp(int(std::lround(sr*erBaseMs[1][t]*erSizeScale*0.001f)),1,erMax);
  }
  if(std::abs(rt-cachedRt)>1e-3f||std::abs(lowDecay-cachedLowDecay)>1e-3f||std::abs(high-cachedHigh)>1e-3f){
   cachedRt=rt;cachedLowDecay=lowDecay;cachedHigh=high;
   for(int j=0;j<kLines;j++){
    auto& l=line[j];
    gMid[j]=std::pow(0.001f,l.delay/(rt*sr));
    gLow[j]=std::pow(0.001f,l.delay/(rtLow*sr));
    gHigh[j]=std::pow(0.001f,l.delay/(rtHigh*sr));
   }
  }
  float offset[kLines],inc[kLines];
  const float invQ=1.f/float(kQ);
  for(int j=0;j<kLines;j++){
   auto& l=line[j];
   const float s0=l.sn;
   const float ncs=l.cs*l.dcs-l.sn*l.dsn;
   const float nsn=l.sn*l.dcs+l.cs*l.dsn;
   const float renorm=1.5f-.5f*(ncs*ncs+nsn*nsn);
   l.cs=ncs*renorm;l.sn=nsn*renorm;
   offset[j]=depth*s0;
   inc[j]=depth*(l.sn-s0)*invQ;
  }
  const float hpAlpha=1.f-std::exp(-2.f*float(kPi)*lowcutHz/sr);
  const float aLow=1.f-std::exp(-2.f*float(kPi)*250.f/sr);
  const float fcHigh=std::min(sr*0.45f,1600.f+high*10400.f);
  const float aHigh=1.f-std::exp(-2.f*float(kPi)*fcHigh/sr);
  const float erAlpha=1.f-std::exp(-2.f*float(kPi)*4800.f/sr);
  const float sideHpAlpha=1.f-std::exp(-2.f*float(kPi)*120.f/sr);
  const float preMax=float(pre[0].buf.size()-4);
  const float preTarget=std::clamp(predelayMs*0.001f*sr,0.f,preMax);
  const float preStep=(preTarget-preDelaySmooth)/kQ;
  const float earlyStep=(early-earlySmooth)/kQ;
  const float widthStep=(width-widthSmooth)/kQ;
  const int erSz=int(erBuf[0].size());
  for(int i=0;i<kQ;i++){
   preDelaySmooth+=preStep;
   earlySmooth+=earlyStep;
   widthSmooth+=widthStep;
   const float erScale=0.45f*earlySmooth;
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
   alignas(16) float y[kLines],damped[kLines];
   for(int j=0;j<kLines;j++){
    auto& l=line[j];
    const float x=l.read(l.delay+offset[j]);
    offset[j]+=inc[j];
    y[j]=x;
   }
#if defined(__aarch64__)
   // 4-lane NEON Jot 3-band shelving damping across all 16 lines.
   const float32x4_t vALow=vdupq_n_f32(aLow),vAHigh=vdupq_n_f32(aHigh);
   for(int j=0;j<kLines;j+=4){
    const float32x4_t x=vld1q_f32(y+j);
    float32x4_t lpL={line[j].lpLow,line[j+1].lpLow,line[j+2].lpLow,line[j+3].lpLow};
    float32x4_t lpH={line[j].lpHigh,line[j+1].lpHigh,line[j+2].lpHigh,line[j+3].lpHigh};
    lpL=vfmaq_f32(lpL,vALow,vsubq_f32(x,lpL));
    const float32x4_t rest=vsubq_f32(x,lpL);
    lpH=vfmaq_f32(lpH,vAHigh,vsubq_f32(rest,lpH));
    const float32x4_t hi=vsubq_f32(rest,lpH);
    const float32x4_t d=vfmaq_f32(vfmaq_f32(vmulq_f32(vld1q_f32(gLow+j),lpL),vld1q_f32(gMid+j),lpH),vld1q_f32(gHigh+j),hi);
    vst1q_f32(damped+j,d);
    line[j].lpLow=vgetq_lane_f32(lpL,0);line[j+1].lpLow=vgetq_lane_f32(lpL,1);line[j+2].lpLow=vgetq_lane_f32(lpL,2);line[j+3].lpLow=vgetq_lane_f32(lpL,3);
    line[j].lpHigh=vgetq_lane_f32(lpH,0);line[j+1].lpHigh=vgetq_lane_f32(lpH,1);line[j+2].lpHigh=vgetq_lane_f32(lpH,2);line[j+3].lpHigh=vgetq_lane_f32(lpH,3);
   }
#else
   for(int j=0;j<kLines;j++){
    auto& l=line[j];
    const float x=y[j];
    l.lpLow+=aLow*(x-l.lpLow);
    const float lo=l.lpLow;
    const float rest=x-lo;
    l.lpHigh+=aHigh*(rest-l.lpHigh);
    const float mid=l.lpHigh;
    const float hi=rest-mid;
    damped[j]=gLow[j]*lo+gMid[j]*mid+gHigh[j]*hi;
   }
#endif
   const float outL=0.35f*(y[0]+y[2]-y[4]-y[6]+y[8]-y[10]-y[12]+y[14])+erSum[0];
   const float outR=0.35f*(y[1]-y[3]+y[5]-y[7]-y[9]+y[11]-y[13]+y[15])+erSum[1];
   // M/S stereo width with bass mono coherence (HPF on Side at ~120 Hz).
   const float m=0.5f*(outL+outR);
   const float s=0.5f*(outL-outR);
   sideHp+=sideHpAlpha*(s-sideHp);
   const float sCoh=(s-sideHp)*widthSmooth;
   o.ch[0][i]=m+sCoh;
   o.ch[1][i]=m-sCoh;
   // Orthogonal 16x16 Fast Walsh-Hadamard Transform (4 butterfly stages, scale 0.25f).
   for(int h=1;h<kLines;h<<=1){
    for(int a=0;a<kLines;a+=h<<1){
#if defined(__aarch64__)
     if(h>=4){
      for(int j=a;j<a+h;j+=4){
       const float32x4_t u=vld1q_f32(damped+j),w=vld1q_f32(damped+j+h);
       vst1q_f32(damped+j,vaddq_f32(u,w));
       vst1q_f32(damped+j+h,vsubq_f32(u,w));
      }
      continue;
     }
#endif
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
