// FFT réelle (taille puissance de 2) par une FFT complexe de taille moitié.
#pragma once

#include <cmath>
#include <complex>
#include <vector>

namespace pwa {

using cfloat = std::complex<float>;

class RealFFT {
public:
    explicit RealFFT(int n) : n_(n), m_(n / 2) {
        tw_.resize(m_ / 2 > 0 ? m_ / 2 : 1);
        for (int k = 0; k < m_ / 2; ++k) {
            const double a = -2.0 * M_PI * k / m_;
            tw_[k] = cfloat(float(std::cos(a)), float(std::sin(a)));
        }
        post_.resize(m_ + 1);
        for (int k = 0; k <= m_; ++k) {
            const double a = -2.0 * M_PI * k / n_;
            post_[k] = cfloat(float(std::cos(a)), float(std::sin(a)));
        }
        rev_.resize(m_);
        int bits = 0;
        while ((1 << bits) < m_) ++bits;
        for (int i = 0; i < m_; ++i) {
            int r = 0;
            for (int b = 0; b < bits; ++b)
                if (i & (1 << b)) r |= 1 << (bits - 1 - b);
            rev_[i] = r;
        }
        work_.resize(m_);
    }
    int size() const { return n_; }
    int bins() const { return m_ + 1; }

    // x (n réels) → X (n/2 + 1 complexes), sans normalisation.
    void forward(const float* x, cfloat* X) {
        for (int i = 0; i < m_; ++i) work_[rev_[i]] = cfloat(x[2 * i], x[2 * i + 1]);
        transform(work_.data());
        const float z0r = work_[0].real(), z0i = work_[0].imag();
        X[0] = cfloat(z0r + z0i, 0.f);
        X[m_] = cfloat(z0r - z0i, 0.f);
        for (int k = 1; k < m_; ++k) {
            const float ar = work_[k].real(), ai = work_[k].imag();
            const float br = work_[m_ - k].real(), bi = -work_[m_ - k].imag();
            const float er = 0.5f * (ar + br), ei = 0.5f * (ai + bi);
            const float or_ = 0.5f * (ai - bi), oi = -0.5f * (ar - br);
            const float pr = post_[k].real(), pi = post_[k].imag();
            X[k] = cfloat(er + pr * or_ - pi * oi, ei + pr * oi + pi * or_);
        }
    }
    // X (n/2 + 1 complexes) → x (n réels), divisé par n (inverse exacte de forward).
    void inverse(const cfloat* X, float* x) {
        for (int k = 0; k < m_; ++k) {
            const float ar = X[k].real(), ai = X[k].imag();
            const float br = X[m_ - k].real(), bi = -X[m_ - k].imag();
            const float er = ar + br, ei = ai + bi;
            const float dr = ar - br, di = ai - bi;
            const float pr = post_[k].real(), pi = -post_[k].imag();
            const float or_ = dr * pr - di * pi;
            const float oi = dr * pi + di * pr;
            // z = even + i * odd -> conj(z) = (er - oi, -(ei + or_))
            work_[rev_[k]] = cfloat(er - oi, -(ei + or_));
        }
        transform(work_.data());  // FFT directe des conjugués = inverse conjuguée
        const float s = 1.0f / float(n_);
        for (int i = 0; i < m_; ++i) {
            x[2 * i] = work_[i].real() * s;
            x[2 * i + 1] = -work_[i].imag() * s;
        }
    }

private:
    void transform(cfloat* __restrict a) {
        const cfloat* __restrict tw = tw_.data();
        int len = 4;
        for (; len <= m_; len <<= 2) {
            const int q = len >> 2, step = m_ / len;
            for (int i = 0; i < m_; i += len) {
                for (int j = 0; j < q; ++j) {
                    const cfloat w1 = tw[j * step];
                    const cfloat w2 = tw[2 * j * step];
                    const float w1r = w1.real(), w1i = w1.imag();
                    const float w2r = w2.real(), w2i = w2.imag();

                    const float a0r = a[i + j].real(), a0i = a[i + j].imag();
                    const float a1r = a[i + j + q].real(), a1i = a[i + j + q].imag();
                    const float a2r = a[i + j + 2 * q].real(), a2i = a[i + j + 2 * q].imag();
                    const float a3r = a[i + j + 3 * q].real(), a3i = a[i + j + 3 * q].imag();

                    const float u1r = a1r * w2r - a1i * w2i;
                    const float u1i = a1r * w2i + a1i * w2r;
                    const float u3r = a3r * w2r - a3i * w2i;
                    const float u3i = a3r * w2i + a3i * w2r;

                    const float x0r = a0r + u1r, x0i = a0i + u1i;
                    const float x1r = a0r - u1r, x1i = a0i - u1i;
                    const float y2r = a2r + u3r, y2i = a2i + u3i;
                    const float y3r = a2r - u3r, y3i = a2i - u3i;

                    const float x2r = y2r * w1r - y2i * w1i;
                    const float x2i = y2r * w1i + y2i * w1r;
                    const float x3r = y3r * w1r - y3i * w1i;
                    const float x3i = y3r * w1i + y3i * w1r;

                    a[i + j] = cfloat(x0r + x2r, x0i + x2i);
                    a[i + j + 2 * q] = cfloat(x0r - x2r, x0i - x2i);
                    // -i * (x3r, x3i) = (x3i, -x3r)
                    a[i + j + q] = cfloat(x1r + x3i, x1i - x3r);
                    a[i + j + 3 * q] = cfloat(x1r - x3i, x1i + x3r);
                }
            }
        }
        // Trailing radix-2 pass when m_ is an odd power of 2 (e.g. n = 512, 2048, 8192).
        const int prevLen = len >> 1;
        if (prevLen == m_) {
            const int half = m_ >> 1;
            for (int j = 0; j < half; ++j) {
                const float wr = tw[j].real(), wi = tw[j].imag();
                const float ur = a[j].real(), ui = a[j].imag();
                const float tr = a[j + half].real(), ti = a[j + half].imag();
                const float vr = tr * wr - ti * wi;
                const float vi = tr * wi + ti * wr;
                a[j] = cfloat(ur + vr, ui + vi);
                a[j + half] = cfloat(ur - vr, ui - vi);
            }
        }
    }
    int n_, m_;
    std::vector<cfloat> tw_, post_, work_;
    std::vector<int> rev_;
};

}  // namespace pwa
