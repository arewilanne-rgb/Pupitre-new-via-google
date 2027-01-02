// 3.30.0 : Séquenceur temps réel C++ exact à l'échantillon près (jitter = 0 ms, indépendant du GC JavaScript).
#pragma once

#include <algorithm>
#include <cstdint>
#include <vector>

#include "pwa.h"

namespace pwa {

enum class SeqKind : uint8_t {
    Start = 0,
    Stop = 1,
    SetParam = 2,
};

struct SeqEvent {
    int64_t frame = 0;
    Node* node = nullptr;
    uint32_t generation = 0;
    SeqKind kind = SeqKind::Start;
    uint8_t paramIndex = 0;
    double arg0 = 0.0;  // offset (Start)
    double arg1 = -1.0; // duration (Start)
    float value = 0.f;  // param value (SetParam)
    ParamEvent* preAlloc = nullptr;
};

class SampleSequencer {
public:
    static constexpr size_t kMaxPending = 16384;

    SampleSequencer() {
        active_.reserve(kMaxPending);
    }

    ~SampleSequencer() {
        SeqEvent ev;
        while (inbox_.pop(ev)) {
            delete ev.preAlloc;
        }
        for (auto& e : active_) {
            delete e.preAlloc;
        }
    }

    // Fil des commandes : pousse un événement dans la file sans verrou.
    bool enqueue(SeqEvent ev) {
        ev.generation = generation_.load();
        if (count_.fetch_add(1) >= kMaxPending) {
            delete ev.preAlloc;
            count_.fetch_sub(1);
            return false;
        }
        if (!ev.node) {
            delete ev.preAlloc;
            count_.fetch_sub(1);
            return false;
        }
        if (ev.kind == SeqKind::SetParam && !ev.preAlloc) {
            ev.preAlloc = new ParamEvent();
        }
        ev.node->seqRefs.fetch_add(1);
        if (!inbox_.push(ev)) {
            ev.node->seqRefs.fetch_sub(1);
            delete ev.preAlloc;
            count_.fetch_sub(1);
            return false;
        }
        return true;
    }

    // Fil temps réel : draine la boîte de réception et déclenche les événements du quantum [frame, frame + kQ).
    int dispatchQuantum(int64_t frame, double sampleRate, Engine& eng) {
        static constexpr auto heapCmp = [](const SeqEvent& a, const SeqEvent& b) { return a.frame > b.frame; };
        SeqEvent ev;
        while (inbox_.pop(ev)) {
            if (active_.size() < kMaxPending) {
                active_.push_back(ev);
                std::push_heap(active_.begin(), active_.end(), heapCmp);
            } else {
                retire(ev, eng);
            }
        }
        if (active_.empty()) return 0;

        const uint32_t gen = generation_.load(std::memory_order_acquire);
        if (gen != lastGen_) {
            lastGen_ = gen;
            size_t keep = 0;
            for (size_t i = 0; i < active_.size(); ++i) {
                SeqEvent& e = active_[i];
                if (e.generation != gen) {
                    if (e.kind == SeqKind::Start) {
                        scheduleStart(e.node, double(frame) / sampleRate, 0, 0);
                        scheduleStop(e.node, double(frame) / sampleRate);
                    }
                    retire(e, eng);
                } else {
                    active_[keep++] = e;
                }
            }
            active_.resize(keep);
            std::make_heap(active_.begin(), active_.end(), heapCmp);
            if (active_.empty()) return 0;
        }

        const int64_t endFrame = frame + kQ;
        int fired = 0;
        while (!active_.empty() && active_.front().frame < endFrame) {
            std::pop_heap(active_.begin(), active_.end(), heapCmp);
            SeqEvent e = active_.back();
            active_.pop_back();
            if (e.generation != gen) {
                if (e.kind == SeqKind::Start) {
                    scheduleStart(e.node, double(frame) / sampleRate, 0, 0);
                    scheduleStop(e.node, double(frame) / sampleRate);
                }
                retire(e, eng);
                continue;
            }
            const double t = double(std::max<int64_t>(frame, e.frame)) / sampleRate;
            if (e.kind == SeqKind::Start) {
                scheduleStart(e.node, t, e.arg0, e.arg1);
            } else if (e.kind == SeqKind::Stop) {
                scheduleStop(e.node, t);
            } else if (e.kind == SeqKind::SetParam) {
                if (Param* p = e.node->param(int(e.paramIndex))) {
                    if (ParamEvent* pe = e.preAlloc) {
                        e.preAlloc = nullptr;
                        pe->type = EventType::SetValue;
                        pe->time = t;
                        pe->value = e.value;
                        p->insert(pe, double(frame) / sampleRate, eng);
                    }
                }
            }
            retire(e, eng);
            ++fired;
        }
        return fired;
    }

    void clear() {
        generation_.fetch_add(1, std::memory_order_release);
    }

    size_t pendingCount() const { return active_.size(); }

private:
    void retire(SeqEvent& e, Engine& eng) {
        if (e.preAlloc) {
            eng.trash(e.preAlloc);
            e.preAlloc = nullptr;
        }
        count_.fetch_sub(1);
        if (e.node->seqRefs.fetch_sub(1) == 1) eng.considerRelease(e.node);
    }
    std::atomic<uint32_t> generation_{0}, count_{0};
    uint32_t lastGen_{0};
    SpscQueue<SeqEvent> inbox_{1 << 14};
    std::vector<SeqEvent> active_;
};

}  // namespace pwa
