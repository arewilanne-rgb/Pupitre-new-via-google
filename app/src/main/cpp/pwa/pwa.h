// Moteur natif de Pupitre : exécution d'un graphe WebAudio hors de la WebView.
//
// Le JavaScript (js/native-audio.js) remplace AudioContext par NativeAudioContext pour la lecture en direct : chaque
// nœud, connexion, automation et tampon est transmis ici sous forme de commandes binaires (voir pwa_protocol.cpp).
// Le moteur calcule le graphe par quanta de 128 trames, comme Chromium, avec les mêmes règles (canaux, AudioParam,
// cycles par DelayNode, silence). Fil temps réel : aucune allocation ni verrou ; les objets sont construits par le fil
// des commandes et libérés par le fil d'entretien (files à producteur et consommateur uniques).
#pragma once

#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <memory>
#include <string>
#include <vector>

namespace pwa {

constexpr int kQ = 128;          // quantum de rendu
constexpr int kMaxCh = 8;        // canaux au plus par bus
constexpr int kMaxInputs = 32;   // entrées / sorties au plus par nœud (fusion, séparation)

// ---------------------------------------------------------------------------------------------------------------
// Files sans verrou à producteur et consommateur uniques

template <typename T>
class SpscQueue {
public:
    explicit SpscQueue(size_t capacityPow2 = 1 << 16) : buf_(capacityPow2), mask_(capacityPow2 - 1) {}
    bool push(T v) {
        const size_t h = head_.load(std::memory_order_relaxed);
        if (h - tail_.load(std::memory_order_acquire) > mask_) return false;
        buf_[h & mask_] = v;
        head_.store(h + 1, std::memory_order_release);
        return true;
    }
    bool pop(T& v) {
        const size_t t = tail_.load(std::memory_order_relaxed);
        if (t == head_.load(std::memory_order_acquire)) return false;
        v = buf_[t & mask_];
        tail_.store(t + 1, std::memory_order_release);
        return true;
    }
    size_t size() const { return head_.load() - tail_.load(); }

private:
    std::vector<T> buf_;
    size_t mask_;
    alignas(64) std::atomic<size_t> head_{0};
    alignas(64) std::atomic<size_t> tail_{0};
};

// Objet libérable hors du fil temps réel.
struct Garbage {
    virtual ~Garbage() = default;
    virtual bool canDelete() const { return true; }
};

// ---------------------------------------------------------------------------------------------------------------
// Bus audio : jusqu'à kMaxCh canaux de kQ trames.

struct Bus {
    int channels = 1;
    bool silent = true;
    int capacity = 0;
    float* ch[kMaxCh] = {};
    std::unique_ptr<float[]> storage;

    void alloc(int cap) {
        capacity = cap;
        storage.reset(new float[size_t(cap) * kQ]());
        for (int c = 0; c < cap; ++c) ch[c] = storage.get() + size_t(c) * kQ;
    }
    void zero(int n) {
        for (int c = 0; c < n && c < capacity; ++c) std::memset(ch[c], 0, sizeof(float) * kQ);
    }
    void setSilent(int n) {
        channels = n < capacity ? n : capacity;
        if (!silent) zero(channels);
        silent = true;
    }
    void clearAll() { zero(capacity); silent = true; }
};

enum class CountMode : uint8_t { Max = 0, ClampedMax = 1, Explicit = 2 };
enum class Interpretation : uint8_t { Speakers = 0, Discrete = 1 };

// Mélange `src` dans `dst` (sommation) selon les règles de WebAudio (haut-parleurs 1/2/4/6, discret sinon).
void mixInto(const Bus& src, Bus& dst, Interpretation interp);

// ---------------------------------------------------------------------------------------------------------------
// Tampon partagé (AudioBuffer) : compteur atomique ; libéré hors du fil temps réel.

class DiskStream;

struct Buffer : Garbage {
    int channels = 0;
    int length = 0;
    double sampleRate = 48000;
    std::vector<std::vector<float>> data;
    std::shared_ptr<DiskStream> diskStream;  // 3.29.41 : streaming Direct-From-Disk pour longs échantillons
    std::atomic<int> refs{1};  // 1 = référence du JavaScript
    // 3.29.25 : première trame après laquelle tous les canaux restent sous −90 dBFS (−1 = inconnue). Calculée par le
    // fil des commandes quand les données sont complètes ; une voix peut s'arrêter là sans rien retirer d'audible.
    int audibleEnd = -1;
    int completedChannels = 0;
    void measureAudibleEnd();
    float sample(int ch, int frame) const;
};

class Engine;
class Node;
struct Connection;

// ---------------------------------------------------------------------------------------------------------------
// AudioParam : chronologie d'automation selon la spécification WebAudio (et le comportement de Chromium).

enum class EventType : uint8_t { SetValue, Linear, Exponential, Target, Curve, CancelValues };

struct ParamEvent : Garbage {
    EventType type = EventType::SetValue;
    double time = 0;       // début (SetValue, Target, Curve) ou fin (rampes)
    double duration = 0;   // courbe
    double tau = 0;        // constante de temps (Target)
    float value = 0;       // valeur (SetValue, rampes) ou cible (Target)
    std::vector<float> curve;
    // Point de départ des rampes et des cibles, fixé à l'insertion ou au premier passage.
    double insertTime = 0;
    float insertValue = 0;
    bool startKnown = false;
    float startValue = 0;
    // Valeur tenue par cancelAndHoldAtTime pendant une cible : Chromium la tient, mais une rampe qui la suit
    // part de 0 (évènement « CancelValues » sans valeur propre).
    bool holdAfterTarget = false;
    int64_t lastComputeFrame = -1;
    double repeatedTargetTime = 0;
    ParamEvent* next = nullptr;
};

class Param {
public:
    Param(float def, float minV, float maxV, bool kRateFixed = false)
        : defaultValue(def), minValue(minV), maxValue(maxV), value_(def), kRateFixed_(kRateFixed) {}
    ~Param();

    const float defaultValue, minValue, maxValue;
    bool aRate = true;  // automationRate

    // Fil temps réel.
    void insert(ParamEvent* e, double now, Engine& eng);          // insère un évènement (déjà alloué)
    void cancel(double t, bool hold, Engine& eng, ParamEvent* holdEvent);
    // Calcule les valeurs du quantum commençant à la trame `frame`. Renvoie true si les valeurs varient
    // (tableau `values` rempli) ; sinon `values[0]` vaut la valeur constante du quantum.
    bool compute(int64_t frame, double sampleRate, Engine& eng);
    float values[kQ];
    float last() const { return value_; }
    bool sampleAccurate() const { return varying_; }
    // 3.29.25 : vrai si aucune automation ne peut plus relever la valeur après `t` : dernier évènement atteint,
    // vers 0 (cible, rampe ou valeur), et aucune entrée audio branchée sur le paramètre.
    bool fadingToZero(double t) const;
    bool eventInQuantum() const { return touched_; }
    void setFirstTime(double t) {
        if (firstTime_ < 0) firstTime_ = t;
    }  // évènement daté dans le quantum (chemin « a-rate » de Chromium)
    Connection* inputs = nullptr;  // connexions audio vers ce paramètre
    Node* owner = nullptr;

private:
    float evalAt(double t, ParamEvent* prevHint);
    float valueOfEvent(ParamEvent* e, ParamEvent* prev, double t);
    void startOf(ParamEvent* e, ParamEvent* prev, double& t0, float& v0);
    ParamEvent* head_ = nullptr;
    float value_;
    bool kRateFixed_;
    bool varying_ = false;
    bool touched_ = false;
    double firstTime_ = -1;  // premier quantum calculé (Chromium ne fait pas avancer l'automation avant)
};

// ---------------------------------------------------------------------------------------------------------------
// Connexions (liste chaînée double côté source et côté destination), allouées par le fil des commandes.

struct Connection : Garbage {
    Node* src = nullptr;
    int out = 0;
    Node* dst = nullptr;   // nœud destinataire (entrée `in`) ou propriétaire du paramètre
    int in = 0;
    Param* param = nullptr;
    Connection* prevOut = nullptr;
    Connection* nextOut = nullptr;
    Connection* prevIn = nullptr;
    Connection* nextIn = nullptr;
};

enum class NodeType : uint8_t {
    Destination = 0, Gain = 1, BufferSource = 2, Biquad = 3, StereoPanner = 4, Oscillator = 5, Delay = 6,
    Splitter = 7, Merger = 8, WaveShaper = 9, Compressor = 10, Convolver = 11, Analyser = 12, IIR = 13,
    ConstantSource = 14, Capture = 15,
    Voice = 16,  // 3.29.25 : voix d'échantillon fusionnée (source + filtre de nuance + gain), voir pwa_nodes.cpp
    Pro = 19, Dynamic = 20, Room = 21, SVF = 22, Transient = 18, TruePeakLimiter = 17,  // 3.30.0 : limiteur mastering True-Peak 4x oversamplé avec lookahead 3 ms
};

class Node : public Garbage {
public:
    Node(Engine& e, NodeType t, int inputs, int outputs);
    ~Node() override;

    NodeType type;
    uint32_t id = 0;
    int numInputs, numOutputs;
    int channelCount = 2;
    CountMode countMode = CountMode::Max;
    Interpretation interpretation = Interpretation::Speakers;

    std::vector<Bus> inputBus;   // un par entrée
    std::vector<Bus> outputBus;  // un par sortie
    std::vector<std::unique_ptr<Param>> params;
    Connection* inHead[kMaxInputs] = {};   // connexions entrantes par entrée
    Connection* outHead = nullptr;         // toutes les connexions sortantes
    int inCount = 0;                       // nombre de connexions entrantes (audio + paramètres)

    bool jsReleased = false;
    bool autoPull = false;        // traité même sans chemin vers la sortie (analyseur, capture)
    uint32_t visitMark = 0;
    bool inCycle = false;         // DelayNode dans un cycle
    bool onStack = false;
    bool collected = false;
    std::atomic<unsigned> seqRefs{0};
    bool releaseQueued = false;
    bool ranMt = false;
    Node* nextAuto = nullptr;

    // Rendu.
    void pullInputs();
    virtual void process(int64_t frame) = 0;
    virtual bool isSource() const { return false; }
    virtual bool finished() const { return false; }  // source terminée (ou jamais démarrée, libérée)
    virtual bool isDelay() const { return false; }
    virtual void processDelayWrite(int64_t) {}
    virtual void onCollect() {}   // fil temps réel, quand le nœud est retiré du graphe

    Engine& engine() { return eng; }
    void eng_graphChanged();
    Param* param(int i) { return i >= 0 && i < int(params.size()) ? params[i].get() : nullptr; }
    int computedChannels(int input) const;

protected:
    Engine& eng;
    void computeParams(int64_t frame);
};

// ---------------------------------------------------------------------------------------------------------------
// Opérations transmises du fil des commandes au fil temps réel.

struct Op : Garbage {
    virtual void apply(Engine& e) = 0;
};

struct Batch : Op {
    std::vector<std::unique_ptr<Op>> ops;
    void apply(Engine& e) override {
        for (auto& o : ops) o->apply(e);
    }
};

// ---------------------------------------------------------------------------------------------------------------

struct EngineStats {
    std::atomic<int64_t> frames{0};
    std::atomic<int> nodes{0};
    std::atomic<int> processed{0};
    std::atomic<int> convolutionLate{0};
    std::atomic<uint64_t> renderNs{0};
};

class Engine {
public:
    bool studioOffline=false;
    explicit Engine(double sampleRate);
    ~Engine();

    const double sampleRate;
    int64_t frame = 0;  // trame du prochain quantum (fil temps réel)
    double currentTime() const { return double(frame) / sampleRate; }

    // Fil des commandes : soumet un lot ; il sera appliqué au début du prochain quantum.
    bool submit(Batch* b);
    // Rend `n` quanta dans `out` (stéréo entrelacée, n * kQ trames). Fil temps réel.
    void renderQuanta(float* out, int n);
    // Rend directement (hors ligne) : applique les lots en attente puis calcule.
    void renderPlanar(float* left, float* right, int frames);
    // 3.30.0 : export studio hors-ligne C++ WAV 24 bits PCM avec dithering TPDF.
    std::vector<uint8_t> renderOfflineWav24(double durationSec, bool tpdfDither = true);
    // 5.9.2 : export studio hors-ligne C++ Float32 entrelacé sans écrêtage ni quantification.
    std::vector<float> renderOfflineFloat32(double durationSec);
    // 3.30.0 : séquenceur C++ exact à l'échantillon près (jitter = 0 ms).
    bool scheduleSeqStart(int64_t atFrame, uint32_t nodeId, double offset = 0.0, double duration = -1.0);
    bool scheduleSeqStop(int64_t atFrame, uint32_t nodeId);
    bool scheduleSeqParam(int64_t atFrame, uint32_t nodeId, uint8_t paramIndex, float value);
    void clearSequencer();
    void setMultithreading(bool on);
    bool multithreadingEnabled() const { return mtEnabled_; }

    // Fil d'entretien : libère les objets rendus par le fil temps réel. Renvoie le nombre d'objets libérés.
    int collectGarbage();

    // Évènements du fil temps réel vers le JavaScript.
    SpscQueue<uint32_t> ended{1 << 14};   // sources terminées
    void pushEnded(uint32_t id) {
        while (rtLock_.test_and_set(std::memory_order_acquire)) {}
        ended.push(id);
        rtLock_.clear(std::memory_order_release);
    }
    void trash(Garbage* g) {
        if (!g) return;
        if (processing_ && mtEnabled_) {
            while (rtLock_.test_and_set(std::memory_order_acquire)) {}
            if (!trash_.push(g)) leaked_++;
            rtLock_.clear(std::memory_order_release);
            return;
        }
        if (!trash_.push(g)) leaked_++;
    }

    // Registre des nœuds (fil des commandes uniquement).
    Node* destination() { return dest_; }
    std::vector<Node*> registry;  // index = id (fil des commandes)
    std::vector<Node*> compressors;  // nœuds Compressor actifs (fil des commandes, lecture O(1))
    void registerNode(Node* n);
    Node* lookup(uint32_t id) const { return id < registry.size() ? registry[id] : nullptr; }
    void forget(uint32_t id);
    std::vector<Buffer*> buffers;  // index = id (fil des commandes)
    bool registerNativeBuffer(uint32_t id, Buffer* buf);

    // Fil temps réel.
    void graphChanged() { dirty_ = true; }
    void attach(Connection* c);
    void detach(Connection* c);
    void considerRelease(Node* n);
    void activate(Node* n);  // nœud ajouté (fil temps réel)
    void releaseBuffer(Buffer* b) {
        if (b && b->refs.fetch_sub(1) == 1) trash(b);
    }

    EngineStats stats;
    std::atomic<int> leaked_{0};
    // 3.29.25 : vu-mètres lus en un seul appel (fil des commandes) : analyseur, nombre de trames.
    std::vector<std::pair<uint32_t, int>> meters;
    // Réduction des compresseurs (dB) par id, lue par le JavaScript.
    struct Meter {
        uint32_t id;
        std::atomic<float> value;
    };

    void* storage_ = nullptr;     // OrderStorage (pwa_graph.cpp)
    void* auxStorage_ = nullptr;  // AuxStorage permanent (sequencer + mtPool)

    int liveNodes() const { return liveCount_; }

private:
    void rebuildOrder();
    void visitTracked(Node* n);
    bool applyPending();
    void renderOne();

    Node* dest_ = nullptr;
    Node* autoHead_ = nullptr;
    SpscQueue<Batch*> pending_{1 << 14};
    SpscQueue<Garbage*> trash_{1 << 18};
    std::vector<Garbage*> deferredTrash_;
    bool dirty_ = true;
    bool processing_ = false;
    bool cycleFound_ = false;
    bool newCycleDelay_ = false;
    uint32_t mark_ = 1;
    int liveCount_ = 0;          // fil des commandes
    size_t orderCapacity_ = 4096;
    bool mtEnabled_ = false;     // désactivé par défaut en RT (évite l'inversion de priorité big.LITTLE)
    int silentQuanta_ = 0;       // 3.30.2 : compteur de quanta silencieux pour voie rapide veille (< 0,1 µs)
    bool hasActiveActivity_ = true;
    std::atomic_flag rtLock_ = ATOMIC_FLAG_INIT;
};

// Fabrique des nœuds (pwa_nodes.cpp).
Node* createNode(Engine& e, NodeType t, const std::vector<double>& options);

// Accès aux réglages propres à chaque type (pwa_nodes.cpp), appelés par le fil temps réel.
void setNodeAttr(Node* n, int attr, double value);
void setNodeBuffer(Engine& e, Node* n, Buffer* b);
struct WaveCurve : Garbage { std::vector<float> data; };
void setNodeCurve(Engine& e, Node* n, WaveCurve* curve);  // reprend la propriété du vecteur
void setNodePeriodicWave(Engine& e, Node* n, Garbage* wave);
Garbage* makePeriodicWave(double sampleRate, const std::vector<float>& real, const std::vector<float>& imag,
                          bool disableNormalization);
void scheduleStart(Node* n, double when, double offset, double duration);
void scheduleStop(Node* n, double when);
float compressorReduction(Node* n);
int convolverLate(Node* n);
// Analyseur : copie les `n` dernières trames (mono) dans `out`.
void analyserRead(Node* n, float* out, int count);
// 3.30.1 : spectre FFT 512 pts calculé en C++ (bins logarithmiques 30 Hz..18 kHz en dB).
void analyserSpectrum(Node* n, float* outBins, int numBins, double sampleRate);
// Capture (ScriptProcessor d'enregistrement) : blocs de 4096 trames stéréo.
bool captureRead(Node* n, std::vector<float>& out);
// 3.29.25 : crête et carré moyen des `frames` dernières trames d'un analyseur (fil des commandes).
void analyserLevels(Node* n, int frames, float& peak, float& meanSquare);
// 3.29.25 : voix fusionnées et compresseurs endormis (diagnostic).
struct VoiceStats { std::atomic<int> active{0}; std::atomic<uint64_t> culled{0}, sleeping{0}; };
extern VoiceStats gVoiceStats;

}  // namespace pwa
