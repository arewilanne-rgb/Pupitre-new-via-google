package fr.pupitre.atelier;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.provider.Settings;
import android.webkit.WebView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * Inspects shared storage for already-imported bank archives, old Pupitre backups,
 * old APKs/installers, and unpacked SFZ/Decent folders. Deletion is strictly bounded
 * by an explicit allowlist of regular files outside Android/data and Android/obb.
 */
public final class StorageCleaner {
    public static final int ACCESS_REQUEST = 4105, READ_REQUEST = 4106;
    private static final long MAX_PRESET_BYTES = 4L * 1024L * 1024L;
    private static final long MAX_ARCHIVE_HASH_BYTES = 400L * 1024L * 1024L;
    private static final int MAX_FOLDER_FILES = 5000;
    private static final Pattern BACKUP_JSON_ZIP = Pattern.compile("^pupitre-sauvegarde-.*\\.(json|zip)$");
    private static final Pattern INSTALLER_SPLIT = Pattern.compile("^pupitre-.*\\.zip\\.\\d{3}$");

    private final Activity activity;
    private final WebView web;
    private final AtomicBoolean running = new AtomicBoolean(false);
    private final AtomicBoolean cancelled = new AtomicBoolean(false);
    private final AtomicBoolean disposed = new AtomicBoolean(false);
    private volatile boolean waitingPermission = false;
    private volatile String pendingKnownSourcesJson = "{}";

    public StorageCleaner(Activity a, WebView w) {
        activity = a;
        web = w;
    }

    public boolean hasStorageAccess() {
        if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
        return activity.checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    public void requestAccess() {
        requestAccess("{}");
    }

    public void requestAccess(final String knownSourcesJson) {
        pendingKnownSourcesJson = knownSourcesJson != null ? knownSourcesJson : "{}";
        if (hasStorageAccess()) {
            scan(pendingKnownSourcesJson);
            return;
        }
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                waitingPermission = true;
                try {
                    if (Build.VERSION.SDK_INT >= 30) {
                        Intent i = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                                Uri.parse("package:" + activity.getPackageName()));
                        try {
                            activity.startActivityForResult(i, ACCESS_REQUEST);
                        } catch (Exception e) {
                            activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION), ACCESS_REQUEST);
                        }
                    } else {
                        activity.requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE}, READ_REQUEST);
                    }
                } catch (Exception e) {
                    waitingPermission = false;
                    error("Autorisation d’accès au stockage indisponible.");
                }
            }
        });
    }

    public boolean permissions(int request) {
        if (request != READ_REQUEST) return false;
        permissionReturned();
        return true;
    }

    public boolean result(int request, int result, Intent data) {
        if (request != ACCESS_REQUEST) return false;
        permissionReturned();
        return true;
    }

    private void permissionReturned() {
        if (!waitingPermission) return;
        waitingPermission = false;
        if (hasStorageAccess()) scan(pendingKnownSourcesJson);
        else error("Accès non accordé. Active « Accès à tous les fichiers » pour analyser la tablette.");
    }

    public void cancel() {
        cancelled.set(true);
    }

    public void dispose() {
        disposed.set(true);
        cancelled.set(true);
    }

    private ArrayList<File> canonicalRoots() {
        ArrayList<File> raw = new ArrayList<>();
        raw.add(Environment.getExternalStorageDirectory());
        if (Build.VERSION.SDK_INT >= 30) {
            StorageManager sm = (StorageManager) activity.getSystemService(Activity.STORAGE_SERVICE);
            if (sm != null) {
                for (StorageVolume v : sm.getStorageVolumes()) {
                    File f = v.getDirectory();
                    if (f != null) raw.add(f);
                }
            }
        }
        for (File f : activity.getExternalFilesDirs(null)) {
            if (f == null) continue;
            File p = f;
            for (int i = 0; i < 4 && p != null; i++) p = p.getParentFile();
            if (p != null) raw.add(p);
        }
        ArrayList<File> canonical = new ArrayList<>();
        HashSet<String> seen = new HashSet<>();
        for (File r : raw) {
            if (r == null) continue;
            try {
                File c = r.getCanonicalFile();
                if (c.isDirectory() && seen.add(c.getPath())) canonical.add(c);
            } catch (IOException | SecurityException ignored) { }
        }
        return canonical;
    }

    private static boolean within(File f, File root) {
        String fp = f.getPath();
        String rp = root.getPath();
        return fp.equals(rp) || fp.startsWith(rp + File.separator);
    }

    private static boolean isProtectedAndroidPath(File f, List<File> roots) {
        String low = f.getPath().toLowerCase(Locale.ROOT);
        for (File root : roots) {
            String base = root.getPath().toLowerCase(Locale.ROOT);
            if (!low.startsWith(base + File.separator) && !low.equals(base)) continue;
            String rel = low.substring(base.length());
            if (rel.startsWith("/android/data/") || rel.equals("/android/data")
                    || rel.startsWith("/android/obb/") || rel.equals("/android/obb")) {
                return true;
            }
        }
        return false;
    }

    public static boolean isAllowedCleanupName(String name) {
        if (name == null || name.isEmpty()) return false;
        String n = name.toLowerCase(Locale.ROOT);
        if (n.endsWith(".zip") || n.endsWith(".dslibrary") || n.endsWith(".sf2")) return true;
        if (BACKUP_JSON_ZIP.matcher(n).matches()) return true;
        if (n.startsWith("pupitre-") && (n.endsWith(".apk") || n.endsWith(".html"))) return true;
        if (INSTALLER_SPLIT.matcher(n).matches()) return true;
        return false;
    }

    private static boolean isBackupName(String name) {
        return name != null && BACKUP_JSON_ZIP.matcher(name.toLowerCase(Locale.ROOT)).matches();
    }

    private static boolean isInstallerName(String name) {
        if (name == null) return false;
        String n = name.toLowerCase(Locale.ROOT);
        return (n.startsWith("pupitre-") && (n.endsWith(".apk") || n.endsWith(".html")))
                || INSTALLER_SPLIT.matcher(n).matches();
    }

    private static boolean isSafeManagedFile(File f, List<File> canonicalRoots) {
        if (f == null || !f.isAbsolute() || !isAllowedCleanupName(f.getName())) return false;
        try {
            File abs = f.getAbsoluteFile();
            File can = f.getCanonicalFile();
            // Refuse symlinks and non-regular files (directories, sockets, etc.).
            if (!abs.equals(can) || !can.isFile()) return false;
            boolean inside = false;
            for (File root : canonicalRoots) {
                if (within(can, root)) {
                    inside = true;
                    break;
                }
            }
            return inside && !isProtectedAndroidPath(can, canonicalRoots);
        } catch (IOException | SecurityException e) {
            return false;
        }
    }

    private static String relativeDir(File file, List<File> roots) {
        File parent = file.getParentFile();
        if (parent == null) return "";
        String pp = parent.getPath();
        for (File root : roots) {
            String rp = root.getPath();
            if (pp.equals(rp)) return "/";
            if (pp.startsWith(rp + File.separator)) {
                return pp.substring(rp.length() + 1);
            }
        }
        return pp;
    }

    private static Map<String, String> parseKnownSources(String json) {
        Map<String, String> map = new HashMap<>();
        if (json == null || json.isEmpty()) return map;
        try {
            JSONObject obj = new JSONObject(json);
            Iterator<String> it = obj.keys();
            while (it.hasNext()) {
                String k = it.next();
                String v = obj.optString(k, "");
                if (!v.isEmpty()) map.put(k, v);
            }
        } catch (Exception ignored) { }
        return map;
    }

    private static boolean isIgnoredMacEntry(String name) {
        if (name == null) return true;
        String norm = name.replace('\\', '/');
        String base = norm.substring(norm.lastIndexOf('/') + 1);
        return base.startsWith("._") || norm.startsWith("__MACOSX/") || norm.contains("/__MACOSX/");
    }

    private static String hex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(Character.forDigit((b & 0xff) >>> 4, 16));
            sb.append(Character.forDigit(b & 15, 16));
        }
        return sb.toString();
    }

    private static String sha256Stream(InputStream in) throws IOException, NoSuchAlgorithmException {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        return hex(md.digest());
    }

    private static String sha256String(String s) throws NoSuchAlgorithmException {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        return hex(md.digest(s.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }

    private static long estimateFolderSize(File dir, List<File> roots) {
        long total = 0L;
        int count = 0;
        ArrayDeque<File> q = new ArrayDeque<>();
        HashSet<String> seen = new HashSet<>();
        q.add(dir);
        while (!q.isEmpty() && count < MAX_FOLDER_FILES) {
            File cur = q.removeFirst();
            try {
                File can = cur.getCanonicalFile();
                if (isProtectedAndroidPath(can, roots) || !seen.add(can.getPath())) continue;
                File[] list = can.listFiles();
                if (list == null) continue;
                for (File item : list) {
                    count++;
                    if (count > MAX_FOLDER_FILES) break;
                    if (!item.getAbsoluteFile().equals(item.getCanonicalFile())) continue;
                    if (item.isDirectory()) q.addLast(item);
                    else if (item.isFile()) total += Math.max(0L, item.length());
                }
            } catch (IOException | SecurityException ignored) { }
        }
        return total;
    }

    public void scan(final String knownSourcesJson) {
        pendingKnownSourcesJson = knownSourcesJson != null ? knownSourcesJson : "{}";
        if (!hasStorageAccess()) {
            JSONObject o = new JSONObject();
            try { o.put("needPermission", true); } catch (Exception ignored) { }
            send(o);
            return;
        }
        if (!running.compareAndSet(false, true)) {
            error("Une analyse du stockage est déjà en cours.");
            return;
        }
        cancelled.set(false);
        final Map<String, String> known = parseKnownSources(pendingKnownSourcesJson);

        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    ArrayList<File> roots = canonicalRoots();
                    JSONArray rootNames = new JSONArray();
                    for (File r : roots) rootNames.put(r.getPath());

                    JSONArray backups = new JSONArray();
                    JSONArray installers = new JSONArray();
                    JSONArray archives = new JSONArray();
                    HashMap<String, JSONArray> folderFiles = new HashMap<>();
                    HashMap<String, File> folderRefs = new HashMap<>();

                    ArrayDeque<File> dirs = new ArrayDeque<>(roots);
                    HashSet<String> seen = new HashSet<>();
                    long visited = 0;

                    while (!dirs.isEmpty() && !cancelled.get() && !disposed.get()) {
                        File dir = dirs.removeFirst();
                        File canDir;
                        try {
                            canDir = dir.getCanonicalFile();
                        } catch (IOException | SecurityException e) {
                            continue;
                        }
                        boolean allowed = false;
                        for (File r : roots) {
                            if (within(canDir, r)) { allowed = true; break; }
                        }
                        if (!allowed || isProtectedAndroidPath(canDir, roots) || !seen.add(canDir.getPath())) continue;

                        File[] children;
                        try {
                            children = canDir.listFiles();
                        } catch (SecurityException e) {
                            continue;
                        }
                        if (children == null) continue;

                        for (File f : children) {
                            if (cancelled.get() || disposed.get()) break;
                            visited++;
                            if (visited % 500 == 0) progress(visited);

                            File can;
                            try {
                                can = f.getCanonicalFile();
                                if (!f.getAbsoluteFile().equals(can)) continue;
                            } catch (IOException | SecurityException e) {
                                continue;
                            }
                            if (can.isDirectory()) {
                                dirs.addLast(can);
                                continue;
                            }
                            if (!can.isFile()) continue;

                            String name = can.getName();
                            String low = name.toLowerCase(Locale.ROOT);
                            long size = can.length();
                            long modified = can.lastModified();
                            String relDir = relativeDir(can, roots);
                            String sourceId = Uri.fromFile(can).toString();
                            String identity = size + ":" + modified;

                            if (isBackupName(name)) {
                                JSONObject o = new JSONObject();
                                o.put("path", can.getPath());
                                o.put("sourceId", sourceId);
                                o.put("name", name);
                                o.put("size", size);
                                o.put("modified", modified);
                                o.put("dir", relDir);
                                backups.put(o);
                                continue;
                            }

                            if (isInstallerName(name)) {
                                JSONObject o = new JSONObject();
                                o.put("path", can.getPath());
                                o.put("sourceId", sourceId);
                                o.put("name", name);
                                o.put("size", size);
                                o.put("modified", modified);
                                o.put("dir", relDir);
                                installers.put(o);
                                continue;
                            }

                            if ((low.endsWith(".sfz") || low.endsWith(".dspreset")) && !isIgnoredMacEntry(name)) {
                                String parentKey = canDir.getPath();
                                JSONArray arr = folderFiles.get(parentKey);
                                if (arr == null) {
                                    arr = new JSONArray();
                                    folderFiles.put(parentKey, arr);
                                    folderRefs.put(parentKey, canDir);
                                }
                                JSONObject fi = new JSONObject();
                                fi.put("path", can.getPath());
                                fi.put("sourceId", sourceId);
                                fi.put("name", name);
                                fi.put("size", size);
                                fi.put("modified", modified);
                                arr.put(fi);
                                continue;
                            }

                            if (low.endsWith(".zip") || low.endsWith(".dslibrary")) {
                                inspectZipArchive(can, sourceId, identity, relDir, known, archives);
                                continue;
                            }

                            if (low.endsWith(".sf2") && size <= MAX_ARCHIVE_HASH_BYTES) {
                                JSONObject o = new JSONObject();
                                o.put("path", can.getPath());
                                o.put("sourceId", sourceId);
                                o.put("name", name);
                                o.put("size", size);
                                o.put("modified", modified);
                                o.put("dir", relDir);
                                o.put("kind", "sf2");
                                if (!identity.equals(known.get(sourceId))) {
                                    try (InputStream in = new FileInputStream(can)) {
                                        o.put("sha256", sha256Stream(in));
                                    } catch (Exception ignored) { }
                                }
                                archives.put(o);
                            }
                        }
                    }

                    JSONArray folders = new JSONArray();
                    for (Map.Entry<String, JSONArray> entry : folderFiles.entrySet()) {
                        if (cancelled.get() || disposed.get()) break;
                        File dirRef = folderRefs.get(entry.getKey());
                        JSONObject fo = new JSONObject();
                        fo.put("path", dirRef.getPath());
                        fo.put("dir", relativeDir(new File(dirRef, "x"), roots));
                        fo.put("size", estimateFolderSize(dirRef, roots));
                        fo.put("files", entry.getValue());
                        folders.put(fo);
                    }

                    JSONObject report = new JSONObject();
                    report.put("done", true);
                    report.put("stopped", cancelled.get());
                    report.put("visited", visited);
                    report.put("roots", rootNames);
                    report.put("backups", backups);
                    report.put("installers", installers);
                    report.put("archives", archives);
                    report.put("folders", folders);
                    send(report);
                } catch (Exception e) {
                    error("Analyse interrompue : " + e.getClass().getSimpleName());
                } finally {
                    running.set(false);
                }
            }
        }, "PupitreStorageCleanup").start();
    }

    private void inspectZipArchive(File file, String sourceId, String identity, String relDir,
                                   Map<String, String> known, JSONArray out) {
        try (ZipFile zip = new ZipFile(file)) {
            boolean hasPackJson = false;
            ArrayList<ZipEntry> dspresets = new ArrayList<>();
            ArrayList<String> sfzEntries = new ArrayList<>();
            Enumeration<? extends ZipEntry> en = zip.entries();
            while (en.hasMoreElements() && !cancelled.get()) {
                ZipEntry ze = en.nextElement();
                if (ze.isDirectory()) continue;
                String zn = ze.getName();
                if (isIgnoredMacEntry(zn)) continue;
                String zlow = zn.toLowerCase(Locale.ROOT);
                if (zlow.equals("pupitre-pack.json") || zlow.endsWith("/pupitre-pack.json")) {
                    hasPackJson = true;
                } else if (zlow.endsWith(".dspreset")) {
                    dspresets.add(ze);
                } else if (zlow.endsWith(".sfz")) {
                    sfzEntries.add(zn);
                }
            }
            if (cancelled.get()) return;

            long size = file.length();
            long modified = file.lastModified();
            String name = file.getName();

            if (!dspresets.isEmpty()) {
                JSONArray presetHashes = new JSONArray();
                JSONArray presetNames = new JSONArray();
                for (ZipEntry ze : dspresets) {
                    if (cancelled.get()) return;
                    if (ze.getSize() > MAX_PRESET_BYTES) continue;
                    try (InputStream in = zip.getInputStream(ze)) {
                        presetHashes.put(sha256Stream(in));
                        presetNames.put(ze.getName());
                    } catch (Exception ignored) { }
                }
                JSONObject o = new JSONObject();
                o.put("path", file.getPath());
                o.put("sourceId", sourceId);
                o.put("name", name);
                o.put("size", size);
                o.put("modified", modified);
                o.put("dir", relDir);
                o.put("kind", "decent-archive");
                o.put("presetHashes", presetHashes);
                o.put("presetNames", presetNames);
                out.put(o);
                return;
            }

            if ((hasPackJson || !sfzEntries.isEmpty()) && size <= MAX_ARCHIVE_HASH_BYTES) {
                JSONObject o = new JSONObject();
                o.put("path", file.getPath());
                o.put("sourceId", sourceId);
                o.put("name", name);
                o.put("size", size);
                o.put("modified", modified);
                o.put("dir", relDir);
                o.put("kind", hasPackJson ? "pupitre-pack" : "sfz-archive");
                JSONArray sfzArr = new JSONArray();
                for (String se : sfzEntries) sfzArr.put(se);
                o.put("sfzEntries", sfzArr);

                if (!identity.equals(known.get(sourceId))) {
                    String sha;
                    try (InputStream in = new FileInputStream(file)) {
                        sha = sha256Stream(in);
                    }
                    o.put("sha256", sha);
                    if (!hasPackJson && sfzEntries.size() > 1) {
                        JSONArray entryHashes = new JSONArray();
                        for (String se : sfzEntries) {
                            entryHashes.put(sha256String(sha + ":" + se));
                        }
                        o.put("sfzEntryHashes", entryHashes);
                    }
                }
                out.put(o);
            }
        } catch (Exception ignored) {
            // Unreadable or non-ZIP archive: skip safely.
        }
    }

    public String deleteFiles(String pathsJson) {
        JSONObject res = new JSONObject();
        JSONArray deleted = new JSONArray();
        JSONArray failed = new JSONArray();
        long freed = 0L;
        try {
            if (!hasStorageAccess()) {
                JSONObject err = new JSONObject();
                err.put("path", "");
                err.put("reason", "Accès au stockage requis");
                failed.put(err);
            } else {
                List<File> roots = canonicalRoots();
                JSONArray paths = new JSONArray(pathsJson != null ? pathsJson : "[]");
                for (int i = 0; i < paths.length(); i++) {
                    String path = paths.optString(i, "");
                    File f = new File(path);
                    if (!isSafeManagedFile(f, roots)) {
                        JSONObject err = new JSONObject();
                        err.put("path", path);
                        err.put("reason", "Chemin ou type de fichier refusé par sécurité");
                        failed.put(err);
                        continue;
                    }
                    File can = f.getCanonicalFile();
                    long len = can.length();
                    if (can.delete() && !can.exists()) {
                        freed += Math.max(0L, len);
                        deleted.put(can.getPath());
                    } else {
                        JSONObject err = new JSONObject();
                        err.put("path", path);
                        err.put("reason", "Suppression refusée par Android");
                        failed.put(err);
                    }
                }
            }
            res.put("deleted", deleted);
            res.put("failed", failed);
            res.put("freedBytes", freed);
        } catch (Exception e) {
            try {
                res.put("deleted", deleted);
                res.put("failed", failed);
                res.put("freedBytes", freed);
            } catch (Exception ignored) { }
        }
        return res.toString();
    }

    private long exportsDirBytes() {
        File dir = new File(activity.getCacheDir(), "exports");
        if (!dir.isDirectory()) return 0L;
        long total = 0L;
        File[] files = dir.listFiles();
        if (files != null) {
            for (File f : files) if (f.isFile()) total += Math.max(0L, f.length());
        }
        return total;
    }

    private long clearExportsDir() {
        File dir = new File(activity.getCacheDir(), "exports");
        if (!dir.isDirectory()) return 0L;
        long freed = 0L;
        File[] files = dir.listFiles();
        if (files != null) {
            for (File f : files) {
                if (!f.isFile()) continue;
                long len = Math.max(0L, f.length());
                if (f.delete()) freed += len;
            }
        }
        return freed;
    }

    public String cacheStats(NativeEngine engine) {
        JSONObject o = new JSONObject();
        try {
            long disk = engine != null ? engine.diskCacheBytes() : 0L;
            long exports = exportsDirBytes();
            o.put("diskSampleBytes", disk);
            o.put("exportsCacheBytes", exports);
            o.put("totalBytes", disk + exports);
        } catch (Exception ignored) { }
        return o.toString();
    }

    public String clearCaches(NativeEngine engine) {
        JSONObject o = new JSONObject();
        try {
            long freedDisk = engine != null ? engine.clearDiskCache() : 0L;
            long freedExports = clearExportsDir();
            long leftDisk = engine != null ? engine.diskCacheBytes() : 0L;
            long leftExports = exportsDirBytes();
            o.put("freedBytes", freedDisk + freedExports);
            o.put("diskSampleBytes", leftDisk);
            o.put("exportsCacheBytes", leftExports);
        } catch (Exception ignored) { }
        return o.toString();
    }

    private void progress(long visited) {
        JSONObject o = new JSONObject();
        try {
            o.put("progress", true);
            o.put("visited", visited);
        } catch (Exception ignored) { }
        send(o);
    }

    private void error(String text) {
        JSONObject o = new JSONObject();
        try {
            o.put("error", text);
        } catch (Exception ignored) { }
        send(o);
    }

    private void send(JSONObject o) {
        if (disposed.get()) return;
        final String json = o.toString();
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                web.evaluateJavascript("window.pupitreStorageCleanup&&window.pupitreStorageCleanup(" + json + ")", null);
            }
        });
    }
}
