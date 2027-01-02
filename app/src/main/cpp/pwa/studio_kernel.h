#pragma once
#include <cmath>
#include <algorithm>
#include <mutex>
#if defined(__aarch64__)
#include <arm_neon.h>
#endif
namespace studio {
// Precompute each band lazily on first use. A single bank is shared by all voices.
struct Bank {
 mutable std::once_flag bandOnce[49];
 alignas(64) mutable float fir[49][65][64];
 Bank() {}
 void ensureBand(int b) const {
  std::call_once(bandOnce[b], [this, b]() {
   for (int p = 0; p <= 64; p++) {
    double sum = 0, fc = b ? .935 / std::pow(2., b / 16.) : 1;
    auto& row = fir[b][p];
    for (int i = 0; i < 64; i++) {
     const double x = i - 31 - p / 64., t = x * 3.141592653589793 / 32.;
     const double window = .42 + .5 * std::cos(t) + .08 * std::cos(2 * t);
     sum += row[i] = float(window * (x == 0 ? fc : std::sin(fc * t * 32) / (t * 32)));
    }
    const float inv = float(1.0 / sum);
    for (float& w : row) w *= inv;
   }
  });
 }
 int bandFor(double rate)const{
  const double ar=std::clamp(std::abs(rate),1.,8.);
  if(ar<=1.0001)return 0;
  int exp=0;
  const double m=std::frexp(ar,&exp); // ar = m * 2^exp, m in [0.5, 1)
  const double approxLog2=double(exp-1)+2.*(m-.5);
  return std::clamp(int(std::ceil(16.*approxLog2)),0,48);
 }
 const float* rowForBand(int b,double frac)const{
  ensureBand(b);
  return fir[b][std::clamp(int(frac*64+.5),0,64)];
 }
 const float* row(double rate,double frac)const{
  return rowForBand(bandFor(rate),frac);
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
inline void dot64Stereo(const float* x0,const float* x1,const float* w,float& y0,float& y1){
#if defined(__aarch64__)
 auto a0=vdupq_n_f32(0),b0=a0,a1=a0,b1=a0;
 for(int k=0;k<64;k+=8){
  const auto wk0=vld1q_f32(w+k),wk1=vld1q_f32(w+k+4);
  a0=vfmaq_f32(a0,vld1q_f32(x0+k),wk0);b0=vfmaq_f32(b0,vld1q_f32(x0+k+4),wk1);
  a1=vfmaq_f32(a1,vld1q_f32(x1+k),wk0);b1=vfmaq_f32(b1,vld1q_f32(x1+k+4),wk1);
 }
 y0=vaddvq_f32(vaddq_f32(a0,b0));
 y1=vaddvq_f32(vaddq_f32(a1,b1));
#else
 float s0=0,s1=0;
 for(int k=0;k<64;k++){const float wk=w[k];s0+=x0[k]*wk;s1+=x1[k]*wk;}
 y0=s0;y1=s1;
#endif
}
}
