// Graphe : nœuds, connexions, mélange des canaux, ordre de calcul, cycle de vie, rendu par quanta.
#include <algorithm>
#include <ctime>

#include "pwa.h"
#include "pwa_disk.h"
#include "pwa_mt.h"
#include "pwa_sequencer.h"
#include "pwa_simd.h"

#if defined(__x86_64__) || defined(__i386__)
#include <xmmintrin.h>
#endif

namespace pwa {

namespace {
constexpr float kSqrtHalf = 0.70710678118654752f;

struct FlushDenormals {
#if defined(__aarch64__)
    uint64_t saved;
    FlushDenormals() {
        asm volatile("mrs %0, fpcr" : "=r"(saved));
        asm volatile("msr fpcr, %0" ::"r"(saved | (1ull << 24)));
    }
    ~FlushDenormals() { asm volatile("msr fpcr, %0" ::"r"(saved)); }
#elif defined(__x86_64__) || defined(__i386__)
    unsigned saved;
    FlushDenormals() : saved(_mm_getcsr()) { _mm_setcsr(saved | 0x8040u); }
    ~FlushDenormals() { _mm_setcsr(saved); }
#else
    FlushDenormals() {}
#endif
};

inline void add(float* d, const float* s) { simd::add(d, s, kQ); }
inline void addScaled(float* d, const float* s, float g) { simd::addScaled(d, s, g, kQ); }
}  // namespace

// ---------------------------------------------------------------------------------------------------------------

void mixInto(const Bus& src, Bus& dst, Interpretation interp) {
    if (src.silent) return;
    const int s = src.channels, d = dst.channels;
    if (s == d) {
        for (int c = 0; c < d; ++c) add(dst.ch[c], src.ch[c]);
        return;
    }
    if (interp == Interpretation::Speakers) {
        if (s == 1 && (d == 2 || d == 4)) {
            add(dst.ch[0], src.ch[0]);
            add(dst.ch[1], src.ch[0]);
            return;
        }
        if (s == 1 && d == 6) {
            add(dst.ch[2], src.ch[0]);
            return;
        }
        if ((s == 2 && (d == 4 || d == 6)) || (s == 4 && d == 6)) {
            add(dst.ch[0], src.ch[0]);
            add(dst.ch[1], src.ch[1]);
            if (s == 4) {
                add(dst.ch[4], src.ch[2]);
                add(dst.ch[5], src.ch[3]);
            }
            return;
        }
        if (d == 1 && s == 2) {
            simd::mixDown2to1(dst.ch[0], src.ch[0], src.ch[1], kQ);
            return;
        }
        if (d == 1 && s == 4) {
            for (int k = 0; k < kQ; ++k)
                dst.ch[0][k] += 0.25f * (src.ch[0][k] + src.ch[1][k] + src.ch[2][k] + src.ch[3][k]);
            return;
        }
        if (d == 1 && s == 6) {
            for (int k = 0; k < kQ; ++k)
                dst.ch[0][k] += kSqrtHalf * (src.ch[0][k] + src.ch[1][k]) + src.ch[2][k] +
                                0.5f * (src.ch[4][k] + src.ch[5][k]);
            return;
        }
        if (d == 2 && s == 4) {
            for (int k = 0; k < kQ; ++k) {
                dst.ch[0][k] += 0.5f * (src.ch[0][k] + src.ch[2][k]);
                dst.ch[1][k] += 0.5f * (src.ch[1][k] + src.ch[3][k]);
            }
            return;
        }
        if (d == 2 && s == 6) {
            for (int k = 0; k < kQ; ++k) {
                dst.ch[0][k] += src.ch[0][k] + kSqrtHalf * (src.ch[2][k] + src.ch[4][k]);
                dst.ch[1][k] += src.ch[1][k] + kSqrtHalf * (src.ch[2][k] + src.ch[5][k]);
            }
            return;
        }
        if (d == 4 && s == 6) {
            for (int k = 0; k < kQ; ++k) {
                dst.ch[0][k] += src.ch[0][k] + kSqrtHalf * src.ch[2][k];
                dst.ch[1][k] += src.ch[1][k] + kSqrtHalf * src.ch[2][k];
            }
            add(dst.ch[2], src.ch[4]);
            add(dst.ch[3], src.ch[5]);
            return;
        }
    }
    // Discret : canaux communs, le reste à zéro (ou ignoré).
    const int n = std::min(s, d);
    for (int c = 0; c < n; ++c) add(dst.ch[c], src.ch[c]);
}

// ---------------------------------------------------------------------------------------------------------------

Node::Node(Engine& e, NodeType t, int inputs, int outputs)
    : type(t), numInputs(inputs), numOutputs(outputs), eng(e) {
    inputBus.resize(size_t(inputs));
    outputBus.resize(size_t(outputs));
    for (auto& b : inputBus) b.alloc(2);
    for (auto& b : outputBus) b.alloc(2);
}

Node::~Node() { eng.forget(id); }

void Node::eng_graphChanged() { eng.graphChanged(); }

int Node::computedChannels(int input) const {
    int maxCh = 0;
    for (Connection* c = inHead[input]; c; c = c->nextIn) maxCh = std::max(maxCh, c->src->outputBus[c->out].channels);
    if (maxCh == 0) maxCh = 1;
    int n;
    switch (countMode) {
        case CountMode::Max: n = maxCh; break;
        case CountMode::ClampedMax: n = std::min(maxCh, channelCount); break;
        default: n = channelCount; break;
    }
    return std::max(1, std::min(n, inputBus[input].capacity));
}

void Node::pullInputs() {
    for (int i = 0; i < numInputs; ++i) {
        Bus& in = inputBus[i];
        const int n = computedChannels(i);
        Connection* only = nullptr;
        int live = 0;
        for (Connection* c = inHead[i]; c; c = c->nextIn) {
            if (!c->src->outputBus[c->out].silent) {
                only = c;
                if (++live > 1) break;
            }
        }
        if (live == 0) {
            in.setSilent(n);
            continue;
        }
        if (live == 1 && only->src->outputBus[only->out].channels == n) {
            const Bus& src = only->src->outputBus[only->out];
            in.channels = n;
            in.silent = false;
            for (int c = 0; c < n; ++c) std::memcpy(in.ch[c], src.ch[c], sizeof(float) * kQ);
            continue;
        }
        in.channels = n;
        in.zero(n);
        in.silent = false;
        for (Connection* c = inHead[i]; c; c = c->nextIn) mixInto(c->src->outputBus[c->out], in, interpretation);
    }
}

void Node::computeParams(int64_t frame) {
    for (auto& p : params) p->compute(frame, eng.sampleRate, eng);
}

// ---------------------------------------------------------------------------------------------------------------

namespace {
struct DestinationNode : Node {
    explicit DestinationNode(Engine& e) : Node(e, NodeType::Destination, 1, 1) {
        channelCount = 2;
        countMode = CountMode::Explicit;
    }
    void process(int64_t) override {
        const Bus& in = inputBus[0];
        Bus& out = outputBus[0];
        out.channels = 2;
        if (in.silent) {
            out.setSilent(2);
            return;
        }
        std::memcpy(out.ch[0], in.ch[0], sizeof(float) * kQ);
        std::memcpy(out.ch[1], in.ch[1], sizeof(float) * kQ);
        out.silent = false;
    }
};

struct OrderStorage : Garbage {
    std::vector<std::pair<Node*, bool>> order;   // (nœud, écriture d'un délai en cycle)
    std::vector<Node*> delays;
    std::vector<Node*> stack;
    std::vector<Node*> released;
    std::vector<Node*> mtSources;
};

struct AuxStorage {
    SampleSequencer sequencer;
    std::unique_ptr<DspWorkerPool> mtPool;
};
}  // namespace

Engine::Engine(double sr) : sampleRate(sr) {
    dest_ = new DestinationNode(*this);
    dest_->id = 1;
    registerNode(dest_);
    auto* st = new OrderStorage();
    st->order.reserve(4096);
    st->delays.reserve(256);
    st->stack.reserve(4096);
    st->released.reserve(4096);
    st->mtSources.reserve(512);
    storage_ = st;
    auxStorage_ = new AuxStorage();
}

Engine::~Engine() {
    collectGarbage();
    for (Garbage* g : deferredTrash_) delete g;
    deferredTrash_.clear();
    Batch* b;
    while (pending_.pop(b)) delete b;
    for (Node* n : registry) delete n;  // les nœuds encore vivants
    for (Buffer* b2 : buffers) delete b2;
    delete static_cast<OrderStorage*>(storage_);
    delete static_cast<AuxStorage*>(auxStorage_);
}

static inline bool isMeteredDynamics(NodeType t) {
    return t == NodeType::Compressor || t == NodeType::TruePeakLimiter || t == NodeType::Pro || t == NodeType::Dynamic;
}

void Engine::registerNode(Node* n) {
    if (n->id >= registry.size()) registry.resize(size_t(n->id) + 1, nullptr);
    registry[n->id] = n;
    ++liveCount_;
    if (isMeteredDynamics(n->type)) compressors.push_back(n);
}

void Engine::forget(uint32_t id) {
    if (id < registry.size() && registry[id]) {
        Node* n = registry[id];
        if (isMeteredDynamics(n->type)) {
            for (size_t i = 0; i < compressors.size(); ++i) {
                if (compressors[i] == n) {
                    compressors[i] = compressors.back();
                    compressors.pop_back();
                    break;
                }
            }
        }
        registry[id] = nullptr;
        --liveCount_;
    }
}

bool Engine::submit(Batch* b) {
    // Agrandit la mémoire de l'ordre de calcul avant que le fil temps réel n'en ait besoin.
    const size_t need = size_t(liveCount_) * 2 + 256;
    if (need > orderCapacity_) {
        auto* st = new OrderStorage();
        orderCapacity_ = need * 2;
        st->order.reserve(orderCapacity_);
        st->delays.reserve(orderCapacity_ / 4 + 64);
        st->stack.reserve(orderCapacity_);
        st->released.reserve(orderCapacity_);
        st->mtSources.reserve(std::max<size_t>(512, orderCapacity_ / 4));
        struct Swap : Op {
            OrderStorage* st;
            void apply(Engine& e) override {
                Garbage* old = static_cast<OrderStorage*>(e.storage_);
                e.storage_ = st;
                e.trash(old);
                e.graphChanged();
            }
        };
        auto* sw = new Swap();
        sw->st = st;
        b->ops.insert(b->ops.begin(), std::unique_ptr<Op>(sw));
    }
    if (!pending_.push(b)) { delete b; return false; }
    return true;
}

int Engine::collectGarbage() {
    int n = 0;
    if (!deferredTrash_.empty()) {
        size_t w = 0;
        for (size_t i = 0; i < deferredTrash_.size(); ++i) {
            Garbage* g = deferredTrash_[i];
            if (g->canDelete()) {
                delete g;
                ++n;
            } else {
                deferredTrash_[w++] = g;
            }
        }
        deferredTrash_.resize(w);
    }
    Garbage* g;
    while (trash_.pop(g)) {
        if (g->canDelete()) {
            delete g;
            ++n;
        } else {
            deferredTrash_.push_back(g);
        }
    }
    return n;
}

bool Engine::applyPending() {
    Batch* b;
    bool any = false;
    while (pending_.pop(b)) {
        b->apply(*this);
        trash(b);
        any = true;
    }
    return any;
}

void Engine::attach(Connection* c) {
    c->prevOut = nullptr;
    c->nextOut = c->src->outHead;
    if (c->src->outHead) c->src->outHead->prevOut = c;
    c->src->outHead = c;
    Connection** head = c->param ? &c->param->inputs : &c->dst->inHead[c->in];
    c->prevIn = nullptr;
    c->nextIn = *head;
    if (*head) (*head)->prevIn = c;
    *head = c;
    c->dst->inCount++;
    dirty_ = true;
}

void Engine::detach(Connection* c) {
    if (c->prevOut) c->prevOut->nextOut = c->nextOut; else c->src->outHead = c->nextOut;
    if (c->nextOut) c->nextOut->prevOut = c->prevOut;
    Connection** head = c->param ? &c->param->inputs : &c->dst->inHead[c->in];
    if (c->prevIn) c->prevIn->nextIn = c->nextIn; else *head = c->nextIn;
    if (c->nextIn) c->nextIn->prevIn = c->prevIn;
    Node* d = c->dst;
    d->inCount--;
    trash(c);
    dirty_ = true;
    considerRelease(d);
}

void Engine::activate(Node* n) {
    if (n->autoPull) {
        n->nextAuto = autoHead_;
        autoHead_ = n;
    }
    stats.nodes.fetch_add(1, std::memory_order_relaxed);
    dirty_ = true;
}

void Engine::considerRelease(Node* n) {
    if (!n || n == dest_ || !n->jsReleased || n->seqRefs.load() || n->collected) return;
    if (n->inCount > 0) return;
    if (n->isSource() && !n->finished()) return;
    if (processing_) {
        // Pendant le calcul (y compris parallèle) : reporté à la fin du quantum.
        while (rtLock_.test_and_set(std::memory_order_acquire)) {}
        auto* st = static_cast<OrderStorage*>(storage_);
        if (!n->releaseQueued && st->released.size() < st->released.capacity()) {
            n->releaseQueued = true;
            st->released.push_back(n);
        }
        rtLock_.clear(std::memory_order_release);
        return;
    }
    n->collected = true;
    // Retire le nœud de la liste des analyseurs.
    if (n->autoPull) {
        Node** link = &autoHead_;
        while (*link && *link != n) link = &(*link)->nextAuto;
        if (*link) *link = n->nextAuto;
    }
    n->onCollect();
    while (n->outHead) detach(n->outHead);  // peut libérer les nœuds en aval
    stats.nodes.fetch_sub(1, std::memory_order_relaxed);
    dirty_ = true;
    trash(n);
}

void Engine::rebuildOrder() {
    auto* st = static_cast<OrderStorage*>(storage_);
    st->order.clear();st->stack.clear();++mark_;
    visitTracked(dest_);
    for (Node* a = autoHead_; a; a = a->nextAuto) visitTracked(a);
    dirty_ = false;
}

void Engine::visitTracked(Node* n) {
    // Parcours avec pile explicite des ancêtres (pour repérer les délais dans les cycles).
    if (n->visitMark == mark_) return;
    auto* st = static_cast<OrderStorage*>(storage_);
    n->visitMark = mark_;
    n->inCycle = false;
    n->onStack = true;
    if (st->stack.size() < st->stack.capacity()) st->stack.push_back(n);
    auto edge = [&](Node* s) {
        if (s->onStack) {
            // Cycle : un délai sur le chemin ?
            for (auto it = st->stack.rbegin(); it != st->stack.rend(); ++it) {
                if ((*it)->isDelay() && !(*it)->inCycle) {
                    (*it)->inCycle = true;

                    return;
                }
                if (*it == s) break;
            }
            return;  // cycle sans délai : lu avec un quantum de retard (Chromium le rend muet)
        }
        if (st->stack.size() < 3000) visitTracked(s);
    };
    auto edges = [&](Connection* head) {
        // Pull in insertion order, as Chromium does. Back edges read the previous quantum.
        Connection* tail = head;
        while (tail && tail->nextIn) tail = tail->nextIn;
        for (Connection* c = tail; c; c = c->prevIn) edge(c->src);
    };
    for (int i = 0; i < n->numInputs; ++i) edges(n->inHead[i]);
    for (auto& p : n->params) edges(p->inputs);
    n->onStack = false;
    if (!st->stack.empty()) st->stack.pop_back();
    if (st->order.size() < st->order.capacity()) st->order.push_back({n, false});
}

void Engine::renderOne() {
    auto* st = static_cast<OrderStorage*>(storage_);
    auto* aux = static_cast<AuxStorage*>(auxStorage_);
    const bool hadBatch = applyPending();
    const int seqFired = aux->sequencer.dispatchQuantum(frame, sampleRate, *this);
    if (hadBatch || seqFired > 0 || dirty_) silentQuanta_ = 0;
    if (dirty_) rebuildOrder();

    // 3.30.2 : voie rapide veille (< 0,1 µs) — si tout le graphe est silencieux depuis >= 48 quanta (~128 ms),
    // sans source active/programmée, sans capture ni événement séquenceur, on évite la traversée complète.
    if (!hadBatch && seqFired == 0 && !dirty_ && aux->sequencer.pendingCount() == 0 &&
        !hasActiveActivity_ && silentQuanta_ >= 48) {
        dest_->outputBus[0].setSilent(2);
        frame += kQ;
        stats.frames.store(frame, std::memory_order_relaxed);
        return;
    }

    processing_ = true;

    // 3.30.1 : Passe parallèle optionnelle (uniquement si explicitement activée, ex. rendu hors-ligne / >= 24 voix).
    if (mtEnabled_ && aux->mtPool) {
        st->mtSources.clear();
        for (auto& e : st->order) {
            Node* n = e.first;
            n->ranMt = false;
            if (!e.second && n->inCount == 0 && (n->type == NodeType::BufferSource || n->type == NodeType::Voice) && !n->finished()) {
                if (st->mtSources.size() < st->mtSources.capacity()) {
                    st->mtSources.push_back(n);
                }
            }
        }
        if (st->mtSources.size() >= 24) {
            for (Node* n : st->mtSources) n->ranMt = true;
            aux->mtPool->runSources(st->mtSources.data(), int(st->mtSources.size()), frame);
        }
    }

    int late = 0;
    bool anyActive = false;
    for (auto& e : st->order) {
        Node* n = e.first;
        if (e.second) {
            n->processDelayWrite(frame);
        } else if (!n->ranMt) {
            n->pullInputs();
            n->process(frame);
        } else {
            n->ranMt = false;
        }
        if (n->type == NodeType::Convolver) late += convolverLate(n);
        if (!anyActive) {
            if (n->type == NodeType::Capture || (n->isSource() && !n->finished())) {
                anyActive = true;
            } else {
                for (int oi = 0; oi < n->numOutputs; ++oi) {
                    if (!n->outputBus[size_t(oi)].silent) {
                        anyActive = true;
                        break;
                    }
                }
            }
        }
    }
    stats.convolutionLate.store(late, std::memory_order_relaxed);
    processing_ = false;
    stats.processed.store(int(st->order.size()), std::memory_order_relaxed);
    if (!st->released.empty()) {
        anyActive = true;
        // Les sources terminées pendant ce quantum sont libérées maintenant.
        for (size_t i = 0; i < st->released.size(); ++i) {
            Node* n = st->released[i];
            n->releaseQueued = false;
            considerRelease(n);
        }
        st->released.clear();
    }
    hasActiveActivity_ = anyActive || dirty_ || aux->sequencer.pendingCount() > 0;
    if (hasActiveActivity_) silentQuanta_ = 0;
    else if (silentQuanta_ < 64) ++silentQuanta_;
    frame += kQ;
    stats.frames.store(frame, std::memory_order_relaxed);
}

void Engine::renderQuanta(float* out, int n) {
    FlushDenormals ftz;
    for (int q = 0; q < n; ++q) {
        renderOne();
        const Bus& b = dest_->outputBus[0];
        float* o = out + size_t(q) * kQ * 2;
        if (b.silent) {
            std::memset(o, 0, sizeof(float) * kQ * 2);
        } else {
            for (int k = 0; k < kQ; ++k) {
                o[2 * k] = b.ch[0][k];
                o[2 * k + 1] = b.ch[1][k];
            }
        }
    }
}

void Engine::renderPlanar(float* left, float* right, int frames) {
    FlushDenormals ftz;
    for (int done = 0; done < frames; done += kQ) {
        renderOne();
        const Bus& b = dest_->outputBus[0];
        const int n = std::min(kQ, frames - done);
        for (int k = 0; k < n; ++k) {
            left[done + k] = b.silent ? 0.f : b.ch[0][k];
            right[done + k] = b.silent ? 0.f : b.ch[1][k];
        }
    }
}

std::vector<uint8_t> Engine::renderOfflineWav24(double durationSec, bool tpdfDither) {
    const int totalFrames = std::max(kQ, int(std::ceil(std::max(0.0, durationSec) * sampleRate)));
    const int quanta = (totalFrames + kQ - 1) / kQ;
    std::vector<float> interleaved(size_t(quanta) * kQ * 2, 0.f);
    const bool prevOffline = studioOffline;
    studioOffline = true;
    renderQuanta(interleaved.data(), quanta);
    studioOffline = prevOffline;
    return encodeWav24Stereo(interleaved.data(), totalFrames, int(std::lround(sampleRate)), tpdfDither);
}

std::vector<float> Engine::renderOfflineFloat32(double durationSec) {
    const int totalFrames = std::max(kQ, int(std::ceil(std::max(0.0, durationSec) * sampleRate)));
    const int quanta = (totalFrames + kQ - 1) / kQ;
    std::vector<float> interleaved(size_t(quanta) * kQ * 2, 0.f);
    renderQuanta(interleaved.data(), quanta);
    interleaved.resize(size_t(totalFrames) * 2);
    return interleaved;
}

bool Engine::scheduleSeqStart(int64_t atFrame, uint32_t nodeId, double offset, double duration) {
    Node* n = lookup(nodeId);
    if (!n) return false;
    auto* aux = static_cast<AuxStorage*>(auxStorage_);
    SeqEvent ev;
    ev.frame = std::max<int64_t>(0, atFrame);
    ev.node = n;
    ev.kind = SeqKind::Start;
    ev.arg0 = offset;
    ev.arg1 = duration;
    return aux->sequencer.enqueue(ev);
}

bool Engine::scheduleSeqStop(int64_t atFrame, uint32_t nodeId) {
    Node* n = lookup(nodeId);
    if (!n) return false;
    auto* aux = static_cast<AuxStorage*>(auxStorage_);
    SeqEvent ev;
    ev.frame = std::max<int64_t>(0, atFrame);
    ev.node = n;
    ev.kind = SeqKind::Stop;
    return aux->sequencer.enqueue(ev);
}

bool Engine::scheduleSeqParam(int64_t atFrame, uint32_t nodeId, uint8_t paramIndex, float value) {
    Node* n = lookup(nodeId);
    if (!n) return false;
    auto* aux = static_cast<AuxStorage*>(auxStorage_);
    SeqEvent ev;
    ev.frame = std::max<int64_t>(0, atFrame);
    ev.node = n;
    ev.kind = SeqKind::SetParam;
    ev.paramIndex = paramIndex;
    ev.value = value;
    return aux->sequencer.enqueue(ev);
}

void Engine::clearSequencer() {
    auto* aux = static_cast<AuxStorage*>(auxStorage_);
    aux->sequencer.clear();
}

void Engine::setMultithreading(bool on) {
    if (on) {
        auto* aux = static_cast<AuxStorage*>(auxStorage_);
        if (!aux->mtPool) aux->mtPool = std::make_unique<DspWorkerPool>();
    }
    mtEnabled_ = on;
}

}  // namespace pwa
