// Nœuds WebAudio (hors convolution et compresseur, voir pwa_convolver.cpp et pwa_dynamics.cpp).
#include <algorithm>
#include "studio_kernel.h"
#include <cfloat>
#include <climits>
#include <mutex>
#include <unordered_map>

#include "pwa.h"
#include "pwa_disk.h"
#include "pwa_fft.h"
#include "pwa_internal.h"
#include "pwa_simd.h"

namespace pwa {

namespace {

constexpr double kPi = 3.14159265358979323846;

inline int64_t frameAtOrAfter(double t, double sr) {
    // Première trame k telle que k / sr >= t.
    const double f = t * sr;
    int64_t k = int64_t(std::ceil(f - 1e-9));
    return k;
}

// ---------------------------------------------------------------------------------------------------------------
// Sources programmées (start / stop)

struct Scheduled : Node {
    using Node::Node;
    double startTime = -1, stopTime = INFINITY;
    double offset = 0, duration = -1;
    bool started = false, done = false, endedSent = false;
    bool isSource() const override { return true; }
    bool finished() const override { return done || startTime < 0; }
    // Fenêtre de jeu du quantum [frame, frame + kQ) : [a, b). Renvoie false si rien ne joue.
    bool window(int64_t frame, int& a, int& b) {
        if (done || startTime < 0) return false;
        const double sr = eng.sampleRate;
        int64_t s = frameAtOrAfter(startTime, sr);
        if (s < frame) s = frame;  // départ dans le passé : immédiat
        int64_t e = std::isfinite(stopTime) ? frameAtOrAfter(stopTime, sr) : INT64_MAX;
        if (e <= frame) {
            finish();
            return false;
        }
        if (s >= frame + kQ) return false;
        a = int(std::max<int64_t>(0, s - frame));
        b = int(std::min<int64_t>(kQ, e - frame));
        if (b <= a) {
            if (e < frame + kQ) finish();
            return false;
        }
        return true;
    }
    void finish() {
        if (done) return;
        done = true;
        if (!endedSent) {
            endedSent = true;
            eng.pushEnded(id);
        }
        eng.considerRelease(this);
    }
};

// ---------------------------------------------------------------------------------------------------------------

#include "studio_nodes.inc"
struct TransientNode final : Node {
    static constexpr int kMaxDelay = 512;
    float dl[kMaxCh][kMaxDelay] = {};
    int delayLen = 96, di = 0, tailFrames = 0, lastCh = 0;
    float lv = 0.f, fa = 0.f, sa = 0.f, fs = 0.f, g = 1.f;
    float k3, k1, k25, r60, r400, gk;
    explicit TransientNode(Engine& e) : Node(e, NodeType::Transient, 1, 1) {
        const double sr = e.sampleRate;
        for (int i = 0; i < 2; ++i) { params.emplace_back(new Param(0, -12, 12, true)); params.back()->owner = this; }
        auto coeff = [&](double s) { return float(1.0 - std::exp(-1.0 / (s * sr))); };
        k3 = coeff(0.003); k1 = coeff(0.0005); k25 = coeff(0.025);
        r60 = coeff(0.060); r400 = coeff(0.400); gk = coeff(0.0008);
        delayLen = std::clamp(int(std::lround(0.002 * sr)), 16, kMaxDelay - 1);
    }
    void process(int64_t frame) override {
        computeParams(frame);
        const auto& in = inputBus[0];
        auto& out = outputBus[0];
        const int nch = std::max(1, std::min(in.channels, kMaxCh));
        if (nch != lastCh) {
            std::memset(dl, 0, sizeof(dl));
            lv = fa = sa = fs = 0.f;
            g = 1.f;
            di = 0;
            tailFrames = 0;
            lastCh = nch;
        }
        if (!in.silent) {
            tailFrames = delayLen + 4;
        } else if (tailFrames <= 0 && fs <= 1e-4f && std::fabs(g - 1.f) < 1e-4f) {
            out.setSilent(nch);
            return;
        }
        out.channels = nch;
        out.silent = false;
        const float atkScale = params[0]->values[0] * (1.f / 12.f);
        const float susScale = params[1]->values[0] * (1.f / 12.f);
        for (int i = 0; i < kQ; ++i) {
            float pk = 0.f;
            for (int c = 0; c < nch; ++c) {
                const float x = in.silent ? 0.f : in.ch[c][i];
                const float a = std::fabs(x);
                if (a > pk) pk = a;
            }
            lv += (pk - lv) * k3;
            const float x = lv;
            fa += (x - fa) * (x > fa ? k1 : r60);
            sa += (x - sa) * (x > sa ? k25 : r60);
            fs += (x - fs) * (x > fs ? k1 : r400);
            float want = 1.f;
            if (fs > 0.001f) {
                const float atDb = std::clamp(sa > 1e-6f ? 20.f * std::log10((fa + 1e-9f) / sa) : 12.f, 0.f, 12.f);
                const float suDb = std::clamp(fa > 1e-6f ? 20.f * std::log10(fs / fa) : 12.f, 0.f, 12.f);
                const float db = atkScale * atDb + susScale * suDb;
                want = db == 0.f ? 1.f : std::pow(10.f, db * 0.05f);
            }
            g += (want - g) * gk;
            for (int c = 0; c < nch; ++c) {
                const float inSample = in.silent ? 0.f : in.ch[c][i];
                const float y = dl[c][di];
                dl[c][di] = inSample;
                out.ch[c][i] = y * g;
            }
            if (++di >= delayLen) di = 0;
        }
        if (in.silent && tailFrames > 0) tailFrames = std::max(0, tailFrames - kQ);
    }
};

struct GainNode : Node {
    explicit GainNode(Engine& e) : Node(e, NodeType::Gain, 1, 1) {
        params.emplace_back(new Param(1, -FLT_MAX, FLT_MAX));
        for (auto& p : params) p->owner = this;
    }
    void process(int64_t frame) override {
        computeParams(frame);
        const Bus& in = inputBus[0];
        Bus& out = outputBus[0];
        if (in.silent) {
            out.setSilent(in.channels);
            return;
        }
        Param& g = *params[0];
        if (!g.sampleAccurate() && g.values[0] == 0.f) {
            out.setSilent(in.channels);
            return;
        }
        out.channels = in.channels;
        out.silent = false;
        for (int c = 0; c < in.channels; ++c) {
            const float* s = in.ch[c];
            float* d = out.ch[c];
            if (g.sampleAccurate())
                simd::mulVec(d, s, g.values, kQ);
            else {
                const float v = g.values[0];
                if (v == 1.f) std::memcpy(d, s, sizeof(float) * kQ);
                else simd::mulScalar(d, s, v, kQ);
            }
        }
    }
};

// ---------------------------------------------------------------------------------------------------------------
// 3.29.41 (Lot 9) : interpolation cubique Hermite 4 points (Catmull-Rom) pour préserver les aigus lors des transpositions
// et du rééchantillonnage 44,1 -> 48 kHz sans repliement ni perte HF.
inline float hermite4(float y0, float y1, float y2, float y3, float t) {
    const float c0 = y1;
    const float c1 = 0.5f * (y2 - y0);
    const float c2 = y0 - 2.5f * y1 + 2.0f * y2 - 0.5f * y3;
    const float c3 = 0.5f * (y3 - y0) + 1.5f * (y1 - y2);
    return ((c3 * t + c2) * t + c1) * t + c0;
}

inline int wrapLoopIndex(int idx, int lsInt, int leInt, int span, int len, bool looping, bool inLoop) {
    if (looping && span > 0) {
        if (idx >= leInt) return lsInt + ((idx - lsInt) % span);
        if (idx < lsInt && inLoop) {
            int m = (idx - lsInt) % span;
            return lsInt + (m < 0 ? m + span : m);
        }
    }
    if (idx < 0) return 0;
    if (idx >= len) return len - 1;
    return idx;
}

enum class ResampMode { Copy = 0, Kaiser16 = 1, Sinc64 = 2 };

inline ResampMode selectResampMode(double rate, bool studioOffline) {
    if (rate == 1.0) return ResampMode::Copy;
    if (std::abs(rate) > 1.05 || studioOffline) return ResampMode::Sinc64;
    if (std::abs(rate - 1.0) > 1e-6) return ResampMode::Kaiser16;
    return ResampMode::Copy;
}

inline float readStudio(Buffer* buf,int channel,int base,double frac,double rate,int ls,int le,int span,int len,bool loop,bool inLoop){
    const int first=base-31;
    if(!buf->diskStream && first>=(inLoop?ls:0) && first+64<=(loop?le:len))
        return studio::eval64(&buf->data[channel][first],rate,frac);
    const int b=studio::bank.bandFor(rate);
    studio::bank.ensureBand(b);
    const double pf=std::clamp(frac,0.0,1.0)*64.0;
    const int p0=std::clamp(int(pf),0,63);
    const float alpha=float(pf-p0);
    const float* w0=studio::bank.fir[b][p0];
    const float* w1=studio::bank.fir[b][p0+1];
    float sum0=0,sum1=0;
    for(int j=0;j<64;j++){
        const int idx=wrapLoopIndex(first+j,ls,le,span,len,loop,inLoop);
        const float x=buf->diskStream?buf->sample(channel,idx):buf->data[channel][idx];
        sum0+=w0[j]*x;
        sum1+=w1[j]*x;
    }
    return (1.f-alpha)*sum0+alpha*sum1;
}

inline float readKaiser16(Buffer* buf,int channel,int base,double frac,double rate,int ls,int le,int span,int len,bool loop,bool inLoop){
    const int first=base-7;
    if(!buf->diskStream && first>=(inLoop?ls:0) && first+16<=(loop?le:len))
        return studio::eval16(&buf->data[channel][first],rate,frac);
    const int b=studio::bank.bandFor(rate);
    studio::bank16.ensureBand(b);
    const double pf=std::clamp(frac,0.0,1.0)*64.0;
    const int p0=std::clamp(int(pf),0,63);
    const float alpha=float(pf-p0);
    const float* w0=studio::bank16.fir[b][p0];
    const float* w1=studio::bank16.fir[b][p0+1];
    float sum0=0,sum1=0;
    for(int j=0;j<16;j++){
        const int idx=wrapLoopIndex(first+j,ls,le,span,len,loop,inLoop);
        const float x=buf->diskStream?buf->sample(channel,idx):buf->data[channel][idx];
        sum0+=w0[j]*x;
        sum1+=w1[j]*x;
    }
    return (1.f-alpha)*sum0+alpha*sum1;
}

inline bool renderBufferFastPath(Buffer* buf, Bus& out, int nch, int a, int b,
                                 double& readIndex, double rate, double grainLeft,
                                 bool looping, double ls, double le, int lsInt, int leInt,
                                 int len, ResampMode mode) {
    if (grainLeft >= 0 || b <= a) return false;
    const bool hasDisk = bool(buf->diskStream);
    const int ramSize = buf->data.empty() ? 0 : int(buf->data[0].size());

    // Voie rapide copie exacte (taux 1.0 aligné sur trame entière, sans franchir de borne)
    if (rate == 1.0 && readIndex >= 0.0 && readIndex == std::floor(readIndex)) {
        const int startIdx = int(readIndex);
        const int count = b - a;
        const int bound = looping ? leInt : len;
        const int endIdx = startIdx + count;
        if (endIdx < bound) {
            if (!hasDisk || (endIdx <= ramSize && !buf->diskStream->hasLoopSeamRange(startIdx, endIdx))) {
                for (int c = 0; c < nch; ++c)
                    std::memcpy(out.ch[c] + a, buf->data[size_t(c)].data() + startIdx, sizeof(float) * size_t(count));
                if (hasDisk && endIdx - 1 >= buf->diskStream->preloadFrames() / 4)
                    buf->diskStream->warmContinuation((endIdx - 1 + 63) & ~63);
            } else {
                for (int c = 0; c < nch; ++c) {
                    const float* ramPtr = buf->data[size_t(c)].data();
                    const int rSz = int(buf->data[size_t(c)].size());
                    buf->diskStream->readSpan(c, startIdx, count, out.ch[c] + a, ramPtr, rSz);
                }
            }
            readIndex += double(count);
            return true;
        }
    }

    if (rate <= 0.0) return false;
    const int firstI = int(std::floor(readIndex));
    const double lastR = readIndex + rate * double(b - a - 1);
    const int safeLastI = int(std::floor(lastR + 1e-5));
    const int tapPre = mode == ResampMode::Sinc64 ? 31 : (mode == ResampMode::Kaiser16 ? 7 : 1);
    const int tapPost = mode == ResampMode::Sinc64 ? 33 : (mode == ResampMode::Kaiser16 ? 9 : 3);
    const int spanStart = firstI - tapPre;
    const int spanEnd = safeLastI + tapPost;
    const int hiBound = looping ? leInt : len;
    const bool inBounds = mode != ResampMode::Copy
        ? ((!looping || readIndex < le) && spanStart >= ((looping && firstI >= lsInt) ? lsInt : 0) && spanEnd <= hiBound)
        : (readIndex >= 1.0 && (!looping || readIndex < le) &&
           readIndex + rate * double(b - a) < double(hiBound - 2) &&
           spanStart >= 0 && spanEnd <= hiBound);
    if (!inBounds) return false;

    // Direct sur RAM (non-DFD, ou DFD entièrement en RAM hors couture de boucle)
    if (!hasDisk || (spanStart >= 0 && spanEnd <= ramSize && !buf->diskStream->hasLoopSeamRange(spanStart, spanEnd))) {
        if (mode == ResampMode::Copy) {
            if (nch == 2) {
                simd::hermite4StereoBlock(buf->data[0].data(), buf->data[1].data(), out.ch[0], out.ch[1], a, b, readIndex, rate);
            } else {
                const double r0 = readIndex;
                for (int c = 0; c < nch; ++c) {
                    double rc = r0;
                    simd::hermite4MonoBlock(buf->data[size_t(c)].data(), out.ch[c], a, b, rc, rate);
                    if (c == 0) readIndex = rc;
                }
            }
        } else if (mode == ResampMode::Kaiser16) {
            const double r0 = readIndex;
            for (int c = 0; c < nch; ++c) {
                double rc = r0;
                const float* d = buf->data[size_t(c)].data();
                for (int j = a; j < b; ++j) {
                    const int i0 = int(std::floor(rc));
                    const float f = float(rc - i0);
                    out.ch[c][j] = studio::eval16(d + (i0 - 7), rate, f);
                    rc += rate;
                }
                if (c == 0) readIndex = rc;
            }
        } else {
            const double r0 = readIndex;
            for (int c = 0; c < nch; ++c) {
                double rc = r0;
                const float* d = buf->data[size_t(c)].data();
                for (int j = a; j < b; ++j) {
                    const int i0 = int(std::floor(rc));
                    const float f = float(rc - i0);
                    out.ch[c][j] = studio::eval64(d + (i0 - 31), rate, f);
                    rc += rate;
                }
                if (c == 0) readIndex = rc;
            }
        }
        if (hasDisk && safeLastI >= buf->diskStream->preloadFrames() / 4)
            buf->diskStream->warmContinuation((safeLastI + 63) & ~63);
        return true;
    }

    // Voie rapide DFD au-delà de la RAM : 1 seule lecture contiguë readSpan par canal et par quantum
    const int spanLen = spanEnd - spanStart;
    const bool noWrap = !looping || (readIndex >= ls && lastR + double(tapPost) < le);
    if (spanLen > 0 && spanLen <= 1024 && noWrap) {
        alignas(16) float slice[1024];
        const double r0 = readIndex;
        for (int c = 0; c < nch; ++c) {
            const float* ramPtr = buf->data[size_t(c)].data();
            const int rSz = int(buf->data[size_t(c)].size());
            buf->diskStream->readSpan(c, spanStart, spanLen, slice, ramPtr, rSz);
            if (mode == ResampMode::Copy) {
                double rc = r0 - double(spanStart);
                simd::hermite4MonoBlock(slice, out.ch[c], a, b, rc, rate);
                if (c == 0) readIndex = rc + double(spanStart);
            } else if (mode == ResampMode::Kaiser16) {
                double rc = r0;
                for (int j = a; j < b; ++j) {
                    const int i0 = int(std::floor(rc));
                    const float f = float(rc - i0);
                    out.ch[c][j] = studio::eval16(slice + (i0 - 7 - spanStart), rate, f);
                    rc += rate;
                }
                if (c == 0) readIndex = rc;
            } else {
                double rc = r0;
                for (int j = a; j < b; ++j) {
                    const int i0 = int(std::floor(rc));
                    const float f = float(rc - i0);
                    out.ch[c][j] = studio::eval64(slice + (i0 - 31 - spanStart), rate, f);
                    rc += rate;
                }
                if (c == 0) readIndex = rc;
            }
        }
        return true;
    }
    return false;
}
inline void readStudioStereo(Buffer* buf,int base,double frac,int band,int ls,int le,int span,int len,bool loop,bool inLoop,float& y0,float& y1){
    const auto* kernel=studio::bank.rowForBand(band,frac);
    const int first=base-31;
    if(!buf->diskStream && first>=(inLoop?ls:0) && first+64<=(loop?le:len)){
        studio::dot64Stereo(&buf->data[0][first],&buf->data[1][first],kernel,y0,y1);
        return;
    }
    float s0=0,s1=0;
    for(int j=0;j<64;j++){
        const int idx=wrapLoopIndex(first+j,ls,le,span,len,loop,inLoop);
        const float wk=kernel[j];
        if(buf->diskStream){s0+=wk*buf->sample(0,idx);s1+=wk*buf->sample(1,idx);}
        else{s0+=wk*buf->data[0][idx];s1+=wk*buf->data[1][idx];}
    }
    y0=s0;y1=s1;
}
struct BufferSourceNode : Scheduled {
    Buffer* buf = nullptr;
    bool loop = false;
    double loopStart = 0, loopEnd = 0;
    double readIndex = 0;
    double grainLeft = -1;  // durée restante (trames du tampon), -1 = illimitée
    bool primed = false;
    bool hasWrapped = false;

    explicit BufferSourceNode(Engine& e) : Scheduled(e, NodeType::BufferSource, 0, 1) {
        params.emplace_back(new Param(1, -FLT_MAX, FLT_MAX, false));     // playbackRate
        params.emplace_back(new Param(0, -FLT_MAX, FLT_MAX, false));     // detune
        for (auto& p : params) p->owner = this;
        outputBus[0].alloc(kMaxCh);
    }
    void onCollect() override {
        eng.releaseBuffer(buf);
        buf = nullptr;
    }
    void process(int64_t frame) override {
        Bus& out = outputBus[0];
        const int nch = buf ? std::min(buf->channels, kMaxCh) : 1;
        int a, b;
        if (!buf || !window(frame, a, b)) {
            if (!buf && startTime >= 0 && !done && frameAtOrAfter(startTime, eng.sampleRate) < frame + kQ) {
                // Démarrée sans tampon : silence jusqu'à l'arrêt (spécification).
            }
            out.setSilent(nch);
            return;
        }
        // Paramètres calculés seulement pendant la lecture (Chromium).
        computeParams(frame);
        const bool pitchMod = params[0]->sampleAccurate() || params[1]->sampleAccurate();
        const double sr = eng.sampleRate;
        const double bufSR = buf->sampleRate;
        const int len = buf->length;
        if (!primed) {
            primed = true;
            // Position de départ ; départ entre deux trames : la lecture est avancée de la fraction manquante.
            readIndex = std::max(0.0, offset) * bufSR;
            hasWrapped = false;
            if (loop) {
                double ls, le;
                loopBounds(ls, le);
                if (offset * bufSR >= le && le > ls) {
                    readIndex = ls + std::fmod(readIndex - ls, le - ls);
                    hasWrapped = true;
                }
            }
            const double exact = startTime * sr;
            const int64_t s = frame + a;
            const double frac = double(s) - exact;
            if (frac > 0 && frac < 1) readIndex += frac * rateAt(a) * bufSR / sr;
            grainLeft = duration >= 0 ? duration * bufSR : -1;
        }
        out.channels = nch;
        out.silent = false;
        for (int c = 0; c < nch; ++c) {
            if (a > 0) std::memset(out.ch[c], 0, sizeof(float) * a);
            if (b < kQ) std::memset(out.ch[c] + b, 0, sizeof(float) * (kQ - b));
        }
        double rate = (pitchMod ? rateAt(a) : rateNow()) * bufSR / sr;
        double ls = 0, le = len;
        const bool looping = loop && loopBounds(ls, le);
        int k = a;
        bool ended = false;
        const int lsInt = std::max(0, int(std::floor(ls)));
        const int leInt = std::min(len, std::max(lsInt + 1, int(std::lround(le))));
        const int loopSpan = std::max(1, leInt - lsInt);
        ResampMode mode = selectResampMode(rate, eng.studioOffline);
        if (!pitchMod && renderBufferFastPath(buf, out, nch, a, b, readIndex, rate, grainLeft,
                                              looping, ls, le, lsInt, leInt, len, mode)) {
            k = b;
        }
        const double loopLenD = le - ls;
        for (; k < b; ++k) {
            if (pitchMod && k > a && ((k - a) & 7) == 0) {
                rate = rateAt(k) * bufSR / sr;
                mode = selectResampMode(rate, eng.studioOffline);
            }
            if (looping) {
                while (readIndex >= le) { readIndex -= loopLenD; hasWrapped = true; }
                if (rate < 0) while (readIndex < ls) { readIndex += loopLenD; hasWrapped = true; }
            } else if (readIndex >= len || readIndex < 0) {
                ended = true;
                break;
            }
            if (grainLeft >= 0 && grainLeft <= 0) {
                ended = true;
                break;
            }
            const int i0 = int(std::floor(readIndex));
            const float f = float(readIndex - i0);
            const bool inLoop = looping && hasWrapped && i0 >= lsInt;
            if (mode == ResampMode::Sinc64) {
                for (int c = 0; c < nch; c++) out.ch[c][k] = readStudio(buf, c, i0, f, rate, lsInt, leInt, loopSpan, len, looping, inLoop);
            } else if (mode == ResampMode::Kaiser16) {
                for (int c = 0; c < nch; c++) out.ch[c][k] = readKaiser16(buf, c, i0, f, rate, lsInt, leInt, loopSpan, len, looping, inLoop);
            } else {
                const int im1 = wrapLoopIndex(i0 - 1, lsInt, leInt, loopSpan, len, looping, inLoop);
                const int ic0 = wrapLoopIndex(i0, lsInt, leInt, loopSpan, len, looping, inLoop);
                const int ip1 = wrapLoopIndex(i0 + 1, lsInt, leInt, loopSpan, len, looping, inLoop);
                const int ip2 = wrapLoopIndex(i0 + 2, lsInt, leInt, loopSpan, len, looping, inLoop);
                if (!buf->diskStream) {
                    for (int c = 0; c < nch; ++c) {
                        const float* d = buf->data[size_t(c)].data();
                        out.ch[c][k] = hermite4(d[im1], d[ic0], d[ip1], d[ip2], f);
                    }
                } else {
                    for (int c = 0; c < nch; ++c) {
                        out.ch[c][k] = hermite4(buf->sample(c, im1), buf->sample(c, ic0), buf->sample(c, ip1), buf->sample(c, ip2), f);
                    }
                }
            }
            readIndex += rate;
            if (grainLeft >= 0) grainLeft -= std::fabs(rate);
        }
        if (ended) {
            for (int c = 0; c < nch; ++c) std::memset(out.ch[c] + k, 0, sizeof(float) * (kQ - k));
            finish();
        } else if (b < kQ && std::isfinite(stopTime)) {
            // Arrêt pendant ce quantum.
            if (frameAtOrAfter(stopTime, sr) <= frame + kQ) finish();
        }
    }
    double rateAt(int i) const {
        const double pr = params[0]->sampleAccurate() ? params[0]->values[i] : params[0]->values[0];
        const double dt = params[1]->sampleAccurate() ? params[1]->values[i] : params[1]->values[0];
        return dt == 0.0 ? pr : pr * std::pow(2.0, dt / 1200.0);
    }
    double rateNow() const {
        const double pr = params[0]->values[0], dt = params[1]->values[0];
        return dt == 0.0 ? pr : pr * std::pow(2.0, dt / 1200.0);
    }
    bool loopBounds(double& ls, double& le) const {
        const double bufSR = buf->sampleRate;
        const int len = buf->length;
        if (loopStart >= 0 && loopEnd > 0 && loopStart < loopEnd) {
            ls = loopStart * bufSR;
            le = std::min(double(len), loopEnd * bufSR);
            if (ls >= le) {
                ls = 0;
                le = len;
            }
        } else {
            ls = 0;
            le = len;
        }
        return le > ls;
    }
};

// ---------------------------------------------------------------------------------------------------------------
// Biquad (formules de la spécification, cas limites de Chromium)

enum BiquadType { LP = 0, HP, BP, LS, HS, PK, NOTCH, AP, LP1, HP1 };

struct Coefs {
    double b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
};

Coefs biquadCoefs(int type, double freq, double Q, double gainDb, double detune, double sr) {
    Coefs c;
    const double nyq = sr / 2;
    double f = (detune == 0.0 ? freq : freq * std::pow(2.0, detune / 1200.0)) / nyq;
    f = std::max(0.0, std::min(1.0, f));
    auto set = [&](double b0, double b1, double b2, double a0, double a1, double a2) {
        const double inv = 1.0 / a0;
        c.b0 = b0 * inv;
        c.b1 = b1 * inv;
        c.b2 = b2 * inv;
        c.a1 = a1 * inv;
        c.a2 = a2 * inv;
    };
    // Match analogue magnitude at DC, centre and Nyquist with minimum-phase zeros.
    if((type==PK||type==HS)&&f>.035&&f<.98&&std::abs(gainDb)>.0001&&std::abs(gainDb)<=24&&(type==HS||Q>.09)){
        const double w=kPi*f,G=std::pow(10.,gainDb/20),A=std::sqrt(G);
        const double pole=type==HS?w/std::sqrt(A):w;
        const double zeta=type==HS?std::sqrt(.5):.5/(Q*A);
        const bool hsAliased = (type == HS && zeta < 1.0 && pole * std::sqrt(1.0 - zeta * zeta) >= kPi * 0.98);
        if (!hsAliased) {
            const double radius=std::exp(-zeta*pole);
            const double a1=-2*radius*(zeta<=1?std::cos(pole*std::sqrt(1-zeta*zeta)):std::cosh(pole*std::sqrt(zeta*zeta-1)));
            const double a2=radius*radius,r=1/f,d=1-r*r;
            const double g2=type==HS?(1+G*r*r*r*r*G)/(1+r*r*r*r):
              (d*d+r*r*G/(Q*Q))/(d*d+r*r/(G*Q*Q));
            const double dc=1+a1+a2,ny=std::sqrt(g2)*(1-a1+a2),cs=std::cos(w),sn=std::sin(w);
            const double b1=(dc-ny)*.5,sum=(dc+ny)*.5;
            const double den=std::pow(a1+(1+a2)*cs,2)+std::pow((1-a2)*sn,2);
            const double sq=((type==HS?G:G*G)*den-std::pow(b1+sum*cs,2))/(sn*sn);
            if(sq>=0&&std::isfinite(sq)){
                set((sum+std::sqrt(sq))*.5,b1,(sum-std::sqrt(sq))*.5,1,a1,a2);
                return c;
            }
        }
    }
    switch (type) {
        case LP:
            if (f == 1) set(1, 0, 0, 1, 0, 0);
            else if (f > 0) {
                const double w = kPi * f, cs = std::cos(w);
                const double alpha = std::sin(w) / (2 * std::pow(10.0, Q / 20.0));
                set((1 - cs) / 2, 1 - cs, (1 - cs) / 2, 1 + alpha, -2 * cs, 1 - alpha);
            } else set(0, 0, 0, 1, 0, 0);
            break;
        case HP:
            if (f == 1) set(0, 0, 0, 1, 0, 0);
            else if (f > 0) {
                const double w = kPi * f, cs = std::cos(w);
                const double alpha = std::sin(w) / (2 * std::pow(10.0, Q / 20.0));
                set((1 + cs) / 2, -(1 + cs), (1 + cs) / 2, 1 + alpha, -2 * cs, 1 - alpha);
            } else set(1, 0, 0, 1, 0, 0);
            break;
        case LP1:
            if (f >= 0.9999) set(1, 0, 0, 1, 0, 0);
            else if (f > 0) {
                const double k = std::tan(0.5 * kPi * f);
                set(k, k, 0, 1 + k, k - 1, 0);
            } else set(0, 0, 0, 1, 0, 0);
            break;
        case HP1:
            if (f >= 0.9999) set(0, 0, 0, 1, 0, 0);
            else if (f > 0) {
                const double k = std::tan(0.5 * kPi * f);
                set(1, -1, 0, 1 + k, k - 1, 0);
            } else set(1, 0, 0, 1, 0, 0);
            break;
        case BP:
            if (f > 0 && f < 1) {
                const double w = kPi * f, cs = std::cos(w);
                if (Q > 0) {
                    const double alpha = std::sin(w) / (2 * Q);
                    set(alpha, 0, -alpha, 1 + alpha, -2 * cs, 1 - alpha);
                } else set(1, 0, 0, 1, 0, 0);
            } else set(0, 0, 0, 1, 0, 0);
            break;
        case LS: {
            const double A = std::pow(10.0, gainDb / 40.0);
            if (f == 1) set(A * A, 0, 0, 1, 0, 0);
            else if (f > 0) {
                const double w = kPi * f, cs = std::cos(w);
                const double alpha = 0.5 * std::sin(w) * std::sqrt(2.0);
                const double k = 2 * std::sqrt(A) * alpha;
                set(A * ((A + 1) - (A - 1) * cs + k), 2 * A * ((A - 1) - (A + 1) * cs), A * ((A + 1) - (A - 1) * cs - k),
                    (A + 1) + (A - 1) * cs + k, -2 * ((A - 1) + (A + 1) * cs), (A + 1) + (A - 1) * cs - k);
            } else set(1, 0, 0, 1, 0, 0);
            break;
        }
        case HS: {
            const double A = std::pow(10.0, gainDb / 40.0);
            if (f == 1) set(1, 0, 0, 1, 0, 0);
            else if (f > 0) {
                const double w = kPi * f, cs = std::cos(w);
                const double alpha = 0.5 * std::sin(w) * std::sqrt(2.0);
                const double k = 2 * std::sqrt(A) * alpha;
                set(A * ((A + 1) + (A - 1) * cs + k), -2 * A * ((A - 1) + (A + 1) * cs), A * ((A + 1) + (A - 1) * cs - k),
                    (A + 1) - (A - 1) * cs + k, 2 * ((A - 1) - (A + 1) * cs), (A + 1) - (A - 1) * cs - k);
            } else set(A * A, 0, 0, 1, 0, 0);
            break;
        }
        case PK: {
            const double A = std::pow(10.0, gainDb / 40.0);
            if (f > 0 && f < 1) {
                const double w = kPi * f, cs = std::cos(w);
                if (Q > 0) {
                    const double alpha = std::sin(w) / (2 * Q);
                    set(1 + alpha * A, -2 * cs, 1 - alpha * A, 1 + alpha / A, -2 * cs, 1 - alpha / A);
                } else set(A * A, 0, 0, 1, 0, 0);
            } else set(1, 0, 0, 1, 0, 0);
            break;
        }
        case NOTCH:
            if (f > 0 && f < 1) {
                const double w = kPi * f, cs = std::cos(w);
                if (Q > 0) {
                    const double alpha = std::sin(w) / (2 * Q);
                    set(1, -2 * cs, 1, 1 + alpha, -2 * cs, 1 - alpha);
                } else set(0, 0, 0, 1, 0, 0);
            } else set(1, 0, 0, 1, 0, 0);
            break;
        case AP:
            if (f > 0 && f < 1) {
                const double w = kPi * f, cs = std::cos(w);
                if (Q > 0) {
                    const double alpha = std::sin(w) / (2 * Q);
                    set(1 - alpha, -2 * cs, 1 + alpha, 1 + alpha, -2 * cs, 1 - alpha);
                } else set(-1, 0, 0, 1, 0, 0);
            } else set(1, 0, 0, 1, 0, 0);
            break;
    }
    return c;
}

inline double stageQDb(int stages, int stageIdx, double totalQDb) {
    if (stages <= 1) return totalQDb;
    // Butterworth flat correspond à Q = -3.0103 dB (Q_lin = 1/sqrt(2)).
    const double resDb = totalQDb + 3.010299956639812;
    if (stages == 2) {
        // 4 pôles (24 dB/oct) : angles Butterworth (-5.3329 dB, +2.3226 dB) + résonance répartie
        static constexpr double kBw4[2] = {-5.332930074, 2.322630117};
        return kBw4[stageIdx] + 0.5 * resDb;
    }
    // 6 pôles (36 dB/oct) : angles Butterworth (-5.7195 dB, -3.0103 dB, +5.7195 dB) + résonance répartie
    static constexpr double kBw6[3] = {-5.719546251, -3.010299957, 5.719546251};
    return kBw6[stageIdx] + (resDb / 3.0);
}

struct BiquadNode : Node {
    static constexpr int kMaxStages = 3;
    int ftype = LP;
    int stages = 1;  // 1 = 2p (ou 1p si LP1/HP1), 2 = 4p (24 dB/oct), 3 = 6p (36 dB/oct)
    Coefs coefs[kMaxStages];
    double cf = -1, cq = 0, cg = 0, cd = 0;
    int ctype = -1, cstages = 0;
    struct State {
        double z1 = 0, z2 = 0;
    } st[kMaxCh][kMaxStages];
    int lastChannels = 0;
    bool tail = false;

    explicit BiquadNode(Engine& e) : Node(e, NodeType::Biquad, 1, 1) {
        const float nyq = float(e.sampleRate / 2);
        params.emplace_back(new Param(350, 0, nyq));            // frequency
        params.emplace_back(new Param(1, -FLT_MAX, FLT_MAX));   // Q
        params.emplace_back(new Param(0, -FLT_MAX, 1541.27f));  // gain
        params.emplace_back(new Param(0, -153600, 153600));     // detune
        for (auto& p : params) p->owner = this;
    }
    inline Coefs computeStageCoefs(int s, double f, double q, double g, double d) const {
        if (stages == 1 || ftype == LP1 || ftype == HP1) return biquadCoefs(ftype, f, q, g, d, eng.sampleRate);
        if (ftype == LP || ftype == HP) return biquadCoefs(ftype, f, stageQDb(stages, s, q), g, d, eng.sampleRate);
        const double sg = (ftype == PK || ftype == LS || ftype == HS) ? (g / double(stages)) : g;
        return biquadCoefs(ftype, f, q, sg, d, eng.sampleRate);
    }
    void process(int64_t frame) override {
        computeParams(frame);
        const Bus& in = inputBus[0];
        Bus& out = outputBus[0];
        const int nch = in.channels;
        const int nst = (ftype == LP1 || ftype == HP1) ? 1 : std::max(1, std::min(kMaxStages, stages));
        if (nch != lastChannels) {
            for (auto& chSt : st) for (auto& s : chSt) s = State();
            lastChannels = nch;
        }
        if (in.silent && !tail) {
            out.setSilent(nch);
            return;
        }
        const bool sample = params[0]->sampleAccurate() || params[1]->sampleAccurate() ||
                            params[2]->sampleAccurate() || params[3]->sampleAccurate();
        out.channels = nch;
        out.silent = false;
        constexpr int kSub = 32;
        constexpr int kSubs = kQ / kSub;  // 4 sous-blocs de 32 trames = 1500 Hz
        Coefs subCoefs[kMaxStages][kSubs];
        bool useSub = false;
        if (!sample) {
            const double f = params[0]->values[0], q = params[1]->values[0], g = params[2]->values[0],
                         d = params[3]->values[0];
            if (f != cf || q != cq || g != cg || d != cd || ftype != ctype || nst != cstages) {
                for (int s = 0; s < nst; ++s) coefs[s] = computeStageCoefs(s, f, q, g, d);
                cf = f; cq = q; cg = g; cd = d; ctype = ftype; cstages = nst;
            }
        } else {
            auto val = [&](int p, int i) { return params[p]->sampleAccurate() ? params[p]->values[i] : params[p]->values[0]; };
            const double f0 = val(0, 0), q0 = val(1, 0), g0 = val(2, 0), d0 = val(3, 0);
            const double fTol = std::max(0.5, std::fabs(f0) * 0.0025);
            // 3.30.2 / 5.8 : modulation lente (LFO/EG) vérifiée aussi aux points intérieurs -> zéro aliasing sur impulsions rapides
            bool slow = true;
            for (int idx : {kQ / 4, kQ / 2, (3 * kQ) / 4, kQ - 1}) {
                if (std::fabs(val(0, idx) - f0) > fTol ||
                    std::fabs(val(1, idx) - q0) > 0.02 ||
                    std::fabs(val(2, idx) - g0) > 0.02 ||
                    std::fabs(val(3, idx) - d0) > 3.0) {
                    slow = false;
                    break;
                }
            }
            if (slow) {
                const double fm = val(0, kQ / 2), qm = val(1, kQ / 2), gm = val(2, kQ / 2), dm = val(3, kQ / 2);
                for (int s = 0; s < nst; ++s) coefs[s] = computeStageCoefs(s, fm, qm, gm, dm);
                cf = -1.0;  // force recalcul si retour k-rate
            } else {
                useSub = true;
                for (int b = 0; b < kSubs; ++b) {
                    const int idx = b * kSub + (kSub / 2);
                    const double fm = val(0, idx), qm = val(1, idx), gm = val(2, idx), dm = val(3, idx);
                    for (int s = 0; s < nst; ++s) subCoefs[s][b] = computeStageCoefs(s, fm, qm, gm, dm);
                }
                cf = -1.0;
            }
        }
        double energy = 0;
#if defined(__aarch64__)
        if (nch == 2 && !useSub) {
            const float* src0 = in.silent ? nullptr : in.ch[0];
            const float* src1 = in.silent ? nullptr : in.ch[1];
            float* o0 = out.ch[0];
            float* o1 = out.ch[1];
            for (int s = 0; s < nst; ++s) {
                const Coefs k = coefs[s];
                const float64x2_t vb0 = vdupq_n_f64(k.b0), vb1 = vdupq_n_f64(k.b1), vb2 = vdupq_n_f64(k.b2);
                const float64x2_t va1 = vdupq_n_f64(k.a1), va2 = vdupq_n_f64(k.a2);
                float64x2_t z1 = {st[0][s].z1, st[1][s].z1};
                float64x2_t z2 = {st[0][s].z2, st[1][s].z2};
                const float* p0 = (s == 0) ? src0 : o0;
                const float* p1 = (s == 0) ? src1 : o1;
                if (p0 && p1) {
                    for (int i = 0; i < kQ; ++i) {
                        const float64x2_t x = {double(p0[i]), double(p1[i])};
                        const float64x2_t y = vfmaq_f64(z1, vb0, x);
                        z1 = vaddq_f64(vfmsq_f64(vmulq_f64(vb1, x), va1, y), z2);
                        z2 = vfmsq_f64(vmulq_f64(vb2, x), va2, y);
                        o0[i] = float(vgetq_lane_f64(y, 0));
                        o1[i] = float(vgetq_lane_f64(y, 1));
                    }
                } else {
                    for (int i = 0; i < kQ; ++i) {
                        const float64x2_t y = z1;
                        z1 = vfmsq_f64(z2, va1, y);
                        z2 = vmulq_f64(vnegq_f64(va2), y);
                        o0[i] = float(vgetq_lane_f64(y, 0));
                        o1[i] = float(vgetq_lane_f64(y, 1));
                    }
                }
                st[0][s].z1 = vgetq_lane_f64(z1, 0); st[1][s].z1 = vgetq_lane_f64(z1, 1);
                st[0][s].z2 = vgetq_lane_f64(z2, 0); st[1][s].z2 = vgetq_lane_f64(z2, 1);
                energy += std::fabs(st[0][s].z1) + std::fabs(st[0][s].z2) + std::fabs(st[1][s].z1) + std::fabs(st[1][s].z2);
            }
        } else
#endif
        for (int c = 0; c < nch; ++c) {
            const float* src = in.silent ? nullptr : in.ch[c];
            float* o = out.ch[c];
            if (!useSub) {
                // 3.30.2 : boucle étage-externe (z1/z2/coefs en registres CPU -> ~2,5x plus rapide en 4p/6p)
                for (int s = 0; s < nst; ++s) {
                    State& z = st[c][s];
                    double z1 = z.z1, z2 = z.z2;
                    const Coefs k = coefs[s];
                    const float* inPtr = (s == 0) ? src : o;
                    if (inPtr) {
                        for (int i = 0; i < kQ; ++i) {
                            const double x = double(inPtr[i]);
                            const double y = k.b0 * x + z1;
                            z1 = k.b1 * x - k.a1 * y + z2;
                            z2 = k.b2 * x - k.a2 * y;
                            o[i] = float(y);
                        }
                    } else {
                        for (int i = 0; i < kQ; ++i) {
                            const double y = z1;
                            z1 = -k.a1 * y + z2;
                            z2 = -k.a2 * y;
                            o[i] = float(y);
                        }
                    }
                    z.z1 = z1; z.z2 = z2;
                    energy += std::fabs(z1) + std::fabs(z2);
                }
            } else {
                for (int s = 0; s < nst; ++s) {
                    State& z = st[c][s];
                    double z1 = z.z1, z2 = z.z2;
                    const float* inPtr = (s == 0) ? src : o;
                    for (int b = 0; b < kSubs; ++b) {
                        const Coefs k = subCoefs[s][b];
                        const int i0 = b * kSub, i1 = i0 + kSub;
                        if (inPtr) {
                            for (int i = i0; i < i1; ++i) {
                                const double x = double(inPtr[i]);
                                const double y = k.b0 * x + z1;
                                z1 = k.b1 * x - k.a1 * y + z2;
                                z2 = k.b2 * x - k.a2 * y;
                                o[i] = float(y);
                            }
                        } else {
                            for (int i = i0; i < i1; ++i) {
                                const double y = z1;
                                z1 = -k.a1 * y + z2;
                                z2 = -k.a2 * y;
                                o[i] = float(y);
                            }
                        }
                    }
                    z.z1 = z1; z.z2 = z2;
                    energy += std::fabs(z1) + std::fabs(z2);
                }
            }
        }
        if (in.silent) {
            if (energy < 1e-12) {
                tail = false;
                for (auto& chSt : st) for (auto& s2 : chSt) s2 = State();
            }
        } else {
            tail = true;
        }
    }
};

// ---------------------------------------------------------------------------------------------------------------
// 3.29.25 : voix d'échantillon fusionnée. Une note d'échantillon faisait trois nœuds (source → filtre de nuance → gain
// d'enveloppe), chacun avec ses tampons de 128 trames, son mélange d'entrées et ses paramètres, et chaque note ajoutée ou
// retirée relançait le tri du graphe pour trois nœuds. Ici un seul nœud fait les trois calculs, avec les mêmes formules
// (lecture interpolée et boucles de BufferSourceNode, filtre de BiquadNode, gain de GainNode) : même son, moins de travail.
// Il se comporte aussi comme un GainNode pour son entrée : la synthèse de secours et les effets de jeu y restent branchés.
// En plus : la source s'arrête quand l'échantillon ne contient plus que du silence (−90 dBFS, Buffer::audibleEnd) ou
// quand l'enveloppe, déjà en route vers 0, passe sous −90 dB.


struct VoiceNode : Scheduled {
    Buffer* buf = nullptr;
    bool loop = false;
    double loopStart = 0, loopEnd = 0;
    double readIndex = 0;
    double grainLeft = -1;
    bool primed = false;
    bool hasWrapped = false;
    bool filterOn = false;
    Coefs coefs;
    double cf = -1, cq = 0;
    BiquadNode::State st[kMaxCh];
    int filterChannels = 0;
    bool filterTail = false;
    bool counted = false;
    int lastChannels = 1;
    Bus src;

    explicit VoiceNode(Engine& e) : Scheduled(e, NodeType::Voice, 1, 1) {
        const float nyq = float(e.sampleRate / 2);
        params.emplace_back(new Param(1, -FLT_MAX, FLT_MAX));        // 0 gain (a-rate)
        params.emplace_back(new Param(1, -FLT_MAX, FLT_MAX, false));       // 1 playbackRate
        params.emplace_back(new Param(0, -FLT_MAX, FLT_MAX, false));       // 2 detune
        params.emplace_back(new Param(350, 0, nyq));                 // 3 fréquence du filtre
        params.emplace_back(new Param(1, -FLT_MAX, FLT_MAX));        // 4 Q du filtre
        for (auto& p : params) p->owner = this;
        outputBus[0].alloc(kMaxCh);
        src.alloc(kMaxCh);
    }
    void onCollect() override {
        if (counted) { counted = false; gVoiceStats.active.fetch_sub(1, std::memory_order_relaxed); }
        eng.releaseBuffer(buf);
        buf = nullptr;
    }
    void stopSource(bool culled) {
        if (counted) { counted = false; gVoiceStats.active.fetch_sub(1, std::memory_order_relaxed); }
        if (culled) gVoiceStats.culled.fetch_add(1, std::memory_order_relaxed);
        finish();
    }
    double rateAt(int i) const {
        const double pr = params[1]->sampleAccurate() ? params[1]->values[i] : params[1]->values[0];
        const double dt = params[2]->sampleAccurate() ? params[2]->values[i] : params[2]->values[0];
        return dt == 0.0 ? pr : pr * std::pow(2.0, dt / 1200.0);
    }
    double rateNow() const {
        const double pr = params[1]->values[0], dt = params[2]->values[0];
        return dt == 0.0 ? pr : pr * std::pow(2.0, dt / 1200.0);
    }
    bool loopBounds(double& ls, double& le) const {
        const double bufSR = buf->sampleRate;
        const int len = buf->length;
        if (loopStart >= 0 && loopEnd > 0 && loopStart < loopEnd) {
            ls = loopStart * bufSR;
            le = std::min(double(len), loopEnd * bufSR);
            if (ls >= le) { ls = 0; le = len; }
        } else { ls = 0; le = len; }
        return le > ls;
    }
    // Lecture de l'échantillon dans `src` (interpolation Hermite 4 points + boucles exactes). Renvoie false si rien ne joue.
    bool renderSource(int64_t frame) {
        const int nch = buf ? std::min(buf->channels, kMaxCh) : 1;
        int a, b;
        if (!buf || !window(frame, a, b)) { src.setSilent(nch); return false; }
        params[1]->compute(frame, eng.sampleRate, eng);
        params[2]->compute(frame, eng.sampleRate, eng);
        const bool pitchMod = params[1]->sampleAccurate() || params[2]->sampleAccurate();
        const double sr = eng.sampleRate;
        const double bufSR = buf->sampleRate;
        const int len = buf->length;
        if (!primed) {
            primed = true;
            if (!counted) { counted = true; gVoiceStats.active.fetch_add(1, std::memory_order_relaxed); }
            readIndex = std::max(0.0, offset) * bufSR;
            hasWrapped = false;
            if (loop) {
                double ls, le;
                loopBounds(ls, le);
                if (offset * bufSR >= le && le > ls) {
                    readIndex = ls + std::fmod(readIndex - ls, le - ls);
                    hasWrapped = true;
                }
            }
            const double exact = startTime * sr;
            const int64_t s0 = frame + a;
            const double frac = double(s0) - exact;
            if (frac > 0 && frac < 1) readIndex += frac * rateAt(a) * bufSR / sr;
            grainLeft = duration >= 0 ? duration * bufSR : -1;
        }
        src.channels = nch;
        src.silent = false;
        for (int c = 0; c < nch; ++c) {
            if (a > 0) std::memset(src.ch[c], 0, sizeof(float) * size_t(a));
            if (b < kQ) std::memset(src.ch[c] + b, 0, sizeof(float) * size_t(kQ - b));
        }
        double rate = (pitchMod ? rateAt(a) : rateNow()) * bufSR / sr;
        double ls = 0, le = len;
        const bool looping = loop && loopBounds(ls, le);
        int k = a;
        bool ended = false;
        const int lsInt = std::max(0, int(std::floor(ls)));
        const int leInt = std::min(len, std::max(lsInt + 1, int(std::lround(le))));
        const int loopSpan = std::max(1, leInt - lsInt);
        ResampMode mode = selectResampMode(rate, eng.studioOffline);
        if (!pitchMod && renderBufferFastPath(buf, src, nch, a, b, readIndex, rate, grainLeft,
                                              looping, ls, le, lsInt, leInt, len, mode)) {
            k = b;
        }
        const double loopLenD = le - ls;
        for (; k < b; ++k) {
            if (pitchMod && k > a && ((k - a) & 7) == 0) {
                rate = rateAt(k) * bufSR / sr;
                mode = selectResampMode(rate, eng.studioOffline);
            }
            if (looping) {
                while (readIndex >= le) { readIndex -= loopLenD; hasWrapped = true; }
                if (rate < 0) while (readIndex < ls) { readIndex += loopLenD; hasWrapped = true; }
            } else if (readIndex >= len || readIndex < 0) {
                ended = true;
                break;
            }
            if (grainLeft >= 0 && grainLeft <= 0) { ended = true; break; }
            const int i0 = int(std::floor(readIndex));
            const float f = float(readIndex - i0);
            const bool inLoop = looping && hasWrapped && i0 >= lsInt;
            if (mode == ResampMode::Sinc64) {
                for (int c = 0; c < nch; c++) src.ch[c][k] = readStudio(buf, c, i0, f, rate, lsInt, leInt, loopSpan, len, looping, inLoop);
            } else if (mode == ResampMode::Kaiser16) {
                for (int c = 0; c < nch; c++) src.ch[c][k] = readKaiser16(buf, c, i0, f, rate, lsInt, leInt, loopSpan, len, looping, inLoop);
            } else {
                const int im1 = wrapLoopIndex(i0 - 1, lsInt, leInt, loopSpan, len, looping, inLoop);
                const int ic0 = wrapLoopIndex(i0, lsInt, leInt, loopSpan, len, looping, inLoop);
                const int ip1 = wrapLoopIndex(i0 + 1, lsInt, leInt, loopSpan, len, looping, inLoop);
                const int ip2 = wrapLoopIndex(i0 + 2, lsInt, leInt, loopSpan, len, looping, inLoop);
                if (!buf->diskStream) {
                    for (int c = 0; c < nch; ++c) {
                        const float* d = buf->data[size_t(c)].data();
                        src.ch[c][k] = hermite4(d[im1], d[ic0], d[ip1], d[ip2], f);
                    }
                } else {
                    for (int c = 0; c < nch; ++c) {
                        src.ch[c][k] = hermite4(buf->sample(c, im1), buf->sample(c, ic0), buf->sample(c, ip1), buf->sample(c, ip2), f);
                    }
                }
            }
            readIndex += rate;
            if (grainLeft >= 0) grainLeft -= std::fabs(rate);
        }
        if (ended) {
            for (int c = 0; c < nch; ++c) std::memset(src.ch[c] + k, 0, sizeof(float) * size_t(kQ - k));
            stopSource(false);
        } else if (b < kQ && std::isfinite(stopTime)) {
            if (frameAtOrAfter(stopTime, sr) <= frame + kQ) stopSource(false);
        } else if (!looping && rate > 0 && buf->audibleEnd >= 0 && readIndex >= double(buf->audibleEnd)) {
            // le reste de l'échantillon est sous −90 dBFS : la voix s'arrête ici
            stopSource(true);
        }
        return true;
    }
    void filter(bool active, double aaMaxHz = 1e9) {
        const int nch = active ? src.channels : filterChannels;
        if (nch != filterChannels) {
            for (auto& s : st) s = BiquadNode::State();
            filterChannels = nch;
        }
        if (!active && !filterTail) return;
        const bool sample = filterOn && (params[3]->sampleAccurate() || params[4]->sampleAccurate());
        constexpr int kSub = 32;
        constexpr int kSubs = kQ / kSub;
        Coefs subCoefs[kSubs];
        bool useSub = false;
        if (!sample) {
            const double f = std::min(aaMaxHz, filterOn ? double(params[3]->values[0]) : aaMaxHz);
            const double q = filterOn ? double(params[4]->values[0]) : -3.010299956639812;
            if (f != cf || q != cq) {
                coefs = biquadCoefs(LP, f, q, 0, 0, eng.sampleRate);
                cf = f;
                cq = q;
            }
        } else {
            auto val = [&](int p, int i) { return params[p]->sampleAccurate() ? params[p]->values[i] : params[p]->values[0]; };
            const double f0 = std::min(aaMaxHz, double(val(3, 0)));
            const double fTol = std::max(0.5, std::fabs(f0) * 0.0025);
            const double q0 = val(4, 0);
            bool slow = true;
            for (int idx : {kQ / 4, kQ / 2, (3 * kQ) / 4, kQ - 1}) {
                const double fi = std::min(aaMaxHz, double(val(3, idx)));
                if (std::fabs(fi - f0) > fTol || std::fabs(val(4, idx) - q0) > 0.02) { slow = false; break; }
            }
            if (slow) {
                coefs = biquadCoefs(LP, std::min(aaMaxHz, double(val(3, kQ / 2))), val(4, kQ / 2), 0, 0, eng.sampleRate);
                cf = -1.0;
            } else {
                useSub = true;
                for (int b = 0; b < kSubs; ++b) {
                    const int idx = b * kSub + (kSub / 2);
                    subCoefs[b] = biquadCoefs(LP, std::min(aaMaxHz, double(val(3, idx))), val(4, idx), 0, 0, eng.sampleRate);
                }
                cf = -1.0;
            }
        }
        double energy = 0;
#if defined(__aarch64__)
        if (nch == 2 && !useSub && active) {
            const Coefs k = coefs;
            const float64x2_t vb0 = vdupq_n_f64(k.b0), vb1 = vdupq_n_f64(k.b1), vb2 = vdupq_n_f64(k.b2);
            const float64x2_t va1 = vdupq_n_f64(k.a1), va2 = vdupq_n_f64(k.a2);
            float64x2_t z1 = {st[0].z1, st[1].z1};
            float64x2_t z2 = {st[0].z2, st[1].z2};
            float* o0 = src.ch[0];
            float* o1 = src.ch[1];
            for (int i = 0; i < kQ; ++i) {
                const float64x2_t x = {double(o0[i]), double(o1[i])};
                const float64x2_t y = vfmaq_f64(z1, vb0, x);
                z1 = vaddq_f64(vfmsq_f64(vmulq_f64(vb1, x), va1, y), z2);
                z2 = vfmsq_f64(vmulq_f64(vb2, x), va2, y);
                o0[i] = float(vgetq_lane_f64(y, 0));
                o1[i] = float(vgetq_lane_f64(y, 1));
            }
            st[0].z1 = vgetq_lane_f64(z1, 0); st[1].z1 = vgetq_lane_f64(z1, 1);
            st[0].z2 = vgetq_lane_f64(z2, 0); st[1].z2 = vgetq_lane_f64(z2, 1);
            energy = std::fabs(st[0].z1) + std::fabs(st[0].z2) + std::fabs(st[1].z1) + std::fabs(st[1].z2);
        } else
#endif
        for (int c = 0; c < nch; ++c) {
            const float* s = active ? src.ch[c] : nullptr;
            float* o = src.ch[c];
            BiquadNode::State& z = st[c];
            double z1 = z.z1, z2 = z.z2;
            if (!useSub) {
                const Coefs k = coefs;
                if (s) {
                    for (int i = 0; i < kQ; ++i) {
                        const double x = double(s[i]);
                        const double y = k.b0 * x + z1;
                        z1 = k.b1 * x - k.a1 * y + z2;
                        z2 = k.b2 * x - k.a2 * y;
                        o[i] = float(y);
                    }
                } else {
                    for (int i = 0; i < kQ; ++i) {
                        const double y = z1;
                        z1 = -k.a1 * y + z2;
                        z2 = -k.a2 * y;
                        o[i] = float(y);
                    }
                }
            } else {
                for (int b = 0; b < kSubs; ++b) {
                    const Coefs k = subCoefs[b];
                    const int i0 = b * kSub, i1 = i0 + kSub;
                    for (int i = i0; i < i1; ++i) {
                        const double x = s ? double(s[i]) : 0.0;
                        const double y = k.b0 * x + z1;
                        z1 = k.b1 * x - k.a1 * y + z2;
                        z2 = k.b2 * x - k.a2 * y;
                        o[i] = float(y);
                    }
                }
            }
            z.z1 = z1; z.z2 = z2;
            energy += std::fabs(z1) + std::fabs(z2);
        }
        if (!active) {
            src.channels = nch;
            src.silent = false;
            if (energy < 1e-12) {
                filterTail = false;
                for (auto& s2 : st) s2 = BiquadNode::State();
            }
        } else {
            filterTail = true;
        }
    }
    void process(int64_t frame) override {
        params[0]->compute(frame, eng.sampleRate, eng);
        if (filterOn) {
            params[3]->compute(frame, eng.sampleRate, eng);
            params[4]->compute(frame, eng.sampleRate, eng);
        }
        const Bus& in = inputBus[0];
        Bus& out = outputBus[0];
        const bool playing = renderSource(frame);
        // The polyphase kernel already filters the input before pitch conversion.
        if (filterOn || filterTail) filter(playing);
        const bool srcSound = !src.silent;
        if (in.silent && !srcSound) {
            out.setSilent(in.channels > 1 ? in.channels : lastChannels);
            return;
        }
        int nch = 0;
        if (!in.silent) nch = in.channels;
        if (srcSound) nch = std::max(nch, src.channels);
        nch = std::max(1, std::min(nch, kMaxCh));
        lastChannels = nch;
        Param& g0 = *params[0];
        if (!g0.sampleAccurate() && g0.values[0] == 0.f) {
            out.setSilent(nch);
            cull(frame, playing);
            return;
        }
        out.channels = nch;
        out.silent = false;
        if (in.silent && srcSound && src.channels == nch) {
            // cas courant (la voix seule) : source × enveloppe directement, sans passer par le mélange d'entrée
            for (int c = 0; c < nch; ++c) {
                const float* s0 = src.ch[c];
                float* d = out.ch[c];
                if (g0.sampleAccurate()) simd::mulVec(d, s0, g0.values, kQ);
                else {
                    const float v = g0.values[0];
                    if (v == 1.f) std::memcpy(d, s0, sizeof(float) * kQ);
                    else simd::mulScalar(d, s0, v, kQ);
                }
            }
            cull(frame, playing);
            return;
        }
        if (!in.silent && in.channels == nch) {
            for (int c = 0; c < nch; ++c) std::memcpy(out.ch[c], in.ch[c], sizeof(float) * kQ);
        } else {
            out.zero(nch);
            if (!in.silent) mixInto(in, out, interpretation);
        }
        if (srcSound) mixInto(src, out, Interpretation::Speakers);
        Param& g = *params[0];
        for (int c = 0; c < nch; ++c) {
            float* d = out.ch[c];
            if (g.sampleAccurate()) simd::mulVec(d, d, g.values, kQ);
            else {
                const float v = g.values[0];
                if (v != 1.f) simd::mulScalar(d, d, v, kQ);
            }
        }
        cull(frame, playing);
    }
    // enveloppe en fin de note, déjà en route vers 0, sous −90 dB : la source s'arrête
    void cull(int64_t frame, bool playing) {
        if (!playing || done) return;
        Param& g = *params[0];
        float peak = 0;
        if (g.sampleAccurate()) for (int k = 0; k < kQ; ++k) peak = std::max(peak, std::fabs(g.values[k]));
        else peak = std::fabs(g.values[0]);
        if (peak < 3.1622777e-5f && g.fadingToZero(double(frame + kQ) / eng.sampleRate)) stopSource(true);
    }
};

// ---------------------------------------------------------------------------------------------------------------

struct IIRNode : Node {
    std::vector<double> b, a;
    struct State {
        double x[21] = {}, y[21] = {};
    } st[kMaxCh];
    int lastChannels = 0;
    bool tail = false;
    IIRNode(Engine& e, const std::vector<double>& opts) : Node(e, NodeType::IIR, 1, 1) {
        // options : nb, b..., na, a...
        size_t i = 0;
        const int nb = opts.size() > i ? int(opts[i++]) : 0;
        for (int k = 0; k < nb && i < opts.size(); ++k) b.push_back(opts[i++]);
        const int na = opts.size() > i ? int(opts[i++]) : 0;
        for (int k = 0; k < na && i < opts.size(); ++k) a.push_back(opts[i++]);
        if (a.empty()) a.push_back(1);
        const double a0 = a[0] != 0 ? a[0] : 1;
        for (auto& x : b) x /= a0;
        for (auto& x : a) x /= a0;
        if (b.size() > 20) b.resize(20);
        if (a.size() > 20) a.resize(20);
    }
    void process(int64_t) override {
        const Bus& in = inputBus[0];
        Bus& out = outputBus[0];
        const int nch = in.channels;
        if (nch != lastChannels) {
            for (auto& s : st) s = State();
            lastChannels = nch;
        }
        if (in.silent && !tail) {
            out.setSilent(nch);
            return;
        }
        out.channels = nch;
        out.silent = false;
        double energy = 0;
        const int nb = int(b.size()), na = int(a.size());
        for (int c = 0; c < nch; ++c) {
            State& z = st[c];
            for (int i = 0; i < kQ; ++i) {
                const double x = in.silent ? 0.0 : in.ch[c][i];
                for (int k = nb - 1; k > 0; --k) z.x[k] = z.x[k - 1];
                z.x[0] = x;
                double y = 0;
                for (int k = 0; k < nb; ++k) y += b[k] * z.x[k];
                for (int k = 1; k < na; ++k) y -= a[k] * z.y[k - 1];
                for (int k = na - 1; k > 0; --k) z.y[k] = z.y[k - 1];
                z.y[0] = y;
                out.ch[c][i] = float(y);
            }
            for (int k = 0; k < 20; ++k) energy += std::fabs(z.x[k]) + std::fabs(z.y[k]);
        }
        if (in.silent) {
            if (energy < 1e-12) {
                tail = false;
                for (auto& s2 : st) s2 = State();
            }
        } else tail = true;
    }
};

// ---------------------------------------------------------------------------------------------------------------

struct StereoPannerNode : Node {
    explicit StereoPannerNode(Engine& e) : Node(e, NodeType::StereoPanner, 1, 1) {
        channelCount = 2;
        countMode = CountMode::ClampedMax;
        params.emplace_back(new Param(0, -1, 1));
        for (auto& p : params) p->owner = this;
    }
    void process(int64_t frame) override {
        computeParams(frame);
        const Bus& in = inputBus[0];
        Bus& out = outputBus[0];
        if (in.silent) {
            out.setSilent(2);
            return;
        }
        out.channels = 2;
        out.silent = false;
        Param& p = *params[0];
        const bool var = p.sampleAccurate();
        float* L = out.ch[0];
        float* R = out.ch[1];
        if (in.channels == 1) {
            const float* m = in.ch[0];
            if (!var) {
                const double pan = p.values[0];
                const double x = (pan + 1) * 0.5 * kPi / 2;
                const float gl = float(std::cos(x)), gr = float(std::sin(x));
                simd::panMonoConst(L, R, m, gl, gr, kQ);
            } else {
                for (int i = 0; i < kQ; ++i) {
                    const double pan = p.values[i];
                    const double x = (pan + 1) * 0.5 * kPi / 2;
                    L[i] = float(m[i] * std::cos(x));
                    R[i] = float(m[i] * std::sin(x));
                }
            }
        } else {
            const float* l = in.ch[0];
            const float* r = in.ch[1];
            if (!var) {
                const double pan = p.values[0];
                if (pan == 0.0) {
                    std::memcpy(L, l, sizeof(float) * kQ);
                    std::memcpy(R, r, sizeof(float) * kQ);
                } else {
                    const double x = (pan <= 0 ? pan + 1 : pan) * kPi / 2;
                    const float gl = float(std::cos(x)), gr = float(std::sin(x));
                    if (pan <= 0) simd::panStereoConstLeft(L, R, l, r, gl, gr, kQ);
                    else simd::panStereoConstRight(L, R, l, r, gl, gr, kQ);
                }
            } else {
                for (int i = 0; i < kQ; ++i) {
                    const double pan = p.values[i];
                    const double x = (pan <= 0 ? pan + 1 : pan) * kPi / 2;
                    const double gl = std::cos(x), gr = std::sin(x);
                    if (pan <= 0) {
                        L[i] = float(l[i] + r[i] * gl);
                        R[i] = float(r[i] * gr);
                    } else {
                        L[i] = float(l[i] * gl);
                        R[i] = float(r[i] + l[i] * gr);
                    }
                }
            }
        }
    }
};

// ---------------------------------------------------------------------------------------------------------------
// Formes d'onde à bande limitée (même construction que PeriodicWave de Chromium)

struct PeriodicWave : Garbage {
    int size = 4096;
    int ranges = 36;
    double centsPerRange = 400;
    double lowestFundamental = 0;
    std::vector<std::vector<float>> tables;
};

PeriodicWave* buildWave(double sr, std::vector<float> real, std::vector<float> imag, bool disableNorm) {
    auto* w = new PeriodicWave();
    w->size = sr <= 24000 ? 2048 : (sr <= 88200 ? 4096 : 16384);
    const int N = w->size;
    w->ranges = int(std::lround(3 * std::log2(double(N))));
    w->centsPerRange = 1200.0 / 3;
    const int maxPartials = N / 2;
    w->lowestFundamental = (sr / 2) / maxPartials;
    const size_t comps = std::min<size_t>(std::min(real.size(), imag.size()), size_t(maxPartials));
    real.resize(maxPartials + 1, 0.f);
    imag.resize(maxPartials + 1, 0.f);
    RealFFT fft(N);
    std::vector<cfloat> X(N / 2 + 1);
    std::vector<float> tbl(N);
    float scale = 1;
    w->tables.resize(w->ranges);
    for (int r = 0; r < w->ranges; ++r) {
        const double cull = std::pow(2.0, -(r * w->centsPerRange) / 1200.0);
        const int partials = int(cull * maxPartials);
        for (int k = 0; k <= N / 2; ++k) {
            if (k == 0 || k > partials || size_t(k) >= comps || k == N / 2) {
                X[k] = cfloat(0, 0);
                continue;
            }
            // x(n) = Σ a_k cos(2πkn/N) + b_k sin(2πkn/N) ; avec la FFT inverse normalisée (1/N) et les
            // deux moitiés du spectre : X[k] = (N/2)(a_k − i b_k).
            X[k] = cfloat(real[k] * N / 2.f, -imag[k] * N / 2.f);
        }
        fft.inverse(X.data(), tbl.data());
        if (r == 0 && !disableNorm) {
            float mx = 0;
            for (float v : tbl) mx = std::max(mx, std::fabs(v));
            if (mx > 0) scale = 1 / mx;
        }
        auto& t = w->tables[r];
        t.resize(N + 1);
        for (int i = 0; i < N; ++i) t[i] = tbl[i] * scale;
        t[N] = t[0];
    }
    return w;
}

std::vector<float> basicCoefs(int type, int n) {
    std::vector<float> b(n, 0.f);
    for (int k = 1; k < n; ++k) {
        const double pf = 2.0 / (k * kPi);
        double v = 0;
        switch (type) {
            case 0: v = k == 1 ? 1 : 0; break;                         // sine
            case 1: v = pf * ((k & 1) ? 2 : 0); break;                 // square
            case 2: v = pf * ((k & 1) ? 1 : -1); break;                // sawtooth
            case 3:                                                    // triangle
                v = (k & 1) ? 8.0 / (kPi * kPi * k * k) * ((((k - 1) >> 1) & 1) ? -1 : 1) : 0;
                break;
        }
        b[k] = float(v);
    }
    return b;
}

// Tables des formes de base, immuables par fréquence d'échantillonnage (sûres multi-threads, zéro verrou sur le fil audio).
struct BasicWaves {
    PeriodicWave* w[4] = {};
    ~BasicWaves() {
        for (int t = 0; t < 4; ++t) delete w[t];
    }
};
const BasicWaves& basicWaves(double sr) {
    static std::mutex mu;
    static std::unordered_map<int, std::unique_ptr<BasicWaves>> cache;
    const int key = int(std::lround(sr));
    std::lock_guard<std::mutex> lk(mu);
    auto it = cache.find(key);
    if (it != cache.end()) return *it->second;
    auto bw = std::make_unique<BasicWaves>();
    const int n = (sr <= 24000 ? 2048 : (sr <= 88200 ? 4096 : 16384)) / 2;
    for (int t = 0; t < 4; ++t) {
        bw->w[t] = buildWave(sr, std::vector<float>(size_t(n), 0.f), basicCoefs(t, n), false);
    }
    const BasicWaves& ref = *bw;
    cache.emplace(key, std::move(bw));
    return ref;
}

struct OscillatorNode : Scheduled {
    int otype = 0;
    PeriodicWave* custom = nullptr;
    const BasicWaves* cachedWaves = nullptr;
    double phase = 0;
    bool primed = false;

    explicit OscillatorNode(Engine& e) : Scheduled(e, NodeType::Oscillator, 0, 1) {
        const float nyq = float(e.sampleRate / 2);
        params.emplace_back(new Param(440, -nyq, nyq));
        params.emplace_back(new Param(0, -153600, 153600));
        for (auto& p : params) p->owner = this;
        cachedWaves = &basicWaves(e.sampleRate);
    }
    void onCollect() override {
        if (custom) eng.trash(custom);
        custom = nullptr;
    }
    void process(int64_t frame) override;
};

void OscillatorNode::process(int64_t frame) {
    Bus& out = outputBus[0];
    int a, b;
    if (!window(frame, a, b)) {
        out.setSilent(1);
        return;
    }
    computeParams(frame);  // seulement pendant la lecture (Chromium)
    // Chromium : pendant le premier quantum joué, l'oscillateur lit les valeurs de fréquence depuis le début du
    // quantum (indice 0) pour sa première trame jouée, et non depuis l'indice de cette trame.
    const int shift = primed ? 0 : a;
    PeriodicWave* w = custom ? custom : cachedWaves->w[otype & 3];
    const int N = w->size;
    const double sr = eng.sampleRate;
    const double scale = N / sr;
    Param& fp = *params[0];
    Param& dp = *params[1];
    if (!primed) {
        primed = true;
        phase = 0;
        const double frac = double(frame + a) - startTime * sr;
        // Chromium n'avance la phase d'un départ entre deux trames que sur son chemin « k-rate » : pas quand la
        // fréquence a un évènement d'automation dans ce quantum (par exemple `.value =` juste avant).
        if (frac > 0 && frac < 1 && !fp.eventInQuantum() && !dp.eventInQuantum()) {
            const double d0 = dp.values[0];
            const double f0 = d0 == 0.0 ? fp.values[0] : fp.values[0] * std::pow(2.0, d0 / 1200.0);
            phase = frac * f0 * scale;
        }
    }
    out.channels = 1;
    out.silent = false;
    float* o = out.ch[0];
    if (a > 0) std::memset(o, 0, sizeof(float) * a);
    if (b < kQ) std::memset(o + b, 0, sizeof(float) * (kQ - b));
    const double nyq = sr / 2;
    if (!fp.sampleAccurate() && !dp.sampleAccurate()) {
        // 3.29.41 : voie rapide à fréquence constante : log2 et pow calculés 1 fois au lieu de 128× par quantum
        double f = fp.values[0];
        const double d = dp.values[0];
        if (d != 0.0) f *= std::pow(2.0, d / 1200.0);
        f = std::max(-nyq, std::min(nyq, f));
        const double af = std::fabs(f);
        const double ratio = af > 0 ? af / w->lowestFundamental : 0.5;
        double pr = 1 + std::log2(ratio) * 1200 / w->centsPerRange;
        pr = std::max(0.0, std::min(double(w->ranges - 1), pr));
        const int r1 = int(pr);
        const int r2 = r1 < w->ranges - 1 ? r1 + 1 : r1;
        const float tf = float(pr - r1), omtf = 1.f - tf;
        const float* lower = w->tables[r2].data();
        const float* higher = w->tables[r1].data();
        const double inc = f * scale;
        const double dN = double(N);
        double ph = phase;
        for (int i = a; i < b; ++i) {
            const int i0 = int(ph);
            const float fr = float(ph - i0);
            const float sl = lower[i0] + fr * (lower[i0 + 1] - lower[i0]);
            const float sh = higher[i0] + fr * (higher[i0 + 1] - higher[i0]);
            o[i] = omtf * sh + tf * sl;
            ph += inc;
            if (ph >= dN) ph -= dN;
            else if (ph < 0.0) ph += dN;
        }
        phase = ph - std::floor(ph / dN) * dN;
    } else {
        for (int i = a; i < b; ++i) {
            double f = fp.sampleAccurate() ? fp.values[i - shift] : fp.values[0];
            const double d = dp.sampleAccurate() ? dp.values[i - shift] : dp.values[0];
            if (d != 0) f *= std::pow(2.0, d / 1200.0);
            f = std::max(-nyq, std::min(nyq, f));
            // Choix des deux tables voisines (moins / plus d'harmoniques) selon la fréquence.
            const double af = std::fabs(f);
            const double ratio = af > 0 ? af / w->lowestFundamental : 0.5;
            double pr = 1 + std::log2(ratio) * 1200 / w->centsPerRange;
            pr = std::max(0.0, std::min(double(w->ranges - 1), pr));
            const int r1 = int(pr);
            const int r2 = r1 < w->ranges - 1 ? r1 + 1 : r1;
            const float tf = float(pr - r1);
            const float* lower = w->tables[r2].data();
            const float* higher = w->tables[r1].data();
            const int i0 = int(phase);
            const float fr = float(phase - i0);
            const int i1 = i0 + 1;
            const float sl = lower[i0] + fr * (lower[i1] - lower[i0]);
            const float sh = higher[i0] + fr * (higher[i1] - higher[i0]);
            o[i] = (1 - tf) * sh + tf * sl;
            phase += f * scale;
            phase -= std::floor(phase / N) * N;
        }
    }
    if (b < kQ && std::isfinite(stopTime) && frameAtOrAfter(stopTime, sr) <= frame + kQ) finish();
}

// ---------------------------------------------------------------------------------------------------------------

struct ConstantSourceNode : Scheduled {
    explicit ConstantSourceNode(Engine& e) : Scheduled(e, NodeType::ConstantSource, 0, 1) {
        params.emplace_back(new Param(1, -FLT_MAX, FLT_MAX));
        for (auto& p : params) p->owner = this;
    }
    void process(int64_t frame) override {
        Bus& out = outputBus[0];
        int a, b;
        if (!window(frame, a, b)) {
            out.setSilent(1);
            return;
        }
        computeParams(frame);
        out.channels = 1;
        out.silent = false;
        float* o = out.ch[0];
        Param& p = *params[0];
        for (int i = 0; i < kQ; ++i) o[i] = (i < a || i >= b) ? 0.f : (p.sampleAccurate() ? p.values[i] : p.values[0]);
        if (b < kQ && std::isfinite(stopTime) && frameAtOrAfter(stopTime, eng.sampleRate) <= frame + kQ) finish();
    }
};

// ---------------------------------------------------------------------------------------------------------------

struct DelayNode : Node {
    double maxDelay;
    int len;
    std::vector<float> buf[2];
    int w = 0;
    int64_t lastLoud = INT64_MIN / 2;
    int lastChannels = 1;

    DelayNode(Engine& e, double maxDelayTime) : Node(e, NodeType::Delay, 1, 1), maxDelay(maxDelayTime) {
        params.emplace_back(new Param(0, 0, float(maxDelayTime)));
        for (auto& p : params) p->owner = this;
        len = int(std::ceil(maxDelayTime * e.sampleRate)) + kQ;
        buf[0].assign(size_t(len), 0.f);
        buf[1].assign(size_t(len), 0.f);
    }
    bool isDelay() const override { return true; }
    void write(int64_t frame) {
        const Bus& in = inputBus[0];
        const int nch = std::min(in.channels, 2);
        if (!in.silent) lastLoud = frame;
        if (nch == 2 && lastChannels == 1) std::memcpy(buf[1].data(), buf[0].data(), sizeof(float) * size_t(len));
        lastChannels = std::max(lastChannels, nch);
        for (int c = 0; c < lastChannels; ++c) {
            const float* s = in.silent ? nullptr : in.ch[std::min(c, in.channels - 1)];
            float* d = buf[c].data();
            int wi = w;
            for (int i = 0; i < kQ; ++i) {
                d[wi] = s ? s[i] : 0.f;
                if (++wi == len) wi = 0;
            }
        }
    }
    void read(int64_t frame, int w0) {
        Bus& out = outputBus[0];
        const double sr = eng.sampleRate;
        computeParams(frame);
        if (frame - lastLoud > int64_t(len) + kQ) {
            out.setSilent(lastChannels);
            return;
        }
        Param& p = *params[0];
        out.channels = lastChannels;
        out.silent = false;
        const double minD = inCycle ? double(kQ) : 0.0;
        const double maxD = maxDelay * sr;
        const bool var = p.sampleAccurate();
        const double constDf = !var ? std::max(minD, std::min(double(p.values[0]) * sr, maxD)) : 0.0;
        for (int c = 0; c < lastChannels; ++c) {
            const float* d = buf[c].data();
            float* o = out.ch[c];
            for (int i = 0; i < kQ; ++i) {
                const double df = var ? std::max(minD, std::min(double(p.values[i]) * sr, maxD)) : constDf;
                int wi = w0 + i;
                if (wi >= len) wi -= len;
                // Match Chromium's float SIMD indices in a-rate and double indices in k-rate.
                double rp = p.aRate ? double(float(wi) + (float(len) - float(df))) : double(wi) + len - df;
                if (rp >= len) rp -= len;
                if (rp < 0) rp += len;
                const int i1 = int(rp);
                const float f = float(rp - i1);
                if (f <= 1e-6f) {
                    o[i] = d[i1];
                } else {
                    const int i0 = i1 > 0 ? i1 - 1 : len - 1;
                    const int i2 = i1 + 1 < len ? i1 + 1 : 0;
                    const int i3 = i2 + 1 < len ? i2 + 1 : 0;
                    o[i] = hermite4(d[i0], d[i1], d[i2], d[i3], f);
                }
            }
        }
    }
    void process(int64_t frame) override {
        const int w0 = w;
        write(frame);
        w = (w + kQ) % len;
        read(frame, w0);
    }
    void processDelayWrite(int64_t frame) override {
        pullInputs();
        write(frame);
        w = (w + kQ) % len;
    }
};

// ---------------------------------------------------------------------------------------------------------------

struct SplitterNode : Node {
    SplitterNode(Engine& e, int n) : Node(e, NodeType::Splitter, 1, n) {
        channelCount = n;
        countMode = CountMode::Explicit;
        interpretation = Interpretation::Discrete;
        inputBus[0].alloc(std::max(2, n));
    }
    void process(int64_t) override {
        const Bus& in = inputBus[0];
        for (int o = 0; o < numOutputs; ++o) {
            Bus& out = outputBus[o];
            if (in.silent || o >= in.channels) {
                out.setSilent(1);
                continue;
            }
            out.channels = 1;
            out.silent = false;
            std::memcpy(out.ch[0], in.ch[o], sizeof(float) * kQ);
        }
    }
};

struct MergerNode : Node {
    MergerNode(Engine& e, int n) : Node(e, NodeType::Merger, n, 1) {
        channelCount = 1;
        countMode = CountMode::Explicit;
        outputBus[0].alloc(std::max(2, n));
    }
    void process(int64_t) override {
        Bus& out = outputBus[0];
        bool any = false;
        for (int i = 0; i < numInputs; ++i) any |= !inputBus[i].silent;
        if (!any) {
            out.setSilent(numInputs);
            return;
        }
        out.channels = numInputs;
        out.silent = false;
        for (int i = 0; i < numInputs; ++i) {
            if (inputBus[i].silent) std::memset(out.ch[i], 0, sizeof(float) * kQ);
            else std::memcpy(out.ch[i], inputBus[i].ch[0], sizeof(float) * kQ);
        }
    }
};

// ---------------------------------------------------------------------------------------------------------------
// WaveShaper avec suréchantillonnage (noyaux de Chromium : UpSampler 128 points, DownSampler 256 points)

constexpr int kUpKernel = 128;
constexpr int kDownKernel = 256;

const std::vector<double>& upKernel() {
    static std::vector<double> k = [] {
        std::vector<double> v(kUpKernel);
        const double alpha = 0.16, a0 = 0.5 * (1 - alpha), a1 = 0.5, a2 = 0.5 * alpha;
        const int half = kUpKernel / 2;
        const double sub = -0.5;
        for (int i = 0; i < kUpKernel; ++i) {
            const double s = kPi * (i - half - sub);
            const double sinc = s == 0 ? 1.0 : std::sin(s) / s;
            const double x = (i - sub) / kUpKernel;
            const double win = a0 - a1 * std::cos(2 * kPi * x) + a2 * std::cos(4 * kPi * x);
            v[i] = sinc * win;
        }
        return v;
    }();
    return k;
}

const std::vector<double>& downKernel() {
    static std::vector<double> k = [] {
        std::vector<double> v(kDownKernel / 2);
        const double alpha = 0.16, a0 = 0.5 * (1 - alpha), a1 = 0.5, a2 = 0.5 * alpha;
        const int half = kDownKernel / 2;
        for (int i = 1; i < kDownKernel; i += 2) {
            const double s = 0.5 * kPi * (i - half);
            double sinc = s == 0 ? 1.0 : std::sin(s) / s;
            sinc *= 0.5;
            const double x = double(i) / kDownKernel;
            const double win = a0 - a1 * std::cos(2 * kPi * x) + a2 * std::cos(4 * kPi * x);
            v[(i - 1) / 2] = sinc * win;
        }
        return v;
    }();
    return k;
}

inline float dot128(const float* x, const float* w) {
#if PWA_HAS_NEON
    float32x4_t a0 = vdupq_n_f32(0.f), a1 = vdupq_n_f32(0.f);
    for (int k = 0; k < 128; k += 8) {
        a0 = vfmaq_f32(a0, vld1q_f32(x + k), vld1q_f32(w + k));
        a1 = vfmaq_f32(a1, vld1q_f32(x + k + 4), vld1q_f32(w + k + 4));
    }
    return vaddvq_f32(vaddq_f32(a0, a1));
#else
    float a0 = 0.f, a1 = 0.f;
    for (int k = 0; k < 128; k += 2) {
        a0 += x[k] * w[k];
        a1 += x[k + 1] * w[k + 1];
    }
    return a0 + a1;
#endif
}

const float* upKernelRev() {
    alignas(16) static float k[kUpKernel];
    static const bool init = [] {
        const auto& src = upKernel();
        for (int i = 0; i < kUpKernel; ++i) k[kUpKernel - 1 - i] = float(src[i]);
        return true;
    }();
    (void)init;
    return k;
}

const float* downKernelRev() {
    static constexpr int H = kDownKernel / 2;
    alignas(16) static float k[H];
    static const bool init = [] {
        const auto& src = downKernel();
        for (int i = 0; i < H; ++i) k[H - 1 - i] = float(src[i]);
        return true;
    }();
    (void)init;
    return k;
}

// Suréchantillonneur ×2 : sorties paires = entrée retardée de kUpKernel/2, impaires = convolution.
// Taille de tampon : H + 2*kQ (au plus 256 trames traitées par appel en suréchantillonnage 4×).
struct UpSampler {
    std::vector<float> hist = std::vector<float>(kUpKernel + 2 * kQ, 0.f);
    void process(const float* in, int n, float* out) {
        const float* kRev = upKernelRev();
        const int H = kUpKernel;
        std::memcpy(hist.data() + H, in, sizeof(float) * size_t(n));
        const float* x = hist.data() + H;
        for (int i = 0; i < n; ++i) {
            out[2 * i] = x[i - H / 2 - 1];  // alignement de Chromium (mesuré, écrêtage compris)
            out[2 * i + 1] = dot128(x + i - H, kRev);  // alignement de Chromium (mesuré)
        }
        std::memmove(hist.data(), hist.data() + n, sizeof(float) * H);
    }
};

// Sous-échantillonneur ×2 : demi-bande sur les échantillons impairs + 0,5 × échantillon central.
struct DownSampler {
    std::vector<float> odd = std::vector<float>(kDownKernel / 2 + 2 * kQ, 0.f);
    std::vector<float> even = std::vector<float>(kDownKernel / 2 + 2 * kQ, 0.f);
    void process(const float* in, int n2, float* out) {
        const float* kRev = downKernelRev();
        const int H = kDownKernel / 2;
        const int n = n2 / 2;
        for (int i = 0; i < n; ++i) {
            odd[H + i] = in[2 * i + 1];
            even[H + i] = in[2 * i];
        }
        const float* xo = odd.data() + H;
        const float* xe = even.data() + H;
        for (int i = 0; i < n; ++i) {
            out[i] = dot128(xo + i - H + 1, kRev) + 0.5f * xe[i - H / 2 + 1];
        }
        std::memmove(odd.data(), odd.data() + n, sizeof(float) * H);
        std::memmove(even.data(), even.data() + n, sizeof(float) * H);
    }
};

struct WaveShaperOversamplers {
    UpSampler up1[kMaxCh], up2[kMaxCh];
    DownSampler down1[kMaxCh], down2[kMaxCh];
};

struct WaveShaperNode : Node {
    WaveCurve* curve = nullptr;
    int oversample = 0;
    bool micro=false;
    // At 4x, wait 1.5 ms before deciding whether a whole excursion is short.
    // The micro stage is only used on the stereo master, after a 1/4 pad.
    struct ShortPeak {
        float samples[2048]{};
        int pos=0,run=0;
        float next(float x,int delay,const WaveShaperNode& wave){
            constexpr float threshold=.84139514f*.25f;
            float y=samples[pos];
            samples[pos]=x;
            if(++pos==delay)pos=0;
            if(std::abs(x)>threshold){
                if(run<delay)++run;
            }else{
                if(run>0&&run<delay){
                    for(int i=1;i<=run;i++){
                        int j=pos-1-i;if(j<0)j+=delay;
                        samples[j]=wave.shape(samples[j]);
                    }
                }
                run=0;
            }
            return y;
        }
    } peaks[2];
    std::unique_ptr<WaveShaperOversamplers> ov;
    int64_t lastLoud = INT64_MIN / 2;
    explicit WaveShaperNode(Engine& e) : Node(e, NodeType::WaveShaper, 1, 1) {}
    ~WaveShaperNode() override { delete curve; }
    float shape(float x) const {
        const auto& c = curve->data;
        const int n = int(c.size());
        const double v = (n - 1) * 0.5 * (double(x) + 1);
        if (v < 0) return c[0];
        if (v >= n - 1) return c[n - 1];
        const int k = int(v);
        const double f = v - k;
        return float((1 - f) * c[k] + f * c[k + 1]);
    }
    void process(int64_t frame) override {
        const Bus& in = inputBus[0];
        Bus& out = outputBus[0];
        const int nch = in.channels;
        if (!in.silent) lastLoud = frame;
        const int latency = oversample ? 256+(micro?int(eng.sampleRate*.0015)+1:0) : 0;
        if (in.silent && (!curve || curve->data.empty() || shape(0.f) == 0.f) && frame - lastLoud > latency + kQ) {
            out.setSilent(nch);
            return;
        }
        if (oversample > 0 && !ov) ov = std::make_unique<WaveShaperOversamplers>();
        out.channels = nch;
        out.silent = false;
        float zeros[kQ] = {};
        for (int c = 0; c < nch; ++c) {
            const float* s = in.silent ? zeros : in.ch[c];
            float* o = out.ch[c];
            if (!curve || curve->data.empty()) {
                std::memcpy(o, s, sizeof(float) * kQ);
                continue;
            }
            if (oversample == 0) {
                for (int i = 0; i < kQ; ++i) o[i] = shape(s[i]);
            } else if (oversample == 1) {
                float t[2 * kQ];
                ov->up1[c].process(s, kQ, t);
                for (float& v : t) v = shape(v);
                ov->down1[c].process(t, 2 * kQ, o);
            } else {
                float t1[2 * kQ], t2[4 * kQ];
                ov->up1[c].process(s, kQ, t1);
                ov->up2[c].process(t1, 2 * kQ, t2);
                if(micro&&c<2){
                    int delay=std::clamp(int(std::ceil(.006*eng.sampleRate)),2,2048);
                    for(float& v:t2)v=peaks[c].next(v,delay,*this);
                }else for (float& v : t2) v = shape(v);
                ov->down2[c].process(t2, 4 * kQ, t1);
                ov->down1[c].process(t1, 2 * kQ, o);
            }
        }
    }
};

// ---------------------------------------------------------------------------------------------------------------

struct AnalyserNode : Node {
    static constexpr int kRing = 32768;
    std::vector<float> ring = std::vector<float>(kRing, 0.f);
    std::atomic<uint32_t> pos{0};
    int fftSize = 2048;
    explicit AnalyserNode(Engine& e) : Node(e, NodeType::Analyser, 1, 1) {
        channelCount = 2;
        autoPull = true;
    }
    void process(int64_t) override {
        const Bus& in = inputBus[0];
        Bus& out = outputBus[0];
        const uint32_t p = pos.load(std::memory_order_relaxed);
        float* r = ring.data();
        if (in.silent) {
            for (int i = 0; i < kQ; ++i) r[(p + i) & (kRing - 1)] = 0.f;
        } else if (in.channels == 1) {
            const float* s0 = in.ch[0];
            for (int i = 0; i < kQ; ++i) r[(p + i) & (kRing - 1)] = s0[i];
        } else if (in.channels == 2) {
            const float* s0 = in.ch[0];
            const float* s1 = in.ch[1];
            for (int i = 0; i < kQ; ++i) r[(p + i) & (kRing - 1)] = 0.5f * (s0[i] + s1[i]);
        } else {
            const float inv = 1.f / float(in.channels);
            for (int i = 0; i < kQ; ++i) {
                float m = 0.f;
                for (int c = 0; c < in.channels; ++c) m += in.ch[c][i];
                r[(p + i) & (kRing - 1)] = m * inv;
            }
        }
        pos.store(p + kQ, std::memory_order_release);
        if (in.silent) {
            out.setSilent(in.channels);
            return;
        }
        out.channels = in.channels;
        out.silent = false;
        for (int c = 0; c < in.channels; ++c) std::memcpy(out.ch[c], in.ch[c], sizeof(float) * kQ);
    }
};

// ---------------------------------------------------------------------------------------------------------------
// Capture (ScriptProcessor de l'enregistreur) : copie stéréo de l'entrée dans un anneau, sortie silencieuse.

struct CaptureNode : Node {
    static constexpr size_t kRing = 1 << 21;  // floats (≈ 21 s stéréo à 48 kHz)
    std::vector<float> ring = std::vector<float>(kRing, 0.f);
    std::atomic<size_t> head{0}, tail{0};
    explicit CaptureNode(Engine& e) : Node(e, NodeType::Capture, 1, 1) {
        channelCount = 2;
        countMode = CountMode::Explicit;
        autoPull = true;
    }
    void process(int64_t) override {
        const Bus& in = inputBus[0];
        size_t h = head.load(std::memory_order_relaxed);
        if (h + 2 * kQ - tail.load(std::memory_order_acquire) <= kRing) {
            for (int i = 0; i < kQ; ++i) {
                ring[(h + 2 * i) & (kRing - 1)] = in.silent ? 0.f : in.ch[0][i];
                ring[(h + 2 * i + 1) & (kRing - 1)] = in.silent ? 0.f : in.ch[in.channels > 1 ? 1 : 0][i];
            }
            head.store(h + 2 * kQ, std::memory_order_release);
        }
        outputBus[0].setSilent(2);
    }
};

// 3.30.0 / 5.8 : Limiteur Mastering True-Peak (détection ITU-R BS.1770 4x 16-tap windowed-sinc + lookahead 5 ms O(1)).
// Paramètres : 0 = ceilingDb (-24..0, déf -1.0 dBTP), 1 = releaseSec (0.005..1.0, déf 0.08 s), 2 = makeupDb (-24..24, déf 0 dB).
struct TruePeakLimiterNode : Node {
    static constexpr int kMaxLook = 512;
    static constexpr int kTpTapsLen = 16;
    static constexpr int kTpDelay = 8;  // centre du filtre 16-tap entre j=7 et j=8 (aligné sur hist[(hpos - 8) & 15])
    int lookFrames = 240;
    int holdFrames = 720; // 15 ms hold : couvre une demi-période de 33 Hz -> zéro ondulation / distorsion sur les basses !
    int holdCounter = 0;
    int wpos = 0;
    int hpos = 0;
    int64_t tpTick = 0;
    int tailFrames = 0;
    float ring[kMaxCh][kMaxLook] = {};
    float ringTp[kMaxLook] = {};
    float hist[kMaxCh][kTpTapsLen] = {};
    // File monotone O(1) (minimum glissant) sur la fenêtre de lookahead (zéro allocation tas)
    int64_t dqTick[kMaxLook] = {};
    float dqVal[kMaxLook] = {};
    int dqHead = 0, dqTail = 0;
    float envGain = 1.f;
    float heldGain = 1.f;
    std::atomic<float> lastGrDb{0.f};
    int lastCh = 0;
    float cachedCeilDb = 1e9f, cachedRelSec = -1.f, cachedMakeupDb = 1e9f;
    float ceiling = 0.89125f, makeup = 1.f, atkCoeff = 0.975f, relCoeff = 0.9997f;
    float slowAtkCoeff = 0.0025f, slowRelCoeff = 0.00025f;
    // 3.30.3 / 3.31.2 : Master Polish optionnel (attr 14) : DC-Blocker 15 Hz + Bass Mono < 120 Hz (phase-matched LR2/AP1)
    bool masterPolish = false;
    // 3.31.0 : Monitoring casque BS2B Crossfeed (attr 15) & Mono Check (attr 16)
    bool crossfeed = false;
    bool monoCheck = false;
    bool lastPolish = false;
    bool lastCf = false;
    float dcR = 0.998f, bmAlpha = 0.014f, cfAlpha = 0.088f;
    float dcX[kMaxCh] = {}, dcY[kMaxCh] = {};
    float sideAir = 0, airState = 0, airCoeff = 0;
    float sideLow = 0.f, sideLow2 = 0.f, midLow = 0.f, slowWeight = 0, fastRel = 0, slowRel = 0;
    float cfLowL = 0.f, cfLowR = 0.f;

    static void initTpTaps(float taps[3][kTpTapsLen]) {
        constexpr double kPhases[3] = {0.25, 0.50, 0.75};
        for (int p = 0; p < 3; ++p) {
            const double center = 7.0 + kPhases[p];
            double sum = 0.0;
            for (int j = 0; j < kTpTapsLen; ++j) {
                const double t = center - double(j);
                const double s = std::fabs(t) < 1e-12 ? 1.0 : std::sin(kPi * t) / (kPi * t);
                const double w = std::fabs(t) < 8.0 ? 0.5 * (1.0 + std::cos(kPi * t / 8.0)) : 0.0;
                const double c = s * w;
                taps[p][j] = float(c);
                sum += c;
            }
            const float inv = sum > 0.0 ? float(1.0 / sum) : 1.f;
            for (int j = 0; j < kTpTapsLen; ++j) taps[p][j] *= inv;
        }
    }

    static const float (&tpTaps())[3][kTpTapsLen] {
        static float taps[3][kTpTapsLen];
        static bool ready = false;
        if (!ready) {
            initTpTaps(taps);
            ready = true;
        }
        return taps;
    }

    void resetEnvelope() {
        dqHead = dqTail = 0;
        envGain = 1.f;
        heldGain = 1.f;
        holdCounter = 0;
        slowWeight = 0.f;
    }

    explicit TruePeakLimiterNode(Engine& e) : Node(e, NodeType::TruePeakLimiter, 1, 1) {
        (void)tpTaps();
        lookFrames = std::max(16, std::min(kMaxLook - kTpDelay - 2, int(std::lround(0.005 * e.sampleRate))));
        holdFrames = std::max(64, int(std::lround(0.015 * e.sampleRate)));
        fastRel = std::exp(-1.0 / (0.035 * e.sampleRate));
        slowRel = std::exp(-1.0 / (0.180 * e.sampleRate));
        slowAtkCoeff = 1.f - std::exp(-120.f / float(e.sampleRate));
        slowRelCoeff = 1.f - std::exp(-12.f / float(e.sampleRate));
        // Attaque calibrée pour atteindre > 99.7 % de réduction sur lookFrames (5 ms)
        atkCoeff = std::exp(-6.0f / std::max(1.f, float(lookFrames)));
        dcR = std::exp(-2.f * 3.14159265f * 15.f / float(e.sampleRate));
        airCoeff = float(std::tan(kPi * std::min(.45, 10000.0 / e.sampleRate)));
        airCoeff /= 1.f + airCoeff;
        bmAlpha = 1.f - std::exp(-2.f * 3.14159265f * 120.f / float(e.sampleRate));
        cfAlpha = 1.f - std::exp(-2.f * 3.14159265f * 700.f / float(e.sampleRate));
        resetEnvelope();
        params.emplace_back(new Param(-1.0f, -24.0f, 0.0f, true));
        params.emplace_back(new Param(0.08f, 0.005f, 1.0f, true));
        params.emplace_back(new Param(0.0f, -24.0f, 24.0f, true));
        for (auto& p : params) p->owner = this;
    }

    static inline float truePeak4xSinc16(const float* h, int hp, float guard) {
        const float y0 = h[(hp - kTpDelay) & 15];
        const float y1 = h[(hp - kTpDelay + 1) & 15];
        const float pk = std::max(std::fabs(y0), std::fabs(y1));
        if (pk <= guard) return pk;
        const auto& taps = tpTaps();
        float ordered[kTpTapsLen];
        for (int j = 0; j < kTpTapsLen; ++j) ordered[j] = h[(hp - (kTpTapsLen - 1) + j) & 15];
        float best = pk;
        for (int p = 0; p < 3; ++p) {
            float acc = 0.f;
            const float* w = taps[p];
            for (int j = 0; j < kTpTapsLen; ++j) acc += w[j] * ordered[j];
            const float a = std::fabs(acc);
            if (a > best) best = a;
        }
        return best;
    }

    void resetStates(int nch) {
        std::memset(ring, 0, sizeof(ring));
        std::memset(ringTp, 0, sizeof(ringTp));
        std::memset(hist, 0, sizeof(hist));
        std::memset(dcX, 0, sizeof(dcX));
        std::memset(dcY, 0, sizeof(dcY));
        dqHead = dqTail = 0;
        sideLow = 0.f;
        sideLow2 = 0.f;
        midLow = 0.f;
        airState = 0.f;
        slowWeight = 0.f;
        cfLowL = 0.f;
        cfLowR = 0.f;
        envGain = 1.f;
        heldGain = 1.f;
        holdCounter = 0;
        wpos = 0;
        hpos = 0;
        tpTick = 0;
        tailFrames = 0;
        lastCh = nch;
        lastGrDb.store(0.f, std::memory_order_relaxed);
    }

    void process(int64_t frame) override {
        computeParams(frame);
        const Bus& in = inputBus[0];
        Bus& out = outputBus[0];
        const int nch = std::max(1, std::min(in.channels, kMaxCh));
        if (nch != lastCh) resetStates(nch);
        if (!in.silent) {
            tailFrames = lookFrames + kTpDelay + 4;
        } else if (tailFrames <= 0 && envGain >= 0.9999f) {
            resetEnvelope();
            lastGrDb.store(0.f, std::memory_order_relaxed);
            out.setSilent(nch);
            return;
        }
        out.channels = nch;
        out.silent = false;
        const float cDb = std::min(0.f, params[0]->values[0]);
        const float rSec = std::max(0.005f, params[1]->values[0]);
        const float mDb = params[2]->values[0];
        if (cDb != cachedCeilDb) { cachedCeilDb = cDb; ceiling = std::pow(10.f, cDb / 20.f); }
        if (rSec != cachedRelSec) {
            cachedRelSec = rSec;
            relCoeff = std::exp(-1.f / std::max(1.f, rSec * float(eng.sampleRate)));
            const float fSec = std::max(0.015f, rSec * 0.45f);
            const float sSec = std::max(rSec, rSec * 2.1f);
            fastRel = std::exp(-1.f / std::max(1.f, fSec * float(eng.sampleRate)));
            slowRel = std::exp(-1.f / std::max(1.f, sSec * float(eng.sampleRate)));
        }
        if (mDb != cachedMakeupDb) { cachedMakeupDb = mDb; makeup = std::pow(10.f, mDb / 20.f); }
        const float guard = ceiling * 0.60f;
        const float ceil = ceiling, mk = makeup, atk = atkCoeff, rel = relCoeff;
        const float sAtk = slowAtkCoeff, sRel = slowRelCoeff;
        const bool polish = masterPolish;
        const bool cf = crossfeed && nch >= 2;
        const bool mono = monoCheck && nch >= 2;
        if (polish != lastPolish) {
            std::memset(dcX, 0, sizeof(dcX));
            std::memset(dcY, 0, sizeof(dcY));
            sideLow = 0.f;
            sideLow2 = 0.f;
            midLow = 0.f;
            airState = 0.f;
            lastPolish = polish;
        }
        if (cf != lastCf) {
            cfLowL = 0.f;
            cfLowR = 0.f;
            lastCf = cf;
        }
        const float dR = dcR, bA = bmAlpha, cA = cfAlpha;
        const int mask = kMaxLook - 1;
        float minGainQ = 1.f;

        for (int i = 0; i < kQ; ++i) {
            float sampleIn[kMaxCh];
            for (int c = 0; c < nch; ++c) {
                float x = (in.silent ? 0.f : in.ch[c][i]) * mk;
                if (polish) {
                    const float ydc = x - dcX[c] + dR * dcY[c];
                    dcX[c] = x;
                    dcY[c] = ydc;
                    x = ydc;
                }
                sampleIn[c] = x;
            }
            if (polish && nch >= 2) {
                // Bass Mono < 120 Hz : LR2 HP sur Side + allpass 1er ordre sur Mid (alignement de phase exact Mid/Side)
                const float mid = 0.5f * (sampleIn[0] + sampleIn[1]);
                const float side = 0.5f * (sampleIn[0] - sampleIn[1]);
                midLow += bA * (mid - midLow);
                const float midComp = mid - 2.f * midLow;
                sideLow += bA * (side - sideLow);
                const float s1 = side - sideLow;
                sideLow2 += bA * (s1 - sideLow2);
                float sideHigh = s1 - sideLow2;
                if (sideAir > 0) {
                    const float diff = airCoeff * (sideHigh - airState), air = sideHigh - (airState + diff);
                    airState += 2.f * diff;
                    sideHigh += air * sideAir;
                    sideHigh /= std::sqrt(1.f + 0.025f * sideHigh * sideHigh);
                }
                sampleIn[0] = midComp + sideHigh;
                sampleIn[1] = midComp - sideHigh;
            }
            if (cf && !mono) {
                // Crossfeed BS2B unity-mono zero-tilt (~700 Hz LP) : L + R strictement conservé
                const float l = sampleIn[0], r = sampleIn[1];
                cfLowL += cA * (l - cfLowL);
                cfLowR += cA * (r - cfLowR);
                sampleIn[0] = l + 0.24f * (cfLowR - cfLowL);
                sampleIn[1] = r + 0.24f * (cfLowL - cfLowR);
            }
            if (mono) {
                const float m = 0.5f * (sampleIn[0] + sampleIn[1]);
                sampleIn[0] = m;
                sampleIn[1] = m;
            }
            float tp = 0.f;
            for (int c = 0; c < nch; ++c) {
                const float x = sampleIn[c];
                ring[c][wpos] = x;
                hist[c][hpos] = x;
                const float pkc = truePeak4xSinc16(hist[c], hpos, guard);
                if (pkc > tp) tp = pkc;
            }
            // Alignement exact du true-peak sur la trame centrale du filtre 16-tap
            const int tpPos = (wpos - kTpDelay) & mask;
            ringTp[tpPos] = tp;
            // Adaptive release scales smoothly around user lim.release when masterPolish is active.
            const bool over = tp > ceil;
            slowWeight += (float(over) - slowWeight) * (over ? sAtk : sRel);
            const float recovery = polish ? fastRel + (slowRel - fastRel) * std::min(1.f, slowWeight * 5.f) : rel;
            const float instGain = over ? (ceil / tp) : 1.f;
            // File monotone O(1) : minimum de instGain sur la fenêtre [rpos .. tpPos]
            while (dqHead != dqTail && dqVal[(dqTail - 1) & mask] >= instGain) {
                dqTail = (dqTail - 1) & mask;
            }
            dqTick[dqTail] = tpTick;
            dqVal[dqTail] = instGain;
            dqTail = (dqTail + 1) & mask;
            const int64_t expire = tpTick - lookFrames;
            while (dqHead != dqTail && dqTick[dqHead] < expire) {
                dqHead = (dqHead + 1) & mask;
            }
            const float lookGain = (dqHead != dqTail) ? dqVal[dqHead] : 1.f;
            const float targetGain = std::min(lookGain, instGain);
            if (targetGain <= heldGain) {
                heldGain = targetGain;
                holdCounter = holdFrames;
            } else if (holdCounter > 0) {
                --holdCounter;
            } else {
                heldGain = targetGain + recovery * (heldGain - targetGain);
            }
            if (heldGain < envGain) envGain = heldGain + atk * (envGain - heldGain);
            else envGain = heldGain + recovery * (envGain - heldGain);
            const int rpos = (wpos - kTpDelay - lookFrames) & mask;
            const float rTp = ringTp[rpos];
            const float outGain = (rTp * envGain > ceil && rTp > 1e-6f) ? std::min(envGain, ceil / rTp) : envGain;
            if (outGain < minGainQ) minGainQ = outGain;
            for (int c = 0; c < nch; ++c) {
                float y = ring[c][rpos] * outGain;
                if (y > ceil) y = ceil;
                else if (y < -ceil) y = -ceil;
                out.ch[c][i] = y;
            }
            wpos = (wpos + 1) & mask;
            hpos = (hpos + 1) & 15;
            ++tpTick;
        }
        if (in.silent && tailFrames > 0) tailFrames = std::max(0, tailFrames - kQ);
        lastGrDb.store(minGainQ < 0.9999f ? 20.f * std::log10(std::max(1e-6f, minGainQ)) : 0.f, std::memory_order_relaxed);
    }
};

}  // namespace

// ---------------------------------------------------------------------------------------------------------------

Node* createNode(Engine& e, NodeType t, const std::vector<double>& o) {
    switch (t) {
        case NodeType::Gain: return new GainNode(e);
        case NodeType::BufferSource: return new BufferSourceNode(e);
        case NodeType::Biquad: return new BiquadNode(e);
        case NodeType::StereoPanner: return new StereoPannerNode(e);
        case NodeType::Oscillator: basicWaves(e.sampleRate); return new OscillatorNode(e);
        case NodeType::Delay: return new DelayNode(e, o.empty() ? 1.0 : std::max(1.0 / e.sampleRate, std::min(180.0, o[0])));
        case NodeType::Splitter: return new SplitterNode(e, o.empty() ? 6 : std::max(1, std::min(kMaxInputs, int(o[0]))));
        case NodeType::Merger: return new MergerNode(e, o.empty() ? 6 : std::max(1, std::min(kMaxInputs, int(o[0]))));
        case NodeType::WaveShaper: return new WaveShaperNode(e);
        case NodeType::Compressor: return createCompressor(e);
        case NodeType::Convolver: return createConvolver(e);
        case NodeType::Analyser: return new AnalyserNode(e);
        case NodeType::IIR: return new IIRNode(e, o);
        case NodeType::ConstantSource: return new ConstantSourceNode(e);
        case NodeType::Capture: return new CaptureNode(e);
        case NodeType::Pro: return new StudioDynamics(e,false);
        case NodeType::Dynamic: return new StudioDynamics(e,true);
        case NodeType::Room: return new StudioRoom(e);
        case NodeType::SVF: return new StudioSVF(e);
        case NodeType::Transient: return new TransientNode(e);
        case NodeType::Voice: return new VoiceNode(e);
        case NodeType::TruePeakLimiter: return new TruePeakLimiterNode(e);
        default: return nullptr;
    }
}

void setNodeAttr(Node* n, int attr, double v) {
    switch (attr) {
        case 1:
            if (n->type == NodeType::Biquad) static_cast<BiquadNode*>(n)->ftype = int(v);
            break;
        case 13:
            if (n->type == NodeType::Biquad) static_cast<BiquadNode*>(n)->stages = std::max(1, std::min(BiquadNode::kMaxStages, int(v)));
            break;
        case 14:
            if (n->type == NodeType::TruePeakLimiter) static_cast<TruePeakLimiterNode*>(n)->masterPolish = v != 0;
            break;
        case 15:
            if (n->type == NodeType::TruePeakLimiter) static_cast<TruePeakLimiterNode*>(n)->crossfeed = v != 0;
            break;
        case 18:
            if(n->type==NodeType::WaveShaper)static_cast<WaveShaperNode*>(n)->micro=v!=0;
            break;
        case 17:
            if(n->type==NodeType::TruePeakLimiter)static_cast<TruePeakLimiterNode*>(n)->sideAir=std::pow(10.,std::clamp(v,0.,2.)/20)-1;
            break;
        case 16:
            if (n->type == NodeType::TruePeakLimiter) static_cast<TruePeakLimiterNode*>(n)->monoCheck = v != 0;
            break;
        case 2:
            if (n->type == NodeType::Oscillator) {
                auto* o = static_cast<OscillatorNode*>(n);
                o->otype = int(v);
                if (o->custom) {
                    // retour à une forme de base : la forme personnalisée est libérée hors du fil temps réel
                    n->engine().trash(o->custom);
                    o->custom = nullptr;
                }
            }
            break;
        case 3:
            if (n->type == NodeType::BufferSource) static_cast<BufferSourceNode*>(n)->loop = v != 0;
            else if (n->type == NodeType::Voice) static_cast<VoiceNode*>(n)->loop = v != 0;
            break;
        case 4:
            if (n->type == NodeType::BufferSource) static_cast<BufferSourceNode*>(n)->loopStart = v;
            else if (n->type == NodeType::Voice) static_cast<VoiceNode*>(n)->loopStart = v;
            break;
        case 5:
            if (n->type == NodeType::BufferSource) static_cast<BufferSourceNode*>(n)->loopEnd = v;
            else if (n->type == NodeType::Voice) static_cast<VoiceNode*>(n)->loopEnd = v;
            break;
        case 12:
            if (n->type == NodeType::Voice) static_cast<VoiceNode*>(n)->filterOn = v != 0;
            break;
        case 6:
            if (n->type == NodeType::WaveShaper) static_cast<WaveShaperNode*>(n)->oversample = int(v);
            break;
        case 7:
            if (n->type == NodeType::Convolver) setConvolverNormalize(n, v != 0);
            break;
        case 8:
            if (n->type == NodeType::Analyser) static_cast<AnalyserNode*>(n)->fftSize = int(v);
            break;
        case 9:
            n->channelCount = std::max(1, std::min(kMaxCh, int(v)));
            n->eng_graphChanged();
            break;
        case 10:
            n->countMode = CountMode(int(v));
            n->eng_graphChanged();
            break;
        case 11:
            n->interpretation = Interpretation(int(v));
            break;
        case 19:
            if (n->type == NodeType::Pro || n->type == NodeType::Dynamic)
                static_cast<StudioDynamics*>(n)->kneeDb = std::clamp(float(v), 0.f, 24.f);
            break;
        case 20:
            if (n->type == NodeType::Pro || n->type == NodeType::Dynamic)
                static_cast<StudioDynamics*>(n)->peakBlend = std::clamp(float(v), 0.f, 1.f);
            else if (Param* p = n->param(0))
                p->aRate = v == 0;
            break;
        default:
            if (attr >= 21 && attr < 40) {
                if (Param* p = n->param(attr - 20)) p->aRate = v == 0;
            }
            break;
    }
}

void setNodeBuffer(Engine& e, Node* n, Buffer* b) {
    if (n->type == NodeType::BufferSource) {
        auto* s = static_cast<BufferSourceNode*>(n);
        e.releaseBuffer(s->buf);
        s->buf = b;
    } else if (n->type == NodeType::Voice) {
        auto* s = static_cast<VoiceNode*>(n);
        e.releaseBuffer(s->buf);
        s->buf = b;
    } else if (n->type == NodeType::Convolver) {
        setConvolverBuffer(e, n, b);
    } else {
        e.releaseBuffer(b);
    }
}

void setNodeCurve(Engine& e, Node* n, WaveCurve* curve) {
    if(n->type!=NodeType::WaveShaper){e.trash(curve);return;}
    auto* w=static_cast<WaveShaperNode*>(n);
    if(w->curve)e.trash(w->curve);
    w->curve=curve;
}

Garbage* makePeriodicWave(double sr, const std::vector<float>& real, const std::vector<float>& imag, bool disableNorm) {
    return buildWave(sr, real, imag, disableNorm);
}

void setNodePeriodicWave(Engine& e, Node* n, Garbage* wave) {
    if (n->type != NodeType::Oscillator) {
        e.trash(wave);
        return;
    }
    auto* o = static_cast<OscillatorNode*>(n);
    if (o->custom) e.trash(o->custom);
    o->custom = static_cast<PeriodicWave*>(wave);
    o->otype = 4;
}

void scheduleStart(Node* n, double when, double offset, double duration) {
    if (!n->isSource()) return;
    auto* s = static_cast<Scheduled*>(n);
    if (s->startTime >= 0) return;
    s->startTime = std::max(0.0, when);
    s->offset = offset;
    s->duration = duration;
}

void scheduleStop(Node* n, double when) {
    if (!n->isSource()) return;
    auto* s = static_cast<Scheduled*>(n);
    s->stopTime = std::max(0.0, when);
}

void analyserLevels(Node* n, int frames, float& peak, float& meanSquare) {
    peak = 0;
    meanSquare = 0;
    if (!n || n->type != NodeType::Analyser || frames <= 0) return;
    auto* a = static_cast<AnalyserNode*>(n);
    const uint32_t p = a->pos.load(std::memory_order_acquire);
    frames = std::min(frames, AnalyserNode::kRing);
    const float* r = a->ring.data();
    double sum = 0;
    for (int i = 0; i < frames; ++i) {
        const float x = r[(p - uint32_t(frames) + uint32_t(i)) & (AnalyserNode::kRing - 1)];
        peak = std::max(peak, std::fabs(x));
        sum += double(x) * x;
    }
    meanSquare = float(sum / frames);
}

void analyserRead(Node* n, float* out, int count) {
    if (!n || n->type != NodeType::Analyser) {
        std::memset(out, 0, sizeof(float) * size_t(count));
        return;
    }
    auto* a = static_cast<AnalyserNode*>(n);
    const uint32_t p = a->pos.load(std::memory_order_acquire);
    count = std::min(count, AnalyserNode::kRing);
    const float* r = a->ring.data();
    for (int i = 0; i < count; ++i) out[i] = r[(p - uint32_t(count) + uint32_t(i)) & (AnalyserNode::kRing - 1)];
}

void analyserSpectrum(Node* n, float* outBins, int numBins, double sampleRate) {
    if (!outBins || numBins <= 0) return;
    if (!n || n->type != NodeType::Analyser) {
        for (int i = 0; i < numBins; ++i) outBins[i] = -96.f;
        return;
    }
    static constexpr int kN = 512;
    static RealFFT fft(kN);
    static float hann[kN] = {};
    static bool hannInit = false;
    if (!hannInit) {
        for (int i = 0; i < kN; ++i) hann[i] = float(0.5 - 0.5 * std::cos(2.0 * kPi * i / double(kN - 1)));
        hannInit = true;
    }
    auto* a = static_cast<AnalyserNode*>(n);
    const uint32_t p = a->pos.load(std::memory_order_acquire);
    const float* r = a->ring.data();
    float timeBuf[kN];
    for (int i = 0; i < kN; ++i) {
        timeBuf[i] = r[(p - uint32_t(kN) + uint32_t(i)) & (AnalyserNode::kRing - 1)] * hann[i];
    }
    cfloat spec[kN / 2 + 1];
    fft.forward(timeBuf, spec);
    const double sr = sampleRate > 0 ? sampleRate : 48000.0;
    const double scale = 2.0 / double(kN);
    static int cachedBins = 0;
    static double cachedSr = 0.0;
    static std::vector<std::pair<int, int>> cachedRanges;
    if (numBins != cachedBins || sr != cachedSr) {
        cachedBins = numBins;
        cachedSr = sr;
        cachedRanges.resize(size_t(numBins));
        const double fMin = 30.0, fMax = std::min(18000.0, sr * 0.48);
        const double ratio = fMax / fMin;
        for (int i = 0; i < numBins; ++i) {
            const double f0 = fMin * std::pow(ratio, double(i) / double(numBins));
            const double f1 = fMin * std::pow(ratio, double(i + 1) / double(numBins));
            int k0 = std::max(1, int(std::floor(f0 * kN / sr)));
            int k1 = std::min(kN / 2, std::max(k0, int(std::ceil(f1 * kN / sr))));
            cachedRanges[size_t(i)] = {k0, k1};
        }
    }
    for (int i = 0; i < numBins; ++i) {
        const auto [k0, k1] = cachedRanges[size_t(i)];
        double mag2 = 0.0;
        for (int k = k0; k <= k1; ++k) {
            const double re = double(spec[k].real()), im = double(spec[k].imag());
            mag2 = std::max(mag2, re * re + im * im);
        }
        const double mag = std::sqrt(mag2) * scale;
        outBins[i] = float(std::max(-96.0, 20.0 * std::log10(std::max(1e-5, mag))));
    }
}

bool captureRead(Node* n, std::vector<float>& out) {
    if (!n || n->type != NodeType::Capture) return false;
    auto* c = static_cast<CaptureNode*>(n);
    const size_t h = c->head.load(std::memory_order_acquire), t = c->tail.load(std::memory_order_relaxed);
    out.resize(h - t);
    for (size_t i = t; i < h; ++i) out[i - t] = c->ring[i & (CaptureNode::kRing - 1)];
    c->tail.store(h, std::memory_order_release);
    return true;
}

float extraNodeReduction(Node* n) {
    if (!n) return 0.f;
    if (n->type == NodeType::TruePeakLimiter)
        return static_cast<TruePeakLimiterNode*>(n)->lastGrDb.load(std::memory_order_relaxed);
    if (n->type == NodeType::Pro || n->type == NodeType::Dynamic)
        return static_cast<StudioDynamics*>(n)->lastGrDb.load(std::memory_order_relaxed);
    return 0.f;
}

void prepareWaveShaperOversample(Node* n) {
    if (!n || n->type != NodeType::WaveShaper) return;
    auto* ws = static_cast<WaveShaperNode*>(n);
    if (!ws->ov) ws->ov = std::make_unique<WaveShaperOversamplers>();
}

}  // namespace pwa
