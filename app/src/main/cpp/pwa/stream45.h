#pragma once
#include "pwa.h"
#include "pwa_protocol.h"
#include <cstdio>
#include <cmath>
#include <algorithm>
namespace pwa {
// Bounded-memory staging. The PCM file is private, unlinked as soon as it opens.
// The second pass applies a single correction for reconstructed inter-sample peaks.
struct Stream45 {
 Engine engine;
 FILE* file;
 int total,done=0,read=0;
 uint32_t seed=1977;
 bool noise;
 float limit=1,peak=0,targetCeiling=.885f,history[2][32]{},taps[3][32]{};
 int pos=0,hotLeft=0;
 Stream45(FILE* dest,int rate,int frames,bool d,float ceiling=.885f):engine(rate),file(dest),total(frames),noise(d),targetCeiling(std::clamp(ceiling,.1f,1.f)){
  engine.studioOffline=true;
  engine.setMultithreading(true);
  for(int p=0;p<3;p++){
   double sum=0;
   for(int k=0;k<32;k++){
    double x=k-15-(p+1)*.25,t=x*3.141592653589793;
    sum+=taps[p][k]=std::sin(t)/t*(.42+.5*std::cos(t/16)+.08*std::cos(t/8));
   }
   for(float& w:taps[p])w/=sum;
  }
 }
 ~Stream45(){if(file)std::fclose(file);}
 void measure(float l,float r){
  history[0][pos]=l;history[1][pos]=r;pos=(pos+1)&31;
  const float sPeak=std::max(std::abs(l),std::abs(r));
  peak=std::max(peak,sPeak);
  if(sPeak>.45f)hotLeft=32;
  if(hotLeft<=0)return;
  --hotLeft;
  for(auto& h:history)for(auto& row:taps){
   float y=0;for(int k=0;k<32;k++)y+=row[k]*h[(pos+k)&31];
   peak=std::max(peak,std::abs(y));
  }
 }
 bool stage(){
  if(!file||done>=total)return false;
  float x[8192];
  int n=std::min(4096,total-done);
  engine.renderQuanta(x,(n+kQ-1)/kQ);
  for(int i=0;i<2*n;i+=2){
   if(!std::isfinite(x[i])||!std::isfinite(x[i+1]))return false;
   measure(x[i],x[i+1]);
  }
  if(std::fwrite(x,8,n,file)!=size_t(n))return false;
  done+=n;
  if(done==total){
   for(int i=0;i<32;i++)measure(0,0);
   limit=std::min(1.f,targetCeiling/std::max(peak,.000001f));
   if(std::fflush(file)||std::fseek(file,0,SEEK_SET))return false;
  }
  return true;
 }
 float random(){seed^=seed<<13;seed^=seed>>17;seed^=seed<<5;return float(seed)*2.3283064365386963e-10f;}
 int pcm(uint8_t* out){
  if(done!=total||read>=total)return 0;
  float x[8192];int n=std::min(4096,total-read);
  if(std::fread(x,8,n,file)!=size_t(n))return 0;
  for(int i=0;i<2*n;i++){
   double v=x[i]*double(limit)*8388607;
   if(noise){v+=random();v-=random();}
   auto q=uint32_t(int32_t(std::lround(v)));
   for(int k=0;k<3;k++)*out++=uint8_t(q>>(8*k));
  }
  read+=n;return n*6;
 }
};
}
