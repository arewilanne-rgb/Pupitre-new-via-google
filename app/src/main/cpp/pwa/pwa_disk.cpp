// 3.30.0 : décodeur WAV/FLAC natif C++ (dr_flac) + streaming Direct-From-Disk (DFD) + encodeur WAV 24 bits TPDF.
#define DR_FLAC_IMPLEMENTATION
#define DR_FLAC_NO_OGG
#include "dr_flac.h"

#include "pwa_disk.h"
#include "pwa.h"

#include <algorithm>
#include <semaphore.h>
#include <cerrno>
#include <cstring>
#include <fcntl.h>
#include <mutex>
#include <sys/resource.h>
#include <sys/stat.h>
#include <thread>
#include <unistd.h>

namespace pwa {

namespace {

inline uint16_t rdU16(const uint8_t* p) {
    return uint16_t(p[0]) | (uint16_t(p[1]) << 8);
}
inline uint32_t rdU32(const uint8_t* p) {
    return uint32_t(p[0]) | (uint32_t(p[1]) << 8) | (uint32_t(p[2]) << 16) | (uint32_t(p[3]) << 24);
}
inline float decodeSample(const uint8_t* p, int bitDepth, int audioFormat) {
    if (audioFormat == 3) {
        if (bitDepth == 32) {
            float v;
            std::memcpy(&v, p, 4);
            return v;
        }
        if (bitDepth == 64) {
            double v;
            std::memcpy(&v, p, 8);
            return float(v);
        }
        return 0.f;
    }
    if (bitDepth == 8) return (float(int(p[0]) - 128)) / 128.f;
    if (bitDepth == 16) {
        const int16_t s = int16_t(rdU16(p));
        return float(s) * (1.f / 32768.f);
    }
    if (bitDepth == 24) {
        int32_t s = int32_t(p[0]) | (int32_t(p[1]) << 8) | (int32_t(p[2]) << 16);
        if (s & 0x800000) s |= ~0xffffff;
        return float(s) * (1.f / 8388608.f);
    }
    if (bitDepth == 32) {
        const int32_t s = int32_t(rdU32(p));
        return float(double(s) * (1.0 / 2147483648.0));
    }
    return 0.f;
}

bool readAt(int fd, int64_t offset, void* dst, size_t count) {
    uint8_t* out = static_cast<uint8_t*>(dst);
    size_t done = 0;
    while (done < count) {
        const ssize_t n = ::pread(fd, out + done, count - done, off_t(offset + int64_t(done)));
        if (n <= 0) return false;
        done += size_t(n);
    }
    return true;
}

template <typename ReadFn>
bool parseWavHeaderGeneric(int64_t totalSize, ReadFn&& readFn, WavHeader& out) {
    out = WavHeader{};
    out.codec = AudioCodec::Wav;
    if (totalSize < 44) return false;
    uint8_t head[12];
    if (!readFn(0, head, 12)) return false;
    if (std::memcmp(head, "RIFF", 4) != 0 || std::memcmp(head + 8, "WAVE", 4) != 0) return false;
    const int64_t riffEnd = std::min<int64_t>(totalSize, int64_t(rdU32(head + 4)) + 8);
    int64_t p = 12;
    bool hasFmt = false, hasData = false;
    int chunks = 0;
    while (p + 8 <= riffEnd && ++chunks <= 1024) {
        uint8_t ch[8];
        if (!readFn(p, ch, 8)) return false;
        const uint32_t sz = rdU32(ch + 4);
        const int64_t at = p + 8;
        if (at + int64_t(sz) > riffEnd) break;
        if (std::memcmp(ch, "fmt ", 4) == 0 && sz >= 16) {
            uint8_t f[40];
            const size_t n = std::min<size_t>(sz, sizeof(f));
            if (!readFn(at, f, n)) return false;
            int fmtTag = rdU16(f);
            out.channels = rdU16(f + 2);
            out.sampleRate = int(rdU32(f + 4));
            out.blockAlign = rdU16(f + 12);
            out.bitDepth = rdU16(f + 14);
            if (fmtTag == 0xFFFE && n >= 26) {
                fmtTag = rdU16(f + 24);
            }
            out.audioFormat = fmtTag;
            hasFmt = true;
        } else if (std::memcmp(ch, "data", 4) == 0) {
            out.dataOffset = at;
            out.dataSize = int64_t(sz);
            hasData = true;
        } else if (std::memcmp(ch, "smpl", 4) == 0 && sz >= 36) {
            uint8_t s[60];
            const size_t n = std::min<size_t>(sz, sizeof(s));
            if (readFn(at, s, n)) {
                const uint32_t unity = rdU32(s + 12);
                const uint32_t frac = rdU32(s + 16);
                if (unity <= 127) out.rootNote = int(unity);
                if (frac > 0) out.pitchFractionCents = (double(frac) / 4294967296.0) * 100.0;
                if (n >= 60 && rdU32(s + 28) > 0) {
                    const int64_t ls = int64_t(rdU32(s + 44));
                    const int64_t le = int64_t(rdU32(s + 48)) + 1;
                    if (le > ls) {
                        out.loopStart = ls;
                        out.loopEnd = le;
                    }
                }
            }
        }
        p = at + int64_t(sz) + (sz & 1u);
    }
    if (!hasFmt || !hasData) return false;
    if (out.channels < 1 || out.channels > kMaxCh) return false;
    if (out.sampleRate < 8000 || out.sampleRate > 192000) return false;
    if (out.audioFormat != 1 && out.audioFormat != 3) return false;
    if (out.blockAlign < out.channels * (out.bitDepth / 8) || out.blockAlign <= 0) return false;
    out.totalFrames = out.dataSize / out.blockAlign;
    return out.totalFrames > 0;
}

class DiskPrefetchPool {
public:
    static constexpr int kWorkers = 2;
    static constexpr size_t kDirtyCap = 1024;
    static constexpr size_t kDirtyMask = kDirtyCap - 1;

    static DiskPrefetchPool& instance() {
        static DiskPrefetchPool pool;
        return pool;
    }

    void add(const std::shared_ptr<DiskStream>& s) {
        std::lock_guard<std::mutex> lk(mu_);
        int slot = -1;
        for (size_t i = 0; i < streams_.size(); ++i) {
            if (streams_[i].expired()) {
                streams_[i] = s;
                slot = int(i);
                break;
            }
        }
        if (slot < 0) {
            slot = int(streams_.size());
            streams_.push_back(s);
        }
        s->setStreamSlot(slot);
        if (!started_) {
            started_ = true;
            for (auto& w : workers_) w = std::thread([this]() { run(); });
        }
    }

    void notifySlot(int slot) {
        if (slot >= 0) {
            const uint64_t h = dirtyHead_.fetch_add(1, std::memory_order_acq_rel);
            const uint64_t t = dirtyTail_.load(std::memory_order_acquire);
            if (h - t < kDirtyCap) {
                dirtyRing_[h & kDirtyMask].store(slot + 1, std::memory_order_release);
            } else {
                dirtyOverflow_.store(true, std::memory_order_release);
            }
        } else {
            dirtyOverflow_.store(true, std::memory_order_release);
        }
        notifyWakeOnly();
    }

    void notify() {
        dirtyOverflow_.store(true, std::memory_order_release);
        notifyWakeOnly();
    }

    void notifyWakeOnly() {
        // Allow up to kWorkers pending wake-ups so both I/O threads can decode different streams in parallel.
        int w = pendingWakes_.load(std::memory_order_relaxed);
        while (w < kWorkers) {
            if (pendingWakes_.compare_exchange_weak(w, w + 1, std::memory_order_acq_rel)) {
                sem_post(&wake_);
                return;
            }
        }
    }

private:
    DiskPrefetchPool() { sem_init(&wake_, 0, 0); }
    ~DiskPrefetchPool() {
        {
            std::lock_guard<std::mutex> lk(mu_);
            stop_ = true;
        }
        for (int i = 0; i < kWorkers; ++i) sem_post(&wake_);
        for (auto& w : workers_) {
            if (w.joinable()) w.join();
        }
        sem_destroy(&wake_);
    }

    void run() {
        setpriority(PRIO_PROCESS, 0, -4);
        std::vector<std::shared_ptr<DiskStream>> live;
        std::vector<int> slots;
        for (;;) {
            live.clear();
            slots.clear();
            while (sem_wait(&wake_) != 0) { if (errno != EINTR) return; }
            pendingWakes_.fetch_sub(1, std::memory_order_acq_rel);
            {
                std::unique_lock<std::mutex> lk(mu_);
                if (stop_) return;
                const bool overflow = dirtyOverflow_.exchange(false, std::memory_order_acq_rel);
                const uint64_t h = dirtyHead_.load(std::memory_order_acquire);
                uint64_t t = dirtyTail_.load(std::memory_order_relaxed);
                while (t < h && slots.size() < kDirtyCap) {
                    const int val = dirtyRing_[t & kDirtyMask].exchange(0, std::memory_order_acq_rel);
                    if (val == 0) {
                        // Producer claimed index t but hasn't stored slot yet; mark overflow so nothing is missed.
                        dirtyOverflow_.store(true, std::memory_order_release);
                        break;
                    }
                    ++t;
                    slots.push_back(val - 1);
                }
                dirtyTail_.store(t, std::memory_order_release);
                if (overflow) {
                    live.reserve(streams_.size());
                    for (const auto& w : streams_) {
                        if (auto sp = w.lock()) {
                            if (sp->hasPending()) live.push_back(std::move(sp));
                        }
                    }
                } else {
                    live.reserve(slots.size());
                    for (int slot : slots) {
                        if (slot >= 0 && size_t(slot) < streams_.size()) {
                            if (auto sp = streams_[size_t(slot)].lock()) {
                                if (sp->hasPending()) live.push_back(std::move(sp));
                            }
                        }
                    }
                }
            }
            for (auto& s : live) s->servicePrefetch();
        }
    }

    std::mutex mu_;
    sem_t wake_;
    std::vector<std::weak_ptr<DiskStream>> streams_;
    std::atomic<int> dirtyRing_[kDirtyCap]{};
    std::atomic<uint64_t> dirtyHead_{0};
    std::atomic<uint64_t> dirtyTail_{0};
    std::atomic<bool> dirtyOverflow_{false};
    std::atomic<int> pendingWakes_{0};
    bool started_ = false;
    bool stop_ = false;
    std::thread workers_[kWorkers];
};

int decodeFlacChunk(drflac* flac, int channels, int64_t startFrame, int frameCount,
                    float* const* dstChannels, std::vector<float>& scratch) {
    if (!flac || startFrame < 0 || frameCount <= 0) return 0;
    if (flac->currentPCMFrame != drflac_uint64(startFrame)) {
        if (!drflac_seek_to_pcm_frame(flac, drflac_uint64(startFrame))) return 0;
    }
    const size_t needed = size_t(frameCount) * size_t(channels);
    if (scratch.size() < needed) scratch.resize(needed);
    const drflac_uint64 got = drflac_read_pcm_frames_f32(flac, drflac_uint64(frameCount), scratch.data());
    const int n = int(got);
    for (int i = 0; i < n; ++i) {
        const float* f = scratch.data() + size_t(i) * size_t(channels);
        for (int c = 0; c < channels; ++c) dstChannels[c][i] = f[c];
    }
    return n;
}

int decodeWavChunkFromFdScratch(int fd, const WavHeader& hdr, int64_t startFrame, int frameCount,
                                float* const* dstChannels, std::vector<uint8_t>& scratch) {
    if (fd < 0 || startFrame < 0 || frameCount <= 0 || startFrame >= hdr.totalFrames) return 0;
    const int avail = int(std::min<int64_t>(frameCount, hdr.totalFrames - startFrame));
    const size_t bytes = size_t(avail) * size_t(hdr.blockAlign);
    if (scratch.size() < bytes) scratch.resize(bytes);
    if (!readAt(fd, hdr.dataOffset + startFrame * hdr.blockAlign, scratch.data(), bytes)) return 0;
    WavHeader sub = hdr;
    sub.totalFrames = avail;
    return decodeWavChunkFromBytes(scratch.data(), bytes, sub, 0, avail, dstChannels);
}

}  // namespace

bool parseWavHeaderBytes(const uint8_t* bytes, size_t size, WavHeader& out) {
    if (!bytes) return false;
    return parseWavHeaderGeneric(int64_t(size), [bytes, size](int64_t off, void* dst, size_t n) {
        if (off < 0 || size_t(off) + n > size) return false;
        std::memcpy(dst, bytes + off, n);
        return true;
    }, out);
}

bool parseWavHeaderFd(int fd, int64_t fileSize, WavHeader& out) {
    if (fd < 0) return false;
    return parseWavHeaderGeneric(fileSize, [fd](int64_t off, void* dst, size_t n) {
        return readAt(fd, off, dst, n);
    }, out);
}

int decodeWavChunkFromBytes(const uint8_t* dataBytes, size_t dataSize, const WavHeader& hdr,
                            int64_t startFrame, int frameCount, float* const* dstChannels) {
    if (!dataBytes || startFrame < 0 || frameCount <= 0 || startFrame >= hdr.totalFrames) return 0;
    const int avail = int(std::min<int64_t>(frameCount, hdr.totalFrames - startFrame));
    const int bps = hdr.bitDepth / 8;
    const size_t baseOff = size_t(startFrame) * size_t(hdr.blockAlign);
    const size_t needed = size_t(avail) * size_t(hdr.blockAlign);
    if (baseOff + needed > dataSize) return 0;
    const uint8_t* src = dataBytes + baseOff;
    const int chs = hdr.channels;
    if (hdr.audioFormat == 1 && hdr.bitDepth == 16 && hdr.blockAlign == chs * 2) {
        constexpr float kInv16 = 1.f / 32768.f;
        for (int i = 0; i < avail; ++i) {
            const uint8_t* f = src + size_t(i) * size_t(chs * 2);
            for (int c = 0; c < chs; ++c) {
                dstChannels[c][i] = float(int16_t(rdU16(f + c * 2))) * kInv16;
            }
        }
        return avail;
    }
    for (int i = 0; i < avail; ++i) {
        const uint8_t* f = src + size_t(i) * size_t(hdr.blockAlign);
        for (int c = 0; c < chs; ++c) {
            dstChannels[c][i] = decodeSample(f + c * bps, hdr.bitDepth, hdr.audioFormat);
        }
    }
    return avail;
}

int decodeWavChunkFromFd(int fd, const WavHeader& hdr,
                         int64_t startFrame, int frameCount, float* const* dstChannels) {
    if (fd < 0 || startFrame < 0 || frameCount <= 0 || startFrame >= hdr.totalFrames) return 0;
    const int avail = int(std::min<int64_t>(frameCount, hdr.totalFrames - startFrame));
    const size_t bytes = size_t(avail) * size_t(hdr.blockAlign);
    std::vector<uint8_t> raw(bytes);
    if (!readAt(fd, hdr.dataOffset + startFrame * hdr.blockAlign, raw.data(), bytes)) return 0;
    WavHeader sub = hdr;
    sub.totalFrames = avail;
    return decodeWavChunkFromBytes(raw.data(), raw.size(), sub, 0, avail, dstChannels);
}

// ---------------------------------------------------------------------------------------------------------------
// DiskStream (DFD WAV + FLAC)

void DiskStream::initPages() {
    for (int i = 0; i < kNumPages; ++i) {
        pages_[i].ch.assign(size_t(hdr_.channels), std::vector<float>(size_t(kPageFrames), 0.f));
    }
    if (flac_) flacScratch_.resize(size_t(kPageFrames) * size_t(hdr_.channels));
    else if (fd_ >= 0) wavScratch_.resize(size_t(kPageFrames) * size_t(hdr_.blockAlign));
    if (preloadFrames_ < hdr_.totalFrames) loadPageSync(0);
}

DiskStream::DiskStream(int fd, const WavHeader& hdr, int preloadFrames)
    : fd_(fd), flac_(nullptr), hdr_(hdr), preloadFrames_(preloadFrames) {
    initPages();
}

DiskStream::DiskStream(void* flac, const WavHeader& hdr, int preloadFrames)
    : fd_(-1), flac_(flac), hdr_(hdr), preloadFrames_(preloadFrames) {
    initPages();
}

DiskStream::~DiskStream() {
    if (flac_) drflac_close(static_cast<drflac*>(flac_));
    if (fd_ >= 0) ::close(fd_);
}

void DiskStream::requestPage(int pageIdx) const {
    if (pageIdx < 0 || int64_t(preloadFrames_) + int64_t(pageIdx) * kPageFrames >= hdr_.totalFrames) return;
    for (int i = 0; i < kNumPages; ++i) {
        if (pages_[i].pageIndex.load(std::memory_order_acquire) == pageIdx) return;
    }
    // Several voices can share the same stream at different cursors.
    const int key = pageIdx + 1;
    for (auto& slot : requests_) if (slot.load(std::memory_order_acquire) == key) return;
    for (auto& slot : requests_) {
        int free = 0;
        if (slot.compare_exchange_strong(free, key, std::memory_order_acq_rel)) {
            pendingHint_.store(true, std::memory_order_release);
            DiskPrefetchPool::instance().notifySlot(streamSlot());
            return;
        }
        if (free == key) {
            pendingHint_.store(true, std::memory_order_release);
            DiskPrefetchPool::instance().notifySlot(streamSlot());
            return;
        }
    }
}

bool DiskStream::readWindow(Window& window, int start, int frames) {
    if (start < 0 || start >= hdr_.totalFrames || frames <= 0) return false;
    frames = int(std::min<int64_t>(frames, hdr_.totalFrames - start));
    window.channels.assign(size_t(hdr_.channels), std::vector<float>(size_t(frames)));
    float* dst[kMaxCh] = {};
    for (int c = 0; c < hdr_.channels; ++c) dst[c] = window.channels[size_t(c)].data();
    const int read = flac_
        ? decodeFlacChunk(static_cast<drflac*>(flac_), hdr_.channels, start, frames, dst, flacScratch_)
        : decodeWavChunkFromFdScratch(fd_, hdr_, start, frames, dst, wavScratch_);
    if (read != frames) return false;
    window.start = start;
    window.frames = frames;
    return true;
}

// Command thread only. Match the JS calibration window without decoding a long file.
bool DiskStream::analyzeHead(Analysis& result, bool levels) {
    Window w;
    const int sr = hdr_.sampleRate;
    const int limit = int(std::lround(sr*.25));
    if (!readWindow(w,0,levels ? sr : limit)) return false;
    int first = -1, start = -1, end = -1;
    for (int i=0; i<w.frames; ++i) {
        double a=0;
        for (const auto& ch:w.channels) a=std::max(a,std::abs(double(ch[i])));
        if (i<limit && first<0 && a>0.00003981071705535) first=i;
        if (a>=0.00316227766016838) { if (start<0) start=i; end=i; }
    }
    if (first>std::lround(.003*sr)) result.trim=first-int(std::lround(.0015*sr));
    if (!levels || start<0) return true;
    const int block=int(std::lround(.02*sr));
    std::vector<double> peaks;
    double sum=0, peak=0;
    for (int i=start; i<=end; ++i) {
        for (const auto& ch:w.channels) {
            double v=ch[i];
            if (!std::isfinite(v)) return false;
            sum+=v*v;peak=std::max(peak,std::abs(v));
        }
        if ((i-start+1)%block==0 || i==end) { peaks.push_back(peak);peak=0; }
    }
    std::sort(peaks.begin(),peaks.end());
    result.peak=peaks.back();
    result.peak98=peaks[size_t(std::ceil(peaks.size()*.98))-1];
    result.rms=std::sqrt(sum/((end-start+1)*hdr_.channels));
    return true;
}

bool DiskStream::preparePlayback(int offset, int loopStart, int loopEnd, int fade, bool linear) {
    if (offset < 0 || offset >= hdr_.totalFrames) return false;
    if (offset > preloadFrames_ / 2 &&
        !readWindow(offsetHead_, std::max(0, offset - 2), preloadFrames_ + 4)) return false;
    if (fade == 0) return true;
    if (loopStart < 0 || loopEnd > hdr_.totalFrames || loopEnd <= loopStart ||
        fade < 2 || fade > (loopEnd-loopStart)/2 || fade > hdr_.sampleRate/8) return false;
    if (!readWindow(loopHead_, std::max(0, loopStart + fade - 2), preloadFrames_ + 4)) return false;
    Window incoming;
    if (!readWindow(incoming, loopStart, fade) || !readWindow(seam_, loopEnd - fade, fade)) return false;
    double xy = 0, xx = 0, yy = 0;
    for (int c = 0; c < hdr_.channels; ++c) for (int i = 0; i < fade; i += std::max(1, fade / 512)) {
        const float a = seam_.channels[c][i], b = incoming.channels[c][i];
        xy += a * b;
        xx += a * a;
        yy += b * b;
    }
    const double rho = xx * yy > 1e-18 ? std::clamp(xy / std::sqrt(xx * yy), 0.0, 1.0) : 0.0;
    for (int i = 0; i < fade; ++i) {
        const double t = double(i) / (fade - 1);
        const double a = linear ? 1 - t : std::cos(t * 1.5707963267948966);
        const double b = linear ? t : std::sin(t * 1.5707963267948966);
        const double n = linear ? 1 : std::sqrt(1 + 2 * rho * a * b);
        for (int c = 0; c < hdr_.channels; ++c)
            seam_.channels[c][i] = float((seam_.channels[c][i] * a + incoming.channels[c][i] * b) / n);
    }
    return true;
}

float DiskStream::sampleAt(int ch, int frame) const {
    if (frame < 0 || frame >= int(hdr_.totalFrames) || ch < 0 || ch >= hdr_.channels) return 0.f;
    if (seam_.contains(frame)) {
        if (frame >= seam_.start + seam_.frames / 2 && loopHead_.frames > 0) {
            const int next = loopHead_.start + loopHead_.frames - preloadFrames_;
            if (next >= 0) requestPage(next / kPageFrames);
        }
        return seam_.channels[ch][frame - seam_.start];
    }
    for (const Window* head : {&offsetHead_, &loopHead_}) {
        if (!head->contains(frame)) continue;
        if (frame >= head->start + head->frames / 3) {
            const int next = head->start + head->frames - preloadFrames_;
            if (next >= 0) requestPage(next / kPageFrames);
        }
        return head->channels[ch][frame - head->start];
    }
    const int relative = frame - preloadFrames_;
    if (relative < 0) return 0.f;
    const int pageIdx = relative / kPageFrames;
    const int offset = relative % kPageFrames;
    for (auto& page : pages_) {
        if (page.pageIndex.load(std::memory_order_acquire) != pageIdx) continue;
        int readers = page.readers.load(std::memory_order_relaxed);
        if (readers < 0 || !page.readers.compare_exchange_strong(readers, readers + 1, std::memory_order_acquire)) continue;
        const bool matches = page.pageIndex.load(std::memory_order_relaxed) == pageIdx;
        const float value = matches ? page.ch[size_t(ch)][size_t(offset)] : 0.f;
        if (matches) page.stamp.store(clock_.fetch_add(1, std::memory_order_relaxed), std::memory_order_relaxed);
        page.readers.fetch_sub(1, std::memory_order_release);
        if (!matches) continue;
        hits_.fetch_add(1, std::memory_order_relaxed);
        if (offset > kPageFrames / 3) requestPage(pageIdx + 1);
        return value;
    }
    misses_.fetch_add(1, std::memory_order_relaxed);
    requestPage(pageIdx);
    return 0.f;
}

void DiskStream::readSpan(int ch, int startFrame, int count, float* dst, const float* ramData, int ramSize) const {
    if (count <= 0) return;
    if (ch < 0 || ch >= hdr_.channels) {
        std::memset(dst, 0, sizeof(float) * size_t(count));
        return;
    }
    const int total = int(hdr_.totalFrames);
    int pos = 0;
    while (pos < count) {
        const int frame = startFrame + pos;
        if (frame < 0) {
            const int n = std::min(count - pos, -frame);
            std::memset(dst + pos, 0, sizeof(float) * size_t(n));
            pos += n;
            continue;
        }
        if (frame >= total) {
            std::memset(dst + pos, 0, sizeof(float) * size_t(count - pos));
            break;
        }
        int remain = std::min(count - pos, total - frame);
        if (seam_.contains(frame)) {
            const int off = frame - seam_.start;
            const int n = std::min(remain, seam_.frames - off);
            std::memcpy(dst + pos, seam_.channels[size_t(ch)].data() + off, sizeof(float) * size_t(n));
            if (frame + n - 1 >= seam_.start + seam_.frames / 2 && loopHead_.frames > 0) {
                const int next = loopHead_.start + loopHead_.frames - preloadFrames_;
                if (next >= 0) requestPage(next / kPageFrames);
            }
            pos += n;
            continue;
        }
        if (seam_.frames > 0 && seam_.start > frame) {
            remain = std::min(remain, seam_.start - frame);
        }
        if (ramData && frame < ramSize) {
            const int n = std::min(remain, ramSize - frame);
            std::memcpy(dst + pos, ramData + frame, sizeof(float) * size_t(n));
            if (ch == 0 && frame + n - 1 >= preloadFrames_ / 4) requestPage(0);
            pos += n;
            continue;
        }
        bool matchedHead = false;
        for (const Window* head : {&offsetHead_, &loopHead_}) {
            if (head->contains(frame)) {
                const int off = frame - head->start;
                const int n = std::min(remain, head->frames - off);
                std::memcpy(dst + pos, head->channels[size_t(ch)].data() + off, sizeof(float) * size_t(n));
                if (frame + n - 1 >= head->start + head->frames / 3) {
                    const int next = head->start + head->frames - preloadFrames_;
                    if (next >= 0) requestPage(next / kPageFrames);
                }
                pos += n;
                matchedHead = true;
                break;
            }
            if (head->frames > 0 && head->start > frame) {
                remain = std::min(remain, head->start - frame);
            }
        }
        if (matchedHead) continue;
        const int relative = frame - preloadFrames_;
        if (relative < 0) {
            const int n = std::min(remain, -relative);
            std::memset(dst + pos, 0, sizeof(float) * size_t(n));
            pos += n;
            continue;
        }
        const int pageIdx = relative / kPageFrames;
        const int offset = relative % kPageFrames;
        const int n = std::min(remain, kPageFrames - offset);
        bool hit = false;
        for (auto& page : pages_) {
            if (page.pageIndex.load(std::memory_order_acquire) != pageIdx) continue;
            int readers = page.readers.load(std::memory_order_relaxed);
            if (readers < 0 || !page.readers.compare_exchange_strong(readers, readers + 1, std::memory_order_acquire)) continue;
            const bool matches = page.pageIndex.load(std::memory_order_relaxed) == pageIdx;
            if (matches) {
                std::memcpy(dst + pos, page.ch[size_t(ch)].data() + offset, sizeof(float) * size_t(n));
                page.stamp.store(clock_.fetch_add(1, std::memory_order_relaxed), std::memory_order_relaxed);
            }
            page.readers.fetch_sub(1, std::memory_order_release);
            if (!matches) continue;
            hits_.fetch_add(1, std::memory_order_relaxed);
            if (offset + n - 1 > kPageFrames / 3) requestPage(pageIdx + 1);
            hit = true;
            break;
        }
        if (!hit) {
            std::memset(dst + pos, 0, sizeof(float) * size_t(n));
            misses_.fetch_add(1, std::memory_order_relaxed);
            requestPage(pageIdx);
        }
        pos += n;
    }
}

void DiskStream::loadPageSync(int pageIdx) {
    if ((fd_ < 0 && !flac_) || pageIdx < 0 || int64_t(preloadFrames_) + int64_t(pageIdx) * kPageFrames >= hdr_.totalFrames) return;
    for (int i = 0; i < kNumPages; ++i) {
        if (pages_[i].pageIndex.load(std::memory_order_acquire) == pageIdx) return;
    }
    int victim = -1;
    uint64_t oldest = UINT64_MAX;
    for (int i = 0; i < kNumPages; ++i) {
        if (pages_[i].readers.load(std::memory_order_relaxed) != 0) continue;
        if (pages_[i].pageIndex.load(std::memory_order_relaxed) < 0) {
            victim = i;
            break;
        }
        const uint64_t st = pages_[i].stamp.load(std::memory_order_relaxed);
        if (st < oldest) {
            oldest = st;
            victim = i;
        }
    }
    int noReaders = 0;
    if (victim < 0 || !pages_[victim].readers.compare_exchange_strong(noReaders, -1, std::memory_order_acquire)) {
        requestPage(pageIdx);
        return;
    }
    pages_[victim].pageIndex.store(-1, std::memory_order_release);
    float* ptrs[kMaxCh] = {};
    for (int c = 0; c < hdr_.channels; ++c) {
        std::fill(pages_[victim].ch[size_t(c)].begin(), pages_[victim].ch[size_t(c)].end(), 0.f);
        ptrs[c] = pages_[victim].ch[size_t(c)].data();
    }
    const int64_t startFrame = int64_t(preloadFrames_) + int64_t(pageIdx) * kPageFrames;
    const int expected = int(std::min<int64_t>(kPageFrames, hdr_.totalFrames - startFrame));
    const int got = flac_ ? decodeFlacChunk(static_cast<drflac*>(flac_), hdr_.channels, startFrame, expected, ptrs, flacScratch_)
                          : decodeWavChunkFromFdScratch(fd_, hdr_, startFrame, expected, ptrs, wavScratch_);
    if (got != expected) {
        pages_[victim].readers.store(0, std::memory_order_release);
        return; // Never publish a failed read as a valid silence-filled page.
    }
    pages_[victim].stamp.store(clock_.fetch_add(1, std::memory_order_relaxed), std::memory_order_relaxed);
    pages_[victim].pageIndex.store(pageIdx, std::memory_order_release);
    pages_[victim].readers.store(0, std::memory_order_release);
}

void DiskStream::servicePrefetch() {
    if (servicing_.exchange(true, std::memory_order_seq_cst)) return;
    struct ServicingGuard {
        std::atomic<bool>& flag;
        ~ServicingGuard() { flag.store(false, std::memory_order_seq_cst); }
    };
    {
        ServicingGuard guard{servicing_};
        pendingHint_.store(false, std::memory_order_seq_cst);
        for (auto& slot : requests_) {
            const int request = slot.exchange(0, std::memory_order_acq_rel);
            if (request) loadPageSync(request - 1);
        }
    }
    for (const auto& slot : requests_) {
        if (slot.load(std::memory_order_seq_cst) != 0) {
            pendingHint_.store(true, std::memory_order_release);
            DiskPrefetchPool::instance().notifySlot(streamSlot());
            break;
        }
    }
}

void registerDiskStream(const std::shared_ptr<DiskStream>& stream) {
    if (stream) DiskPrefetchPool::instance().add(stream);
}

void notifyDiskPrefetch() {
    DiskPrefetchPool::instance().notify();
}

// ---------------------------------------------------------------------------------------------------------------
// Chargeurs de Buffer natifs C++ (WAV + FLAC)

Buffer* loadBufferFromWavBytes(const uint8_t* bytes, size_t size, WavHeader* outHdr) {
    WavHeader hdr;
    if (!parseWavHeaderBytes(bytes, size, hdr)) return nullptr;
    if (hdr.totalFrames > 16 * 1024 * 1024) return nullptr;
    auto* b = new Buffer();
    b->channels = hdr.channels;
    b->length = int(hdr.totalFrames);
    b->sampleRate = double(hdr.sampleRate);
    b->data.assign(size_t(hdr.channels), std::vector<float>(size_t(b->length), 0.f));
    float* ptrs[kMaxCh] = {};
    for (int c = 0; c < hdr.channels; ++c) ptrs[c] = b->data[size_t(c)].data();
    const int decoded = decodeWavChunkFromBytes(bytes + hdr.dataOffset, size - size_t(hdr.dataOffset), hdr, 0, b->length, ptrs);
    if (decoded <= 0) {
        delete b;
        return nullptr;
    }
    b->completedChannels = hdr.channels;
    b->measureAudibleEnd();
    if (outHdr) *outHdr = hdr;
    return b;
}

Buffer* loadBufferFromWavFile(const std::string& path, bool allowDfd, WavHeader* outHdr, int preloadMs) {
    const int fd = ::open(path.c_str(), O_RDONLY);
    if (fd < 0) return nullptr;
    struct stat st{};
    if (::fstat(fd, &st) != 0 || st.st_size < 44) {
        ::close(fd);
        return nullptr;
    }
    WavHeader hdr;
    if (!parseWavHeaderFd(fd, int64_t(st.st_size), hdr)) {
        ::close(fd);
        return nullptr;
    }
    if (hdr.totalFrames > 64 * 1024 * 1024) {
        ::close(fd);
        return nullptr;
    }
    const int attack = DiskStream::attackFrames(hdr.sampleRate, preloadMs);
    const bool useDfd = allowDfd && hdr.totalFrames > attack;
    const int ramFrames = useDfd ? attack : int(hdr.totalFrames);
    auto* b = new Buffer();
    b->channels = hdr.channels;
    b->length = int(hdr.totalFrames);
    b->sampleRate = double(hdr.sampleRate);
    b->data.assign(size_t(hdr.channels), std::vector<float>(size_t(ramFrames), 0.f));
    float* ptrs[kMaxCh] = {};
    for (int c = 0; c < hdr.channels; ++c) ptrs[c] = b->data[size_t(c)].data();
    const int decoded = decodeWavChunkFromFd(fd, hdr, 0, ramFrames, ptrs);
    if (decoded <= 0) {
        ::close(fd);
        delete b;
        return nullptr;
    }
    b->completedChannels = hdr.channels;
    if (useDfd) {
        b->diskStream = std::make_shared<DiskStream>(fd, hdr, ramFrames);
        registerDiskStream(b->diskStream);
        b->audibleEnd = b->length;
    } else {
        ::close(fd);
        b->measureAudibleEnd();
    }
    if (outHdr) *outHdr = hdr;
    return b;
}

Buffer* loadBufferFromFlacBytes(const uint8_t* bytes, size_t size, WavHeader* outHdr) {
    if (!bytes || size < 42) return nullptr;
    drflac* flac = drflac_open_memory(bytes, size, nullptr);
    if (!flac) return nullptr;
    if (flac->channels < 1 || flac->channels > kMaxCh || flac->sampleRate < 8000 || flac->sampleRate > 192000 ||
        flac->totalPCMFrameCount == 0 || flac->totalPCMFrameCount > 16 * 1024 * 1024) {
        drflac_close(flac);
        return nullptr;
    }
    WavHeader hdr{};
    hdr.codec = AudioCodec::Flac;
    hdr.channels = int(flac->channels);
    hdr.sampleRate = int(flac->sampleRate);
    hdr.bitDepth = int(flac->bitsPerSample);
    hdr.totalFrames = int64_t(flac->totalPCMFrameCount);

    auto* b = new Buffer();
    b->channels = hdr.channels;
    b->length = int(hdr.totalFrames);
    b->sampleRate = double(hdr.sampleRate);
    b->data.assign(size_t(hdr.channels), std::vector<float>(size_t(b->length), 0.f));
    std::vector<float> tmp(size_t(b->length) * size_t(hdr.channels));
    const drflac_uint64 got = drflac_read_pcm_frames_f32(flac, flac->totalPCMFrameCount, tmp.data());
    drflac_close(flac);
    if (got == 0) {
        delete b;
        return nullptr;
    }
    b->length = int(got);
    hdr.totalFrames = int64_t(got);
    for (int i = 0; i < b->length; ++i) {
        const float* f = tmp.data() + size_t(i) * size_t(hdr.channels);
        for (int c = 0; c < hdr.channels; ++c) b->data[size_t(c)][size_t(i)] = f[c];
    }
    b->completedChannels = hdr.channels;
    b->measureAudibleEnd();
    if (outHdr) *outHdr = hdr;
    return b;
}

Buffer* loadBufferFromFlacFile(const std::string& path, bool allowDfd, WavHeader* outHdr, int preloadMs) {
    drflac* flac = drflac_open_file(path.c_str(), nullptr);
    if (!flac) return nullptr;
    if (flac->channels < 1 || flac->channels > kMaxCh || flac->sampleRate < 8000 || flac->sampleRate > 192000 ||
        flac->totalPCMFrameCount == 0 || flac->totalPCMFrameCount > 64 * 1024 * 1024) {
        drflac_close(flac);
        return nullptr;
    }
    WavHeader hdr{};
    hdr.codec = AudioCodec::Flac;
    hdr.channels = int(flac->channels);
    hdr.sampleRate = int(flac->sampleRate);
    hdr.bitDepth = int(flac->bitsPerSample);
    hdr.totalFrames = int64_t(flac->totalPCMFrameCount);

    const int attack = DiskStream::attackFrames(hdr.sampleRate, preloadMs);
    const bool useDfd = allowDfd && hdr.totalFrames > attack;
    const int ramFrames = useDfd ? attack : int(hdr.totalFrames);

    auto* b = new Buffer();
    b->channels = hdr.channels;
    b->length = int(hdr.totalFrames);
    b->sampleRate = double(hdr.sampleRate);
    b->data.assign(size_t(hdr.channels), std::vector<float>(size_t(ramFrames), 0.f));
    std::vector<float> tmp(size_t(ramFrames) * size_t(hdr.channels));
    const drflac_uint64 got = drflac_read_pcm_frames_f32(flac, drflac_uint64(ramFrames), tmp.data());
    if (got == 0) {
        drflac_close(flac);
        delete b;
        return nullptr;
    }
    const int n = int(got);
    for (int i = 0; i < n; ++i) {
        const float* f = tmp.data() + size_t(i) * size_t(hdr.channels);
        for (int c = 0; c < hdr.channels; ++c) b->data[size_t(c)][size_t(i)] = f[c];
    }
    b->completedChannels = hdr.channels;
    if (useDfd) {
        // flac appartient désormais au DiskStream pour le streaming DFD arrière-plan.
        b->diskStream = std::make_shared<DiskStream>(flac, hdr, ramFrames);
        registerDiskStream(b->diskStream);
        b->audibleEnd = b->length;
    } else {
        drflac_close(flac);
        b->length = n;
        hdr.totalFrames = n;
        b->measureAudibleEnd();
    }
    if (outHdr) *outHdr = hdr;
    return b;
}

Buffer* loadBufferFromAudioBytes(const uint8_t* bytes, size_t size, WavHeader* outHdr) {
    if (!bytes || size < 12) return nullptr;
    if (std::memcmp(bytes, "fLaC", 4) == 0) return loadBufferFromFlacBytes(bytes, size, outHdr);
    if (std::memcmp(bytes, "RIFF", 4) == 0) return loadBufferFromWavBytes(bytes, size, outHdr);
    return nullptr;
}

Buffer* loadBufferFromAudioFile(const std::string& path, bool allowDfd, WavHeader* outHdr, int preloadMs) {
    const int fd = ::open(path.c_str(), O_RDONLY);
    if (fd < 0) return nullptr;
    uint8_t magic[4] = {};
    const ssize_t got = ::pread(fd, magic, 4, 0);
    ::close(fd);
    if (got < 4) return nullptr;
    if (std::memcmp(magic, "fLaC", 4) == 0) return loadBufferFromFlacFile(path, allowDfd, outHdr, preloadMs);
    if (std::memcmp(magic, "RIFF", 4) == 0) return loadBufferFromWavFile(path, allowDfd, outHdr, preloadMs);
    return nullptr;
}

// ---------------------------------------------------------------------------------------------------------------
// Encodeur WAV 24 bits PCM avec dithering TPDF (export studio C++)

std::vector<uint8_t> encodeWav24Stereo(const float* interleaved, int frames, int sampleRate, bool tpdfDither) {
    if (!interleaved || frames <= 0 || sampleRate <= 0) return {};
    const uint32_t dataBytes = uint32_t(frames) * 2u * 3u;
    std::vector<uint8_t> out(44 + dataBytes, 0);
    auto wr16 = [&](size_t p, uint16_t v) { std::memcpy(out.data() + p, &v, 2); };
    auto wr32 = [&](size_t p, uint32_t v) { std::memcpy(out.data() + p, &v, 4); };
    std::memcpy(out.data(), "RIFF", 4);
    wr32(4, 36 + dataBytes);
    std::memcpy(out.data() + 8, "WAVEfmt ", 8);
    wr32(16, 16);
    wr16(20, 1);  // PCM
    wr16(22, 2);  // Stereo
    wr32(24, uint32_t(sampleRate));
    wr32(28, uint32_t(sampleRate * 6));
    wr16(32, 6);
    wr16(34, 24);
    std::memcpy(out.data() + 36, "data", 4);
    wr32(40, dataBytes);

    uint64_t rng = 0x9E3779B97F4A7C15ULL;
    auto nextUniform = [&]() -> double {
        rng ^= rng >> 12;
        rng ^= rng << 25;
        rng ^= rng >> 27;
        return double((rng * 0x2545F4914F6CDD1DULL) >> 11) * (1.0 / 9007199254740992.0);
    };
    uint8_t* dst = out.data() + 44;
    const int totalSamples = frames * 2;
    for (int i = 0; i < totalSamples; ++i) {
        double s = std::isfinite(interleaved[i]) ? double(interleaved[i]) : 0.0;
        s = std::max(-1.0, std::min(1.0, s));
        double scaled = s * 8388607.0;
        if (tpdfDither) scaled += (nextUniform() - nextUniform());
        int32_t q = int32_t(std::llround(scaled));
        if (q < -8388608) q = -8388608;
        if (q > 8388607) q = 8388607;
        dst[0] = uint8_t(q & 0xFF);
        dst[1] = uint8_t((q >> 8) & 0xFF);
        dst[2] = uint8_t((q >> 16) & 0xFF);
        dst += 3;
    }
    return out;
}

float Buffer::sample(int ch, int frame) const {
    if (ch < 0 || ch >= channels || frame < 0 || frame >= length) return 0.f;
    const auto& vec = data[size_t(ch)];
    if (diskStream && diskStream->hasLoopSeam(frame)) return diskStream->sampleAt(ch, frame);
    if (size_t(frame) < vec.size()) {
        if (diskStream && !ch) diskStream->warmContinuation(frame);
        return vec[size_t(frame)];
    }
    if (diskStream) return diskStream->sampleAt(ch, frame);
    return 0.f;
}

}  // namespace pwa
