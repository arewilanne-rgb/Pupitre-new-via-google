package fr.pupitre.atelier

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.midi.MidiDevice
import android.media.midi.MidiDeviceInfo
import android.media.midi.MidiManager
import android.media.midi.MidiReceiver
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.MediaStore
import android.util.Base64
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import java.io.File

/**
 * Pupitre : l'interface est une application web locale (assets/www) servie par
 * WebViewAssetLoader sur une origine https sécurisée, ce qui permet les modules ES,
 * le stockage local et WebAudio. Le pont « AndroidBridge » apporte les fonctions
 * natives : vibrations, enregistrement et partage des fichiers MIDI.
 */
class MainActivity : ComponentActivity() {
    private lateinit var nativeEngine: NativeEngine

    private lateinit var webView: WebView
    private lateinit var bankScanner: BankFolderScanner
    private lateinit var storageCleaner: StorageCleaner
    private lateinit var studioFiles: StudioFiles

    private val appOrigin = "appassets.androidplatform.net"
    private val startUrl = "https://$appOrigin/assets/www/index.html"

    // Sélecteur de fichier pour <input type="file"> (import de fichiers MIDI / audio)
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private val filePicker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        val uris: Array<Uri>? = if (res.resultCode == RESULT_OK) {
            val clip = res.data?.clipData
            if (clip != null && clip.itemCount > 0) {
                (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri }.toTypedArray().takeIf { it.isNotEmpty() }
            } else {
                res.data?.data?.let { arrayOf(it) }
            }
        } else null
        fileCallback?.onReceiveValue(uris)
        fileCallback = null
    }

    // Claviers MIDI USB ou Bluetooth : les messages reçus sont transmis à window.pupitreMidi(statut, d1, d2)
    private var midiManager: MidiManager? = null
    private var audioManager: AudioManager? = null
    private var audioCallback: AudioDeviceCallback? = null
    private var audioFocusRequest: AudioFocusRequest? = null
    private var noisyReceiverRegistered = false
    private val audioFocusListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
        when (focusChange) {
            AudioManager.AUDIOFOCUS_LOSS,
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> pauseAudioPlayback()
        }
    }
    private val noisyReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) {
                pauseAudioPlayback()
            }
        }
    }
    private var lastRoute = ""
    private val midiDevices = mutableMapOf<Int, MidiDevice>()

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val stage = Color.parseColor("#13101A")
        WindowCompat.setDecorFitsSystemWindows(window, false)
        @Suppress("DEPRECATION")
        run {
            window.statusBarColor = Color.TRANSPARENT
            window.navigationBarColor = stage
        }
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        webView = WebView(this).apply {
            setBackgroundColor(stage)
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
        }
        // La WebView ignore son propre padding : elle est placée dans un cadre qui laisse la place
        // aux barres système (boutons de navigation de la tablette, barre d'état, encoche)
        val frame = FrameLayout(this).apply { setBackgroundColor(stage) }
        frame.addView(webView, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(frame)

        // Les barres système (et l'encoche) ne recouvrent jamais l'interface
        ViewCompat.setOnApplyWindowInsetsListener(frame) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        window.decorView.setBackgroundColor(stage)

        bankScanner = BankFolderScanner(this, webView)
        storageCleaner = StorageCleaner(this, webView)
        studioFiles = StudioFiles(this)
        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain(appOrigin)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            textZoom = 100
            setSupportZoom(false)
        }

        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                bankScanner.serve(request.url) ?: assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.host == appOrigin) return false
                // Les liens externes s'ouvrent dans le navigateur
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, url))
                } catch (_: ActivityNotFoundException) { }
                return true
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                val pick = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    if (params.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                }
                return try {
                    filePicker.launch(Intent.createChooser(pick, "Choisir un fichier"))
                    true
                } catch (_: ActivityNotFoundException) {
                    fileCallback = null
                    false
                }
            }
        }

        nativeEngine = NativeEngine(cacheDir)
        webView.addJavascriptInterface(Bridge(this), "AndroidBridge")
        // 3.29.38 : moteur audio natif, comme dans la version construite sans Gradle (sans bibliothèque native, il se
        // déclare indisponible et la WebView garde son moteur)
        webView.addJavascriptInterface(nativeEngine, "PupitreEngine")
        setupMidi()
        setupAudioRoute()
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        if (savedInstanceState != null) webView.restoreState(savedInstanceState)
        else webView.loadUrl(startUrl)

        // Retour : d'abord la navigation interne de l'appli, puis sortie
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript("(window.pupitreBack && window.pupitreBack()) || false") { result ->
                    if (result != "true") {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            }
        })
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    private fun pauseAudioPlayback() {
        sendToWeb("window.pupitrePause && window.pupitrePause()")
        if (::nativeEngine.isInitialized) nativeEngine.engineSuspend(true)
    }

    private fun requestAudioFocus() {
        val am = audioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val req = audioFocusRequest ?: AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                )
                .setOnAudioFocusChangeListener(audioFocusListener, Handler(Looper.getMainLooper()))
                .build()
                .also { audioFocusRequest = it }
            am.requestAudioFocus(req)
        } else {
            @Suppress("DEPRECATION")
            am.requestAudioFocus(audioFocusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
        }
    }

    private fun abandonAudioFocus() {
        val am = audioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            audioFocusRequest?.let { am.abandonAudioFocusRequest(it) }
        } else {
            @Suppress("DEPRECATION")
            am.abandonAudioFocus(audioFocusListener)
        }
    }

    private fun registerNoisyReceiver() {
        if (noisyReceiverRegistered) return
        ContextCompat.registerReceiver(
            this,
            noisyReceiver,
            IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        noisyReceiverRegistered = true
    }

    private fun unregisterNoisyReceiver() {
        if (!noisyReceiverRegistered) return
        try {
            unregisterReceiver(noisyReceiver)
        } catch (_: IllegalArgumentException) { }
        noisyReceiverRegistered = false
    }

    override fun onPause() {
        // Coupe la musique quand l'appli passe en arrière-plan
        webView.evaluateJavascript("window.pupitrePause && window.pupitrePause()", null)
        if (::nativeEngine.isInitialized) nativeEngine.engineSuspend(true)
        abandonAudioFocus()
        unregisterNoisyReceiver()
        webView.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        registerNoisyReceiver()
        requestAudioFocus()
        if (::nativeEngine.isInitialized) nativeEngine.engineSuspend(false)
        webView.evaluateJavascript("window.pupitreResume && window.pupitreResume()", null)
    }

    private fun setupMidi() {
        if (!packageManager.hasSystemFeature(PackageManager.FEATURE_MIDI)) return
        val manager = getSystemService(Context.MIDI_SERVICE) as? MidiManager ?: return
        midiManager = manager
        @Suppress("DEPRECATION")
        manager.devices.forEach { openMidi(it) }
        @Suppress("DEPRECATION")
        manager.registerDeviceCallback(object : MidiManager.DeviceCallback() {
            override fun onDeviceAdded(info: MidiDeviceInfo) { openMidi(info) }
            override fun onDeviceRemoved(info: MidiDeviceInfo) {
                midiDevices.remove(info.id)?.let { try { it.close() } catch (_: Exception) { } }
                sendToWeb("window.pupitreMidiDevice && window.pupitreMidiDevice('removed', ${jsString(midiName(info))})")
            }
        }, Handler(Looper.getMainLooper()))
    }

    private fun midiName(info: MidiDeviceInfo): String =
        info.properties.getString(MidiDeviceInfo.PROPERTY_NAME)
            ?: info.properties.getString(MidiDeviceInfo.PROPERTY_PRODUCT)
            ?: "Clavier MIDI"

    // 3.29.38 : littéral JavaScript sûr (retours à la ligne, U+2028/U+2029, guillemets) pour les noms de périphériques MIDI
    private fun jsString(s: String) = org.json.JSONObject.quote(s).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")

    private fun sendToWeb(js: String) {
        webView.post { webView.evaluateJavascript(js, null) }
    }

    // 3.29.40 / 5.9.2 : messages MIDI regroupés avec coalescing des messages continus (CC, pitch-bend, aftertouch)
    // sans jamais franchir de barrière d'ordre (Note On/Off, CC64, CC >= 120).
    private val midiLock = Any()
    private val midiPending = ArrayList<IntArray>()
    private var midiPosted = false

    private fun isCoalescableMidi(st: Int, d1: Int): Boolean {
        val type = st and 0xF0
        return type == 0xA0 || type == 0xD0 || type == 0xE0 || (type == 0xB0 && d1 != 64 && d1 < 120)
    }

    private fun midiCoalesceKey(st: Int, d1: Int): Int {
        val type = st and 0xF0
        return if (type == 0xD0 || type == 0xE0) (st shl 8) else ((st shl 8) or (d1 and 0x7F))
    }

    private fun queueMidiMessage(st: Int, d1: Int, d2: Int) {
        synchronized(midiLock) {
            if (isCoalescableMidi(st, d1)) {
                val key = midiCoalesceKey(st, d1)
                for (i in midiPending.size - 1 downTo 0) {
                    val prev = midiPending[i]
                    if (!isCoalescableMidi(prev[0], prev[1])) break
                    if (midiCoalesceKey(prev[0], prev[1]) == key) {
                        prev[1] = d1
                        prev[2] = d2
                        return
                    }
                }
            }
            midiPending.add(intArrayOf(st, d1, d2))
            if (midiPosted) return
            midiPosted = true
        }
        webView.post {
            val batch = synchronized(midiLock) {
                midiPosted = false
                if (midiPending.isEmpty()) return@post
                ArrayList(midiPending).also { midiPending.clear() }
            }
            val out = StringBuilder(batch.size * 44)
            for (m in batch) {
                out.append("window.pupitreMidi&&window.pupitreMidi(${m[0]},${m[1]},${m[2]});")
            }
            if (out.isNotEmpty()) webView.evaluateJavascript(out.toString(), null)
        }
    }

    private fun openMidi(info: MidiDeviceInfo) {
        if (info.outputPortCount == 0 || midiDevices.containsKey(info.id)) return
        midiManager?.openDevice(info, { device ->
            if (device == null) return@openDevice
            midiDevices[info.id] = device
            for (i in 0 until info.outputPortCount) {
                val port = device.openOutputPort(i) ?: continue
                val parser = MidiStreamParser()
                port.connect(object : MidiReceiver() {
                    override fun onSend(msg: ByteArray, offset: Int, count: Int, timestamp: Long) {
                        parser.feed(msg, offset, count) { st, d1, d2 ->
                            queueMidiMessage(st, d1, d2)
                        }
                    }
                })
            }
            sendToWeb("window.pupitreMidiDevice && window.pupitreMidiDevice('added', ${jsString(midiName(info))})")
        }, Handler(Looper.getMainLooper()))
    }

    // ---------- Sortie audio : haut-parleur, casque filaire ou Bluetooth ----------
    // Le studio agrandit son tampon audio en Bluetooth pour éviter les grésillements.
    fun audioRoute(): String {
        val am = audioManager ?: return "speaker"
        var bt = false
        var wired = false
        for (d in am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            when (d.type) {
                8, 23, 26, 27, 30 -> bt = true          // A2DP, appareil auditif, BLE casque/enceinte/diffusion
                3, 4, 11, 12, 22 -> wired = true        // casque filaire, écouteurs, USB
            }
        }
        return if (bt) "bluetooth" else if (wired) "wired" else "speaker"
    }

    private fun setupAudioRoute() {
        volumeControlStream = AudioManager.STREAM_MUSIC
        val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        audioManager = am
        lastRoute = audioRoute()
        val cb = object : AudioDeviceCallback() {
            override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>) = routeChanged()
            override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>) = routeChanged()
        }
        audioCallback = cb
        am.registerAudioDeviceCallback(cb, Handler(Looper.getMainLooper()))
    }

    private fun routeChanged() {
        val r = audioRoute()
        if (r == lastRoute) return
        lastRoute = r
        sendToWeb("window.pupitreAudioRoute && window.pupitreAudioRoute('$r')")
    }

    private fun currentEngine(): NativeEngine? = if (::nativeEngine.isInitialized) nativeEngine else null

    override fun onDestroy() {
        audioCallback?.let { audioManager?.unregisterAudioDeviceCallback(it) }
        midiDevices.values.forEach { try { it.close() } catch (_: Exception) { } }
        midiDevices.clear()
        bankScanner.dispose()
        storageCleaner.dispose()
        studioFiles.dispose()
        if (::nativeEngine.isInitialized) nativeEngine.engineStop()
        webView.removeJavascriptInterface("PupitreEngine")
        webView.removeJavascriptInterface("AndroidBridge")
        webView.destroy()
        super.onDestroy()
    }

    /** Fonctions natives exposées à l'interface web. */
    @Deprecated("Legacy result callback used by the SAF directory picker")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (::bankScanner.isInitialized && bankScanner.result(requestCode, resultCode, data)) return
        if (::storageCleaner.isInitialized && storageCleaner.result(requestCode, resultCode, data)) return
        super.onActivityResult(requestCode, resultCode, data)
    }

    @Suppress("OVERRIDE_DEPRECATION")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
        if (::bankScanner.isInitialized && bankScanner.permissions(requestCode)) return
        if (::storageCleaner.isInitialized && storageCleaner.permissions(requestCode)) return
        @Suppress("DEPRECATION")
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    }

    class Bridge(private val activity: MainActivity) {
        @JavascriptInterface fun beginExport(name: String, mime: String, bytes: Long): String = activity.studioFiles.begin(name,mime,bytes)
        @JavascriptInterface fun appendExport(id: String, data: String, offset: Long): Boolean = activity.studioFiles.append(id,data,offset)
        @JavascriptInterface fun finishExport(id: String): String = activity.studioFiles.finish(id)
        @JavascriptInterface fun abortExport(id: String) { activity.studioFiles.abort(id) }
        @JavascriptInterface fun deviceDiagnostics(): String = activity.studioFiles.diagnostics()

        @JavascriptInterface
        fun scanBankFolder(choose: Boolean) { if(choose) activity.bankScanner.pick() else activity.bankScanner.rescan() }
        @JavascriptInterface fun scanStorage(requestAccess: Boolean) { activity.bankScanner.storage(requestAccess) }
        @JavascriptInterface fun storageScanAccess(): Boolean = activity.bankScanner.hasStorageAccess()
        @JavascriptInterface fun acknowledgeScanBatch(batch: String) { activity.bankScanner.acknowledge(batch) }
        @JavascriptInterface fun cancelStorageScan() { activity.bankScanner.cancel() }

        @JavascriptInterface fun scanStorageCleanup(knownSourcesJson: String) { activity.storageCleaner.scan(knownSourcesJson) }
        @JavascriptInterface fun requestStorageCleanupAccess() { activity.storageCleaner.requestAccess() }
        @JavascriptInterface fun cancelStorageCleanup() { activity.storageCleaner.cancel() }
        @JavascriptInterface fun deleteCleanupFiles(pathsJson: String): String = activity.storageCleaner.deleteFiles(pathsJson)
        @JavascriptInterface fun storageCacheStats(): String = activity.storageCleaner.cacheStats(activity.currentEngine())
        @JavascriptInterface fun clearNativeCaches(): String = activity.storageCleaner.clearCaches(activity.currentEngine())



        @JavascriptInterface
        fun ready() { /* l'interface est chargée */ }

        /** "bluetooth", "wired" ou "speaker" : où sort le son en ce moment. */
        @JavascriptInterface
        fun audioRoute(): String = activity.audioRoute()

        /** Taux d'échantillonnage et taille de tampon natifs rapportés par AudioManager. */
        @JavascriptInterface
        fun audioOutputInfo(): String {
            val am = activity.audioManager ?: (activity.getSystemService(Context.AUDIO_SERVICE) as? AudioManager)
            val sr = am?.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE)?.toIntOrNull() ?: 0
            val fpb = am?.getProperty(AudioManager.PROPERTY_OUTPUT_FRAMES_PER_BUFFER)?.toIntOrNull() ?: 0
            return "{\"sampleRate\":$sr,\"framesPerBuffer\":$fpb,\"route\":${activity.jsString(activity.audioRoute())}}"
        }

        /** "landscape" pour le studio (DAW), "portrait" pour l'École (les tablettes restent en paysage), "auto" pour suivre le capteur. */
        @JavascriptInterface
        fun setOrientation(mode: String) {
            activity.runOnUiThread {
                val tablet = activity.resources.configuration.smallestScreenWidthDp >= 600
                activity.requestedOrientation = when (mode) {
                    "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                    "portrait" -> if (tablet) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
                    else -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                }
            }
        }

        /** Garde l'écran allumé pendant la lecture ou quand le clavier est ouvert. */
        @JavascriptInterface
        fun keepAwake(on: Boolean) {
            activity.runOnUiThread { activity.webView.keepScreenOn = on }
        }

        /** Nombre de claviers MIDI connectés. */
        @JavascriptInterface
        fun midiCount(): Int = activity.midiDevices.size

        @JavascriptInterface
        fun vibrate(ms: Int) {
            val duration = ms.coerceIn(1, 120).toLong()
            val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                activity.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
            if (vibrator == null || !vibrator.hasVibrator()) return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(duration, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(duration)
            }
        }

        /** Enregistre un fichier dans Téléchargements. Renvoie "ok" ou "error". */
        @JavascriptInterface
        fun saveFile(base64: String, name: String, mime: String): String {
            return try {
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                val safeName = name.replace(Regex("[^A-Za-z0-9._-]"), "_")
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.MediaColumns.DISPLAY_NAME, safeName)
                        put(MediaStore.MediaColumns.MIME_TYPE, mime)
                        put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Pupitre")
                    }
                    val resolver = activity.contentResolver
                    val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return "error"
                    resolver.openOutputStream(uri)?.use { it.write(bytes) } ?: return "error"
                } else {
                    // Android 7 à 9 : dossier Téléchargements propre à l'appli (aucune permission requise)
                    val dir = File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Pupitre").apply { mkdirs() }
                    File(dir, safeName).writeBytes(bytes)
                }
                "ok"
            } catch (e: Exception) {
                "error"
            }
        }

        /** Ouvre la feuille de partage Android avec le fichier (Drive, mail, Bluetooth…). */
        @JavascriptInterface
        fun shareFile(base64: String, name: String, mime: String) {
            try {
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                val dir = File(activity.cacheDir, "exports").apply { mkdirs() }
                val cutoff = System.currentTimeMillis() - 24L * 60L * 60L * 1000L
                val existing = dir.listFiles()?.filter { it.isFile }?.sortedByDescending { it.lastModified() }.orEmpty()
                existing.forEachIndexed { index, old ->
                    if (index >= 3 || old.lastModified() < cutoff) old.delete()
                }
                val file = File(dir, name.replace(Regex("[^A-Za-z0-9._-]"), "_"))
                file.writeBytes(bytes)
                val uri: Uri = FileProvider.getUriForFile(activity, activity.packageName + ".files", file)
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = mime
                    putExtra(Intent.EXTRA_STREAM, uri)
                    putExtra(Intent.EXTRA_SUBJECT, name)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                activity.runOnUiThread {
                    activity.startActivity(Intent.createChooser(send, "Partager le fichier"))
                }
            } catch (e: Exception) {
                activity.runOnUiThread {
                    Toast.makeText(activity, "Partage impossible", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }
}


