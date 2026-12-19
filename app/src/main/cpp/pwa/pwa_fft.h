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
        for (int len = 2; len <= m_; len <<= 1) {
            const int half = len >> 1, step = m_ / len;
            for (int i = 0; i < m_; i += len) {
                for (int j = 0; j < half; ++j) {
                    const float wr = tw[j * step].real(), wi = tw[j * step].imag();
                    const float ur = a[i + j].real(), ui = a[i + j].imag();
                    const float tr = a[i + j + half].real(), ti = a[i + j + half].imag();
                    const float vr = tr * wr - ti * wi;
                    const float vi = tr * wi + ti * wr;
                    a[i + j] = cfloat(ur + vr, ui + vi);
                    a[i + j + half] = cfloat(ur - vr, ui - vi);
                }
            }
        }
    }
    int n_, m_;
    std::vector<cfloat> tw_, post_, work_;
    std::vector<int> rev_;
};

}  // namespace pwa
