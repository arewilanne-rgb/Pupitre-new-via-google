// 3.30.0 : Pool de threads DSP léger pour évaluer en parallèle les voix indépendantes (VoiceNode / BufferSourceNode)
// sans allocation mémoire sur le fil temps réel.
#pragma once

#include <algorithm>
#include <atomic>
#include <condition_variable>
#include <mutex>
#include <thread>
#include <vector>

#include "pwa.h"

namespace pwa {

class DspWorkerPool {
public:
    explicit DspWorkerPool(int numWorkers = 0) {
        int hw = int(std::thread::hardware_concurrency());
        if (numWorkers <= 0) numWorkers = std::max(1, std::min(3, hw > 1 ? hw - 1 : 1));
        workers_.reserve(size_t(numWorkers));
        for (int i = 0; i < numWorkers; ++i) {
            workers_.emplace_back([this]() { workerLoop(); });
        }
    }

    ~DspWorkerPool() {
        {
            std::lock_guard<std::mutex> lk(mu_);
            stop_ = true;
            ++epoch_;
        }
        cv_.notify_all();
        for (auto& t : workers_) {
            if (t.joinable()) t.join();
        }
    }

    DspWorkerPool(const DspWorkerPool&) = delete;
    DspWorkerPool& operator=(const DspWorkerPool&) = delete;

    // Exécute `count` nœuds sources indépendants en parallèle (fil appelant + workers).
    void runSources(Node* const* nodes, int count, int64_t frame) {
        if (count <= 0) return;
        if (count < 24 || workers_.empty()) {
            for (int i = 0; i < count; ++i) nodes[i]->process(frame);
            return;
        }
        nodes_ = nodes;
        count_ = count;
        frame_ = frame;
        nextIdx_.store(0, std::memory_order_relaxed);
        activeWorkers_.store(int(workers_.size()), std::memory_order_relaxed);
        {
            std::lock_guard<std::mutex> lk(mu_);
            ++epoch_;
        }
        cv_.notify_all();

        // Le fil appelant participe également au traitement pour une latence minimale.
        drainWork();

        // Barrière d'attente active courte (quelques microsecondes par quantum).
        while (activeWorkers_.load(std::memory_order_acquire) > 0) {
            std::this_thread::yield();
        }
    }

    int workerCount() const { return int(workers_.size()); }

private:
    void drainWork() {
        for (;;) {
            const int i = nextIdx_.fetch_add(1, std::memory_order_relaxed);
            if (i >= count_) break;
            nodes_[i]->process(frame_);
        }
    }

    void workerLoop() {
#if defined(__aarch64__)
        uint64_t fpcr;
        asm volatile("mrs %0, fpcr" : "=r"(fpcr));
        fpcr |= (1ULL << 24);
        asm volatile("msr fpcr, %0" :: "r"(fpcr));
#elif defined(__SSE__) || defined(__x86_64__)
        unsigned int mxcsr = __builtin_ia32_stmxcsr();
        mxcsr |= 0x8040u;
        __builtin_ia32_ldmxcsr(mxcsr);
#endif
        uint64_t seen = 0;
        for (;;) {
            {
                std::unique_lock<std::mutex> lk(mu_);
                cv_.wait(lk, [this, seen]() { return stop_ || epoch_ != seen; });
                if (stop_) return;
                seen = epoch_;
            }
            drainWork();
            activeWorkers_.fetch_sub(1, std::memory_order_release);
        }
    }

    std::mutex mu_;
    std::condition_variable cv_;
    std::vector<std::thread> workers_;
    Node* const* nodes_ = nullptr;
    int count_ = 0;
    int64_t frame_ = 0;
    uint64_t epoch_ = 0;
    bool stop_ = false;
    std::atomic<int> nextIdx_{0};
    std::atomic<int> activeWorkers_{0};
};

}  // namespace pwa
