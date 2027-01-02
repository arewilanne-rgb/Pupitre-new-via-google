// 3.30.0 : Pool de threads DSP léger pour évaluer en parallèle les voix indépendantes (VoiceNode / BufferSourceNode)
// sans allocation mémoire sur le fil temps réel.
#pragma once

#include <algorithm>
#include <atomic>
#include <cerrno>
#include <memory>
#include <semaphore.h>
#include <thread>
#include <vector>

#include "pwa.h"

namespace pwa {

class DspWorkerPool {
public:
    explicit DspWorkerPool(int numWorkers = 0) {
        int hw = int(std::thread::hardware_concurrency());
        if (numWorkers <= 0) numWorkers = std::max(1, std::min(3, hw > 1 ? hw - 1 : 1));
        wakes_ = std::make_unique<sem_t[]>(size_t(numWorkers));
        for (int i = 0; i < numWorkers; ++i) sem_init(&wakes_[size_t(i)], 0, 0);
        workers_.reserve(size_t(numWorkers));
        for (int i = 0; i < numWorkers; ++i) {
            workers_.emplace_back([this, i]() { workerLoop(i); });
        }
    }

    ~DspWorkerPool() {
        stop_.store(true, std::memory_order_release);
        for (size_t i = 0; i < workers_.size(); ++i) sem_post(&wakes_[i]);
        for (auto& t : workers_) {
            if (t.joinable()) t.join();
        }
        for (size_t i = 0; i < workers_.size(); ++i) sem_destroy(&wakes_[i]);
    }

    DspWorkerPool(const DspWorkerPool&) = delete;
    DspWorkerPool& operator=(const DspWorkerPool&) = delete;

    // Exécute `count` nœuds sources indépendants en parallèle (fil appelant + workers), zéro verrou sur le fil audio.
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
        std::atomic_thread_fence(std::memory_order_release);
        for (size_t i = 0; i < workers_.size(); ++i) sem_post(&wakes_[i]);

        // Le fil appelant participe également au traitement pour une latence minimale.
        drainWork();

        // Barrière hybride : attente active courte (pause/yield CPU) puis yield OS.
        int spin = 0;
        while (activeWorkers_.load(std::memory_order_acquire) > 0) {
            if (++spin < 256) {
#if defined(__aarch64__)
                asm volatile("yield" ::: "memory");
#elif defined(__x86_64__) || defined(__i386__)
                __builtin_ia32_pause();
#else
                std::this_thread::yield();
#endif
            } else {
                std::this_thread::yield();
            }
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

    void workerLoop(int id) {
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
        sem_t& myWake = wakes_[size_t(id)];
        for (;;) {
            while (sem_wait(&myWake) != 0) {
                if (errno != EINTR) return;
            }
            if (stop_.load(std::memory_order_acquire)) return;
            std::atomic_thread_fence(std::memory_order_acquire);
            drainWork();
            activeWorkers_.fetch_sub(1, std::memory_order_release);
        }
    }

    std::unique_ptr<sem_t[]> wakes_;
    std::vector<std::thread> workers_;
    Node* const* nodes_ = nullptr;
    int count_ = 0;
    int64_t frame_ = 0;
    std::atomic<bool> stop_{false};
    std::atomic<int> nextIdx_{0};
    std::atomic<int> activeWorkers_{0};
};

}  // namespace pwa
