#include "../../app/src/main/cpp/pwa/stream45.h"
#include "../../app/src/main/cpp/pwa/studio_kernel.h"
#include <cassert>
#include <iostream>
#include <fstream>
#include <iterator>
#include <complex>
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
