// Chronologie des AudioParam (spécification WebAudio, §1.6.3, et comportement de Chromium).
#include <algorithm>
#include <cfloat>

#include "pwa.h"

namespace pwa {

namespace {
inline bool isRamp(const ParamEvent* e) {
    return e && (e->type == EventType::Linear || e->type == EventType::Exponential);
}
}  // namespace

Param::~Param() {
    // Appelé hors du fil temps réel (le nœud est détruit par le fil d'entretien).
    ParamEvent* e = head_;
    while (e) {
        ParamEvent* n = e->next;
        delete e;
        e = n;
    }
}

// Valeur d'un évènement déjà commencé, au temps t, quand aucune rampe ne le suit.
float Param::valueOfEvent(ParamEvent* p, ParamEvent* /*prev*/, double t) {
    if (!p) return value_;
    switch (p->type) {
        case EventType::SetValue:
        case EventType::Linear:
        case EventType::Exponential:
            return p->value;
        case EventType::Target: {
            if (p->tau <= 0) return p->value;
            const double v0 = p->startValue, v1 = p->value;
            const double start = std::max(p->time, firstTime_);
            return float(v1 + (v0 - v1) * std::exp(-(t - start + p->repeatedTargetTime) / p->tau));
        }
        case EventType::Curve: {
            const size_t n = p->curve.size();
            if (!n) return value_;
            if (t >= p->time + p->duration || p->duration <= 0) return p->curve[n - 1];
            const double pos = double(n - 1) * (t - p->time) / p->duration;
            if (pos <= 0) return p->curve[0];
            const size_t k = size_t(pos);
            if (k + 1 >= n) return p->curve[n - 1];
            const double f = pos - double(k);
            return float(p->curve[k] + (p->curve[k + 1] - p->curve[k]) * f);
        }
        default:
            return value_;
    }
}

// Point de départ (T0, V0) d'une rampe `e` précédée de `prev`.
void Param::startOf(ParamEvent* e, ParamEvent* prev, double& t0, float& v0) {
    if (e->startKnown) {
        t0 = e->insertTime;
        v0 = e->startValue;
        return;
    }
    if (!prev) {
        t0 = e->insertTime;
        v0 = e->insertValue;
    } else if (prev->type == EventType::Target) {
        if (prev->time < e->insertTime) {
            // La cible avait déjà commencé quand la rampe a été ajoutée : départ à cet instant.
            t0 = e->insertTime;
            v0 = valueOfEvent(prev, nullptr, e->insertTime);
        } else {
            // La rampe remplace la cible, qui n'avait pas commencé.
            t0 = prev->time;
            v0 = prev->startKnown ? prev->startValue : value_;
        }
    } else if (prev->type == EventType::Curve) {
        t0 = prev->time + prev->duration;
        v0 = prev->curve.empty() ? value_ : prev->curve.back();
    } else {
        t0 = prev->time;
        v0 = prev->holdAfterTarget ? 0.f : prev->value;
    }
    // Automation calculée pour la première fois après son début (source démarrée plus tard) : comme Chromium,
    // la rampe part du premier quantum calculé.
    if (firstTime_ >= 0 && t0 < firstTime_) t0 = firstTime_;
}

namespace {
inline float rampValue(EventType type, double t0, float v0, double t1, float v1, double t) {
    if (t1 <= t0 || t >= t1) return v1;
    if (t <= t0) return v0;
    const double x = (t - t0) / (t1 - t0);
    if (type == EventType::Linear) return float(v0 + (double(v1) - v0) * x);
    if (v0 == 0 || (v0 < 0) != (v1 < 0)) return v0;  // exponentielle impossible : valeur tenue jusqu'à T1
    return float(v0 * std::pow(double(v1) / v0, x));
}
}  // namespace

void Param::insert(ParamEvent* e, double now, Engine& eng) {
    e->insertTime = now;
    e->insertValue = value_;
    e->next = nullptr;
    ParamEvent** link = &head_;
    while (*link && (*link)->time <= e->time) {
        ParamEvent* cur = *link;
        // Chromium : un évènement du même type à la même date remplace le précédent.
        if (cur->time == e->time && cur->type == e->type) {
            e->next = cur->next;
            *link = e;
            eng.trash(cur);
            return;
        }
        link = &cur->next;
    }
    e->next = *link;
    *link = e;
}

void Param::cancel(double t, bool hold, Engine& eng, ParamEvent* holdEvent) {
    ParamEvent* prev = nullptr;
    ParamEvent* e = head_;
    // E1 = dernier évènement commencé à t ; E2 = premier évènement après t.
    while (e && e->time <= t) {
        prev = e;
        e = e->next;
    }
    auto dropFrom = [&](ParamEvent* first) {
        while (first) {
            ParamEvent* n = first->next;
            eng.trash(first);
            first = n;
        }
    };
    if (!hold) {
        // cancelScheduledValues : retire les évènements dont la date est >= t.
        ParamEvent** link = &head_;
        while (*link && (*link)->time < t) link = &(*link)->next;
        dropFrom(*link);
        *link = nullptr;
        if (holdEvent) eng.trash(holdEvent);
        return;
    }
    // cancelAndHoldAtTime
    float v;
    if (isRamp(e)) {
        double t0;
        float v0;
        startOf(e, prev, t0, v0);
        v = t < t0 ? (prev ? valueOfEvent(prev, nullptr, t) : value_) : rampValue(e->type, t0, v0, e->time, e->value, t);
        // La rampe est raccourcie : elle finit à t, à la valeur qu'elle avait alors.
        holdEvent->type = e->type;
        holdEvent->time = t;
        holdEvent->value = v;
        holdEvent->insertTime = e->insertTime;
        holdEvent->insertValue = e->insertValue;
        holdEvent->startKnown = e->startKnown;
        holdEvent->startValue = e->startValue;
        if (e->startKnown) holdEvent->insertTime = e->insertTime;
        dropFrom(e);
        holdEvent->next = nullptr;
        if (prev) prev->next = holdEvent; else head_ = holdEvent;
        return;
    }
    if (prev && prev->type == EventType::Target && !prev->startKnown) {
        // Valeur de départ de la cible : celle du segment précédent à son début.
        ParamEvent* pp = nullptr;
        for (ParamEvent* x = head_; x && x != prev; x = x->next) pp = x;
        prev->startValue = valueOfEvent(pp, nullptr, prev->time);
        prev->startKnown = true;
    }
    v = prev ? valueOfEvent(prev, nullptr, t) : value_;
    dropFrom(e);
    if (prev) prev->next = nullptr; else head_ = nullptr;
    if (prev && (prev->type == EventType::Target || prev->type == EventType::Curve)) {
        holdEvent->type = EventType::SetValue;
        holdEvent->time = t;
        holdEvent->value = v;
        holdEvent->holdAfterTarget = prev->type == EventType::Target;
        holdEvent->next = nullptr;
        prev->next = holdEvent;
        if (prev->type == EventType::Curve && t < prev->time + prev->duration) {
            // Courbe tronquée : on garde sa partie avant t (la valeur tenue prend le relais à t).
        }
    } else {
        eng.trash(holdEvent);
    }
}

bool Param::compute(int64_t frame, double sr, Engine& eng) {
    const double t0 = double(frame) / sr;
    if (firstTime_ < 0) firstTime_ = t0;
    // Chromium's DelayHandler calculates its shared AudioParam once per channel.
    // setTarget's recursive state advances on each such calculation; absolute ramps/curves do not.
    for(ParamEvent* ev=head_;ev;ev=ev->next) {
        if(ev->type==EventType::Target && ev->time<double(frame+kQ)/sr && (!ev->next||ev->next->time>t0)) {
            if(ev->lastComputeFrame==frame)ev->repeatedTargetTime+=double(kQ)/sr;
            ev->lastComputeFrame=frame;
        }
    }
    // Élagage : un évènement n'est plus utile dès que le suivant a commencé.
    while (head_ && head_->next && head_->next->time <= t0) {
        ParamEvent* n = head_->next;
        if (isRamp(n) && !n->startKnown) {
            double s;
            float v;
            startOf(n, head_, s, v);
            n->insertTime = s;
            n->startValue = v;
            n->startKnown = true;
        }
        if (n->type == EventType::Target && !n->startKnown) {
            n->startValue = valueOfEvent(head_, nullptr, n->time);
            n->startKnown = true;
        }
        value_ = valueOfEvent(head_, nullptr, n->time);
        eng.trash(head_);
        head_ = n;
    }

    const int frames = (aRate && !kRateFixed_) ? kQ : 1;
    {
        const double qEnd = double(frame + kQ) / sr;
        touched_ = false;
        for (ParamEvent* e = head_; e && e->time < qEnd; e = e->next)
            if (e->time >= t0 || e->next == nullptr || e->next->time >= t0) {
                if (e->time >= t0 || isRamp(e->next) || e->type == EventType::Target || e->type == EventType::Curve) touched_ = true;
            }
    }
    const bool hasInputs = inputs != nullptr;
    varying_ = false;

    // Cas constant : aucun évènement actif pendant le quantum.
    ParamEvent* prev = nullptr;
    ParamEvent* next = head_;
    while (next && next->time <= t0) {
        if (next->type == EventType::Target && !next->startKnown) {
            next->startValue = valueOfEvent(prev, nullptr, next->time);
            next->startKnown = true;
        }
        prev = next;
        next = next->next;
    }
    if (prev && prev->type == EventType::Target) {
        if (prev->tau <= 0.0 || (t0 - prev->time) > 16.0 * prev->tau) {
            prev->type = EventType::SetValue;
            prev->startKnown = false;
        } else {
            const double cur0 = double(prev->value) + (double(prev->startValue) - double(prev->value)) * std::exp(-(t0 - prev->time) / prev->tau);
            const double tol = 1e-6 * std::max(1.0, std::fabs(double(prev->value)));
            if (std::fabs(cur0 - double(prev->value)) <= tol) {
                prev->type = EventType::SetValue;
                prev->startKnown = false;
            }
        }
    }
    const double tEnd = double(frame + frames - 1) / sr;
    const bool prevVaries = prev && (prev->type == EventType::Target ||
                                     (prev->type == EventType::Curve && t0 < prev->time + prev->duration));
    const bool nextActs = next && (isRamp(next) || next->time <= tEnd);
    if (!prevVaries && !nextActs) {
        const float v = prev ? valueOfEvent(prev, nullptr, t0) : value_;
        value_ = v;
        if (!hasInputs) {
            values[0] = std::min(maxValue, std::max(minValue, v));
            return false;
        }
        for (int k = 0; k < frames; ++k) values[k] = v;
    } else {
        // 3.29.41 : voies rapides sans std::exp / std::pow par échantillon lorsqu'un seul évènement couvre tout le quantum
        bool fastDone = false;
        if (frames == kQ) {
            if (prev && prev->type == EventType::Target && !nextActs && prev->tau > 0) {
                const double target = prev->value;
                double cur = target + (prev->startValue - target) * std::exp(-(t0 - prev->time) / prev->tau);
                const double mult = std::exp(-1.0 / (prev->tau * sr));
                for (int k = 0; k < kQ; ++k) {
                    values[k] = float(cur);
                    cur = target + (cur - target) * mult;
                }
                fastDone = true;
            } else if (next && isRamp(next) && next->time >= tEnd) {
                double rt0;
                float rv0;
                startOf(next, prev, rt0, rv0);
                if (t0 >= rt0 && next->time > rt0) {
                    if (next->type == EventType::Linear) {
                        const double slope = (double(next->value) - double(rv0)) / (next->time - rt0);
                        double cur = double(rv0) + slope * (t0 - rt0);
                        const double step = slope / sr;
                        for (int k = 0; k < kQ; ++k) {
                            values[k] = float(cur);
                            cur += step;
                        }
                        fastDone = true;
                    } else if (next->type == EventType::Exponential && rv0 != 0.f && next->value != 0.f && (rv0 > 0) == (next->value > 0)) {
                        const double ratio = double(next->value) / double(rv0);
                        const double dur = next->time - rt0;
                        double cur = double(rv0) * std::pow(ratio, (t0 - rt0) / dur);
                        const double mult = std::pow(ratio, 1.0 / (dur * sr));
                        for (int k = 0; k < kQ; ++k) {
                            values[k] = float(cur);
                            cur *= mult;
                        }
                        fastDone = true;
                    }
                }
            }
        }
        if (!fastDone) {
            for (int k = 0; k < frames; ++k) {
                const double t = double(frame + k) / sr;
                while (next && next->time <= t) {
                    if (next->type == EventType::Target && !next->startKnown) {
                        next->startValue = valueOfEvent(prev, nullptr, next->time);
                        next->startKnown = true;
                    }
                    prev = next;
                    next = next->next;
                }
                float v;
                if (isRamp(next)) {
                    double rt0;
                    float rv0;
                    startOf(next, prev, rt0, rv0);
                    // Avant le départ de la rampe (courbe ou cible encore en cours) : l'évènement précédent continue.
                    v = t < rt0 ? (prev ? valueOfEvent(prev, nullptr, t) : value_)
                                : rampValue(next->type, rt0, rv0, next->time, next->value, t);
                } else {
                    v = prev ? valueOfEvent(prev, nullptr, t) : value_;
                }
                values[k] = v;
            }
        }
        value_ = values[frames - 1];
        varying_ = frames > 1;
    }

    if (hasInputs) {
        // Entrées audio : mélangées en mono puis ajoutées à la valeur propre (a-rate).
        float sum[kQ];
        std::memset(sum, 0, sizeof(sum));
        bool any = false;
        for (Connection* c = inputs; c; c = c->nextIn) {
            const Bus& b = c->src->outputBus[c->out];
            if (b.silent) continue;
            any = true;
            if (b.channels == 1) {
                for (int k = 0; k < kQ; ++k) sum[k] += b.ch[0][k];
            } else if (b.channels == 2) {
                for (int k = 0; k < kQ; ++k) sum[k] += 0.5f * (b.ch[0][k] + b.ch[1][k]);
            } else {
                Bus tmp;  // repli rare : premier canal
                for (int k = 0; k < kQ; ++k) sum[k] += b.ch[0][k];
            }
        }
        if (frames == 1) {
            // Paramètre k-rate : seule la première trame compte.
            values[0] += any ? sum[0] : 0.f;
        } else {
            if (!varying_) {
                for (int k = 1; k < kQ; ++k) values[k] = values[0];
            }
            if (any)
                for (int k = 0; k < kQ; ++k) values[k] += sum[k];
            varying_ = true;
        }
    }
    for (int k = 0; k < (varying_ ? kQ : 1); ++k) values[k] = std::min(maxValue, std::max(minValue, values[k]));
    return varying_;
}

}  // namespace pwa

namespace pwa {

VoiceStats gVoiceStats;

// 3.29.25 : le paramètre ne peut plus remonter après `t` (voir pwa.h). Sert à arrêter une voix dont l'enveloppe
// s'éteint vers 0 une fois sous −90 dB : sans entrée audio, et le dernier évènement programmé, déjà commencé, va à 0.
bool Param::fadingToZero(double t) const {
    if (inputs) return false;
    const ParamEvent* last = head_;
    if (!last) return value_ == 0.f;
    while (last->next) last = last->next;
    if (last->time > t) return false;
    switch (last->type) {
        case EventType::Target:
        case EventType::SetValue:
        case EventType::Linear:
        case EventType::Exponential:
            return last->value == 0.f;
        case EventType::Curve:
            return last->time + last->duration <= t && !last->curve.empty() && last->curve.back() == 0.f;
        default:
            return false;
    }
}

void Buffer::measureAudibleEnd() {
    constexpr float kFloor = 3.1622777e-5f;  // −90 dBFS
    int last = 0;
    for (const auto& d : data) {
        int i = int(d.size()) - 1;
        while (i >= last && std::fabs(d[size_t(i)]) < kFloor) --i;
        last = std::max(last, i + 1);
    }
    audibleEnd = std::min(length, last + 64);  // marge : l'interpolation lit une trame plus loin
}

}  // namespace pwa
