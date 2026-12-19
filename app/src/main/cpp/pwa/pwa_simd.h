// 3.29.41 : primitives SIMD ARM64 NEON (4 voies float32 en parallèle, FMA) avec repli scalaire portable.
#pragma once

#include <cstring>

#if defined(__ARM_NEON) || defined(__aarch64__)
#include <arm_neon.h>
#define PWA_HAS_NEON 1
#else
#define PWA_HAS_NEON 0
#endif

namespace pwa {
namespace simd {

inline void add(float* __restrict d, const float* __restrict s, int n) {
    int k = 0;
#if PWA_HAS_NEON
    for (; k + 8 <= n; k += 8) {
        vst1q_f32(d + k, vaddq_f32(vld1q_f32(d + k), vld1q_f32(s + k)));
        vst1q_f32(d + k + 4, vaddq_f32(vld1q_f32(d + k + 4), vld1q_f32(s + k + 4)));
    }
    for (; k + 4 <= n; k += 4) {
        vst1q_f32(d + k, vaddq_f32(vld1q_f32(d + k), vld1q_f32(s + k)));
    }
#endif
    for (; k < n; ++k) d[k] += s[k];
}

inline void addScaled(float* __restrict d, const float* __restrict s, float g, int n) {
    int k = 0;
#if PWA_HAS_NEON
    const float32x4_t vg = vdupq_n_f32(g);
    for (; k + 8 <= n; k += 8) {
        vst1q_f32(d + k, vfmaq_f32(vld1q_f32(d + k), vld1q_f32(s + k), vg));
        vst1q_f32(d + k + 4, vfmaq_f32(vld1q_f32(d + k + 4), vld1q_f32(s + k + 4), vg));
    }
    for (; k + 4 <= n; k += 4) {
        vst1q_f32(d + k, vfmaq_f32(vld1q_f32(d + k), vld1q_f32(s + k), vg));
    }
#endif
    for (; k < n; ++k) d[k] += g * s[k];
}

inline void mulScalar(float* __restrict d, const float* __restrict s, float g, int n) {
    int k = 0;
#if PWA_HAS_NEON
    const float32x4_t vg = vdupq_n_f32(g);
    for (; k + 8 <= n; k += 8) {
        vst1q_f32(d + k, vmulq_f32(vld1q_f32(s + k), vg));
        vst1q_f32(d + k + 4, vmulq_f32(vld1q_f32(s + k + 4), vg));
    }
    for (; k + 4 <= n; k += 4) {
        vst1q_f32(d + k, vmulq_f32(vld1q_f32(s + k), vg));
    }
#endif
    for (; k < n; ++k) d[k] = s[k] * g;
}

inline void mulVec(float* __restrict d, const float* __restrict a, const float* __restrict b, int n) {
    int k = 0;
#if PWA_HAS_NEON
    for (; k + 8 <= n; k += 8) {
        vst1q_f32(d + k, vmulq_f32(vld1q_f32(a + k), vld1q_f32(b + k)));
        vst1q_f32(d + k + 4, vmulq_f32(vld1q_f32(a + k + 4), vld1q_f32(b + k + 4)));
    }
    for (; k + 4 <= n; k += 4) {
        vst1q_f32(d + k, vmulq_f32(vld1q_f32(a + k), vld1q_f32(b + k)));
    }
#endif
    for (; k < n; ++k) d[k] = a[k] * b[k];
}

inline void mixDown2to1(float* __restrict d, const float* __restrict l, const float* __restrict r, int n) {
    int k = 0;
#if PWA_HAS_NEON
    const float32x4_t half = vdupq_n_f32(0.5f);
    for (; k + 4 <= n; k += 4) {
        const float32x4_t s = vaddq_f32(vld1q_f32(l + k), vld1q_f32(r + k));
        vst1q_f32(d + k, vfmaq_f32(vld1q_f32(d + k), s, half));
    }
#endif
    for (; k < n; ++k) d[k] += 0.5f * (l[k] + r[k]);
}

inline void panMonoConst(float* __restrict dL, float* __restrict dR, const float* __restrict m, float gl, float gr, int n) {
    int k = 0;
#if PWA_HAS_NEON
    const float32x4_t vgl = vdupq_n_f32(gl);
    const float32x4_t vgr = vdupq_n_f32(gr);
    for (; k + 4 <= n; k += 4) {
        const float32x4_t vm = vld1q_f32(m + k);
        vst1q_f32(dL + k, vmulq_f32(vm, vgl));
        vst1q_f32(dR + k, vmulq_f32(vm, vgr));
    }
#endif
    for (; k < n; ++k) {
        dL[k] = m[k] * gl;
        dR[k] = m[k] * gr;
    }
}

inline void panStereoConstLeft(float* __restrict dL, float* __restrict dR, const float* __restrict l, const float* __restrict r, float gl, float gr, int n) {
    int k = 0;
#if PWA_HAS_NEON
    const float32x4_t vgl = vdupq_n_f32(gl);
    const float32x4_t vgr = vdupq_n_f32(gr);
    for (; k + 4 <= n; k += 4) {
        const float32x4_t vl = vld1q_f32(l + k);
        const float32x4_t vr = vld1q_f32(r + k);
        vst1q_f32(dL + k, vfmaq_f32(vl, vr, vgl));
        vst1q_f32(dR + k, vmulq_f32(vr, vgr));
    }
#endif
    for (; k < n; ++k) {
        dL[k] = l[k] + r[k] * gl;
        dR[k] = r[k] * gr;
    }
}

inline void panStereoConstRight(float* __restrict dL, float* __restrict dR, const float* __restrict l, const float* __restrict r, float gl, float gr, int n) {
    int k = 0;
#if PWA_HAS_NEON
    const float32x4_t vgl = vdupq_n_f32(gl);
    const float32x4_t vgr = vdupq_n_f32(gr);
    for (; k + 4 <= n; k += 4) {
        const float32x4_t vl = vld1q_f32(l + k);
        const float32x4_t vr = vld1q_f32(r + k);
        vst1q_f32(dL + k, vmulq_f32(vl, vgl));
        vst1q_f32(dR + k, vfmaq_f32(vr, vl, vgr));
    }
#endif
    for (; k < n; ++k) {
        dL[k] = l[k] * gl;
        dR[k] = r[k] + l[k] * gr;
    }
}

// 4-lane vectorized Catmull-Rom Hermite cubic evaluation (ARM64 NEON FMA)
inline void hermite4MonoBlock(const float* __restrict src, float* __restrict out, int kStart, int kEnd, double& readIdx, double rate) {
    double r = readIdx;
    int k = kStart;
#if PWA_HAS_NEON
    const float32x4_t cHalf = vdupq_n_f32(0.5f);
    const float32x4_t c1_5 = vdupq_n_f32(1.5f);
    const float32x4_t c2_0 = vdupq_n_f32(2.0f);
    const float32x4_t c2_5 = vdupq_n_f32(2.5f);
    for (; k + 4 <= kEnd; k += 4) {
        const int i0 = int(r);
        const float f0 = float(r - i0);
        const double r1 = r + rate;
        const int i1 = int(r1);
        const float f1 = float(r1 - i1);
        const double r2 = r1 + rate;
        const int i2 = int(r2);
        const float f2 = float(r2 - i2);
        const double r3 = r2 + rate;
        const int i3 = int(r3);
        const float f3 = float(r3 - i3);
        r = r3 + rate;

        alignas(16) float a0[4] = {src[i0 - 1], src[i1 - 1], src[i2 - 1], src[i3 - 1]};
        alignas(16) float a1[4] = {src[i0],     src[i1],     src[i2],     src[i3]};
        alignas(16) float a2[4] = {src[i0 + 1], src[i1 + 1], src[i2 + 1], src[i3 + 1]};
        alignas(16) float a3[4] = {src[i0 + 2], src[i1 + 2], src[i2 + 2], src[i3 + 2]};
        alignas(16) float tf[4] = {f0, f1, f2, f3};

        const float32x4_t y0 = vld1q_f32(a0);
        const float32x4_t y1 = vld1q_f32(a1);
        const float32x4_t y2 = vld1q_f32(a2);
        const float32x4_t y3 = vld1q_f32(a3);
        const float32x4_t t  = vld1q_f32(tf);

        const float32x4_t c1 = vmulq_f32(cHalf, vsubq_f32(y2, y0));
        const float32x4_t c2 = vsubq_f32(vaddq_f32(vsubq_f32(y0, vmulq_f32(c2_5, y1)), vmulq_f32(c2_0, y2)), vmulq_f32(cHalf, y3));
        const float32x4_t c3 = vaddq_f32(vmulq_f32(cHalf, vsubq_f32(y3, y0)), vmulq_f32(c1_5, vsubq_f32(y1, y2)));
        const float32x4_t res = vfmaq_f32(y1, t, vfmaq_f32(c1, t, vfmaq_f32(c2, t, c3)));
        vst1q_f32(out + k, res);
    }
#endif
    for (; k < kEnd; ++k) {
        const int i0 = int(r);
        const float t = float(r - i0);
        const float y0 = src[i0 - 1], y1 = src[i0], y2 = src[i0 + 1], y3 = src[i0 + 2];
        const float c1 = 0.5f * (y2 - y0);
        const float c2 = y0 - 2.5f * y1 + 2.0f * y2 - 0.5f * y3;
        const float c3 = 0.5f * (y3 - y0) + 1.5f * (y1 - y2);
        out[k] = ((c3 * t + c2) * t + c1) * t + y1;
        r += rate;
    }
    readIdx = r;
}

inline void hermite4StereoBlock(const float* __restrict d0, const float* __restrict d1,
                                float* __restrict o0, float* __restrict o1,
                                int kStart, int kEnd, double& readIdx, double rate) {
    double rL = readIdx;
    hermite4MonoBlock(d0, o0, kStart, kEnd, rL, rate);
    double rR = readIdx;
    hermite4MonoBlock(d1, o1, kStart, kEnd, rR, rate);
    readIdx = rL;
}

// 3.30.2 : accumulation complexe vectorisée NEON pour la convolution partitionnée : Y[k] += X[k] * H[k]
// (4 bins complexes / itération en ARM64 NEON FMA, zéro branche NaN __mulsc3).
inline void complexMac(float* __restrict y, const float* __restrict x, const float* __restrict h, int count) {
    int k = 0;
#if PWA_HAS_NEON
    for (; k + 4 <= count; k += 4) {
        const float32x4x2_t vx = vld2q_f32(x + 2 * k);
        const float32x4x2_t vh = vld2q_f32(h + 2 * k);
        float32x4x2_t vy = vld2q_f32(y + 2 * k);
        vy.val[0] = vfmaq_f32(vy.val[0], vx.val[0], vh.val[0]);
        vy.val[0] = vfmsq_f32(vy.val[0], vx.val[1], vh.val[1]);
        vy.val[1] = vfmaq_f32(vy.val[1], vx.val[0], vh.val[1]);
        vy.val[1] = vfmaq_f32(vy.val[1], vx.val[1], vh.val[0]);
        vst2q_f32(y + 2 * k, vy);
    }
#endif
    for (; k < count; ++k) {
        const float xr = x[2 * k], xi = x[2 * k + 1];
        const float hr = h[2 * k], hi = h[2 * k + 1];
        y[2 * k]     += xr * hr - xi * hi;
        y[2 * k + 1] += xr * hi + xi * hr;
    }
}

}  // namespace simd
}  // namespace pwa
