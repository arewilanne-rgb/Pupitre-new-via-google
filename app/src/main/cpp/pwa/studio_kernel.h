#pragma once
#include <cmath>
#include <algorithm>
#if defined(__aarch64__)
#include <arm_neon.h>
#endif
namespace studio {
inline double besselI0(double x) {
 double sum = 1.0, term = 1.0;
 const double y = 0.25 * x * x;
 for (int k = 1; k < 24; ++k) {
  term *= y / (double(k) * double(k));
  sum += term;
  if (term < 1e-13 * sum) break;
 }
 return sum;
}
// Precompute on library load. A single bank is shared by all voices.
struct Bank {
 alignas(64) float fir[49][65][64];
 Bank(){
  for(int band=0;band<=48;band++)for(int p=0;p<=64;p++){
   double sum=0,fc=band?.935/std::pow(2.,band/16.):.95;
   auto& row=fir[band][p];
   for(int i=0;i<64;i++){
    const double x=i-31-p/64.,t=x*3.141592653589793/32.;
    const double window=.42+.5*std::cos(t)+.08*std::cos(2*t);
    sum+=row[i]=float(window*(x==0?fc:std::sin(fc*t*32)/(t*32)));
   }
   for(float& w:row)w/=float(sum);
  }
 }
 const float* row(double rate,double frac)const{
  const int b=std::clamp(int(std::ceil(16*std::log2(std::clamp(std::abs(rate),1.,8.)))),0,48);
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
// 2-phase linearly interpolated 64-tap windowed-sinc evaluation (+40..+50 dB SNR vs nearest-phase).
inline float eval64(const float* x, double rate, double frac) {
 const int b = std::clamp(int(std::ceil(16.0 * std::log2(std::clamp(std::abs(rate), 1.0, 8.0)))), 0, 48);
 const double pf = std::clamp(frac, 0.0, 1.0) * 64.0;
 const int p0 = std::clamp(int(pf), 0, 63);
 const float alpha = float(pf - p0);
 return (1.f - alpha) * dot64(x, bank.fir[b][p0]) + alpha * dot64(x, bank.fir[b][p0 + 1]);
}
// Compact 16-tap Kaiser-windowed polyphase bank for smooth real-time playback (no Hermite<->Sinc jump).
struct Bank16 {
 alignas(64) float fir[49][65][16];
 Bank16() {
  constexpr double kBeta = 6.5;
  const double denom = besselI0(kBeta);
  for (int band = 0; band <= 48; ++band) {
   const double fc = band ? 0.90 / std::pow(2.0, band / 16.0) : 0.92;
   for (int p = 0; p <= 64; ++p) {
    double sum = 0.0;
    auto& row = fir[band][p];
    for (int i = 0; i < 16; ++i) {
     const double x = i - 7.0 - p / 64.0;
     const double u = x / 8.0;
     const double w = std::abs(u) >= 1.0 ? 0.0 : besselI0(kBeta * std::sqrt(1.0 - u * u)) / denom;
     const double s = x == 0.0 ? fc : std::sin(3.141592653589793 * fc * x) / (3.141592653589793 * x);
     row[i] = float(w * s);
     sum += row[i];
    }
    const float inv = sum > 1e-9 ? float(1.0 / sum) : 1.f;
    for (float& v : row) v *= inv;
   }
  }
 }
};
inline const Bank16 bank16;
inline float dot16(const float* x, const float* w) {
#if defined(__aarch64__)
 float32x4_t a = vdupq_n_f32(0), b = a;
 a = vfmaq_f32(a, vld1q_f32(x), vld1q_f32(w));
 b = vfmaq_f32(b, vld1q_f32(x + 4), vld1q_f32(w + 4));
 a = vfmaq_f32(a, vld1q_f32(x + 8), vld1q_f32(w + 8));
 b = vfmaq_f32(b, vld1q_f32(x + 12), vld1q_f32(w + 12));
 return vaddvq_f32(vaddq_f32(a, b));
#else
 float a = 0;
 for (int k = 0; k < 16; ++k) a += x[k] * w[k];
 return a;
#endif
}
inline float eval16(const float* x, double rate, double frac) {
 const int b = std::clamp(int(std::ceil(16.0 * std::log2(std::clamp(std::abs(rate), 1.0, 8.0)))), 0, 48);
 const double pf = std::clamp(frac, 0.0, 1.0) * 64.0;
 const int p0 = std::clamp(int(pf), 0, 63);
 const float alpha = float(pf - p0);
 return (1.f - alpha) * dot16(x, bank16.fir[b][p0]) + alpha * dot16(x, bank16.fir[b][p0 + 1]);
}
}
