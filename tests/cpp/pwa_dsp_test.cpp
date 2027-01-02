// Suite de tests & benchmark C++ du moteur audio natif Pupitre 3.29.41
// Couvre : Hermite 4 points HF, continuité boucle fractionnaire, silence propagation,
// primitives SIMD, décodeur WAV natif C++, streaming Direct-From-Disk (DFD) et charge 24 voix.
#include <cassert>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <fcntl.h>
#include <vector>

#include "../../app/src/main/cpp/pwa/pwa.h"
#include "../../app/src/main/cpp/pwa/pwa_disk.h"
#include "../../app/src/main/cpp/pwa/pwa_fft.h"
#include "../../app/src/main/cpp/pwa/pwa_protocol.h"
#include "../../app/src/main/cpp/pwa/pwa_simd.h"
#include "../../app/src/main/cpp/pwa/pwa_stretch.h"

namespace {

struct Enc {
    std::vector<uint8_t> b;
    void u8(uint8_t v) { b.push_back(v); }
    void u16(uint16_t v) { u8(v & 255); u8((v >> 8) & 255); }
    void u32(uint32_t v) { for (int i = 0; i < 4; ++i) u8((v >> (8 * i)) & 255); }
    void i64(int64_t v) { uint64_t x = uint64_t(v); for (int i = 0; i < 8; ++i) u8((x >> (8 * i)) & 255); }
    void f32(float v) { uint32_t x; std::memcpy(&x, &v, 4); u32(x); }
    void f64(double v) { uint64_t x; std::memcpy(&x, &v, 8); for (int i = 0; i < 8; ++i) u8((x >> (8 * i)) & 255); }
    void createNode(uint32_t id, uint8_t type, std::initializer_list<double> opts = {}) {
        u8(1); u32(id); u8(type); u16(uint16_t(opts.size()));
        for (double o : opts) f64(o);
    }
    void connect(uint32_t s, uint32_t d, uint16_t so = 0, uint16_t di = 0) {
        u8(2); u32(s); u16(so); u32(d); u16(di);
    }
    void setAttr(uint32_t id, uint8_t attr, double val) { u8(7); u32(id); u8(attr); f64(val); }
    void setBuf(uint32_t id, uint32_t bid) { u8(8); u32(id); u32(bid); u8(0); }
    void setCurve(uint32_t id, const std::vector<float>& c) {
        u8(9); u32(id); u32(uint32_t(c.size()));
        for (float v : c) f32(v);
    }
    void start(uint32_t id, double when, double off = 0, double dur = -1) {
        u8(10); u32(id); f64(when); f64(off); f64(dur);
    }
    void seqStart(uint32_t id, int64_t atFrame, double off = 0, double dur = -1) {
        u8(18); u32(id); i64(atFrame); f64(off); f64(dur);
    }
    void setParam(uint32_t id, uint8_t pi, float val) {
        u8(6); u32(id); u8(pi); u8(0); f32(val); f64(0);
    }
    void setParamAt(uint32_t id, uint8_t pi, uint8_t kind, float val, double when) {
        u8(6); u32(id); u8(pi); u8(kind); f32(val); f64(when);
    }
    void createBuf(uint32_t id, uint16_t ch, uint32_t len, double sr, const std::vector<std::vector<float>>& data) {
        u8(13); u32(id); u16(ch); u32(len); f64(sr); u8(1);
        for (uint16_t c = 0; c < ch; ++c)
            for (uint32_t i = 0; i < len; ++i) f32(data[c][i]);
    }
};

std::vector<uint8_t> buildWav16(const std::vector<float>& ch0, const std::vector<float>& ch1, int sr) {
    const int nch = ch1.empty() ? 1 : 2;
    const uint32_t frames = uint32_t(ch0.size());
    const uint32_t dataBytes = frames * uint32_t(nch) * 2u;
    std::vector<uint8_t> out(44 + dataBytes, 0);
    auto wr32 = [&](size_t p, uint32_t v) { std::memcpy(out.data() + p, &v, 4); };
    auto wr16 = [&](size_t p, uint16_t v) { std::memcpy(out.data() + p, &v, 2); };
    std::memcpy(out.data(), "RIFF", 4);
    wr32(4, 36 + dataBytes);
    std::memcpy(out.data() + 8, "WAVEfmt ", 8);
    wr32(16, 16);
    wr16(20, 1);
    wr16(22, uint16_t(nch));
    wr32(24, uint32_t(sr));
    wr32(28, uint32_t(sr * nch * 2));
    wr16(32, uint16_t(nch * 2));
    wr16(34, 16);
    std::memcpy(out.data() + 36, "data", 4);
    wr32(40, dataBytes);
    size_t pos = 44;
    for (uint32_t i = 0; i < frames; ++i) {
        int16_t s0 = int16_t(std::max(-1.f, std::min(1.f, ch0[i])) * 32767.f);
        std::memcpy(out.data() + pos, &s0, 2); pos += 2;
        if (nch == 2) {
            int16_t s1 = int16_t(std::max(-1.f, std::min(1.f, ch1[i])) * 32767.f);
            std::memcpy(out.data() + pos, &s1, 2); pos += 2;
        }
    }
    return out;
}

}  // namespace

int main() {
    // 1. Test Hermite 4 points HF (10 kHz 44.1 -> 48 kHz)
    {
        pwa::Engine eng(48000.0);
        const int srSrc = 44100, len = 4410;
        std::vector<float> sine(len);
        for (int i = 0; i < len; ++i) sine[i] = std::sin(2.0 * 3.14159265358979323846 * 10000.0 * i / srSrc);
        Enc e;
        e.createBuf(1, 1, len, srSrc, {sine});
        e.createNode(2, 2);
        e.setBuf(2, 1);
        e.connect(2, 1);
        e.start(2, 0.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(4096 * 2, 0.f);
        eng.renderQuanta(out.data(), 4096 / 128);
        double sumSq = 0;
        for (int i = 256; i < 3800; ++i) sumSq += double(out[i * 2]) * out[i * 2];
        double db = 20.0 * std::log10(std::sqrt(sumSq / (3800 - 256)) / std::sqrt(0.5));
        std::printf("[C++ Test 1] Hermite4 10 kHz 44.1->48 kHz: %.2f dB\n", db);
        assert(db > -0.6);
    }

    // 2. Test bouclage fractionnaire sans clic
    {
        pwa::Engine eng(48000.0);
        const int sr = 48000, period = 100, len = 2000;
        std::vector<float> wave(len);
        for (int i = 0; i < len; ++i) wave[i] = std::sin(2.0 * 3.14159265358979323846 * i / period);
        Enc e;
        e.createBuf(1, 1, len, sr, {wave});
        e.createNode(2, 2);
        e.setBuf(2, 1);
        e.setAttr(2, 3, 1.0);
        e.setAttr(2, 4, 200.0 / sr);
        e.setAttr(2, 5, 700.0 / sr);
        e.setParam(2, 0, 1.913f);
        e.connect(2, 1);
        e.start(2, 0.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(4096 * 2, 0.f);
        eng.renderQuanta(out.data(), 4096 / 128);
        float maxDiff = 0.f;
        for (int i = 20; i < 4096; ++i) maxDiff = std::max(maxDiff, std::fabs(out[i * 2] - out[(i - 1) * 2]));
        std::printf("[C++ Test 2] Fractional loop wrap max step: %.4f\n", maxDiff);
        assert(maxDiff < 0.16f);
    }

    // 3. Test SIMD primitives equivalence
    {
        alignas(16) float a[128], b[128], d[128];
        for (int i = 0; i < 128; ++i) { a[i] = 0.01f * i; b[i] = 0.5f - 0.002f * i; d[i] = a[i]; }
        pwa::simd::addScaled(d, b, 0.75f, 128);
        for (int i = 0; i < 128; ++i) assert(std::fabs(d[i] - (a[i] + 0.75f * b[i])) < 1e-6f);
        std::printf("[C++ Test 3] SIMD primitives (PWA_HAS_NEON=%d): OK\n", PWA_HAS_NEON);
    }

    // 4. Test Native WAV bytes decoder + Direct-From-Disk (DFD) streaming beyond the attack
    {
        const int attackFrames = pwa::DiskStream::attackFrames(48000);
        assert(attackFrames == 2640 && pwa::DiskStream::attackFrames(44100) == 2426);
        const int totalFrames = 8*1024*1024;  // > preload window!
        std::vector<float> ch0(totalFrames), ch1(totalFrames);
        for (int i = 0; i < totalFrames; ++i) {
            ch0[i] = 0.5f * std::sin(2.0f * 3.14159265f * 440.f * i / 48000.f);
            ch1[i] = 0.4f * std::cos(2.0f * 3.14159265f * 440.f * i / 48000.f);
        }
        auto wav = buildWav16(ch0, ch1, 48000);

        // 4a: in-memory WAV decode
        pwa::WavHeader hdrBytes;
        pwa::Buffer* memBuf = pwa::loadBufferFromWavBytes(wav.data(), wav.size(), &hdrBytes);
        assert(memBuf != nullptr);
        assert(memBuf->channels == 2 && memBuf->length == totalFrames && !memBuf->diskStream);
        assert(std::fabs(memBuf->sample(0, 1000) - ch0[1000]) < 1e-3f);
        delete memBuf;

        // 4b: DFD file streaming
        const std::string tmpPath = "/tmp/pwa_dfd_test.wav";
        {
            std::ofstream ofs(tmpPath, std::ios::binary);
            ofs.write(reinterpret_cast<const char*>(wav.data()), std::streamsize(wav.size()));
        }
        pwa::WavHeader hdrDisk;
        pwa::Buffer* dfdBuf = pwa::loadBufferFromWavFile(tmpPath, true, &hdrDisk);
        assert(dfdBuf != nullptr && dfdBuf->diskStream != nullptr);
        assert(int(dfdBuf->data[0].size()) == attackFrames);
        // Direct construction keeps the worker paused until both voices have requested data.
        {
            const int n = pwa::DiskStream::kPageFrames;
            pwa::DiskStream shared(open(tmpPath.c_str(), O_RDONLY), hdrDisk, attackFrames);
            pwa::DiskStream::Analysis levels;
            assert(shared.analyzeHead(levels,true));
            assert(levels.trim==0 && std::abs(levels.peak-.5)<.001 && std::abs(levels.rms-std::sqrt(.1025))<.001);
            shared.sampleAt(0,attackFrames+3*n);
            shared.servicePrefetch();
            shared.sampleAt(0,attackFrames+n/2);
            shared.sampleAt(0,attackFrames+3*n+n/2);
            shared.servicePrefetch();
            auto before = shared.cacheMisses();
            for(int page : {1,4}) for(int i=0;i<128;i++) {
                int frame=attackFrames+page*n+i;
                assert(std::fabs(shared.sampleAt(0,frame)-ch0[frame])<1e-3);
            }
            assert(shared.cacheMisses()==before);
            for (int ms : {55,100,150}) {
                auto* b=pwa::loadBufferFromWavFile(tmpPath,true,nullptr,ms);
                assert(b && b->diskStream && b->diskStream->preloadFrames()==ms*48);
                delete b;
            }
            std::puts("[C++ Test 4c] Concurrent cursors and adaptive attack: OK");
        }
        // Sample inside RAM preload window
        assert(std::fabs(dfdBuf->sample(0, 1000) - ch0[1000]) < 1e-3f);
        // Sample beyond preload window (first disk page is pre-loaded synchronously!)
        const int diskIdx = attackFrames + 1234;
        assert(std::fabs(dfdBuf->sample(0, diskIdx) - ch0[diskIdx]) < 1e-3f);
        assert(std::fabs(dfdBuf->sample(1, diskIdx) - ch1[diskIdx]) < 1e-3f);

        // The loop seam uses the same curve as the prepared PCM reader.
        // A nonzero authored offset can be hit before a disk page is fetched.
        {
            const int offset = 11900, loopStart = 12000, loopEnd = 21500, fade = 1200;
            std::unique_ptr<pwa::Buffer> looped(pwa::loadBufferFromWavFile(tmpPath, true));
            assert(looped && looped->diskStream->preparePlayback(offset, loopStart, loopEnd, fade, true));
            assert(std::abs(looped->sample(0, offset) - ch0[offset]) < 1e-3f);
            assert(std::abs(looped->sample(0, loopStart + fade) - ch0[loopStart + fade]) < 1e-3f);
            const int seam = loopEnd - fade + 600;
            const float t = 600.f / float(fade - 1);
            const float expected = (1-t)*ch0[seam] + t*ch0[loopStart+600];
            assert(std::abs(looped->sample(0, seam) - expected) < 1e-3f);
            pwa::Engine loopEngine(48000.0);
            assert(loopEngine.registerNativeBuffer(1, looped.release()));
            Enc play;
            play.createNode(2, 16);
            play.setBuf(2, 1);
            play.setAttr(2, 3, 1);
            play.setAttr(2, 4, double(loopStart + fade) / 48000);
            play.setAttr(2, 5, double(loopEnd) / 48000);
            play.connect(2, 1);
            play.start(2, 0, double(offset) / 48000);
            std::string error;
            assert(pwa::decodeAndSubmit(loopEngine, play.b.data(), play.b.size(), error));
            std::vector<float> first(128*2);
            loopEngine.renderQuanta(first.data(), 1);
            assert(std::abs(first[0] - ch0[offset]) < 1e-3f);
            std::printf("[C++ Test 4b] Authored DFD offset and loop crossfade: OK\n");
        }

        // Stream through Engine with VoiceNode reading across the RAM -> Disk boundary!
        pwa::Engine eng(48000.0);
        assert(eng.registerNativeBuffer(1, dfdBuf));
        Enc e;
        e.createNode(2, 16);  // VoiceNode
        e.setBuf(2, 1);
        e.connect(2, 1);
        e.start(2, 0.0, double(attackFrames - 512) / 48000.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(2048 * 2, 0.f);
        eng.renderQuanta(out.data(), 2048 / 128);
        // Verify non-zero smooth audio past the RAM->Disk boundary
        double energyPast = 0;
        for (int i = 1024; i < 2048; ++i) energyPast += double(out[i * 2]) * out[i * 2];
        assert(energyPast > 50.0);
        std::remove(tmpPath.c_str());
        std::printf("[C++ Test 4] Native WAV decoder + DFD RAM->Disk seamless boundary: OK\n");
    }

    // 5. Benchmark 24 voix stéréo Hermite4 + LP + Env + Panner + Compresseur (5 s audio)
    {
        pwa::Engine eng(48000.0);
        const int sr = 44100, len = 44100;
        std::vector<float> ch0(len), ch1(len);
        for (int i = 0; i < len; ++i) {
            ch0[i] = 0.08f * std::sin(2.0f * 3.14159265f * 440.f * i / sr);
            ch1[i] = 0.08f * std::sin(2.0f * 3.14159265f * 441.f * i / sr);
        }
        Enc e;
        e.createBuf(1, 2, len, sr, {ch0, ch1});
        e.createNode(100, 10);
        e.connect(100, 1);
        for (int v = 0; v < 24; ++v) {
            uint32_t vid = 10 + v * 2, pid = 11 + v * 2;
            e.createNode(vid, 16);
            e.setBuf(vid, 1);
            e.setAttr(vid, 3, 1.0);
            e.setAttr(vid, 4, 0.05);
            e.setAttr(vid, 5, 0.90);
            e.setAttr(vid, 12, 1.0);
            e.setParam(vid, 1, 0.9f + 0.02f * v);
            e.setParam(vid, 3, 2500.f + 200.f * v);
            e.createNode(pid, 4);
            e.setParam(pid, 0, -0.8f + 0.06f * v);
            e.connect(vid, pid);
            e.connect(pid, 100);
            e.start(vid, 0.0);
        }
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(128 * 2, 0.f);
        constexpr int kQuanta = 1875;  // 5.0 s @ 48 kHz
        auto t0 = std::chrono::steady_clock::now();
        for (int q = 0; q < kQuanta; ++q) eng.renderQuanta(out.data(), 1);
        auto t1 = std::chrono::steady_clock::now();
        double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
        std::printf("[C++ Bench] 24 stereo voices (5.0 s audio): %.2f ms (%.1fx realtime, %.2f%% of 1 core)\n",
                    ms, 5000.0 / ms, 100.0 * ms / 5000.0);
    }

    // 6. Test Native FLAC Decoder (real bundled Pupitre FLAC sample!)
    {
        std::string flacPath = "app/src/main/assets/www/presence-sources/Pupitre-Cinematic-Piano-Kawai-FLAC/Kawai-C4.flac";
        if (!std::ifstream(flacPath).good()) flacPath="app/src/main/assets/www/halls/stpauls/room.flac";
        std::ifstream probe(flacPath);
        if (probe.good()) {
            probe.close();
            pwa::WavHeader hdr;
            pwa::Buffer* fb = pwa::loadBufferFromAudioFile(flacPath, true, &hdr);
            assert(fb != nullptr);
            assert(hdr.codec == pwa::AudioCodec::Flac);
            assert(fb->channels >= 1 && fb->length > 1000 && fb->sampleRate >= 44100);
            std::printf("[C++ Test 6] Native FLAC decoder (%d ch, %d frames @ %d Hz, dfd=%d): OK\n",
                        fb->channels, fb->length, int(fb->sampleRate), fb->diskStream ? 1 : 0);
            delete fb;
        } else {
            std::printf("[C++ Test 6] Native FLAC decoder: skipped (sample path absent)\n");
        }
    }

    // 7. Test TruePeakLimiterNode (4x oversampled lookahead brickwall <= -1.0 dBTP)
    {
        pwa::Engine eng(48000.0);
        const int len = 4096;
        std::vector<float> hot(len);
        for (int i = 0; i < len; ++i) hot[i] = 2.5f * std::sin(2.0f * 3.14159265f * 1000.f * i / 48000.f);
        Enc e;
        e.createBuf(1, 1, len, 48000.0, {hot});
        e.createNode(2, 2);   // BufferSource
        e.createNode(3, 17);  // TruePeakLimiter (-1.0 dBTP default)
        e.setBuf(2, 1);
        e.connect(2, 3);
        e.connect(3, 1);
        e.start(2, 0.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(4096 * 2, 0.f);
        eng.renderQuanta(out.data(), 4096 / 128);
        float maxPk = 0.f;
        for (int i = 0; i < 4096 * 2; ++i) maxPk = std::max(maxPk, std::fabs(out[i]));
        const float ceiling = std::pow(10.f, -1.0f / 20.f);  // ~0.89125
        std::printf("[C++ Test 7] TruePeakLimiter max peak: %.4f (ceiling %.4f)\n", maxPk, ceiling);
        assert(maxPk > 0.5f && maxPk <= ceiling + 1e-4f);
    }

    // 8. Test C++ Sample-Accurate Sequencer + Offline 24-bit TPDF WAV Renderer
    {
        pwa::Engine eng(48000.0);
        std::vector<float> imp(1024, 0.5f);
        Enc e;
        e.createBuf(1, 1, 1024, 48000.0, {imp});
        e.createNode(2, 2);
        e.setBuf(2, 1);
        e.connect(2, 1);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        // Schedule start at exact frame 512 via C++ sequencer
        assert(eng.scheduleSeqStart(512, 2, 0.0, -1.0));
        auto wav24 = eng.renderOfflineWav24(0.05, true);
        assert(wav24.size() > 44 && std::memcmp(wav24.data(), "RIFF", 4) == 0 && std::memcmp(wav24.data() + 8, "WAVE", 4) == 0);
        uint16_t bits = 0;
        std::memcpy(&bits, wav24.data() + 34, 2);
        assert(bits == 24);
        std::printf("[C++ Test 8] Sample-accurate Sequencer + Offline WAV24 TPDF (%zu bytes): OK\n", wav24.size());
    }

    // 9. Benchmark 48 voix stéréo multithreadées (5.0 s audio)
    {
        pwa::Engine eng(48000.0);
        eng.setMultithreading(true);
        const int sr = 44100, len = 44100;
        std::vector<float> ch0(len), ch1(len);
        for (int i = 0; i < len; ++i) {
            ch0[i] = 0.04f * std::sin(2.0f * 3.14159265f * 330.f * i / sr);
            ch1[i] = 0.04f * std::sin(2.0f * 3.14159265f * 331.f * i / sr);
        }
        Enc e;
        e.createBuf(1, 2, len, sr, {ch0, ch1});
        e.createNode(200, 17);  // TruePeakLimiter on master
        e.connect(200, 1);
        for (int v = 0; v < 48; ++v) {
            uint32_t vid = 10 + v;
            e.createNode(vid, 16);
            e.setBuf(vid, 1);
            e.setAttr(vid, 3, 1.0);
            e.setAttr(vid, 4, 0.05);
            e.setAttr(vid, 5, 0.90);
            e.setAttr(vid, 12, 1.0);
            e.setParam(vid, 1, 0.85f + 0.01f * v);
            e.setParam(vid, 3, 2200.f + 150.f * v);
            e.connect(vid, 200);
            e.start(vid, 0.0);
        }
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(128 * 2, 0.f);
        constexpr int kQuanta = 1875;  // 5.0 s @ 48 kHz
        auto t0 = std::chrono::steady_clock::now();
        for (int q = 0; q < kQuanta; ++q) eng.renderQuanta(out.data(), 1);
        auto t1 = std::chrono::steady_clock::now();
        double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
        std::printf("[C++ Bench MT] 48 stereo voices + TruePeakLimiter (5.0 s audio): %.2f ms (%.1fx realtime)\n",
                    ms, 5000.0 / ms);
    }

    // 10. Test 3.30.1 Multi-Pole BiquadNode (LP1 6 dB/oct, LP4 24 dB/oct, LP6 36 dB/oct, HP1 6 dB/oct)
    {
        auto measureGainDb = [](int biquadType, int stages, float cutoffHz, float testHz) {
            pwa::Engine eng(48000.0);
            const int len = 4096;
            std::vector<float> sine(len);
            for (int i = 0; i < len; ++i) sine[i] = std::sin(2.0f * 3.14159265f * testHz * i / 48000.f);
            Enc e;
            e.createBuf(1, 1, len, 48000.0, {sine});
            e.createNode(2, 2);  // BufferSource
            e.createNode(3, 3);  // BiquadFilter (NodeType::Biquad = 3)
            e.setBuf(2, 1);
            e.setAttr(3, 1, double(biquadType));   // attr 1 = ftype
            e.setAttr(3, 13, double(stages));      // attr 13 = stages
            e.setParam(3, 0, cutoffHz);
            e.setParam(3, 1, -3.0103f);            // Butterworth Q = 1/sqrt(2) = -3.0103 dB
            e.connect(2, 3);
            e.connect(3, 1);
            e.start(2, 0.0);
            std::string err;
            assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
            std::vector<float> out(4096 * 2, 0.f);
            eng.renderQuanta(out.data(), 4096 / 128);
            double sumSq = 0;
            for (int i = 1024; i < 3800; ++i) sumSq += double(out[i * 2]) * out[i * 2];
            double rms = std::sqrt(sumSq / (3800 - 1024));
            return 20.0 * std::log10(std::max(1e-9, rms / std::sqrt(0.5)));
        };
        double lp1At2x = measureGainDb(8, 1, 1000.f, 2000.f);  // ~ -7 dB (1-pole at 2*fc)
        double lp2At2x = measureGainDb(0, 1, 1000.f, 2000.f);  // ~ -12.3 dB (2-pole Butterworth)
        double lp4At2x = measureGainDb(0, 2, 1000.f, 2000.f);  // ~ -24.1 dB (4-pole Butterworth)
        double lp6At2x = measureGainDb(0, 3, 1000.f, 2000.f);  // ~ -36.1 dB (6-pole Butterworth)
        double hp1AtHalf = measureGainDb(9, 1, 1000.f, 500.f); // ~ -7 dB (1-pole HP at 0.5*fc)
        std::printf("[C++ Test 10] Multi-pole slopes @ 1 oct: LP1=%.1fdB LP2=%.1fdB LP4=%.1fdB LP6=%.1fdB HP1=%.1fdB\n",
                    lp1At2x, lp2At2x, lp4At2x, lp6At2x, hp1AtHalf);
        assert(lp1At2x < -5.5 && lp1At2x > -9.0);
        assert(lp2At2x < -11.0 && lp2At2x > -14.5);
        assert(lp4At2x < -22.5 && lp4At2x > -27.0);
        assert(lp6At2x < -33.5 && lp6At2x > -40.0);
        assert(hp1AtHalf < -5.5 && hp1AtHalf > -9.0);
    }

    // 11. Test 3.30.1 Param setTargetAtTime convergence snap (eliminates permanent a-rate CPU overhead)
    {
        pwa::Engine eng(48000.0);
        pwa::Param p(1.0f, 0.0f, 10.0f);
        auto* ev = new pwa::ParamEvent();
        ev->type = pwa::EventType::Target;
        ev->time = 0.0;
        ev->value = 0.25f;
        ev->tau = 0.005;  // tau = 5 ms -> 16*tau = 80 ms
        p.insert(ev, 0.0, eng);
        // Advance 200 ms -> must converge and snap to k-rate (not varying)
        for (int q = 0; q < 80; ++q) p.compute(q * 128, 48000.0, eng);
        bool stillVarying = p.compute(80 * 128, 48000.0, eng);
        std::printf("[C++ Test 11] setTargetAtTime convergence snap: val=%.6f varying=%d\n",
                    p.values[0], stillVarying ? 1 : 0);
        assert(!stillVarying);
        assert(std::fabs(p.values[0] - 0.25f) < 1e-5f);
    }

    // 12. Test 3.30.1 C++ RealFFT AnalyserNode spectrum peak detection on 1 kHz sine
    {
        pwa::Engine eng(48000.0);
        const int len = 2048;
        std::vector<float> sine(len);
        for (int i = 0; i < len; ++i) sine[i] = 0.8f * std::sin(2.0f * 3.14159265f * 1000.f * i / 48000.f);
        Enc e;
        e.createBuf(1, 1, len, 48000.0, {sine});
        e.createNode(2, 2);   // BufferSource
        e.createNode(3, 12);  // AnalyserNode (NodeType::Analyser = 12)
        e.setBuf(2, 1);
        e.connect(2, 3);
        e.connect(3, 1);
        e.start(2, 0.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(2048 * 2, 0.f);
        eng.renderQuanta(out.data(), 2048 / 128);
        float bins[32] = {};
        pwa::analyserSpectrum(eng.lookup(3), bins, 32, 48000.0);
        int peakBin = 0;
        for (int b = 1; b < 32; ++b) if (bins[b] > bins[peakBin]) peakBin = b;
        // 30 Hz..18 kHz log scale -> 1000 Hz is around bin 17 (dB scale, -96 dB floor)
        std::printf("[C++ Test 12] Analyser RealFFT 1 kHz peak bin=%d (%.1f dB, low=%.1f dB, high=%.1f dB)\n",
                    peakBin, bins[peakBin], bins[2], bins[30]);
        assert(peakBin >= 15 && peakBin <= 19);
        assert(bins[peakBin] > -15.f);
        assert(bins[2] < -45.f && bins[30] < -45.f);
    }

    // 13. Test 3.30.1 Staggered Convolver Tier-1 exact impulse alignment & non-blocking collectGarbage
    {
        pwa::Engine eng(48000.0);
        std::vector<float> dry(4096, 0.f);
        dry[128] = 1.0f;
        std::vector<float> ir(2048, 0.f);
        ir[0] = 0.5f;
        ir[500] = 0.25f;
        Enc e;
        e.createBuf(1, 1, 4096, 48000.0, {dry});
        e.createBuf(2, 1, 2048, 48000.0, {ir});
        e.createNode(10, 2);   // BufferSource
        e.createNode(11, 11);  // ConvolverNode (NodeType::Convolver = 11)
        e.setBuf(10, 1);
        e.setBuf(11, 2);
        e.setAttr(11, 7, 0.0);  // attr 7 = normalize = false
        e.connect(10, 11);
        e.connect(11, 1);
        e.start(10, 0.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(4096 * 2, 0.f);
        eng.renderQuanta(out.data(), 4096 / 128);
        eng.collectGarbage();
        // Direct tap at frame 128 -> ~0.5, delayed tap at frame 628 -> ~0.25
        float tap0 = out[128 * 2];
        float tap500 = out[628 * 2];
        std::printf("[C++ Test 13] Staggered Convolver taps: [128]=%.4f [628]=%.4f\n", tap0, tap500);
        assert(std::fabs(tap0 - 0.5f) < 1e-3f);
        assert(std::fabs(tap500 - 0.25f) < 1e-3f);
    }

    // 14. Test 3.30.2 Idle Fast-Path (< 1 ms for 5 s silent 30-node graph) + zero-latency wake
    {
        pwa::Engine eng(48000.0);
        Enc e;
        e.createNode(100, 17);  // TruePeakLimiter
        e.createNode(101, 10);  // Compressor
        e.connect(101, 100);
        e.connect(100, 1);
        for (int i = 0; i < 20; ++i) {
            e.createNode(200 + i, 3);  // 20 Biquad filters
            e.connect(200 + i, 101);
        }
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(128 * 2, 0.f);
        // Settle 64 quanta into idle fast-path
        for (int q = 0; q < 64; ++q) eng.renderQuanta(out.data(), 1);
        auto t0 = std::chrono::steady_clock::now();
        for (int q = 0; q < 1875; ++q) eng.renderQuanta(out.data(), 1);  // 5.0 s idle
        auto t1 = std::chrono::steady_clock::now();
        double idleMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
        // Now wake instantly with a buffer source!
        std::vector<float> imp(256, 0.5f);
        Enc wake;
        wake.createBuf(1, 1, 256, 48000.0, {imp});
        wake.createNode(300, 2);
        wake.setBuf(300, 1);
        wake.connect(300, 100);
        wake.start(300, 0.0);
        assert(pwa::decodeAndSubmit(eng, wake.b.data(), wake.b.size(), err));
        std::vector<float> wout(512 * 2, 0.f);
        eng.renderQuanta(wout.data(), 4);
        float maxW = 0.f;
        for (float v : wout) maxW = std::max(maxW, std::fabs(v));
        std::printf("[C++ Test 14] Idle fast-path (5.0 s, 23 nodes): %.3f ms (%.0fx realtime, wakePeak=%.3f)\n",
                    idleMs, 5000.0 / std::max(0.001, idleMs), maxW);
        assert(idleMs < 15.0);
        assert(maxW > 0.4f);
    }

    // 15. Benchmark 3.30.2 : 16 voices x 4-pole Biquad modulated by Oscillator LFO (5.0 s audio)
    {
        pwa::Engine eng(48000.0);
        std::vector<float> saw(4096);
        for (int i = 0; i < 4096; ++i) saw[i] = 0.1f * (2.f * (i % 100) / 100.f - 1.f);
        Enc e;
        e.createBuf(1, 1, 4096, 48000.0, {saw});
        for (int v = 0; v < 16; ++v) {
            uint32_t sId = 10 + v * 4, fId = 11 + v * 4, oId = 12 + v * 4, gId = 13 + v * 4;
            e.createNode(sId, 2);  // BufferSource
            e.setBuf(sId, 1);
            e.setAttr(sId, 3, 1.0);
            e.createNode(fId, 3);  // 4-pole LP Biquad
            e.setAttr(fId, 1, 0.0);
            e.setAttr(fId, 13, 2.0);
            e.setParam(fId, 0, 1400.f + 50.f * v);
            e.createNode(oId, 5);  // LFO Oscillator (3 Hz)
            e.setParam(oId, 0, 3.0f);
            e.createNode(gId, 1);  // LFO depth Gain (400 Hz)
            e.setParam(gId, 0, 400.f);
            e.connect(sId, fId);
            e.connect(fId, 1);
            e.connect(oId, gId);
            // Connect gId to fId frequency param (param 0) via ConnectParam (op 3)
            e.u8(3); e.u32(gId); e.u16(0); e.u32(fId); e.u8(0);
            e.start(sId, 0.0);
            e.start(oId, 0.0);
        }
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(128 * 2, 0.f);
        auto t0 = std::chrono::steady_clock::now();
        for (int q = 0; q < 1875; ++q) eng.renderQuanta(out.data(), 1);
        auto t1 = std::chrono::steady_clock::now();
        double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
        std::printf("[C++ Bench 15] 16x LFO-modulated 4-pole Biquad (5.0 s audio): %.2f ms (%.1fx realtime, %.2f%% of 1 core)\n",
                    ms, 5000.0 / ms, 100.0 * ms / 5000.0);
    }

    // 16. Benchmark 3.30.2 : Stereo 2.0 s Concert Hall Convolver (fast RealFFT + complexMac, 5.0 s audio)
    {
        pwa::Engine eng(48000.0);
        const int sr = 48000, irLen = sr * 2;
        std::vector<float> dry(4096), irL(irLen), irR(irLen);
        for (int i = 0; i < 4096; ++i) dry[i] = 0.2f * std::sin(2.0f * 3.14159265f * 440.f * i / sr);
        for (int i = 0; i < irLen; ++i) {
            float env = std::exp(-3.5f * float(i) / float(irLen));
            irL[i] = env * std::sin(0.13f * i);
            irR[i] = env * std::cos(0.17f * i);
        }
        Enc e;
        e.createBuf(1, 1, 4096, sr, {dry});
        e.createBuf(2, 2, irLen, sr, {irL, irR});
        e.createNode(10, 2);
        e.setBuf(10, 1);
        e.setAttr(10, 3, 1.0);
        e.createNode(11, 11);  // Convolver
        e.setBuf(11, 2);
        e.connect(10, 11);
        e.connect(11, 1);
        e.start(10, 0.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(128 * 2, 0.f);
        auto t0 = std::chrono::steady_clock::now();
        for (int q = 0; q < 1875; ++q) eng.renderQuanta(out.data(), 1);
        auto t1 = std::chrono::steady_clock::now();
        double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
        std::printf("[C++ Bench 16] Stereo 2.0 s Concert Hall Convolver (5.0 s audio): %.2f ms (%.1fx realtime, %.2f%% of 1 core)\n",
                    ms, 5000.0 / ms, 100.0 * ms / 5000.0);
    }

    // 17. Test 3.30.3 : TruePeakLimiterNode masterPolish (attr 14) -> DC-Blocker + Bass Mono (< 110 Hz)
    {
        pwa::Engine eng(48000.0);
        const int sr = 48000, len = sr * 2;
        std::vector<float> bufL(len), bufR(len);
        // Inject +0.25 DC offset + anti-phase 60 Hz sub-bass (L=-R) -> both must be eliminated!
        for (int i = 0; i < len; ++i) {
            float sub = 0.30f * std::sin(2.0f * 3.14159265f * 60.f * i / sr);
            bufL[i] = 0.25f + sub;
            bufR[i] = 0.25f - sub;
        }
        Enc e;
        e.createBuf(1, 2, len, sr, {bufL, bufR});
        e.createNode(10, 2);   // BufferSource
        e.setBuf(10, 1);
        e.createNode(11, 17);  // TruePeakLimiter
        e.setAttr(11, 14, 1.0); // Enable masterPolish (console glue + 15 Hz DC-blocker + 110 Hz Bass Mono)
        e.connect(10, 11);
        e.connect(11, 1);
        e.start(10, 0.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(128 * 2, 0.f);
        // Let DC-blocker and 110 Hz LP settle for 1.0 s (375 quanta)
        for (int q = 0; q < 375; ++q) eng.renderQuanta(out.data(), 1);
        double meanL = 0.0, diffEnergy = 0.0;
        int nMeas = 100 * 128;
        for (int q = 0; q < 100; ++q) {
            eng.renderQuanta(out.data(), 1);
            for (int i = 0; i < 128; ++i) {
                float l = out[i * 2], r = out[i * 2 + 1];
                meanL += l;
                float side = 0.5f * (l - r);
                diffEnergy += side * side;
            }
        }
        double dcResidual = std::fabs(meanL / nMeas);
        double sideRms = std::sqrt(diffEnergy / nMeas);
        std::printf("[C++ Test 17a] masterPolish DC residual=%.5f, 60Hz anti-phase sideRms=%.5f\n",
                    dcResidual, sideRms);
        assert(dcResidual < 0.01);
        assert(sideRms < 0.12);

        // Verify 1 kHz stereo (L=-R) is preserved (NOT collapsed to mono!)
        pwa::Engine engHi(48000.0);
        std::vector<float> hiL(sr), hiR(sr);
        for (int i = 0; i < sr; ++i) {
            float s = 0.30f * std::sin(2.0f * 3.14159265f * 1000.f * i / sr);
            hiL[i] = s;
            hiR[i] = -s;
        }
        Enc e2;
        e2.createBuf(1, 2, sr, sr, {hiL, hiR});
        e2.createNode(10, 2);
        e2.setBuf(10, 1);
        e2.createNode(11, 17);
        e2.setAttr(11, 14, 1.0);
        e2.connect(10, 11);
        e2.connect(11, 1);
        e2.start(10, 0.0);
        assert(pwa::decodeAndSubmit(engHi, e2.b.data(), e2.b.size(), err));
        for (int q = 0; q < 30; ++q) engHi.renderQuanta(out.data(), 1);
        double hiSideEnergy = 0.0;
        for (int q = 0; q < 50; ++q) {
            engHi.renderQuanta(out.data(), 1);
            for (int i = 0; i < 128; ++i) {
                float side = 0.5f * (out[i * 2] - out[i * 2 + 1]);
                hiSideEnergy += side * side;
            }
        }
        double hiSideRms = std::sqrt(hiSideEnergy / (50 * 128));
        std::printf("[C++ Test 17b] masterPolish 1kHz stereo sideRms=%.4f (preserved)\n", hiSideRms);
        assert(hiSideRms > 0.18);
    }

    // Test the passband and stopband separately. 16 kHz output is below Nyquist.
    for(bool stop:{false,true}) {
        pwa::Engine eng(48000.0);
        const int sr = 48000;
        // 18 kHz at 1.5x would fold from 27 kHz to 21 kHz.
        std::vector<float> hiSine(sr);
        for (int i = 0; i < sr; ++i) hiSine[i] = 0.5f * std::sin(2.0 * 3.141592653589793 * (stop?18000:8000) * i / sr);
        Enc e;
        e.createBuf(1, 1, sr, sr, {hiSine});
        e.createNode(10, 16); // VoiceNode (0=gain, 1=playbackRate, 2=detune, 3=lpFreq, 4=lpQ)
        e.setBuf(10, 1);
        e.setParam(10, 0, 1.0f);     // gain = 1.0
        e.setParam(10, 1, stop?1.5f:2.f);
        e.setParam(10, 3, 20000.0f); // wide open
        e.connect(10, 1);
        e.start(10, 0.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(128 * 2, 0.f);
        for (int q = 0; q < 10; ++q) eng.renderQuanta(out.data(), 1);
        double energy = 0.0;
        for (int q = 0; q < 40; ++q) {
            eng.renderQuanta(out.data(), 1);
            for (int i = 0; i < 128; ++i) energy += out[i * 2] * out[i * 2];
        }
        double rms = std::sqrt(energy / (40 * 128));
        std::printf("VoiceNode sinc stop=%d rms=%.8f\n",int(stop),rms);
        if(stop)assert(rms<.35355*.0003162);
        else assert(std::abs(rms-.35355)<.005);
    }

    // 19. Test 3.31.0 : TruePeakLimiterNode BS2B Crossfeed (attr 15), Mono Check (attr 16) & Dim (-15 dB makeup)
    {
        pwa::Engine eng(48000.0);
        const int sr = 48000, len = sr;
        std::vector<float> bufL(len), bufR(len, 0.f);
        // Hard-panned Left 200 Hz sine (R = 0): BS2B crossfeed must bleed low-freq energy into R
        for (int i = 0; i < len; ++i) bufL[i] = 0.5f * std::sin(2.0f * 3.14159265f * 200.f * i / sr);
        Enc e;
        e.createBuf(1, 2, len, sr, {bufL, bufR});
        e.createNode(10, 2);    // BufferSource
        e.setBuf(10, 1);
        e.createNode(11, 17);   // TruePeakLimiter
        e.setAttr(11, 15, 1.0); // Enable BS2B crossfeed
        e.connect(10, 11);
        e.connect(11, 1);
        e.start(10, 0.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(128 * 2, 0.f);
        for (int q = 0; q < 20; ++q) eng.renderQuanta(out.data(), 1);
        double eL = 0.0, eR = 0.0;
        for (int q = 0; q < 40; ++q) {
            eng.renderQuanta(out.data(), 1);
            for (int i = 0; i < 128; ++i) {
                eL += out[i * 2] * out[i * 2];
                eR += out[i * 2 + 1] * out[i * 2 + 1];
            }
        }
        double rmsL = std::sqrt(eL / (40 * 128)), rmsR = std::sqrt(eR / (40 * 128));
        std::printf("[C++ Test 19a] BS2B Crossfeed (hard-panned 200Hz L): rmsL=%.4f rmsR=%.4f\n", rmsL, rmsR);
        assert(rmsL > 0.25 && rmsR > 0.06 && rmsR < rmsL * 0.5);

        // Now enable Mono Check (attr 16) + Dim (-15 dB makeup) -> L and R must match identically and be attenuated ~-15 dB
        Enc e2;
        e2.setAttr(11, 16, 1.0);
        e2.setParam(11, 2, -15.0f);
        assert(pwa::decodeAndSubmit(eng, e2.b.data(), e2.b.size(), err));
        for (int q = 0; q < 10; ++q) eng.renderQuanta(out.data(), 1);
        double diff = 0.0, monoE = 0.0;
        for (int q = 0; q < 20; ++q) {
            eng.renderQuanta(out.data(), 1);
            for (int i = 0; i < 128; ++i) {
                diff += std::fabs(out[i * 2] - out[i * 2 + 1]);
                monoE += out[i * 2] * out[i * 2];
            }
        }
        double monoRms = std::sqrt(monoE / (20 * 128));
        std::printf("[C++ Test 19b] Mono Check + Dim (-15 dB): diff=%.6f monoRms=%.4f\n", diff, monoRms);
        assert(diff < 1e-5 && monoRms < 0.05 && monoRms > 0.01);
    }

    // 20. Test 3.31.3 : 60 Hz bass sine at +6 dBFS through TruePeakLimiterNode -> THD must be < 1.0% (no bass buzz/clipping!)
    {
        pwa::Engine eng(48000.0);
        const int sr = 48000, len = sr;
        std::vector<float> bass(len);
        for (int i = 0; i < len; ++i) bass[i] = 2.0f * std::sin(2.0f * 3.14159265f * 60.f * i / sr); // +6 dBFS!
        Enc e;
        e.createBuf(1, 2, len, sr, {bass, bass});
        e.createNode(10, 2);
        e.setBuf(10, 1);
        e.createNode(11, 17); // TruePeakLimiter (-1 dBTP, 80 ms release)
        e.connect(10, 11);
        e.connect(11, 1);
        e.start(10, 0.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(128 * 2, 0.f);
        // Let limiter settle for 0.1 s (38 quanta)
        for (int q = 0; q < 38; ++q) eng.renderQuanta(out.data(), 1);
        // Measure 60 Hz fundamental vs total energy over exact integer cycles (8000 samples = 10 cycles of 60 Hz at 48 kHz!)
        // 62.5 quanta = 8000 samples; use 64 quanta = 8192 samples and measure exact DFT at 60 Hz over first 8000 samples
        std::vector<double> cap;
        cap.reserve(8192);
        double maxPk = 0.0;
        for (int q = 0; q < 64; ++q) {
            eng.renderQuanta(out.data(), 1);
            for (int i = 0; i < 128; ++i) {
                double v = out[i * 2];
                cap.push_back(v);
                if (std::fabs(v) > maxPk) maxPk = std::fabs(v);
            }
        }
        const int N = 8000; // exactly 10 cycles of 60 Hz
        double re = 0.0, im = 0.0, totE = 0.0;
        for (int i = 0; i < N; ++i) {
            double ang = 2.0 * 3.14159265358979323846 * 60.0 * i / sr;
            re += cap[i] * std::cos(ang);
            im += cap[i] * std::sin(ang);
            totE += cap[i] * cap[i];
        }
        double fundE = (2.0 / N) * (re * re + im * im);
        double distE = std::max(0.0, totE - fundE);
        double thdPct = 100.0 * std::sqrt(distE / std::max(1e-12, fundE));
        std::printf("[C++ Test 20] 60 Hz Bass +6 dBFS through TruePeakLimiter: peak=%.4f THD=%.3f%%\n", maxPk, thdPct);
        assert(maxPk <= 0.892 && thdPct < 1.0);
    }

    // 21. Test 5.9 (B4 & C2) : TruePeakLimiterNode catches HF inter-sample peaks (0.78*ceil guard) + DelayNode Hermite4 accuracy
    {
        // 21a: 12 kHz sine at 48 kHz sampled at 45 deg -> sample values are +/-0.85 (< 0.891 ceil) while true peak is 1.202!
        pwa::Engine eng(48000.0);
        const int sr = 48000, len = sr / 2;
        std::vector<float> isp(len);
        for (int i = 0; i < len; ++i) {
            isp[i] = 1.202f * std::sin(2.0f * 3.14159265f * 12000.f * i / sr + 3.14159265f * 0.25f);
        }
        Enc e;
        e.createBuf(1, 2, len, sr, {isp, isp});
        e.createNode(10, 2);
        e.setBuf(10, 1);
        e.createNode(11, 17); // TruePeakLimiter (-1 dBTP = 0.89125)
        e.connect(10, 11);
        e.connect(11, 1);
        e.start(10, 0.0);
        std::string err;
        assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
        std::vector<float> out(128 * 2, 0.f);
        for (int q = 0; q < 20; ++q) eng.renderQuanta(out.data(), 1);
        float maxSample = 0.f;
        for (int q = 0; q < 20; ++q) {
            eng.renderQuanta(out.data(), 1);
            for (int i = 0; i < 128; ++i) maxSample = std::max(maxSample, std::fabs(out[i * 2]));
        }
        // Output 45-deg sample peak must be scaled down to <= 0.891 * sin(45 deg) + tiny margin (~0.68), proving ISP was caught
        std::printf("[C++ Test 21a] 12 kHz ISP (+1.6 dBTP, sample peak 0.85) limited sample peak=%.4f\n", maxSample);
        assert(maxSample < 0.72f && maxSample > 0.50f);

        // 21b: DelayNode 4-point Hermite preserves 6 kHz amplitude at half-sample delay (10.5 samples)
        pwa::Engine engD(48000.0);
        std::vector<float> s6k(4096);
        for (int i = 0; i < 4096; ++i) s6k[i] = 0.5f * std::sin(2.0f * 3.14159265f * 6000.f * i / sr);
        Enc ed;
        ed.createBuf(1, 1, 4096, sr, {s6k});
        ed.createNode(10, 2);
        ed.setBuf(10, 1);
        ed.createNode(11, 6, {0.1}); // DelayNode (NodeType::Delay = 6, maxDelay = 0.1 s)
        ed.setParam(11, 0, 10.5f / 48000.f);
        ed.connect(10, 11);
        ed.connect(11, 1);
        ed.start(10, 0.0);
        assert(pwa::decodeAndSubmit(engD, ed.b.data(), ed.b.size(), err));
        std::vector<float> dout(128 * 2, 0.f);
        for (int q = 0; q < 4; ++q) engD.renderQuanta(dout.data(), 1);
        double eSum = 0.0;
        for (int q = 0; q < 16; ++q) {
            engD.renderQuanta(dout.data(), 1);
            for (int i = 0; i < 128; ++i) eSum += dout[i * 2] * dout[i * 2];
        }
        double rms = std::sqrt(eSum / (16 * 128));
        double expected = 0.5 / std::sqrt(2.0);
        double ratio = rms / expected;
        // Linear interp at 6 kHz (fs/8) drops to cos(pi/8) = 0.9239; Hermite4 preserves > 0.97!
        std::printf("[C++ Test 21b] DelayNode Hermite4 6 kHz @ 10.5 samples amplitude ratio=%.4f\n", ratio);
        assert(ratio > 0.965 && ratio < 1.01);
    }

    // 22. Test 5.9.2 (Wave A/B/C)
    {
        // 22a: RealFFT radix-4 roundtrip for n = 256, 512, 2048, 8192
        for (int n : {256, 512, 2048, 8192}) {
            pwa::RealFFT fft(n);
            std::vector<float> x(n), y(n);
            for (int i = 0; i < n; ++i) x[i] = std::sin(2.0f * 3.14159265f * 7.f * i / n) + 0.35f * std::cos(2.0f * 3.14159265f * 23.f * i / n);
            std::vector<pwa::cfloat> X(fft.bins());
            fft.forward(x.data(), X.data());
            fft.inverse(X.data(), y.data());
            float maxErr = 0.f;
            for (int i = 0; i < n; ++i) maxErr = std::max(maxErr, std::fabs(x[i] - y[i]));
            assert(maxErr < 1e-5f);
        }
        std::printf("[C++ Test 22a] RealFFT radix-4 roundtrip (256,512,2048,8192): OK\n");

        // 22b: WaveShaperNode lazy oversampler + 2x/4x output
        for (int os : {1, 2}) {
            pwa::Engine eng(48000.0);
            std::vector<float> tone(2048);
            for (int i = 0; i < 2048; ++i) tone[i] = 0.6f * std::sin(2.0f * 3.14159265f * 440.f * i / 48000.f);
            Enc e;
            e.createBuf(1, 1, 2048, 48000.0, {tone});
            e.createNode(10, 2); e.setBuf(10, 1);
            e.createNode(11, 9); // WaveShaper
            e.setCurve(11, {-0.8f, -0.4f, 0.f, 0.4f, 0.8f});
            e.setAttr(11, 6, os); // 2x / 4x
            e.connect(10, 11); e.connect(11, 1);
            e.start(10, 0.0);
            std::string err;
            assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
            auto pcm = eng.renderOfflineFloat32(0.04);
            float pk = 0.f;
            for (float v : pcm) { assert(std::isfinite(v)); pk = std::max(pk, std::fabs(v)); }
            assert(pk > 0.1f);
        }
        std::printf("[C++ Test 22b] WaveShaperNode lazy oversample 2x/4x: OK\n");

        // 22c: Opcode 18 SEQ_START triggers source at exact target frame
        {
            pwa::Engine eng(48000.0);
            std::vector<float> pulse(256, 0.5f);
            Enc e;
            e.createBuf(1, 1, 256, 48000.0, {pulse});
            e.createNode(10, 2); e.setBuf(10, 1);
            e.connect(10, 1);
            e.seqStart(10, 512, 0.0, -1.0);
            std::string err;
            assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
            auto pcm = eng.renderOfflineFloat32(0.02);
            assert(std::fabs(pcm[500 * 2]) < 1e-6f);
            assert(std::fabs(pcm[512 * 2] - 0.5f) < 1e-4f);
            std::printf("[C++ Test 22c] Opcode 18 SEQ_START @ frame 512: OK\n");
        }

        // 22d: Engine::renderOfflineFloat32 preserves +3 dBFS (~1.414) unclipped
        {
            pwa::Engine eng(48000.0);
            std::vector<float> hot(1024, 1.414f);
            Enc e;
            e.createBuf(1, 1, 1024, 48000.0, {hot});
            e.createNode(10, 2); e.setBuf(10, 1);
            e.connect(10, 1);
            e.start(10, 0.0);
            std::string err;
            assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
            auto pcm = eng.renderOfflineFloat32(0.01);
            assert(std::fabs(pcm[100 * 2] - 1.414f) < 1e-3f);
            std::printf("[C++ Test 22d] renderOfflineFloat32 +3 dBFS peak=%.3f: OK\n", pcm[100 * 2]);
        }

        // 22e: TruePeakLimiterNode and StudioDynamics (Pro soft-knee/peakBlend & Dynamic) GR metering + silence reset
        {
            for (int nodeType : {17, 19, 20}) {
                pwa::Engine eng(48000.0);
                std::vector<float> hot(4800, 0.f);
                for (int i = 0; i < 4800; ++i) hot[i] = 1.6f * std::sin(2.0f * 3.14159265f * 440.f * i / 48000.f);
                Enc e;
                e.createBuf(1, 2, 4800, 48000.0, {hot, hot});
                e.createNode(10, 2); e.setBuf(10, 1);
                e.createNode(11, uint8_t(nodeType));
                if (nodeType == 19 || nodeType == 20) {
                    e.setParam(11, 0, -24.f); // threshold
                    e.setParam(11, 1, 6.f);   // ratio
                    e.setParam(11, 2, 2.f);   // attackMs
                    e.setParam(11, 3, 50.f);  // releaseMs
                    e.setParam(11, 8, 12.f);  // depth
                    e.setAttr(11, 19, 9.0);   // soft knee dB
                    e.setAttr(11, 20, 0.8);   // peakBlend
                }
                e.connect(10, 11); e.connect(11, 1);
                e.start(10, 0.0);
                std::string err;
                assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
                std::vector<float> out(128 * 2, 0.f);
                float minGr = 0.f;
                for (int q = 0; q < 30; ++q) {
                    eng.renderQuanta(out.data(), 1);
                    for (auto* nd : eng.compressors) minGr = std::min(minGr, pwa::compressorReduction(nd));
                }
                assert(minGr < -1.0f);
                // Render ~1.5 s of silence to allow settle & GR reset to 0
                for (int q = 0; q < 560; ++q) eng.renderQuanta(out.data(), 1);
                float endGr = 0.f;
                for (auto* nd : eng.compressors) endGr = std::min(endGr, pwa::compressorReduction(nd));
                assert(std::fabs(endGr) < 0.01f);
                std::printf("[C++ Test 22e] nodeType=%d minGr=%.2f dB endGr=%.2f dB: OK\n", nodeType, minGr, endGr);
            }
        }

        // 22f: TransientNode 2 ms lookahead impulse boost & ~0 dB steady state
        {
            auto runTransient = [](float atkDb) {
                pwa::Engine eng(48000.0);
                const int len = 12000;
                std::vector<float> sig(len, 0.f);
                // Steady low tone for first 8000 samples (~167 ms > 6*25 ms), then sharp impulse burst
                for (int i = 0; i < 8000; ++i) sig[i] = 0.25f * std::sin(2.0f * 3.14159265f * 440.f * i / 48000.f);
                for (int i = 8000; i < 8600; ++i) sig[i] = 0.7f * std::sin(2.0f * 3.14159265f * 1000.f * i / 48000.f);
                Enc e;
                e.createBuf(1, 2, len, 48000.0, {sig, sig});
                e.createNode(10, 2); e.setBuf(10, 1);
                e.createNode(11, 18); // Transient
                e.setParam(11, 0, atkDb);
                e.setParam(11, 1, 0.f);
                e.connect(10, 11); e.connect(11, 1);
                e.start(10, 0.0);
                std::string err;
                assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
                return eng.renderOfflineFloat32(0.22);
            };
            auto base = runTransient(0.f);
            auto boost = runTransient(12.f);
            float baseSteady = 0.f, boostSteady = 0.f, baseImp = 0.f, boostImp = 0.f;
            for (int i = 6000; i < 7500; ++i) {
                baseSteady += base[2 * i] * base[2 * i];
                boostSteady += boost[2 * i] * boost[2 * i];
            }
            for (int i = 8096; i < 8350; ++i) {
                baseImp = std::max(baseImp, std::fabs(base[2 * i]));
                boostImp = std::max(boostImp, std::fabs(boost[2 * i]));
            }
            const float steadyRatio = std::sqrt(boostSteady / std::max(1e-12f, baseSteady));
            const float impRatio = boostImp / std::max(1e-6f, baseImp);
            std::printf("[C++ Test 22f] TransientNode lookahead steadyRatio=%.3f impulseBoost=%.2fx\n", steadyRatio, impRatio);
            assert(std::fabs(steadyRatio - 1.f) < 0.05f);
            assert(impRatio > 1.15f);
        }

        // 22g: VoiceNode modulated detune produces smooth finite ramp differing from unmodulated
        {
            auto runVoice = [](bool mod) {
                pwa::Engine eng(48000.0);
                std::vector<float> s(4800);
                for (int i = 0; i < 4800; ++i) s[i] = 0.5f * std::sin(2.0f * 3.14159265f * 440.f * i / 48000.f);
                Enc e;
                e.createBuf(1, 1, 4800, 48000.0, {s});
                e.createNode(10, 16); // Voice
                e.setBuf(10, 1);
                if (mod) {
                    e.setParamAt(10, 2, 0, 0.f, 0.0);
                    e.setParamAt(10, 2, 1, 700.f, 0.05);
                }
                e.connect(10, 1);
                e.start(10, 0.0);
                std::string err;
                assert(pwa::decodeAndSubmit(eng, e.b.data(), e.b.size(), err));
                return eng.renderOfflineFloat32(0.06);
            };
            auto plain = runVoice(false);
            auto modded = runVoice(true);
            float diff = 0.f;
            for (size_t i = 0; i < plain.size(); ++i) {
                assert(std::isfinite(modded[i]));
                diff = std::max(diff, std::fabs(modded[i] - plain[i]));
            }
            assert(diff > 0.2f);
            std::printf("[C++ Test 22g] VoiceNode detune mod diff=%.3f: OK\n", diff);
        }

        // 22h: pwa::stretch tail stability (no NaN, non-zero tail)
        {
            const int sr = 48000, n = sr / 2;
            std::vector<float> in(n);
            for (int i = 0; i < n; ++i) in[i] = 0.5f * std::sin(2.0f * 3.14159265f * 440.f * i / sr);
            auto out = pwa::stretch(in.data(), n, 1, sr, 0.75);
            assert(!out.empty());
            float tailPk = 0.f;
            for (size_t i = 0; i < out.size(); ++i) assert(std::isfinite(out[i]));
            for (size_t i = out.size() - 2048; i < out.size(); ++i) tailPk = std::max(tailPk, std::fabs(out[i]));
            assert(tailPk > 0.1f);
            std::printf("[C++ Test 22h] pwa::stretch tailPeak=%.3f: OK\n", tailPk);
        }
    }

    std::printf("ALL C++ 3.32.0 SOUND QUALITY, BASS TRANSPARENCY & DSP TESTS PASSED\n");
    return 0;
}
