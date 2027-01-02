// ConvolverNode : convolution partitionnée non uniforme, sans latence.
//   palier 0 : blocs de 128 (FFT 256), réponse [0, 1024), calculé à chaque quantum ;
//   palier 1 : blocs de 1024 (FFT 2048), réponse [1024, 16384), calculé tous les 8 quanta ;
//   palier 2 : blocs de 8192 (FFT 16384), réponse [16384, fin), calculé par un fil de fond avec un bloc d'avance.
// Normalisation et routage des canaux : comme Reverb de Chromium (puissance RMS, −58 dB, 44,1 kHz, ×0,5 en
// stéréo vraie à 4 canaux).
#include <semaphore.h>
#include <sys/resource.h>

#include <algorithm>
#include <thread>

#include "pwa.h"
#include "pwa_fft.h"
#include "pwa_internal.h"
#include "pwa_simd.h"

namespace pwa {

bool gConvolverSync = false;  // rendu hors ligne : palier 2 calculé sur place (déterministe)

namespace {

struct Tier;

struct Job {
    Tier* tier;
    int slot;
};

class Worker {
public:
    static Worker& get(int lane = 0) {
        static Worker workers[2];
        return workers[lane & 1];
    }
    bool post(Job j) { if(!q_.push(j))return false;sem_post(&sem_);return true; }

private:
    Worker() {
        sem_init(&sem_, 0, 0);
        std::thread([this] { run(); }).detach();
    }
    void run();
    SpscQueue<Job> q_{4096};
    sem_t sem_;
};

struct Tier {
    int B, P;
    RealFFT fft;
    std::vector<std::vector<cfloat>> H;    // spectres de la réponse
    std::vector<std::vector<cfloat>> fdl;  // spectres des entrées passées
    int fdlPos = 0;
    std::vector<float> in2;                // [bloc précédent, bloc courant]
    std::vector<float> acc;                // accumulation des entrées
    int accN = 0;
    std::vector<cfloat> Y;
    std::vector<float> tmp;
    // Sortie : bloc en cours de lecture
    std::vector<float> out;
    int outPos = 0;
    bool outValid = false;
    // Palier asynchrone : deux emplacements (entrée copiée, sortie calculée)
    bool async = false;
    std::vector<float> slotIn[2], slotOut[2];
    std::atomic<bool> slotReady[2], slotBusy[2];
    int nextSlot = 0, playSlot = -1, pendingSlot = -1;
    std::atomic<int>* inflight = nullptr;
    std::atomic<int> late{0};
    Worker* worker = nullptr;

    Tier(int b, const float* ir, int irLen, int start, bool asyncTier, std::atomic<int>* flight)
        : B(b), fft(2 * b), async(asyncTier), inflight(flight) {
        // Assign each tail to one FIFO for its entire lifetime: stateful FFT
        // histories keep their order, while independent channels share two cores.
        if(async&&!gConvolverSync){static std::atomic<unsigned> nextLane{0};worker=&Worker::get(int(nextLane.fetch_add(1,std::memory_order_relaxed)));}
        const int len = std::max(0, irLen - start);
        P = std::max(1, (len + B - 1) / B);
        std::vector<float> seg(size_t(2 * B));
        H.resize(size_t(P));
        for (int p = 0; p < P; ++p) {
            std::fill(seg.begin(), seg.end(), 0.f);
            for (int i = 0; i < B; ++i) {
                const int k = start + p * B + i;
                if (k < irLen) seg[size_t(i)] = ir[k];
            }
            H[size_t(p)].resize(size_t(B + 1));
            fft.forward(seg.data(), H[size_t(p)].data());
        }
        fdl.assign(size_t(P), std::vector<cfloat>(size_t(B + 1), cfloat(0, 0)));
        in2.assign(size_t(2 * B), 0.f);
        acc.assign(size_t(B), 0.f);
        Y.resize(size_t(B + 1));
        tmp.resize(size_t(2 * B));
        out.assign(size_t(B), 0.f);
        // 3.30.1 : étale les frontières FFT du palier 1 (B=1024) sur les 8 quanta pour éviter les pics synchrones
        if (!async && !gConvolverSync && B == 1024) {
            static std::atomic<unsigned> nextT1Phase{0};
            const int phase = int((nextT1Phase.fetch_add(1, std::memory_order_relaxed) % 8u) * uint32_t(kQ));
            accN = phase;
            outPos = phase;
        }
        for (int s = 0; s < 2; ++s) {
            slotIn[s].assign(size_t(B), 0.f);
            slotOut[s].assign(size_t(B), 0.f);
            slotReady[s].store(false);
            slotBusy[s].store(false);
        }
    }

    // Convolution d'un bloc complet de B entrées ; résultat (B trames) dans `dst`.
    void block(const float* x, float* dst) {
        std::memmove(in2.data(), in2.data() + B, sizeof(float) * size_t(B));
        std::memcpy(in2.data() + B, x, sizeof(float) * size_t(B));
        fft.forward(in2.data(), fdl[size_t(fdlPos)].data());
        std::fill(Y.begin(), Y.end(), cfloat(0, 0));
        float* yFloat = reinterpret_cast<float*>(Y.data());
        for (int p = 0; p < P; ++p) {
            const auto& X = fdl[size_t((fdlPos - p + P) % P)];
            const auto& h = H[size_t(p)];
            simd::complexMac(yFloat, reinterpret_cast<const float*>(X.data()),
                             reinterpret_cast<const float*>(h.data()), B + 1);
        }
        fft.inverse(Y.data(), tmp.data());
        std::memcpy(dst, tmp.data() + B, sizeof(float) * size_t(B));
        fdlPos = (fdlPos + 1) % P;
    }

    // Un quantum : ajoute la contribution de ce palier à `o` (kQ trames) puis prend l'entrée `x`.
    // `delayBlocks` : décalage de la réponse en blocs (1 pour le palier 1, 2 pour le palier 2).
    void quantum(const float* x, float* o, bool syncOffline = false) {
        const bool syncNow = syncOffline || gConvolverSync;
        if (B == kQ) {
            float r[kQ];
            block(x, r);
            for (int i = 0; i < kQ; ++i) o[i] += r[i];
            return;
        }
        // Lecture du bloc de sortie courant
        if (async) {
            if (playSlot >= 0) {
                const float* s = slotOut[playSlot].data();
                for (int i = 0; i < kQ; ++i) o[i] += s[outPos + i];
            }
        } else if (outValid) {
            for (int i = 0; i < kQ; ++i) o[i] += out[size_t(outPos + i)];
        }
        outPos += kQ;
        std::memcpy(acc.data() + accN, x, sizeof(float) * kQ);
        accN += kQ;
        if (outPos >= B) {
            outPos = 0;
            if (async) {
                // Le bloc posté à la frontière précédente (réponse décalée de 2 B) est joué pendant ce bloc.
                playSlot = -1;
                if (pendingSlot >= 0) {
                    if (syncNow || slotReady[pendingSlot].load(std::memory_order_acquire)) playSlot = pendingSlot;
                    else late.fetch_add(1, std::memory_order_relaxed);
                }
                pendingSlot = -1;
            }
        }
        if (accN >= B) {
            accN = 0;
            if (!async) {
                block(acc.data(), out.data());
                outValid = true;
            } else {
                // Bloc d'entrée complet : calcul au fil de fond, joué dans un bloc (latence absorbée par la
                // réponse, qui commence à 2 B).
                const int s = nextSlot;
                if (!syncNow && (slotBusy[0].load(std::memory_order_acquire) || slotBusy[1].load(std::memory_order_acquire) || slotBusy[s].load(std::memory_order_acquire))) {
                    // Keep FDL history aligned instead of shifting all subsequent tail partitions forward.
                    late.fetch_add(1, std::memory_order_relaxed);
                    std::fill(fdl[size_t(fdlPos)].begin(), fdl[size_t(fdlPos)].end(), cfloat(0, 0));
                    fdlPos = (fdlPos + 1) % P;
                    return;
                }
                nextSlot ^= 1;
                std::memcpy(slotIn[s].data(), acc.data(), sizeof(float) * size_t(B));
                slotReady[s].store(false, std::memory_order_relaxed);
                if (syncNow) {
                    compute(s);
                } else {
                    if (!worker) worker = &Worker::get(0);
                    slotBusy[s].store(true, std::memory_order_release);
                    inflight->fetch_add(1);
                    if (!worker->post({this, s})) {
                        inflight->fetch_sub(1);
                        slotBusy[s].store(false, std::memory_order_release);
                        late.fetch_add(1, std::memory_order_relaxed);
                    }
                }
                pendingSlot = s;
            }
        }
    }
    void compute(int s) {
        block(slotIn[s].data(), slotOut[s].data());
        slotReady[s].store(true, std::memory_order_release);
        slotBusy[s].store(false,std::memory_order_release);
    }
};

void Worker::run() {
    setpriority(PRIO_PROCESS, 0, -6);
#if defined(__aarch64__)
    uint64_t fpcr;
    asm volatile("mrs %0, fpcr" : "=r"(fpcr));
    fpcr |= (1ULL << 24);  // FZ : flush-to-zero des dénormalisés
    asm volatile("msr fpcr, %0" :: "r"(fpcr));
#elif defined(__SSE__) || defined(__x86_64__)
    unsigned int mxcsr = __builtin_ia32_stmxcsr();
    mxcsr |= 0x8040u;  // FTZ | DAZ
    __builtin_ia32_ldmxcsr(mxcsr);
#endif
    for (;;) {
        sem_wait(&sem_);
        Job j;
        while (q_.pop(j)) {
            j.tier->compute(j.slot);
            j.tier->inflight->fetch_sub(1);
        }
    }
}

// Ensemble de noyaux pour une réponse (un par couple entrée → sortie).
struct KernelSet : Garbage {
    struct Kernel {
        std::vector<std::unique_ptr<Tier>> tiers;
    };
    std::vector<Kernel> k;  // 2 (réponse mono ou stéréo) ou 4 (stéréo vraie)
    int irChannels = 1;
    int length = 0;
    std::atomic<int> inflight{0};
    bool canDelete() const override { return inflight.load(std::memory_order_acquire) == 0; }
    ~KernelSet() override {
        while (inflight.load() > 0) std::this_thread::yield();
    }
};

KernelSet* buildKernels(const Buffer& b, bool normalize) {
    if (!gConvolverSync && b.length > 16384) Worker::get(); // Initialization is off the audio callback.
    auto* ks = new KernelSet();
    const int ch = std::max(1, b.channels);
    int safeLen = std::max(0, b.length);
    for (int c = 0; c < ch; ++c) {
        if (size_t(c) < b.data.size()) safeLen = std::min(safeLen, int(b.data[size_t(c)].size()));
        else safeLen = 0;
    }
    ks->irChannels = ch;
    ks->length = safeLen;
    float scale = 1;
    if (normalize) {
        double power = 0;
        for (int c = 0; c < ch; ++c)
            for (int n = 0; n < safeLen; ++n) {
                const float v = b.data[size_t(c)][size_t(n)];
                power += double(v) * v;
            }
        power = std::sqrt(power / (double(ch) * std::max(1, safeLen)));
        if (!std::isfinite(power) || power < 0.000125) power = 0.000125;
        scale = float(1 / power);
        scale *= std::pow(10.0f, -58 * 0.05f);
        if (b.sampleRate > 0) scale *= float(44100 / b.sampleRate);
        if (ch == 4) scale *= 0.5f;
    }
    const int nk = ch == 4 ? 4 : 2;
    ks->k.resize(size_t(nk));
    std::vector<float> ir(static_cast<size_t>(safeLen));
    for (int i = 0; i < nk; ++i) {
        const int src = ch == 1 ? 0 : (ch == 2 ? i : i);
        const auto& d = b.data[size_t(std::min(src, ch - 1))];
        for (int n = 0; n < safeLen; ++n) ir[size_t(n)] = d[size_t(n)] * scale;
        auto& kk = ks->k[size_t(i)];
        const int L = safeLen;
        kk.tiers.emplace_back(new Tier(128, ir.data(), std::min(L, 1024), 0, false, &ks->inflight));
        if (L > 1024) kk.tiers.emplace_back(new Tier(1024, ir.data(), std::min(L, 16384), 1024, false, &ks->inflight));
        if (L > 16384) kk.tiers.emplace_back(new Tier(8192, ir.data(), L, 16384, true, &ks->inflight));
    }
    return ks;
}

struct ConvolverNode : Node {
    KernelSet* ks = nullptr;
    bool normalize = true;
    int64_t lastLoud = INT64_MIN / 2;
    explicit ConvolverNode(Engine& e) : Node(e, NodeType::Convolver, 1, 1) {
        channelCount = 2;
        countMode = CountMode::ClampedMax;
    }
    void onCollect() override {
        if (ks) eng.trash(ks);
        ks = nullptr;
    }
    ~ConvolverNode() override { delete ks; }
    void process(int64_t frame) override {
        const Bus& in = inputBus[0];
        Bus& out = outputBus[0];
        if (!ks) {
            out.setSilent(in.channels == 1 ? 1 : 2);
            return;
        }
        if (!in.silent) lastLoud = frame;
        const int outCh = (in.channels == 1 && ks->irChannels == 1) ? 1 : 2;
        if (in.silent && frame - lastLoud > int64_t(ks->length) + 16384 + 2 * kQ) {
            out.setSilent(outCh);
            return;
        }
        float zeros[kQ] = {};
        const float* L = in.silent ? zeros : in.ch[0];
        const float* R = in.silent ? zeros : (in.channels > 1 ? in.ch[1] : in.ch[0]);
        out.channels = outCh;
        out.silent = false;
        for (int c = 0; c < outCh; ++c) std::memset(out.ch[c], 0, sizeof(float) * kQ);
        auto run = [&](int k, const float* x, float* o) {
            for (auto& t : ks->k[size_t(k)].tiers) t->quantum(x, o, eng.studioOffline);
        };
        if (ks->irChannels == 4) {
            run(0, L, out.ch[0]);
            run(2, R, out.ch[0]);
            run(1, L, out.ch[1]);
            run(3, R, out.ch[1]);
        } else if (outCh == 1) {
            // 3.29.41 : entrée mono + IR mono : un seul noyau calculé (-50 % CPU en convolution mono)
            run(0, L, out.ch[0]);
        } else {
            run(0, L, out.ch[0]);
            run(1, R, out.ch[1]);
        }
    }
};

}  // namespace

// Audio thread only: KernelSet pointers cannot be followed from JNI while being replaced.
int convolverLate(Node* n){
 if(!n||n->type!=NodeType::Convolver)return 0;auto* c=static_cast<ConvolverNode*>(n);int late=0;
 if(c->ks)for(auto& k:c->ks->k)for(auto& t:k.tiers)late+=t->late.load(std::memory_order_relaxed);return late;
}
Node* createConvolver(Engine& e) { return new ConvolverNode(e); }

Garbage* buildConvolverKernels(const Buffer& b, bool normalize) { return buildKernels(b, normalize); }

void setConvolverKernels(Engine& e, Node* n, Garbage* kernels) {
    if (!n || n->type != NodeType::Convolver) {
        e.trash(kernels);
        return;
    }
    auto* c = static_cast<ConvolverNode*>(n);
    if (c->ks) e.trash(c->ks);
    c->ks = static_cast<KernelSet*>(kernels);
}

void setConvolverNormalize(Node* n, bool on) {
    if (n && n->type == NodeType::Convolver) static_cast<ConvolverNode*>(n)->normalize = on;
}

void setConvolverBuffer(Engine& e, Node*, Buffer* b) { e.releaseBuffer(b); }

}  // namespace pwa
