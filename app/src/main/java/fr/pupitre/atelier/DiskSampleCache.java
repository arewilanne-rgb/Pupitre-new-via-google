package fr.pupitre.atelier;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Rebuildable copies of imported samples, with a strict size cap and atomic publication. */
final class DiskSampleCache {
    private static final long BYTE_LIMIT = 512L * 1024 * 1024;
    static final int CHUNK_BYTES = 192 * 1024;
    private static final int MAX_WRITES = 4;
    private final File root;
    private final Map<String, Transfer> writes = new HashMap<>();

    DiskSampleCache(File root) {
        this.root = root;
        // Partials belong to transfers in the current bridge only.
        File[] partials = root.listFiles((dir, name) -> name.endsWith(".part"));
        if (partials != null) for (File file : partials) file.delete();
    }

    private File audioFile(String hash) {
        return hash != null && hash.matches("[0-9a-f]{64}") ? new File(root, hash + ".audio") : null;
    }

    synchronized File ready(String hash) {
        File file = audioFile(hash);
        if (file == null || !file.isFile()) return null;
        file.setLastModified(System.currentTimeMillis());
        return file;
    }

    synchronized String begin(String hash, long expected) throws IOException {
        File target = audioFile(hash);
        if (target == null || expected < 44 || expected > BYTE_LIMIT || writes.size() >= MAX_WRITES) return "";
        if (!root.isDirectory() && !root.mkdirs()) return "";
        if (target.isFile() && target.length() == expected) {
            target.setLastModified(System.currentTimeMillis());
            return "ready";
        }
        long reserved = expected;
        for (Transfer transfer : writes.values()) {
            if (transfer.target.equals(target)) return "";
            reserved += transfer.length;
        }
        File[] files = root.listFiles((dir, name) -> name.endsWith(".audio"));
        if (files == null) return "";
        long used = 0;
        for (File file : files) used += file.length();
        Arrays.sort(files, Comparator.comparingLong(File::lastModified));
        for (File file : files) {
            if (used + reserved <= BYTE_LIMIT) break;
            long size = file.length();
            if (file.delete()) used -= size;
        }
        if (used + reserved > BYTE_LIMIT || root.getUsableSpace() < expected) return "";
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

    private static String hex(byte[] bytes) {
        StringBuilder out = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) {
            out.append(Character.forDigit((value & 0xff) >>> 4, 16));
            out.append(Character.forDigit(value & 15, 16));
        }
        return out.toString();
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
