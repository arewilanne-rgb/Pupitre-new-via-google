#include "pwa_protocol.h"

#include "pwa_internal.h"

namespace pwa {

namespace {

class Reader {
public:
    Reader(const uint8_t* d, size_t n) : d_(d), n_(n) {}
    bool ok() const { return ok_; }
    bool more() const { return ok_ && p_ < n_; }
    template <typename T>
    T get() {
        T v{};
        if (p_ + sizeof(T) > n_) {
            ok_ = false;
            return v;
        }
        std::memcpy(&v, d_ + p_, sizeof(T));
        p_ += sizeof(T);
        return v;
    }
    bool floats(float* dst, size_t count) {
        if (p_ + count * 4 > n_) {
            ok_ = false;
            return false;
        }
        std::memcpy(dst, d_ + p_, count * 4);
        p_ += count * 4;
        return true;
    }
    size_t pos() const { return p_; }

private:
    const uint8_t* d_;
    size_t n_, p_ = 0;
    bool ok_ = true;
};

// ---- Opérations (appliquées par le fil temps réel) ----

struct AddNodeOp : Op {
    Node* n;
    void apply(Engine& e) override { e.activate(n); }
};

struct ConnectOp : Op {
    Connection* c;
    void apply(Engine& e) override {
        // Une connexion déjà présente n'est pas doublée (comme WebAudio).
        for (Connection* x = c->src->outHead; x; x = x->nextOut) {
            if (x->out == c->out && x->dst == c->dst && x->in == c->in && x->param == c->param) {
                e.trash(c);
                c = nullptr;
                return;
            }
        }
        e.attach(c);
        c = nullptr;
    }
    ~ConnectOp() override { delete c; }
};

struct DisconnectOp : Op {
    Node* src;
    int out;
    Node* dst;
    int in;
    Param* param;
    bool paramOnly;
    void apply(Engine& e) override {
        Connection* c = src->outHead;
        while (c) {
            Connection* next = c->nextOut;
            bool match = (out < 0 || c->out == out) && (!dst || c->dst == dst);
            if (paramOnly) match = match && c->param == param;
            else if (dst) match = match && !c->param && (in < 0 || c->in == in);
            if (match) e.detach(c);
            c = next;
        }
    }
};

struct ParamOp : Op {
    Node* n;
    int index;
    ParamEvent* ev = nullptr;
    int cancel = 0;  // 0 évènement, 1 cancelScheduledValues, 2 cancelAndHold
    double t = 0;
    void apply(Engine& e) override {
        Param* p = n->param(index);
        if (!p) return;
        if (cancel == 0) p->insert(ev, e.currentTime(), e);
        else p->cancel(t, cancel == 2, e, ev);
        ev = nullptr;
    }
    ~ParamOp() override { delete ev; }
};

struct AttrOp : Op {
    Node* n;
    int attr;
    double v;
    void apply(Engine&) override { setNodeAttr(n, attr, v); }
};

struct BufferOp : Op {
    Node* n;
    Buffer* b;
    void apply(Engine& e) override { setNodeBuffer(e,n,b);b=nullptr; }
    ~BufferOp() override { if(b&&b->refs.fetch_sub(1)==1)delete b; }
};

struct KernelOp : Op {
    Node* n;
    Garbage* k;
    void apply(Engine& e) override { setConvolverKernels(e, n, k); k=nullptr; }
    ~KernelOp() override { delete k; }
};

struct CurveOp : Op {
    Node* n;
    WaveCurve* curve;
    void apply(Engine& e) override { setNodeCurve(e, n, curve); curve=nullptr; }
    ~CurveOp() override { delete curve; }
};

struct WaveOp : Op {
    Node* n;
    Garbage* w;
    void apply(Engine& e) override { setNodePeriodicWave(e, n, w); w=nullptr; }
    ~WaveOp() override { delete w; }
};

struct StartOp : Op {
    Node* n;
    double when, offset, duration;
    void apply(Engine&) override { scheduleStart(n, when, offset, duration); }
};

struct StopOp : Op {
    Node* n;
    double when;
    void apply(Engine&) override { scheduleStop(n, when); }
};

struct ReleaseOp : Op {
    Node* n;
    void apply(Engine& e) override {
        n->jsReleased = true;
        e.considerRelease(n);
    }
};

}  // namespace

bool decodeAndSubmit(Engine& e, const uint8_t* data, size_t size, std::string& error) {
    Reader r(data, size);
    auto* batch = new Batch();
    auto node = [&](uint32_t id) -> Node* {
        Node* n = e.lookup(id);
        if (!n && error.empty()) error = "nœud inconnu " + std::to_string(id);
        return n;
    };
    while (r.more()) {
        const uint8_t op = r.get<uint8_t>();
        switch (op) {
            case 1: {
                const uint32_t id = r.get<uint32_t>();
                const uint8_t type = r.get<uint8_t>();
                const uint16_t n = r.get<uint16_t>();
                std::vector<double> opts(n);
                for (auto& x : opts) x = r.get<double>();
                if (!r.ok()) break;
                Node* nd = createNode(e, NodeType(type), opts);
                if (!nd) {
                    error = "type de nœud inconnu " + std::to_string(type);
                    break;
                }
                nd->id = id;
                e.registerNode(nd);
                auto* o = new AddNodeOp();
                o->n = nd;
                batch->ops.emplace_back(o);
                break;
            }
            case 2:
            case 3: {
                const uint32_t s = r.get<uint32_t>();
                const uint16_t out = r.get<uint16_t>();
                const uint32_t d = r.get<uint32_t>();
                const int in = op == 2 ? r.get<uint16_t>() : r.get<uint8_t>();
                Node* sn = node(s);
                Node* dn = node(d);
                if (!sn || !dn || out >= sn->numOutputs) break;
                auto* c = new Connection();
                c->src = sn;
                c->out = out;
                c->dst = dn;
                if (op == 2) {
                    if (in >= dn->numInputs) {
                        delete c;
                        break;
                    }
                    c->in = in;
                } else {
                    c->param = dn->param(in);
                    if (!c->param) {
                        delete c;
                        break;
                    }
                }
                auto* o = new ConnectOp();
                o->c = c;
                batch->ops.emplace_back(o);
                break;
            }
            case 4:
            case 5: {
                const uint32_t s = r.get<uint32_t>();
                const int16_t out = r.get<int16_t>();
                const uint32_t d = r.get<uint32_t>();
                const int in = op == 4 ? int(r.get<int16_t>()) : int(r.get<uint8_t>());
                Node* sn = node(s);
                if (!sn) break;
                auto* o = new DisconnectOp();
                o->src = sn;
                o->out = out;
                o->dst = d ? e.lookup(d) : nullptr;
                o->in = op == 4 ? in : -1;
                o->paramOnly = op == 5;
                o->param = (op == 5 && o->dst) ? o->dst->param(in) : nullptr;
                if (d && !o->dst) {
                    delete o;
                    break;
                }
                batch->ops.emplace_back(o);
                break;
            }
            case 6: {
                const uint32_t id = r.get<uint32_t>();
                const uint8_t pi = r.get<uint8_t>();
                const uint8_t kind = r.get<uint8_t>();
                auto* o = new ParamOp();
                o->index = pi;
                auto* ev = new ParamEvent();
                switch (kind) {
                    case 0: case 1: case 2:
                        ev->type = kind == 0 ? EventType::SetValue : (kind == 1 ? EventType::Linear : EventType::Exponential);
                        ev->value = r.get<float>();
                        ev->time = r.get<double>();
                        break;
                    case 3:
                        ev->type = EventType::Target;
                        ev->value = r.get<float>();
                        ev->time = r.get<double>();
                        ev->tau = r.get<double>();
                        break;
                    case 4: {
                        ev->type = EventType::Curve;
                        ev->time = r.get<double>();
                        ev->duration = r.get<double>();
                        const uint32_t n = r.get<uint32_t>();
                        if (n > (1u << 24)) {
                            error = "courbe trop longue";
                            break;
                        }
                        ev->curve.resize(n);
                        r.floats(ev->curve.data(), n);
                        break;
                    }
                    case 5: case 6:
                        o->cancel = kind == 5 ? 1 : 2;
                        o->t = r.get<double>();
                        if (kind == 5) {
                            delete ev;
                            ev = nullptr;
                        }
                        break;
                    default:
                        error = "automation inconnue";
                }
                Node* n = node(id);
                if (!r.ok() || !n || !n->param(pi)) {
                    delete ev;
                    delete o;
                    break;
                }
                o->n = n;
                o->ev = ev;
                batch->ops.emplace_back(o);
                break;
            }
            case 7: {
                const uint32_t id = r.get<uint32_t>();
                const uint8_t a = r.get<uint8_t>();
                const double v = r.get<double>();
                Node* n = node(id);
                if (!n) break;
                if (a == 6 && v > 0 && n->type == NodeType::WaveShaper) {
                    prepareWaveShaperOversample(n);
                }
                auto* o = new AttrOp();
                o->n = n;
                o->attr = a;
                o->v = v;
                batch->ops.emplace_back(o);
                break;
            }
            case 8: {
                const uint32_t id = r.get<uint32_t>();
                const uint32_t bid = r.get<uint32_t>();
                const bool normalize = r.get<uint8_t>() != 0;
                Node* n = node(id);
                Buffer* b = bid && bid < e.buffers.size() ? e.buffers[bid] : nullptr;
                if (!n) break;
                if (n->type == NodeType::Convolver) {
                    // Spectres de la réponse calculés ici, hors du fil temps réel.
                    auto* o = new KernelOp();
                    o->n = n;
                    o->k = b ? buildConvolverKernels(*b, normalize) : nullptr;
                    batch->ops.emplace_back(o);
                    break;
                }
                if (b) b->refs.fetch_add(1);
                auto* o = new BufferOp();
                o->n = n;
                o->b = b;
                batch->ops.emplace_back(o);
                break;
            }
            case 9: {
                const uint32_t id = r.get<uint32_t>();
                const uint32_t n = r.get<uint32_t>();
                WaveCurve* c = nullptr;
                if (n) {
                    c = new WaveCurve();
                    c->data.resize(n);
                    r.floats(c->data.data(), n);
                }
                Node* nd = node(id);
                if (!nd || !r.ok()) {
                    delete c;
                    break;
                }
                auto* o = new CurveOp();
                o->n = nd;
                o->curve = c;
                batch->ops.emplace_back(o);
                break;
            }
            case 10: {
                const uint32_t id = r.get<uint32_t>();
                const double when = r.get<double>(), off = r.get<double>(), dur = r.get<double>();
                Node* n = node(id);
                if (!n) break;
                auto* o = new StartOp();
                o->n = n;
                o->when = when;
                o->offset = off;
                o->duration = dur;
                batch->ops.emplace_back(o);
                break;
            }
            case 11: {
                const uint32_t id = r.get<uint32_t>();
                const double when = r.get<double>();
                Node* n = node(id);
                if (!n) break;
                auto* o = new StopOp();
                o->n = n;
                o->when = when;
                batch->ops.emplace_back(o);
                break;
            }
            case 12: {
                const uint32_t id = r.get<uint32_t>();
                Node* n = node(id);
                if (!n) break;
                auto* o = new ReleaseOp();
                o->n = n;
                batch->ops.emplace_back(o);
                break;
            }
            case 13: {
                const uint32_t id = r.get<uint32_t>();
                const uint16_t ch = r.get<uint16_t>();
                const uint32_t len = r.get<uint32_t>();
                const double sr = r.get<double>();
                if (!r.ok() || ch == 0 || ch > 32 || id == 0) {
                    error = "tampon invalide";
                    break;
                }
                auto* b = new Buffer();
                b->channels = ch;
                b->length = int(len);
                b->sampleRate = sr;
                const bool hasData = r.get<uint8_t>() != 0;
                b->data.resize(ch);
                for (auto& d : b->data) {
                    d.assign(len, 0.f);
                    if (hasData) r.floats(d.data(), len);
                }
                if (!r.ok()) {
                    delete b;
                    break;
                }
                if (hasData) b->measureAudibleEnd();
                if (id >= e.buffers.size()) e.buffers.resize(size_t(id) + 1, nullptr);
                if (e.buffers[id] && e.buffers[id]->refs.fetch_sub(1) == 1) delete e.buffers[id];
                e.buffers[id] = b;
                break;
            }
            case 17: {
                // 3.29.25 : liste des vu-mètres lus en un seul appel : u16 n, n × (u32 analyseur, u32 trames)
                const uint16_t n = r.get<uint16_t>();
                std::vector<std::pair<uint32_t, int>> list;
                list.reserve(n);
                for (uint16_t i = 0; i < n && r.ok(); ++i) {
                    const uint32_t id = r.get<uint32_t>();
                    const uint32_t frames = r.get<uint32_t>();
                    list.emplace_back(id, int(std::min<uint32_t>(frames, 32768)));
                }
                if (!r.ok()) { error = "liste de vu-mètres invalide"; break; }
                e.meters.swap(list);
                break;
            }
            case 16: {
                // Morceau de tampon : u32 id, u16 canal, u32 début, u32 n, f32[n]
                const uint32_t id = r.get<uint32_t>();
                const uint16_t c = r.get<uint16_t>();
                const uint32_t off = r.get<uint32_t>();
                const uint32_t n = r.get<uint32_t>();
                Buffer* b = id < e.buffers.size() ? e.buffers[id] : nullptr;
                if (!r.ok() || !b || c >= b->channels || size_t(off) + n > size_t(b->length)) {
                    error = "morceau de tampon invalide";
                    break;
                }
                // Le tampon n'est encore utilisé par aucun nœud (envoyé avant SET_BUFFER) : écriture directe.
                r.floats(b->data[c].data() + off, n);
                // 3.29.41 : fin audible calculée une seule fois lorsque tous les canaux sont reçus
                if (r.ok() && size_t(off) + n == size_t(b->length)) {
                    if (++b->completedChannels >= b->channels) b->measureAudibleEnd();
                }
                break;
            }
            case 14: {
                const uint32_t id = r.get<uint32_t>();
                if (id < e.buffers.size() && e.buffers[id]) {
                    Buffer* b = e.buffers[id];
                    e.buffers[id] = nullptr;
                    if (b->refs.fetch_sub(1) == 1) delete b;
                }
                break;
            }
            case 15: {
                const uint32_t id = r.get<uint32_t>();
                const uint32_t n = r.get<uint32_t>();
                if (n > 1 << 16) {
                    error = "forme d'onde trop longue";
                    break;
                }
                std::vector<float> re(n), im(n);
                r.floats(re.data(), n);
                r.floats(im.data(), n);
                const bool dis = r.get<uint8_t>() != 0;
                Node* nd = node(id);
                if (!nd || !r.ok()) break;
                auto* o = new WaveOp();
                o->n = nd;
                o->w = makePeriodicWave(e.sampleRate, re, im, dis);
                batch->ops.emplace_back(o);
                break;
            }
            case 18: {
                const uint32_t id = r.get<uint32_t>();
                const int64_t atFrame = r.get<int64_t>();
                const double off = r.get<double>(), dur = r.get<double>();
                if (!r.ok()) break;
                if (!e.scheduleSeqStart(atFrame, id, off, dur)) {
                    Node* n = node(id);
                    if (n) {
                        auto* o = new StartOp();
                        o->n = n;
                        o->when = double(std::max<int64_t>(0, atFrame)) / e.sampleRate;
                        o->offset = off;
                        o->duration = dur;
                        batch->ops.emplace_back(o);
                    }
                }
                break;
            }
            default:
                error = "commande inconnue " + std::to_string(op) + " à l'octet " + std::to_string(r.pos() - 1);
                r.get<uint64_t>();  // force l'arrêt
                break;
        }
        if (!error.empty()) break;
        if (!r.ok()) {
            if (error.empty()) error = "message tronqué";
            break;
        }
    }
    if (batch->ops.empty()) delete batch;
    else if (!e.submit(batch)) error = "file de commandes pleine";
    return error.empty();
}

bool Engine::registerNativeBuffer(uint32_t id, Buffer* buf) {
    if (!buf || id == 0 || id > 1000000) return false;
    if (id >= buffers.size()) buffers.resize(size_t(id) + 1, nullptr);
    if (buffers[id] && buffers[id]->refs.fetch_sub(1) == 1) delete buffers[id];
    buffers[id] = buf;
    return true;
}

}  // namespace pwa
