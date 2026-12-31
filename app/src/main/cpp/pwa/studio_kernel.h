#pragma once
#include <cmath>
#include <algorithm>
#if defined(__aarch64__)
#include <arm_neon.h>
#endif
namespace studio {
// Precompute on library load. A single bank is shared by all voices.
struct Bank {
 alignas(64) float fir[49][65][64];
 Bank(){
  for(int band=0;band<=48;band++)for(int p=0;p<=64;p++){
   double sum=0,fc=band?.935/std::pow(2.,band/16.):1;
   auto& row=fir[band][p];
   for(int i=0;i<64;i++){
    const double x=i-31-p/64.,t=x*3.141592653589793/32.;
    const double window=.42+.5*std::cos(t)+.08*std::cos(2*t);
    sum+=row[i]=float(window*(x==0?fc:std::sin(fc*t*32)/(t*32)));
   }
   for(float& w:row)w/=sum;
  }
 }
 const float* row(double rate,double frac)const{
  const double ar=std::clamp(std::abs(rate),1.,8.);
  int b=0;
  if(ar>1.0001){
   int exp=0;
   const double m=std::frexp(ar,&exp); // ar = m * 2^exp, m in [0.5, 1)
   const double approxLog2=double(exp-1)+2.*(m-.5);
   b=std::clamp(int(std::ceil(16.*approxLog2)),0,48);
  }
  return fir[b][std::clamp(int(frac*64+.5),0,64)];
 }
};
inline const Bank bank;
inline float dot64(const float* x,const float* w){
#if defined(__aarch64__)
 auto a=vdupq_n_f32(0),b=a;
 for(int k=0;k<64;k+=8){
  a=vfmaq_f32(a,vld1q_f32(x+k),vld1q_f32(w+k));
  b=vfmaq_f32(b,vld1q_f32(x+k+4),vld1q_f32(w+k+4));
 }
 return vaddvq_f32(vaddq_f32(a,b));
#else
 float a=0;for(int k=0;k<64;k++)a+=x[k]*w[k];return a;
#endif
}
}
