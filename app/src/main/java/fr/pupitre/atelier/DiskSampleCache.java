package fr.pupitre.atelier;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/** Rebuildable copies of imported samples, with a strict size cap and atomic publication. */
final class DiskSampleCache {
    private static final long BYTE_LIMIT = 1024L * 1024 * 1024;
    static final int CHUNK_BYTES = 192 * 1024;
    private static final int MAX_WRITES = 6;
    private static final long TOUCH_INTERVAL_MS = 60_000L;
    private final File root;
    private final Map<String, Transfer> writes = new HashMap<>();
    private final LinkedHashMap<String, CacheEntry> entries = new LinkedHashMap<>(256, 0.75f, true);
    private long usedBytes = 0;
    private boolean indexed = false;

    DiskSampleCache(File root) {
        this.root = root;
        // Partials belong to transfers in the current bridge only.
        File[] partials = root.listFiles((dir, name) -> name.endsWith(".part"));
        if (partials != null) for (File file : partials) file.delete();
    }

    private static boolean isValidHash(String hash) {
        return hash != null && hash.matches("[0-9a-f]{64}");
    }

    private File audioFile(String hash) {
        return isValidHash(hash) ? new File(root, hash + ".audio") : null;
    }

    private void ensureIndexed() {
        if (indexed || !root.isDirectory()) return;
        File[] files = root.listFiles((dir, name) -> name.endsWith(".audio"));
        if (files == null) return;
        entries.clear();
        usedBytes = 0;
        Arrays.sort(files, Comparator.comparingLong(File::lastModified));
        for (File file : files) {
            if (!file.isFile()) continue;
            String name = file.getName();
            String hash = name.substring(0, name.length() - 6);
            if (!isValidHash(hash)) continue;
            long len = file.length();
            entries.put(hash, new CacheEntry(file, len, file.lastModified()));
            usedBytes += len;
        }
        indexed = true;
    }

    private static void touchIfStale(CacheEntry entry, long now) {
        if (now - entry.lastTouchMs >= TOUCH_INTERVAL_MS) {
            entry.file.setLastModified(now);
            entry.lastTouchMs = now;
        }
    }

    private boolean isActiveTarget(File file) {
        for (Transfer transfer : writes.values()) {
            if (transfer.target.equals(file)) return true;
        }
        return false;
    }

    synchronized File ready(String hash) {
        if (!isValidHash(hash)) return null;
        ensureIndexed();
        CacheEntry entry = entries.get(hash);
        if (entry == null) return null;
        if (!entry.file.isFile()) {
            entries.remove(hash);
            usedBytes -= entry.length;
            return null;
        }
        touchIfStale(entry, System.currentTimeMillis());
        return entry.file;
    }

    synchronized String begin(String hash, long expected) throws IOException {
        File target = audioFile(hash);
        if (target == null || expected < 44 || expected > BYTE_LIMIT || writes.size() >= MAX_WRITES) return "";
        if (!root.isDirectory() && !root.mkdirs()) return "";
        ensureIndexed();
        if (!indexed) return "";
        CacheEntry existing = entries.get(hash);
        if (existing != null) {
            if (!existing.file.isFile()) {
                entries.remove(hash);
                usedBytes -= existing.length;
            } else if (existing.length == expected) {
                touchIfStale(existing, System.currentTimeMillis());
                return "ready";
            }
        }
        long reserved = expected;
        for (Transfer transfer : writes.values()) {
            if (transfer.target.equals(target)) return "";
            reserved += transfer.length;
        }
        Iterator<Map.Entry<String, CacheEntry>> it = entries.entrySet().iterator();
        while (usedBytes + reserved > BYTE_LIMIT && it.hasNext()) {
            CacheEntry entry = it.next().getValue();
            if (entry.file.equals(target) || isActiveTarget(entry.file)) continue;
            if (entry.file.delete() || !entry.file.exists()) {
                usedBytes -= entry.length;
                it.remove();
            }
        }
        if (usedBytes + reserved > BYTE_LIMIT || root.getUsableSpace() < expected) return "";
        String token = UUID.randomUUID().toString();
        File partial = new File(root, token + ".part");
        writes.put(token, new Transfer(hash, partial, target, expected));
        return token;
    }

    synchronized boolean append(String token, byte[] bytes) {
        Transfer transfer = writes.get(token);
        if (transfer == null || bytes.length == 0 || bytes.length > CHUNK_BYTES ||
                transfer.written + bytes.length > transfer.length) return false;
        try {
            transfer.output.write(bytes);
            transfer.digest.update(bytes);
            transfer.written += bytes.length;
            return true;
        } catch (IOException e) {
            abort(token);
            return false;
        }
    }

    synchronized boolean commit(String token) {
        Transfer transfer = writes.remove(token);
        if (transfer == null) return false;
        boolean installed = false;
        try {
            transfer.output.close();
            if (transfer.written != transfer.length || !hex(transfer.digest.digest()).equals(transfer.hash)) return false;
            installed = transfer.partial.renameTo(transfer.target);
            if (installed) {
                ensureIndexed();
                CacheEntry previous = entries.remove(transfer.hash);
                if (previous != null) usedBytes -= previous.length;
                entries.put(transfer.hash, new CacheEntry(transfer.target, transfer.length, System.currentTimeMillis()));
                usedBytes += transfer.length;
            }
            return installed;
        } catch (IOException e) {
            return false;
        } finally {
            if (!installed) transfer.partial.delete();
        }
    }

    synchronized void abort(String token) {
        Transfer transfer = writes.remove(token);
        if (transfer == null) return;
        try { transfer.output.close(); } catch (IOException ignored) {}
        transfer.partial.delete();
    }

    synchronized void abortAll() {
        for (String token : writes.keySet().toArray(new String[0])) abort(token);
    }

    synchronized long bytesUsed() {
        ensureIndexed();
        return Math.max(0L, usedBytes);
    }

    synchronized long clearAll() {
        ensureIndexed();
        long freed = 0L;
        Iterator<Map.Entry<String, CacheEntry>> it = entries.entrySet().iterator();
        while (it.hasNext()) {
            CacheEntry entry = it.next().getValue();
            if (isActiveTarget(entry.file)) continue;
            long len = entry.file.isFile() ? entry.file.length() : entry.length;
            if (!entry.file.exists() || entry.file.delete()) {
                if (len > 0L) freed += len;
                usedBytes -= entry.length;
                it.remove();
            }
        }
        if (usedBytes < 0L) usedBytes = 0L;
        if (root.isDirectory()) {
            File[] partials = root.listFiles((dir, name) -> name.endsWith(".part"));
            if (partials != null) {
                for (File part : partials) {
                    boolean active = false;
                    for (Transfer transfer : writes.values()) {
                        if (transfer.partial.equals(part)) { active = true; break; }
                    }
                    if (!active && part.isFile()) {
                        long len = part.length();
                        if (part.delete() && len > 0L) freed += len;
                    }
                }
            }
        }
        return freed;
    }

    private static String hex(byte[] bytes) {
        StringBuilder out = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) {
            out.append(Character.forDigit((value & 0xff) >>> 4, 16));
            out.append(Character.forDigit(value & 15, 16));
        }
        return out.toString();
    }

    private static final class CacheEntry {
        final File file;
        final long length;
        long lastTouchMs;

        CacheEntry(File file, long length, long lastTouchMs) {
            this.file = file;
            this.length = length;
            this.lastTouchMs = lastTouchMs;
        }
    }

    private static final class Transfer {
        final String hash;
        final File partial, target;
        final long length;
        final FileOutputStream output;
        final MessageDigest digest;
        long written;

        Transfer(String hash, File partial, File target, long length) throws IOException {
            this.hash = hash;
            this.partial = partial;
            this.target = target;
            this.length = length;
            try { digest = MessageDigest.getInstance("SHA-256"); }
            catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
            output = new FileOutputStream(partial);
        }
    }
}
