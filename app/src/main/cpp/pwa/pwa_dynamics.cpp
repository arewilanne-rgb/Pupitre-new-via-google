// DynamicsCompressorNode : portage du noyau DynamicsCompressorKernel de Chromium (licence BSD, Apple/Google),
// mêmes constantes (anticipation 6 ms, relâchement adaptatif en 4 zones, courbe de genou), pour un son identique.
#include <algorithm>

#include "pwa.h"
#include "pwa_internal.h"

namespace pwa {

namespace {

constexpr float kPiOverTwo = 1.57079632679489661923f;
constexpr int kMaxPreDelayFrames = 1024;
constexpr int kMaxPreDelayFramesMask = kMaxPreDelayFrames - 1;
constexpr int kDefaultPreDelayFrames = 256;
constexpr float kMeteringReleaseTimeConstant = 0.325f;

inline float dbToLin(float db) { return powf(10, 0.05f * db); }
inline float linToDb(float lin) { return 20 * log10f(lin); }

struct Kernel {
    double sampleRate;
    int channels = 2;
    std::vector<float> preDelay[kMaxCh];
    int lastPreDelayFrames = kDefaultPreDelayFrames;
    int readIndex = 0, writeIndex = kDefaultPreDelayFrames;
    float detectorAverage = 0, compressorGain = 1, meteringGain = 1, maxAttackDiffDb = -1;
    float meteringReleaseK;
    // Courbe statique
    float dbThreshold = -1, dbKnee = -1, ratio = -1, linearThreshold = 0, slope = 0, kneeThresholdDb = 0,
          kneeThreshold = 0, ykneeThresholdDb = 0, k = 0;

    // 3.29.25 : état atteint après plus de 3 s d'entrée silencieuse (détecteur et gain revenus exactement à 1, mesure de
    // réduction à 0 dB, anticipation vide), rétabli au réveil d'un compresseur endormi.
    void settle() {
        detectorAverage = 1;
        compressorGain = 1;
        meteringGain = 0;
        maxAttackDiffDb = -1;
        for (auto& b : preDelay) std::fill(b.begin(), b.end(), 0.f);
        readIndex = 0;
        writeIndex = lastPreDelayFrames;
    }
    explicit Kernel(double sr) : sampleRate(sr) {
        for (auto& b : preDelay) b.assign(kMaxPreDelayFrames, 0.f);
        meteringReleaseK = float(1 - std::exp(-1 / (sr * kMeteringReleaseTimeConstant)));
    }
    void setPreDelayTime(float t) {
        int frames = int(t * sampleRate);
        if (frames > kMaxPreDelayFrames - 1) frames = kMaxPreDelayFrames - 1;
        if (lastPreDelayFrames != frames) {
            lastPreDelayFrames = frames;
            for (auto& b : preDelay) std::fill(b.begin(), b.end(), 0.f);
            readIndex = 0;
            writeIndex = frames;
        }
    }
    float kneeCurve(float x, float kk) const {
        if (x < linearThreshold) return x;
        return linearThreshold + (1 - expf(-kk * (x - linearThreshold))) / kk;
    }
    float saturate(float x, float kk) const {
        if (x < kneeThreshold) return kneeCurve(x, kk);
        const float xDb = linToDb(x);
        const float yDb = ykneeThresholdDb + slope * (xDb - kneeThresholdDb);
        return dbToLin(yDb);
    }
    float slopeAt(float x, float kk) const {
        if (x < linearThreshold) return 1;
        const float x2 = x * 1.001f;
        const float xDb = linToDb(x), x2Db = linToDb(x2);
        const float yDb = linToDb(kneeCurve(x, kk)), y2Db = linToDb(kneeCurve(x2, kk));
        return (y2Db - yDb) / (x2Db - xDb);
    }
    float kAtSlope(float desired) const {
        const float xDb = dbThreshold + dbKnee;
        const float x = dbToLin(xDb);
        float minK = 0.1f, maxK = 10000, kk = 5;
        for (int i = 0; i < 15; ++i) {
            const float s = slopeAt(x, kk);
            if (s < desired) maxK = kk;
            else minK = kk;
            kk = sqrtf(minK * maxK);
        }
        return kk;
    }
    float cachedMakeupGain = 1.f;
    float cachedRelTime = -1.f;
    float kA = 0, kB = 0, kC = 0, kD = 0, kE = 0;
    float updateStatic(float th, float knee, float r) {
        if (th != dbThreshold || knee != dbKnee || r != ratio) {
            dbThreshold = th;
            linearThreshold = dbToLin(th);
            dbKnee = knee;
            ratio = r;
            slope = 1 / ratio;
            const float kk = kAtSlope(1 / ratio);
            kneeThresholdDb = th + knee;
            kneeThreshold = dbToLin(kneeThresholdDb);
            ykneeThresholdDb = linToDb(kneeCurve(kneeThreshold, kk));
            k = kk;
            const float fullRangeGain = saturate(1, kk);
            cachedMakeupGain = powf(1.f / fullRangeGain, 0.6f);
        }
        return k;
    }

    void process(const float* const* src, float* const* dst, int nch, int frames, float th, float knee, float r,
                 float attackTime, float releaseTime, float preDelayTime, float dbPostGain, float effectBlend,
                 float rz1, float rz2, float rz3, float rz4) {
        const float sr = float(sampleRate);
        const float dryMix = 1 - effectBlend, wetMix = effectBlend;
        const float kk = updateStatic(th, knee, r);
        const float masterLinearGain = (dbPostGain == 0.f ? 1.f : dbToLin(dbPostGain)) * cachedMakeupGain;
        attackTime = std::max(0.001f, attackTime);
        const float attackFrames = attackTime * sr;
        const float satReleaseTime = 0.0025f;
        const float satReleaseFrames = satReleaseTime * sr;
        if (releaseTime != cachedRelTime) {
            cachedRelTime = releaseTime;
            const float releaseFrames = sr * releaseTime;
            const float y1 = releaseFrames * rz1, y2 = releaseFrames * rz2, y3 = releaseFrames * rz3, y4 = releaseFrames * rz4;
            kA = 0.9999999999999998f * y1 + 1.8432219684323923e-16f * y2 - 1.9373394351676423e-16f * y3 +
                 8.824516011816245e-18f * y4;
            kB = -1.5788320352845888f * y1 + 2.3305837032074286f * y2 - 0.9141194204840429f * y3 +
                 0.1623677525612032f * y4;
            kC = 0.5334142869106424f * y1 - 1.272736789213631f * y2 + 0.9258856042207512f * y3 -
                 0.18656310191776226f * y4;
            kD = 0.08783463138207234f * y1 - 0.1694162967925622f * y2 + 0.08588057951595272f * y3 -
                 0.00429891410546283f * y4;
            kE = -0.042416883008123074f * y1 + 0.1115693827987602f * y2 - 0.09764676325265872f * y3 +
                 0.028494263462021576f * y4;
        }
        setPreDelayTime(preDelayTime);
        const int nDivisionFrames = 32;
        const int nDivisions = frames / nDivisionFrames;
        int frameIndex = 0;
        for (int i = 0; i < nDivisions; ++i) {
            if (std::isnan(detectorAverage) || std::isinf(detectorAverage)) detectorAverage = 1;
            const float desiredGain = detectorAverage;
            const float scaledDesiredGain = asinf(desiredGain) / kPiOverTwo;
            float envelopeRate;
            const bool isReleasing = scaledDesiredGain > compressorGain;
            float compressionDiffDb = linToDb(compressorGain / scaledDesiredGain);
            if (isReleasing) {
                maxAttackDiffDb = -1;
                if (std::isnan(compressionDiffDb) || std::isinf(compressionDiffDb)) compressionDiffDb = -1;
                float x = compressionDiffDb;
                x = std::max(-12.0f, std::min(0.0f, x));
                x = 0.25f * (x + 12);
                const float x2 = x * x, x3 = x2 * x, x4 = x2 * x2;
                const float rf = kA + kB * x + kC * x2 + kD * x3 + kE * x4;
                const float kSpacingDb = 5;
                const float dbPerFrame = kSpacingDb / rf;
                envelopeRate = dbToLin(dbPerFrame);
            } else {
                if (std::isnan(compressionDiffDb) || std::isinf(compressionDiffDb)) compressionDiffDb = 1;
                if (maxAttackDiffDb == -1 || maxAttackDiffDb < compressionDiffDb) maxAttackDiffDb = compressionDiffDb;
                const float effAttenDiffDb = std::max(0.5f, maxAttackDiffDb);
                const float x = 0.25f / effAttenDiffDb;
                envelopeRate = 1 - powf(x, 1 / attackFrames);
            }
            int ri = readIndex, wi = writeIndex;
            float da = detectorAverage, cg = compressorGain;
            int loopFrames = nDivisionFrames;
            while (loopFrames--) {
                float compressorInput = 0;
                for (int c = 0; c < nch; ++c) {
                    float* d = preDelay[c].data();
                    const float u = src[c] ? src[c][frameIndex] : 0.f;
                    d[wi] = u;
                    const float au = u > 0 ? u : -u;
                    if (compressorInput < au) compressorInput = au;
                }
                const float absInput = compressorInput > 0 ? compressorInput : -compressorInput;
                const float shaped = saturate(absInput, kk);
                const float attenuation = absInput <= 0.0001f ? 1 : shaped / absInput;
                float attenuationDb = -linToDb(attenuation);
                attenuationDb = std::max(2.0f, attenuationDb);
                const float dbPerFrame = attenuationDb / satReleaseFrames;
                const float satReleaseRate = dbToLin(dbPerFrame) - 1;
                const bool isRelease = attenuation > da;
                const float rate = isRelease ? satReleaseRate : 1;
                da += (attenuation - da) * rate;
                da = std::min(1.0f, da);
                if (std::isnan(da) || std::isinf(da)) da = 1;
                if (envelopeRate < 1) {
                    cg += (scaledDesiredGain - cg) * envelopeRate;
                } else {
                    cg *= envelopeRate;
                    cg = std::min(1.0f, cg);
                }
                const float postWarp = sinf(kPiOverTwo * cg);
                const float totalGain = dryMix + wetMix * masterLinearGain * postWarp;
                const float dbRealGain = 20 * log10f(postWarp);
                if (dbRealGain < meteringGain) meteringGain = dbRealGain;
                else meteringGain += (dbRealGain - meteringGain) * meteringReleaseK;
                for (int c = 0; c < nch; ++c) dst[c][frameIndex] = preDelay[c][ri] * totalGain;
                ++frameIndex;
                ri = (ri + 1) & kMaxPreDelayFramesMask;
                wi = (wi + 1) & kMaxPreDelayFramesMask;
            }
            readIndex = ri;
            writeIndex = wi;
            detectorAverage = da;
            compressorGain = cg;
        }
    }
};

struct CompressorNode : Node {
    Kernel kernel;
    std::atomic<float> reduction{0};
    int64_t lastLoud = INT64_MIN / 2;
    ~CompressorNode() override { if (sleeping) gVoiceStats.sleeping.fetch_sub(1, std::memory_order_relaxed); }
    explicit CompressorNode(Engine& e) : Node(e, NodeType::Compressor, 1, 1), kernel(e.sampleRate) {
        channelCount = 2;
        countMode = CountMode::ClampedMax;
        params.emplace_back(new Param(-24, -100, 0, true));  // threshold
        params.emplace_back(new Param(30, 0, 40, true));     // knee
        params.emplace_back(new Param(12, 1, 20, true));     // ratio
        params.emplace_back(new Param(0.003f, 0, 1, true));  // attack
        params.emplace_back(new Param(0.25f, 0, 1, true));   // release
        for (auto& p : params) p->owner = this;
    }
    bool sleeping = false, seen = false;
    void process(int64_t frame) override {
        computeParams(frame);
        const Bus& in = inputBus[0];
        Bus& out = outputBus[0];
        const int nch = in.channels;
        // An empty delay line cannot produce a tail. Leave the kernel pristine
        // until its first signal. Once active, keep the full recovery path.
        if (in.silent && !seen) { out.setSilent(nch); return; }
        if (!in.silent) lastLoud = frame;
        seen = true;
        // 3.29.41 : mise en veille accélérée dès que la ligne à retard (6 ms) est vidée et que l'enveloppe est revenue à 1.0
        const int64_t silentFrames = frame - lastLoud;
        const bool settled = kernel.compressorGain >= 0.9999f && kernel.detectorAverage >= 0.9999f;
        if (in.silent && ((settled && silentFrames > int64_t(0.5 * eng.sampleRate)) || silentFrames > int64_t(3.0 * eng.sampleRate))) {
            if (!sleeping) { sleeping = true; gVoiceStats.sleeping.fetch_add(1, std::memory_order_relaxed); }
            reduction.store(0.f, std::memory_order_relaxed);
            out.setSilent(nch);
            return;
        }
        if (sleeping) {
            sleeping = false;
            gVoiceStats.sleeping.fetch_sub(1, std::memory_order_relaxed);
            kernel.settle();
        }
        out.channels = nch;
        out.silent = false;
        const float* src[kMaxCh];
        float* dst[kMaxCh];
        for (int c = 0; c < nch; ++c) {
            src[c] = in.silent ? nullptr : in.ch[c];
            dst[c] = out.ch[c];
        }
        kernel.process(src, dst, nch, kQ, params[0]->values[0], params[1]->values[0], params[2]->values[0],
                       params[3]->values[0], params[4]->values[0], 0.006f, 0, 1, 0.09f, 0.16f, 0.42f, 0.98f);
        reduction.store(kernel.meteringGain, std::memory_order_relaxed);
    }
};

}  // namespace

Node* createCompressor(Engine& e) { return new CompressorNode(e); }

float compressorReduction(Node* n) {
    if (!n) return 0;
    if (n->type == NodeType::Compressor)
        return static_cast<CompressorNode*>(n)->reduction.load(std::memory_order_relaxed);
    return extraNodeReduction(n);
}

}  // namespace pwa
