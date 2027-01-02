// 3.30.0 : décodeur WAV/FLAC natif C++ (8/16/24/32 bits + IEEE float + FLAC via dr_flac)
// et streaming Direct-From-Disk (DFD) sans blocage ni allocation sur le fil audio temps réel Oboe.
#pragma once

#include <atomic>
#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace pwa {

struct Buffer;

enum class AudioCodec : uint8_t { Unknown = 0, Wav = 1, Flac = 2 };

struct WavHeader {
    AudioCodec codec = AudioCodec::Wav;
    int channels = 0;
    int sampleRate = 0;
    int bitDepth = 0;
    int audioFormat = 0;  // 1 = PCM, 3 = IEEE float (WAV)
    int blockAlign = 0;
    int64_t dataOffset = 0;
    int64_t dataSize = 0;
    int64_t totalFrames = 0;
    int rootNote = -1;
    double pitchFractionCents = 0.0;
    int64_t loopStart = -1;
    int64_t loopEnd = -1;
};

// Analyse l'en-tête WAV depuis un bloc mémoire ou un descripteur de fichier POSIX.
bool parseWavHeaderBytes(const uint8_t* bytes, size_t size, WavHeader& out);
bool parseWavHeaderFd(int fd, int64_t fileSize, WavHeader& out);

// Décode `frameCount` trames WAV entrelacées (à partir de `startFrame`) vers des canaux flottants séparés.
int decodeWavChunkFromBytes(const uint8_t* dataBytes, size_t dataSize, const WavHeader& hdr,
                            int64_t startFrame, int frameCount, float* const* dstChannels);
int decodeWavChunkFromFd(int fd, const WavHeader& hdr,
                         int64_t startFrame, int frameCount, float* const* dstChannels);

// Streaming WAV et FLAC avec une attaque en mémoire et des pages de continuation.
// Les premières `preloadFrames` trames restent en RAM dans `Buffer::data` pour une attaque à latence nulle.
// Au-delà, un cache de pages publiées de façon atomique est alimenté en arrière-plan par un fil I/O dédié.
class DiskStream {
public:
    static int attackFrames(int sampleRate, int ms = 55) { return (sampleRate * (ms < 55 ? 55 : ms > 150 ? 150 : ms) + 500) / 1000; }
    static constexpr int kPageFrames = 8192;
    static constexpr int kNumPages = 6;

    // Constructeur WAV (fd POSIX)
    DiskStream(int fd, const WavHeader& hdr, int preloadFrames);
    // Constructeur FLAC (poignée drflac opaque propriétaire, lecture/seek sur fil I/O uniquement)
    DiskStream(void* flacHandle, const WavHeader& hdr, int preloadFrames);
    ~DiskStream();

    DiskStream(const DiskStream&) = delete;
    DiskStream& operator=(const DiskStream&) = delete;

    // Appelé depuis le fil audio temps réel : zéro verrou, zéro allocation.
    float sampleAt(int ch, int frame) const;
    void readSpan(int ch, int startFrame, int count, float* dst, const float* ramData, int ramSize) const;

    // Appelé par le fil I/O d'arrière-plan pour charger la page demandée.
    void servicePrefetch();

    // Configured on the command thread before the handle is published to a voice.
    bool preparePlayback(int offset, int loopStart, int loopEnd, int fade, bool linear);

    struct Analysis {
        int trim = 0;
        double rms = 0, peak = 0, peak98 = 0;
    };
    bool analyzeHead(Analysis& result, bool levels);
    bool hasLoopSeam(int frame) const { return seam_.contains(frame); }
    bool hasLoopSeamRange(int lo, int hi) const { return seam_.frames > 0 && hi > seam_.start && lo < seam_.start + seam_.frames; }
    void warmContinuation(int frame) const {
        // After a long note, the first continuation may have been evicted.
        if (frame>=preloadFrames_/4 && (frame&63)==0) requestPage(0);
    }
    int preloadFrames() const { return preloadFrames_; }
    int totalFrames() const { return int(hdr_.totalFrames); }
    int channels() const { return hdr_.channels; }
    int sampleRate() const { return hdr_.sampleRate; }
    AudioCodec codec() const { return hdr_.codec; }
    uint64_t cacheHits() const { return hits_.load(std::memory_order_relaxed); }
    uint64_t cacheMisses() const { return misses_.load(std::memory_order_relaxed); }
    bool hasPending() const { return pendingHint_.load(std::memory_order_acquire); }
    void setStreamSlot(int slot) { streamSlot_.store(slot, std::memory_order_release); }
    int streamSlot() const { return streamSlot_.load(std::memory_order_acquire); }

private:
    struct Page {
        std::atomic<int> pageIndex{-1};   // -1 = libre / en cours d'écriture, >=0 = page valide publiée
        std::atomic<uint64_t> stamp{0};
        mutable std::atomic<int> readers{0}; // -1 while the I/O thread replaces the page
        std::vector<std::vector<float>> ch;
    };

    int fd_ = -1;
    void* flac_ = nullptr;
    WavHeader hdr_;
    int preloadFrames_ = 0;
    mutable Page pages_[kNumPages];
    static constexpr int kRequests = 8;
    // 0 = free. Store page+1 to keep page zero addressable.
    mutable std::atomic<int> requests_[kRequests]{};
    mutable std::atomic<bool> servicing_{false};
    mutable std::atomic<bool> pendingHint_{false};
    std::atomic<int> streamSlot_{-1};
    mutable std::atomic<uint64_t> clock_{1};
    mutable std::atomic<uint64_t> hits_{0};
    mutable std::atomic<uint64_t> misses_{0};

    struct Window {
        int start = 0;
        int frames = 0;
        std::vector<std::vector<float>> channels;
        bool contains(int frame) const { return frame >= start && frame - start < frames; }
    };
    Window offsetHead_, loopHead_, seam_;
    std::vector<float> flacScratch_;
    std::vector<uint8_t> wavScratch_;
    bool readWindow(Window& window, int start, int frames);
    void initPages();
    void requestPage(int pageIdx) const;
    void loadPageSync(int pageIdx);
};

// Chargeurs WAV / FLAC / auto-détection (fichier disque avec DFD optionnel, ou mémoire).
Buffer* loadBufferFromWavFile(const std::string& path, bool allowDfd, WavHeader* outHdr = nullptr, int preloadMs = 55);
Buffer* loadBufferFromWavBytes(const uint8_t* bytes, size_t size, WavHeader* outHdr = nullptr);
Buffer* loadBufferFromFlacFile(const std::string& path, bool allowDfd, WavHeader* outHdr = nullptr, int preloadMs = 55);
Buffer* loadBufferFromFlacBytes(const uint8_t* bytes, size_t size, WavHeader* outHdr = nullptr);
Buffer* loadBufferFromAudioFile(const std::string& path, bool allowDfd, WavHeader* outHdr = nullptr, int preloadMs = 55);
Buffer* loadBufferFromAudioBytes(const uint8_t* bytes, size_t size, WavHeader* outHdr = nullptr);

// Encode un flux stéréo entrelacé en WAV 24 bits PCM avec dithering TPDF optionnel (export studio C++).
std::vector<uint8_t> encodeWav24Stereo(const float* interleaved, int frames, int sampleRate, bool tpdfDither = true);

// Enregistre / libère un flux dans le fil d'arrière-plan DFD partagé.
void registerDiskStream(const std::shared_ptr<DiskStream>& stream);
void notifyDiskPrefetch();

}  // namespace pwa
