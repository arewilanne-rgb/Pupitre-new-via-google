#pragma once
#include <cmath>
#include <algorithm>
#include <mutex>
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
// Precompute each band lazily on first use. A single bank is shared by all voices.
struct Bank {
 mutable std::once_flag bandOnce[49];
 alignas(64) mutable float fir[49][65][64];
 Bank() {}
 void ensureBand(int b) const {
  std::call_once(bandOnce[b], [this, b]() {
   for (int p = 0; p <= 64; p++) {
    double sum = 0, fc = b ? .935 / std::pow(2., b / 16.) : .95;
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
// 2-phase linearly interpolated 64-tap windowed-sinc evaluation (+40..+50 dB SNR vs nearest-phase).
inline float eval64(const float* x, double rate, double frac) {
 const int b = bank.bandFor(rate);
 bank.ensureBand(b);
 const double pf = std::clamp(frac, 0.0, 1.0) * 64.0;
 const int p0 = std::clamp(int(pf), 0, 63);
 const float alpha = float(pf - p0);
 return (1.f - alpha) * dot64(x, bank.fir[b][p0]) + alpha * dot64(x, bank.fir[b][p0 + 1]);
}
// Compact 16-tap Kaiser-windowed polyphase bank for smooth real-time playback (no Hermite<->Sinc jump).
struct Bank16 {
 mutable std::once_flag bandOnce[49];
 alignas(64) mutable float fir[49][65][16];
 Bank16() {}
 void ensureBand(int band) const {
  std::call_once(bandOnce[band], [this, band]() {
   constexpr double kBeta = 6.5;
   const double denom = besselI0(kBeta);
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
  });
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
 const int b = bank.bandFor(rate);
 bank16.ensureBand(b);
 const double pf = std::clamp(frac, 0.0, 1.0) * 64.0;
 const int p0 = std::clamp(int(pf), 0, 63);
 const float alpha = float(pf - p0);
 return (1.f - alpha) * dot16(x, bank16.fir[b][p0]) + alpha * dot16(x, bank16.fir[b][p0 + 1]);
}
}
