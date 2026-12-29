#include "../../app/src/main/cpp/pwa/stream45.h"
#include "../../app/src/main/cpp/pwa/studio_kernel.h"
#include <cassert>
#include <iostream>
#include <fstream>
#include <iterator>
#include <complex>
#include <thread>
using namespace pwa;
constexpr double tau=6.283185307179586;
void set(Node& n,int i,float value){
 auto* ev=new ParamEvent();ev->value=value;ev->time=0;n.params[i]->insert(ev,0,n.engine());
}
double level(NodeType type,int hz,float hp){
 Engine e(48000);
 std::unique_ptr<Node> n(createNode(e,type,{}));
 if(type==NodeType::Pro||type==NodeType::Dynamic){
  set(*n,0,-18);set(*n,4,hp);set(*n,10,1);
 }
 double rms=0,tail=0;
 for(int k=0;k<1100;k++){
  for(int j=0;j<n->numInputs;j++){
   auto& b=n->inputBus[j];b.channels=2;b.silent=false;
   for(int i=0;i<128;i++)b.ch[0][i]=b.ch[1][i]=type==NodeType::Room?(i+k==0):.6*std::sin(tau*(j?hz:2200)*(128*k+i)/48000);
  }
  n->process(k*128);
  auto& b=n->outputBus[0];
  for(int i=0;i<128;i++){
   float x=b.ch[0][i];assert(std::isfinite(x)&&std::abs(x)<2);
   if(k>100&&k<200)rms+=x*x;
   if(k>1000)tail+=x*x;
  }
 }
 if(type==NodeType::Room)assert(rms>0&&tail<rms*.001);
 return std::sqrt(rms/(99*128));
}
int main(int argc,char** argv){
 for(int sr:{44100,48000})for(int kind:{4,5}){
  Engine e(sr);std::unique_ptr<Node> n(createNode(e,NodeType::Biquad,{}));
  setNodeAttr(n.get(),1,kind);set(*n,0,12000);set(*n,1,1);set(*n,2,6);
  auto& b=n->inputBus[0];b.channels=1;b.silent=false;
  for(int i=0;i<128;i++)b.ch[0][i]=(i%2?-.1:.1);
  for(int k=0;k<8;k++)n->process(k*128);
  const double r=sr/24000.,u=r*r,d=(1-u)*(1-u),G=pow(10.,.3);
  const double ref=std::sqrt(kind==4?(1+G*G*u*u)/(1+u*u):(d+u*G)/(d+u/G));
  const double out=10*n->outputBus[0].ch[0][126];
  std::cout<<"Nyquist "<<sr<<" kind "<<kind<<" gain "<<out<<" ref "<<ref<<std::endl;
  assert(std::abs(out-ref)<.001);
 }
 auto bass=level(NodeType::Pro,60,20),filtered=level(NodeType::Pro,60,200);
 auto key=level(NodeType::Dynamic,2200,110),off=level(NodeType::Dynamic,60,110);
 std::cout<<"SC 60Hz RMS "<<bass<<" -> "<<filtered<<", dynamic "<<key<<" / "<<off<<std::endl;
 assert(filtered>bass*1.25&&key<off*.84);
 level(NodeType::Room,0,0);level(NodeType::SVF,0,0);
 {
  Engine e(48000);std::unique_ptr<Node> r(createNode(e,NodeType::Room,{}));
  assert(r->params.size()==8);
  set(*r,3,25.f);set(*r,4,0.75f);set(*r,5,0.5f);set(*r,6,1.2f);set(*r,7,180.f);
  double rmsL=0,rmsR=0,tailL=0,tailR=0,diffLR=0;
  for(int k=0;k<1100;k++){
   auto& in=r->inputBus[0];in.channels=2;in.silent=false;
   for(int i=0;i<128;i++)in.ch[0][i]=in.ch[1][i]=(i+k==0)?1.f:0.f;
   r->process(k*128);
   auto& out=r->outputBus[0];
   assert(out.channels==2);
   for(int i=0;i<128;i++){
    const float l=out.ch[0][i],rr=out.ch[1][i];
    assert(std::isfinite(l)&&std::abs(l)<2&&std::isfinite(rr)&&std::abs(rr)<2);
    if(k>=10&&k<200){const double d=l-rr;diffLR+=d*d;}
    if(k>100&&k<200){rmsL+=l*l;rmsR+=rr*rr;}
    if(k>1000){tailL+=l*l;tailR+=rr*rr;}
   }
  }
  assert(rmsL>0&&rmsR>0&&diffLR>1e-4);
  assert(tailL<rmsL*.001&&tailR<rmsR*.001);
  std::cout<<"Room16 rmsL "<<std::sqrt(rmsL/(99*128))<<" rmsR "<<std::sqrt(rmsR/(99*128))
           <<" diffLR "<<std::sqrt(diffLR/(190*128))<<" tail/rms "<<(tailL/rmsL)<<std::endl;
 }
 {
  Engine e(48000);std::unique_ptr<Node> s(createNode(e,NodeType::SVF,{}));
  set(*s,2,0.6f);
  double dc=0,sumSq=0;
  for(int k=0;k<200;k++){
   auto& in=s->inputBus[0];in.channels=2;in.silent=false;
   for(int i=0;i<128;i++)in.ch[0][i]=in.ch[1][i]=0.5f*std::sin(tau*440*(128*k+i)/48000);
   s->process(k*128);
   auto& out=s->outputBus[0];
   for(int i=0;i<128;i++){
    const float x=out.ch[0][i];assert(std::isfinite(x)&&std::abs(x)<2);
    if(k>100){dc+=x;sumSq+=x*x;}
   }
  }
  const double avg=std::abs(dc/(99*128)),rms=std::sqrt(sumSq/(99*128));
  assert(rms>0.1&&avg<0.02);
  std::cout<<"SVF drive=0.6 rms "<<rms<<" dc "<<avg<<std::endl;
 }
 double worst=0;
 for(int phase=0;phase<=64;phase++){
  auto h=studio::bank.row(1.5,phase/64.);
  for(int f=18000;f<=24000;f+=100){
   std::complex<double> y{};
   for(int i=0;i<64;i++)y+=double(h[i])*std::polar(1.,i*tau*f/48000);
   worst=std::max(worst,std::abs(y));
  }
 }
 std::cout<<"Stopband 18-24 kHz "<<20*log10(worst)<<" dB"<<std::endl;assert(worst<.0003162);
 // Wave 2.1: studio::eval64 SNR @ 1 kHz (>100 dB) & 15 kHz (>75 dB) + Bank16 44.1->48 kHz 10 kHz flatness (>-0.15 dB)
 {
  const double srIn=48000.0;
  for(double freq : {1000.0, 15000.0}){
   std::vector<float> sig(2048);
   for(int i=0;i<2048;i++)sig[i]=0.5f*float(std::sin(tau*freq*i/srIn));
   double errE=0,sigE=0;
   for(int i=128;i<1900;i++){
    const double pos=double(i)+0.37;
    const int base=int(std::floor(pos));
    const double frac=pos-base;
    const float got=studio::eval64(&sig[base-31],1.0,frac);
    const double ref=0.5*std::sin(tau*freq*pos/srIn);
    const double d=double(got)-ref;
    errE+=d*d;sigE+=ref*ref;
   }
   const double snr=10.0*std::log10(sigE/std::max(1e-30,errE));
   std::cout<<"eval64 "<<freq<<" Hz SNR "<<snr<<" dB"<<std::endl;
   assert(snr>(freq<5000.0?100.0:75.0));
  }
  const double sr44=44100.0,sr48=48000.0;
  const double rate44=sr44/sr48;
  std::vector<float> sig10k(4096);
  for(int i=0;i<4096;i++)sig10k[i]=0.5f*float(std::sin(tau*10000.0*i/sr44));
  double outE=0,refE=0;
  for(int i=0;i<2048;i++){
   const double pos=256.0+double(i)*rate44;
   const int base=int(std::floor(pos));
   const float got=studio::eval16(&sig10k[base-7],rate44,pos-base);
   const double ref=0.5*std::sin(tau*10000.0*pos/sr44);
   outE+=double(got)*got;refE+=ref*ref;
  }
  const double droopDb=10.0*std::log10(outE/refE);
  std::cout<<"Bank16 44.1->48k 10 kHz level "<<droopDb<<" dB"<<std::endl;
  assert(droopDb>-0.15&&droopDb<0.15);
 }
 // Wave 2.2: StudioRoom Jot HF uniformity & 8 s hall brightness (rt=8, high=1)
 {
  Engine e(48000);std::unique_ptr<Node> r(createNode(e,NodeType::Room,{}));
  set(*r,0,8.f);set(*r,1,1.f);set(*r,2,0.2f);set(*r,3,0.f);set(*r,4,1.0f);set(*r,5,0.2f);set(*r,6,1.0f);set(*r,7,40.f);
  // Alternate high-frequency chirp/impulse energy & measure late tail (1.5-2.0 s) LF vs HF balance
  double earlyE=0,lateE=0;
  for(int k=0;k<800;k++){
   auto& in=r->inputBus[0];in.channels=2;in.silent=false;
   for(int i=0;i<128;i++){
    const int n=k*128+i;
    const float x=n<128?0.5f*float(std::sin(tau*6000.0*n/48000.0)):0.f;
    in.ch[0][i]=in.ch[1][i]=x;
   }
   r->process(k*128);
   const auto& out=r->outputBus[0];
   for(int i=0;i<128;i++){
    const float y=out.ch[0][i];
    assert(std::isfinite(y)&&std::abs(y)<4.f);
    if(k>=50&&k<150)earlyE+=double(y)*y;
    if(k>=600&&k<750)lateE+=double(y)*y;
   }
  }
  const double ratioDb=10.0*std::log10((lateE/150.0)/std::max(1e-20,earlyE/100.0));
  std::cout<<"StudioRoom 8s high=1 6kHz tail decay (1.6s vs 0.25s) "<<ratioDb<<" dB"<<std::endl;
  // For RT60=8 s, 1.35 s decay is ~-10.1 dB; with Jot HF uniformity (no 2s cap), must stay well above -20 dB
  assert(earlyE>1e-4&&ratioDb>-20.0&&ratioDb<-4.0);
 }
 // Wave 2.3: StudioDynamics zero RMS drift after +12 dBFS burst + long silence
 {
  Engine e(48000);std::unique_ptr<Node> d(createNode(e,NodeType::Pro,{}));
  set(*d,0,-18.f);set(*d,1,4.f);set(*d,2,2.f);set(*d,3,30.f);
  for(int k=0;k<400;k++){
   auto& in=d->inputBus[0];in.channels=2;in.silent=(k>=40);
   for(int i=0;i<128;i++){
    const float x=k<40?4.f*float(std::sin(tau*440.0*(k*128+i)/48000.0)):0.f;
    in.ch[0][i]=in.ch[1][i]=x;
   }
   d->process(k*128);
  }
  auto& in=d->inputBus[0];in.channels=2;in.silent=false;
  for(int i=0;i<128;i++)in.ch[0][i]=in.ch[1][i]=0.01f;
  d->process(400*128);
  const float outSample=d->outputBus[0].ch[0][127];
  std::cout<<"StudioDynamics post-burst recovery gain "<<(outSample/0.01f)<<std::endl;
  assert(outSample>0.0098f&&outSample<0.0102f);
 }
 // Wave 2.4: TruePeakLimiterNode catches [-1,+1,+1,-1] 4x ISP within ceiling & unity-mono crossfeed
 {
  Engine e(48000);std::unique_ptr<Node> lim(createNode(e,NodeType::TruePeakLimiter,{}));
  set(*lim,0,-1.0f);set(*lim,1,0.08f);set(*lim,2,0.0f);
  const float ceil=std::pow(10.f,-1.f/20.f);
  static constexpr float pat[4]={-1.f,1.f,1.f,-1.f};
  double maxOut=0,maxMid=0;
  for(int k=0;k<60;k++){
   auto& in=lim->inputBus[0];in.channels=2;in.silent=false;
   for(int i=0;i<128;i++){const float x=pat[(k*128+i)&3];in.ch[0][i]=in.ch[1][i]=x;}
   lim->process(k*128);
   const auto& out=lim->outputBus[0];
   for(int i=0;i<128;i++){
    const float y=std::fabs(out.ch[0][i]);
    if(y>maxOut)maxOut=y;
    if(k>=20){
     const float y1=out.ch[0][i],y2=out.ch[0][(i+1)&127];
     if(y1>0.1f&&y2>0.1f)maxMid=std::max(maxMid,double(y1));
    }
   }
  }
  // Steady-state amplitude of [-1,+1,+1,-1] has true peak sqrt(2) -> must reduce below ceil/sqrt(2)+eps
  std::cout<<"TPL ISP [-1,+1,+1,-1] maxOut="<<maxOut<<" steady="<<maxMid<<" expected<="<<(ceil/std::sqrt(2.f)+0.02f)<<std::endl;
  assert(maxOut<=ceil+1e-5f&&maxMid<=ceil/std::sqrt(2.f)+0.02f);

  // Unity-mono crossfeed check
  Engine ec(48000);std::unique_ptr<Node> lc(createNode(ec,NodeType::TruePeakLimiter,{}));
  set(*lc,0,0.0f);set(*lc,2,-6.0f);
  setNodeAttr(lc.get(),15,1.0); // crossfeed on
  double monoDiff=0;
  const float lin=std::pow(10.f,-6.f/20.f);
  std::vector<float> origSum(128*40,0.f),gotSum(128*40,0.f);
  for(int k=0;k<40;k++){
   auto& in=lc->inputBus[0];in.channels=2;in.silent=false;
   for(int i=0;i<128;i++){
    const float l=0.5f*float(std::sin(tau*250.0*(k*128+i)/48000.0));
    const float r=0.3f*float(std::cos(tau*180.0*(k*128+i)/48000.0));
    in.ch[0][i]=l;in.ch[1][i]=r;
    origSum[k*128+i]=(l+r)*lin;
   }
   lc->process(k*128);
   const auto& out=lc->outputBus[0];
   for(int i=0;i<128;i++)gotSum[k*128+i]=out.ch[0][i]+out.ch[1][i];
  }
  const int delay=240+8; // 5 ms lookahead + 8-sample 16-tap sinc delay
  for(int idx=2048;idx<128*40;idx++)monoDiff=std::max(monoDiff,double(std::fabs(gotSum[idx]-origSum[idx-delay])));
  std::cout<<"TPL crossfeed unity-mono max diff "<<monoDiff<<std::endl;
  assert(monoDiff<1e-4);
 }
 // Wave 2.5: ConvolverNode in studioOffline=true renders >0.5 s Tier-2 IR tail deterministically with convolverLate==0
 {
  Engine e(48000);e.studioOffline=true;
  const int irLen=48000; // 1.0 s IR (reaches Tier-2)
  std::vector<float> ir(irLen,0.f);
  ir[0]=1.f;ir[30000]=0.5f; // impulse at 0.625 s (>0.5 s)
  std::vector<uint8_t> cmd;
  auto u8=[&](uint8_t v){cmd.push_back(v);};
  auto u16=[&](uint16_t v){u8(v&255);u8((v>>8)&255);};
  auto u32=[&](uint32_t v){for(int i=0;i<4;i++)u8((v>>(8*i))&255);};
  auto f32=[&](float v){uint32_t x;std::memcpy(&x,&v,4);u32(x);};
  auto f64=[&](double v){uint64_t x;std::memcpy(&x,&v,8);for(int i=0;i<8;i++)u8((x>>(8*i))&255);};
  u8(13);u32(1);u16(1);u32(irLen);f64(48000.0);u8(1);for(float s:ir)f32(s); // buf 1 = IR
  u8(13);u32(2);u16(1);u32(128);f64(48000.0);u8(1);for(int i=0;i<128;i++)f32(i==0?0.5f:0.f); // buf 2 = dry impulse
  u8(1);u32(10);u8(2);u16(0);  // BufferSource 10
  u8(8);u32(10);u32(2);u8(0);
  u8(1);u32(11);u8(11);u16(0); // Convolver 11
  u8(8);u32(11);u32(1);u8(0); // normalize=0
  u8(2);u32(10);u16(0);u32(11);u16(0);
  u8(2);u32(11);u16(0);u32(1);u16(0);
  u8(10);u32(10);f64(0.0);f64(0.0);f64(-1.0);
  std::string err;
  assert(decodeAndSubmit(e,cmd.data(),cmd.size(),err));
  std::vector<float> out(128*2,0.f);
  float peakAt625=0.f;
  for(int q=0;q<260;q++){
   e.renderQuanta(out.data(),1);
   if(q>=230&&q<=240){
    for(int i=0;i<128;i++)peakAt625=std::max(peakAt625,std::fabs(out[i*2]));
   }
  }
  const int late=e.stats.convolutionLate.load(std::memory_order_relaxed);
  std::cout<<"Offline Convolver Tier-2 peak@0.625s="<<peakAt625<<" late="<<late<<std::endl;
  assert(peakAt625>0.1f&&late==0);
 }
 // Wave 3.1: Thread-safe immutable basicWaves cache under concurrent 44.1 kHz & 48 kHz OscillatorNodes
 {
  auto runOsc=[](int sr){
   Engine e(sr);
   std::unique_ptr<Node> osc(createNode(e,NodeType::Oscillator,{}));
   setNodeAttr(osc.get(),2,2); // sawtooth
   set(*osc,0,440.f);
   scheduleStart(osc.get(),0.0,0.0,-1.0);
   double eSum=0;
   for(int k=0;k<20;k++){
    osc->process(k*128);
    const auto& out=osc->outputBus[0];
    for(int i=0;i<128;i++){const float x=out.ch[0][i];assert(std::isfinite(x));eSum+=double(x)*x;}
   }
   assert(eSum>1.0);
  };
  std::thread t1(runOsc,44100),t2(runOsc,48000),t3(runOsc,44100),t4(runOsc,96000);
  t1.join();t2.join();t3.join();t4.join();
  std::cout<<"Wave3 basicWaves concurrent 44.1/48/96 kHz: OK"<<std::endl;
 }
 // Wave 3.2: SampleSequencer pre-allocated SetParam firing + clear() retirement
 {
  Engine e(48000);
  std::vector<uint8_t> cmd;
  auto u8=[&](uint8_t v){cmd.push_back(v);};
  auto u16=[&](uint16_t v){u8(v&255);u8((v>>8)&255);};
  auto u32=[&](uint32_t v){for(int i=0;i<4;i++)u8((v>>(8*i))&255);};
  auto f32=[&](float v){uint32_t x;std::memcpy(&x,&v,4);u32(x);};
  auto f64=[&](double v){uint64_t x;std::memcpy(&x,&v,8);for(int i=0;i<8;i++)u8((x>>(8*i))&255);};
  u8(13);u32(1);u16(1);u32(4096);f64(48000.0);u8(1);for(int i=0;i<4096;i++)f32(0.5f); // DC 0.5 buffer
  u8(1);u32(10);u8(2);u16(0); // BufferSource 10
  u8(8);u32(10);u32(1);u8(0);
  u8(1);u32(11);u8(1);u16(0); // Gain 11
  u8(2);u32(10);u16(0);u32(11);u16(0);
  u8(2);u32(11);u16(0);u32(1);u16(0);
  u8(10);u32(10);f64(0.0);f64(0.0);f64(-1.0);
  std::string err;
  assert(decodeAndSubmit(e,cmd.data(),cmd.size(),err));
  std::vector<float> out(128*2,0.f);
  e.renderQuanta(out.data(),1); // registers nodes 10 & 11
  assert(e.scheduleSeqParam(256,11,0,0.4f));
  for(int q=0;q<4;q++)e.renderQuanta(out.data(),1);
  assert(std::fabs(out[0]-0.2f)<1e-3f); // 0.5 * 0.4 = 0.2
  // Cancelled SetParam must retire preAlloc cleanly via trash queue without applying
  assert(e.scheduleSeqParam(2000,11,0,0.9f));
  e.clearSequencer();
  for(int q=0;q<20;q++)e.renderQuanta(out.data(),1);
  assert(std::fabs(out[0]-0.2f)<1e-3f); // stayed 0.2 (cancelled 0.9 never applied)
  e.collectGarbage();
  std::cout<<"Wave3 SampleSequencer preAlloc SetParam & clear(): OK"<<std::endl;
 }
 // Wave 3.3: Lock-free DspWorkerPool 32 active voices across 20 quanta matches single-thread output exactly
 {
  auto runVoices=[](bool mt){
   Engine e(48000);
   e.setMultithreading(mt);
   std::vector<uint8_t> cmd;
   auto u8=[&](uint8_t v){cmd.push_back(v);};
   auto u16=[&](uint16_t v){u8(v&255);u8((v>>8)&255);};
   auto u32=[&](uint32_t v){for(int i=0;i<4;i++)u8((v>>(8*i))&255);};
   auto f32=[&](float v){uint32_t x;std::memcpy(&x,&v,4);u32(x);};
   auto f64=[&](double v){uint64_t x;std::memcpy(&x,&v,8);for(int i=0;i<8;i++)u8((x>>(8*i))&255);};
   u8(13);u32(1);u16(1);u32(4096);f64(48000.0);u8(1);
   for(int i=0;i<4096;i++)f32(0.01f*float(std::sin(tau*440.0*i/48000.0)));
   for(int v=0;v<32;v++){
    const uint32_t id=uint32_t(100+v);
    u8(1);u32(id);u8(2);u16(0); // BufferSource
    u8(8);u32(id);u32(1);u8(0);
    u8(2);u32(id);u16(0);u32(1);u16(0);
    u8(10);u32(id);f64(0.0);f64(0.0);f64(-1.0);
   }
   std::string err;
   assert(decodeAndSubmit(e,cmd.data(),cmd.size(),err));
   std::vector<float> buf(20*128*2,0.f);
   e.renderQuanta(buf.data(),20);
   return buf;
  };
  const auto st=runVoices(false),mt=runVoices(true);
  double maxDiff=0,sumSq=0;
  for(size_t i=0;i<st.size();i++){maxDiff=std::max(maxDiff,double(std::fabs(st[i]-mt[i])));sumSq+=double(mt[i])*mt[i];}
  std::cout<<"Wave3 DspWorkerPool 32 voices maxDiff="<<maxDiff<<" rms="<<std::sqrt(sumSq/st.size())<<std::endl;
  assert(sumSq>1e-3&&maxDiff<1e-6);
 }
 assert(argc==2);std::ifstream fs(argv[1],std::ios::binary);
 std::vector<uint8_t> cmd((std::istreambuf_iterator<char>(fs)),{});
 Stream45 session(std::tmpfile(),48000,48000*240,false);std::string err;
 assert(!cmd.empty()&&decodeAndSubmit(session.engine,cmd.data(),cmd.size(),err));
 while(session.done<session.total)assert(session.stage());
 uint8_t bytes[24576];int size=0;int blocks=0;
 while(int n=session.pcm(bytes)){
   bool sound=false;for(int i=2;i<n;i+=3)if(bytes[i]!=0&&bytes[i]!=255)sound=true;
   assert(sound);size+=n;blocks++;
 }
 assert(blocks>2800&&session.peak>1);
 assert(size==session.total*6&&session.peak>0&&session.limit*session.peak<=.89125);
 std::cout<<"4 min PCM24 bytes "<<size<<" reconstructed peak "<<20*log10(session.peak*session.limit)<<std::endl;
}
