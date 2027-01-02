package fr.pupitre.atelier;

import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.File;
import org.json.JSONObject;

/** JNI control separated across engineLock (live engine), streamLock (streaming export), and internally synchronized DiskSampleCache. */
public final class NativeEngine {
    private static final boolean loaded;
    static {
        boolean ok = false;
        try {
            System.loadLibrary("pupitre_audio");
            ok = true;
        } catch (UnsatisfiedLinkError | SecurityException e) {
        }
        loaded = ok;
    }

    private final DiskSampleCache cache;
    private final File streamDir;
    private final Object engineLock = new Object();
    private final Object streamLock = new Object();
    private long handle = 0;
    private long streamHandle = 0;

    public NativeEngine() {
        this(new File(System.getProperty("java.io.tmpdir"), "pupitre-cache"));
    }

    public NativeEngine(File cacheDir) {
        File root = cacheDir != null ? cacheDir : new File(System.getProperty("java.io.tmpdir"), "pupitre-cache");
        this.streamDir = root;
        this.cache = new DiskSampleCache(new File(root, "samples"));
    }

    private static native long create(int rate, double seconds);
    private static native void destroy(long p);
    private static native void suspend(long p, boolean on);
    private static native String submit(long p, byte[] bytes);
    private static native String clock(long p);
    private static native String state(long p);
    private static native byte[] spectrum(long p, int id, int bins);
    private static native byte[] read(long p, int id, int count, boolean capture);
    private static native String loadPreparedSample(long p, int bufId, String path, int offset, int loopStart, int loopEnd, int crossfade, boolean linear, boolean levels);
    private static native String loadWavBytes(long p, int bufId, byte[] bytes);
    private static native boolean scheduleSeq(long p, long atFrame, int nodeId, int kind, int paramIdx, double arg0, double arg1, float val);
    private static native void clearSeq(long p);
    private static native byte[] renderOfflineWav24(int sr, double durationSec, byte[] cmdBytes, boolean tpdfDither);
    private static native byte[] renderOfflineFloat32(int sr, double durationSec, byte[] cmdBytes);
    private static native byte[] stretchPCM(byte[] data, int sr, int channels, double rate);
    private static native long streamCreate(String path, int sr, int frames, boolean noise);
    private static native boolean streamPush(long h, byte[] bytes);
    private static native boolean streamRender(long h);
    private static native byte[] streamRead(long h);
    private static native void streamFree(long h);

    private static byte[] decodeBase64(String base64) {
        if (base64 == null) return null;
        try {
            return Base64.decode(base64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private void stopEngineLocked() {
        if (handle != 0) {
            long p = handle;
            handle = 0;
            if (loaded) destroy(p);
        }
    }
    @JavascriptInterface public boolean engineAvailable() { return loaded; }

    @JavascriptInterface public String engineStart(String json) {
        synchronized (engineLock) {
            stopEngineLocked();
            if (!loaded) return "{\"ok\":false,\"error\":\"bibliotheque absente\"}";
            try {
                JSONObject o = new JSONObject(json != null ? json : "{}");
                Object hint = o.opt("latencyHint");
                double seconds = hint instanceof Number
                    ? ((Number) hint).doubleValue()
                    : ("playback".equals(hint) ? 0.10 : 0.016);
                handle = create(o.optInt("sampleRate", 0), Math.max(0.004, Math.min(0.25, seconds)));
                return handle == 0 ? "{\"ok\":false,\"error\":\"sortie audio indisponible\"}" : state(handle);
            } catch (Exception e) {
                stopEngineLocked();
                return "{\"ok\":false,\"error\":\"demarrage impossible\"}";
            }
        }
    }

    @JavascriptInterface public String engineSubmit(String base64) {
        byte[] bytes = decodeBase64(base64);
        if (bytes == null) return "commande invalide";
        synchronized (engineLock) {
            if (handle == 0) return "moteur ferme";
            try {
                return submit(handle, bytes);
            } catch (Exception e) {
                return "commande invalide";
            }
        }
    }

    @JavascriptInterface public String engineState() {
        synchronized (engineLock) {
            return handle == 0 ? "{\"failed\":true}" : state(handle);
        }
    }

    @JavascriptInterface public double engineNow() { return (double) System.nanoTime(); }

    @JavascriptInterface public String engineAnalyser(int id, int n) {
        byte[] out;
        synchronized (engineLock) {
            if (handle == 0 || !loaded) return "";
            out = read(handle, id, n, false);
        }
        return out == null || out.length == 0 ? "" : Base64.encodeToString(out, Base64.NO_WRAP);
    }

    @JavascriptInterface public String engineCapture(int id) {
        byte[] out;
        synchronized (engineLock) {
            if (handle == 0 || !loaded) return "";
            out = read(handle, id, 0, true);
        }
        return out == null || out.length == 0 ? "" : Base64.encodeToString(out, Base64.NO_WRAP);
    }

    @JavascriptInterface public void engineSuspend(boolean on) {
        synchronized (engineLock) {
            if (handle != 0 && loaded) suspend(handle, on);
        }
    }

    @JavascriptInterface public void engineStop() {
        cache.abortAll();
        synchronized (streamLock) {
            if (streamHandle != 0) {
                long s = streamHandle;
                streamHandle = 0;
                if (loaded) streamFree(s);
            }
        }
        synchronized (engineLock) {
            stopEngineLocked();
        }
    }

    @JavascriptInterface public String diskSampleBegin(String hash, long expected) {
        try {
            String token = cache.begin(hash, expected);
            return token != null ? token : "";
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface public boolean diskSampleAppend(String token, String base64) {
        if (token == null || token.isEmpty()) return false;
        byte[] bytes = decodeBase64(base64);
        if (bytes == null || bytes.length == 0) return false;
        return cache.append(token, bytes);
    }

    @JavascriptInterface public boolean diskSampleCommit(String token) {
        return token != null && !token.isEmpty() && cache.commit(token);
    }

    @JavascriptInterface public void diskSampleAbort(String token) {
        if (token != null && !token.isEmpty()) cache.abort(token);
    }

    @JavascriptInterface public String engineLoadCachedSample(int bufId, String hash, int offset, int loopStart, int loopEnd, int crossfade, boolean linear, boolean levels) {
        if (!loaded || bufId <= 0) return "{\"ok\":false}";
        File file = cache.ready(hash);
        if (file == null) return "{\"ok\":false}";
        synchronized (engineLock) {
            if (handle == 0) return "{\"ok\":false}";
            try {
                String res = loadPreparedSample(handle, bufId, file.getAbsolutePath(), offset, loopStart, loopEnd, crossfade, linear, levels);
                return res != null ? res : "{\"ok\":false}";
            } catch (Exception e) {
                return "{\"ok\":false}";
            }
        }
    }

    @JavascriptInterface public String engineLoadWavBytes(int bufId, String base64) {
        if (!loaded || bufId <= 0) return "{\"ok\":false}";
        byte[] bytes = decodeBase64(base64);
        if (bytes == null || bytes.length < 42) return "{\"ok\":false}";
        synchronized (engineLock) {
            if (handle == 0) return "{\"ok\":false}";
            try {
                String res = loadWavBytes(handle, bufId, bytes);
                return res != null ? res : "{\"ok\":false}";
            } catch (Exception e) {
                return "{\"ok\":false}";
            }
        }
    }

    @JavascriptInterface public String engineSpectrum(int id, int bins) {
        byte[] out;
        synchronized (engineLock) {
            if (handle == 0 || !loaded) return "";
            out = spectrum(handle, id, bins);
        }
        return out == null || out.length == 0 ? "" : Base64.encodeToString(out, Base64.NO_WRAP);
    }

    @JavascriptInterface public String engineClock() {
        synchronized (engineLock) {
            if (handle == 0 || !loaded) return "";
            String out = clock(handle);
            return out != null ? out : "";
        }
    }

    @JavascriptInterface public boolean engineScheduleSeq(long atFrame, int nodeId, int kind, int paramIdx, double arg0, double arg1, float val) {
        synchronized (engineLock) {
            if (handle == 0 || !loaded || nodeId <= 0) return false;
            return scheduleSeq(handle, atFrame, nodeId, kind, paramIdx, arg0, arg1, val);
        }
    }

    @JavascriptInterface public void engineClearSeq() {
        synchronized (engineLock) {
            if (handle != 0 && loaded) clearSeq(handle);
        }
    }

    @JavascriptInterface public String engineRenderOfflineWav24(int sr, double durationSec, String cmdBase64, boolean tpdfDither) {
        if (!loaded || sr < 8000 || sr > 192000 || durationSec <= 0.0 || durationSec > 600.0) return "";
        byte[] cmd = decodeBase64(cmdBase64);
        if (cmd == null) return "";
        try {
            byte[] wav = renderOfflineWav24(sr, durationSec, cmd, tpdfDither);
            return wav == null || wav.length == 0 ? "" : Base64.encodeToString(wav, Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface public String engineRenderOfflineFloat32(int sr, double durationSec, String cmdBase64) {
        if (!loaded || sr < 8000 || sr > 192000 || durationSec <= 0.0 || durationSec > 600.0) return "";
        byte[] cmd = decodeBase64(cmdBase64);
        if (cmd == null) return "";
        try {
            byte[] pcm = renderOfflineFloat32(sr, durationSec, cmd);
            return pcm == null || pcm.length == 0 ? "" : Base64.encodeToString(pcm, Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }
    @JavascriptInterface public String engineStretchPCM(String pcmBase64, int sr, int channels, double rate) {
        if (!loaded) return "";
        byte[] pcm = decodeBase64(pcmBase64);
        if (pcm == null || pcm.length == 0) return "";
        try {
            byte[] out = stretchPCM(pcm, sr, channels, rate);
            return out == null || out.length == 0 ? "" : Base64.encodeToString(out, Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface public boolean engineStreamBegin(int sr, int frames, boolean dither) {
        synchronized (streamLock) {
            if (!loaded || streamHandle != 0 || sr < 8000 || sr > 192000 || frames < 1) return false;
            try {
                if (!streamDir.isDirectory() && !streamDir.mkdirs()) return false;
                File tmp = new File(streamDir, "stream-" + System.nanoTime() + ".tmp");
                streamHandle = streamCreate(tmp.getAbsolutePath(), sr, frames, dither);
                return streamHandle != 0;
            } catch (Exception e) {
                return false;
            }
        }
    }

    @JavascriptInterface public boolean engineStreamPush(String base64) {
        byte[] bytes = decodeBase64(base64);
        if (bytes == null || bytes.length == 0) return false;
        synchronized (streamLock) {
            if (!loaded || streamHandle == 0) return false;
            return streamPush(streamHandle, bytes);
        }
    }

    @JavascriptInterface public boolean engineStreamRender() {
        synchronized (streamLock) {
            if (!loaded || streamHandle == 0) return false;
            return streamRender(streamHandle);
        }
    }

    @JavascriptInterface public String engineStreamRead() {
        byte[] out;
        synchronized (streamLock) {
            if (!loaded || streamHandle == 0) return "";
            out = streamRead(streamHandle);
            if (out == null || out.length == 0) {
                long s = streamHandle;
                streamHandle = 0;
                streamFree(s);
                return "";
            }
        }
        return Base64.encodeToString(out, Base64.NO_WRAP);
    }

    @JavascriptInterface public void engineStreamEnd() {
        synchronized (streamLock) {
            if (streamHandle != 0) {
                long s = streamHandle;
                streamHandle = 0;
                if (loaded) streamFree(s);
            }
        }
    }
    long diskCacheBytes() {
        return cache.bytesUsed();
    }

    long clearDiskCache() {
        return cache.clearAll();
    }
}
