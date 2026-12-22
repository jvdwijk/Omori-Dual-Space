package com.omorids.companion

import android.content.Context
import android.os.StatFs
import android.util.Log
import `in`.dragonbra.javasteam.depotdownloader.DepotDownloader
import `in`.dragonbra.javasteam.depotdownloader.IDownloadListener
import `in`.dragonbra.javasteam.depotdownloader.data.AppItem
import `in`.dragonbra.javasteam.depotdownloader.data.DownloadItem
import `in`.dragonbra.javasteam.enums.EDepotFileFlag
import `in`.dragonbra.javasteam.enums.EResult
import `in`.dragonbra.javasteam.networking.steam3.ProtocolTypes
import `in`.dragonbra.javasteam.steam.discovery.ServerQuality
import `in`.dragonbra.javasteam.steam.handlers.steamapps.License
import `in`.dragonbra.javasteam.steam.handlers.steamapps.PICSRequest
import `in`.dragonbra.javasteam.steam.handlers.steamapps.SteamApps
import `in`.dragonbra.javasteam.steam.handlers.steamapps.callback.LicenseListCallback
import `in`.dragonbra.javasteam.steam.handlers.steamuser.LogOnDetails
import `in`.dragonbra.javasteam.steam.handlers.steamuser.SteamUser
import `in`.dragonbra.javasteam.steam.handlers.steamuser.callback.LoggedOnCallback
import `in`.dragonbra.javasteam.steam.steamclient.SteamClient
import `in`.dragonbra.javasteam.steam.steamclient.callbackmgr.CallbackManager
import `in`.dragonbra.javasteam.steam.steamclient.callbacks.ConnectedCallback
import `in`.dragonbra.javasteam.steam.steamclient.callbacks.DisconnectedCallback
import `in`.dragonbra.javasteam.steam.steamclient.configuration.SteamConfiguration
import `in`.dragonbra.javasteam.types.DepotManifest
import `in`.dragonbra.javasteam.types.KeyValue
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

/**
 * In-app download of OMORI from Steam (PLAN, in-app download step 3). Ported from Moon-DS's
 * Downloads.kt, for one game and with its own Steam session (login id "OMDL", so it never kicks
 * the presence or achievement sessions).
 *
 * - What: depot 1150694 (OMORI, English, Windows; step 2), the whole depot (~2 GB on disk, of
 *   which ~200 MB is NW.js we don't use: kept so resume / update stay plain).
 * - Where: a folder in shared storage (default /storage/emulated/0/OMORI, so www/ lands where the
 *   app already looks and saves in www/save survive an uninstall). Needs All files access.
 * - Pause = close the downloader; resume = run it again: it validates files already on disk and
 *   fetches only missing chunks (seen in Moon-DS).
 * - File check afterwards: every file of the saved manifest, size + SHA-1. Passed →
 *   `omorids-install.json` in the folder (manifest gid). That file is what "installed" means.
 *   Saves (www/save) aren't in the manifest, so the downloader and the check never touch them.
 * - Each session also reads OMORI's PICS info: the public manifest gid (update check) and the
 *   key from the launch arguments (step 2), which is saved as the app's key when it has none.
 */
object GameDownload {
    private const val TAG = "OmoriDS-download"
    const val APP_ID = 1150690
    const val DEPOT_ID = 1150694
    private const val INSTALL_FILE = "omorids-install.json"
    private const val LOGIN_ID = 0x4F4D444C // "OMDL"
    private val RETRY_LATER = setOf(EResult.ServiceUnavailable, EResult.TryAnotherCM, EResult.Busy, EResult.Timeout)
    private val KEY_ARG = Regex("""--([0-9A-Za-z]{32})(?![0-9A-Za-z])""")

    enum class Phase { Waiting, Downloading, Checking, Paused, Failed, Installed }

    data class State(
        val phase: Phase? = null,
        val percent: Float = 0f,
        /** Compressed bytes per second, over the last few seconds. */
        val speed: Long = 0L,
        val message: String? = null,
        val dir: String? = null,
        /** Manifest gid of the checked install in [dir], 0 = none. */
        val installedGid: Long = 0L,
        /** Steam's current public manifest gid and sizes, from the last session (0 = unknown). */
        val latestGid: Long = 0L,
        val installBytes: Long = 0L,
        val downloadBytes: Long = 0L,
    ) {
        val running get() = phase == Phase.Waiting || phase == Phase.Downloading || phase == Phase.Checking
        val updateAvailable get() = installedGid != 0L && latestGid != 0L && installedGid != latestGid
    }

    private val _state = MutableStateFlow(State())
    val state: StateFlow<State> = _state
    private lateinit var app: Context
    @Volatile private var pauseRequested = false
    /** Counts start() calls: a watcher of an older run (Pause, then Resume quickly) leaves the new one alone. */
    @Volatile private var generation = 0

    fun init(context: Context) {
        if (::app.isInitialized) return
        app = context.applicationContext
    }

    /** Reads [dir]'s install record (no Steam). Call when the folder is chosen or the app opens. */
    fun scan(dir: File) {
        if (_state.value.running) return
        val gid = readInstalledGid(dir)
        // Files from an earlier, unfinished download (the downloader's own folder): show Resume.
        val partial = gid == 0L && File(dir, DepotDownloader.CONFIG_DIR).isDirectory
        _state.update { it.copy(dir = dir.path, installedGid = gid, phase = when {
            gid != 0L -> Phase.Installed
            it.phase == Phase.Paused || it.phase == Phase.Failed -> it.phase
            partial -> Phase.Paused
            else -> null
        }) }
    }

    private fun readInstalledGid(dir: File): Long = runCatching {
        JSONObject(File(dir, INSTALL_FILE).readText()).getString("gid").toLong()
    }.getOrDefault(0L)

    /** Debug builds only (step 6 tests over adb): pretend the account has no licenses / the disk is full. */
    @Volatile var debugNoLicenses = false
    @Volatile var debugFreeBytes = -1L

    fun freeBytes(dir: File): Long = if (BuildConfig.DEBUG && debugFreeBytes >= 0) debugFreeBytes else runCatching {
        var d: File? = dir
        while (d != null && !d.exists()) d = d.parentFile
        StatFs((d ?: dir).path).availableBytes
    }.getOrDefault(Long.MAX_VALUE)

    /** Start (or resume, or update) the download into [dir]. Returns a message when it can't start. */
    @Synchronized
    fun start(dir: File): String? {
        if (_state.value.running) return if (_state.value.dir == dir.path) null else "A download is already running."
        val login = SteamAccount.login() ?: return "Sign in with Steam first."
        val known = _state.value.installBytes.takeIf { it > 0 } ?: 2_039_368_158L // step 2 value
        val have = if (dir.isDirectory) dir.walkTopDown().filter { it.isFile }.sumOf { it.length() } else 0L
        val need = (known - have).coerceAtLeast(0L) * 21 / 20
        if (freeBytes(dir) < need) return "Not enough free space: ${need / 1_048_576} MB needed."
        pauseRequested = false
        val gen = ++generation
        _state.update { it.copy(phase = Phase.Waiting, dir = dir.path, speed = 0L, message = "Connecting to Steam…") }
        Thread({ session(dir, login, gen) }, "omori-download").apply { isDaemon = true }.start()
        // Keeps it going with the app in the background (notification, wake + Wi-Fi lock).
        DownloadService.start(app)
        return null
    }

    fun pause() {
        val s = _state.value
        if (s.phase == Phase.Waiting || s.phase == Phase.Downloading) {
            pauseRequested = true
            _state.update { it.copy(message = "Pausing…") }
        }
    }

    private fun set(gen: Int, phase: Phase, message: String? = null, percent: Float? = null) {
        if (gen != generation) return
        _state.update { it.copy(phase = phase, message = message, percent = percent ?: it.percent, speed = 0L) }
    }

    // ---- one Steam session: sign in, licenses, PICS, download ----

    private fun session(dir: File, login: Pair<String, String>, gen: Int) {
        val config = SteamConfiguration.create { it.withProtocolTypes(ProtocolTypes.WEB_SOCKET) }
        val client = SteamClient(config)
        val manager = CallbackManager(client)
        val user = client.getHandler(SteamUser::class.java)!!
        var done = false
        var retries = 0
        var retrying = false
        var loggedOn = false
        var worker: Thread? = null

        manager.subscribe(ConnectedCallback::class.java) {
            user.logOn(LogOnDetails(username = login.first, accessToken = login.second, shouldRememberPassword = true, loginID = LOGIN_ID))
        }
        manager.subscribe(LoggedOnCallback::class.java) { cb ->
            if (cb.result != EResult.OK) {
                // Busy login server (PLAN 4, Steam achievements): mark it bad, reconnect to the next.
                if (cb.result in RETRY_LATER && retries < 2) {
                    client.currentEndpoint?.let { client.servers.tryMark(it, config.protocolTypes, ServerQuality.BAD) }
                    retries++
                    retrying = true
                    _state.update { it.copy(message = "Steam was busy, trying another server…") }
                    client.disconnect()
                    return@subscribe
                }
                set(gen, Phase.Failed, "Steam refused the sign-in: ${cb.result}")
                client.disconnect()
                return@subscribe
            }
            loggedOn = true
            _state.update { it.copy(message = "Signed in. Waiting for your licenses…") }
        }
        manager.subscribe(LicenseListCallback::class.java) { cb ->
            if (cb.result != EResult.OK) {
                set(gen, Phase.Failed, "Steam didn't send the license list (${cb.result}).")
                client.disconnect()
                return@subscribe
            }
            val licenses = cb.licenseList
            // PICS and the download block: off the callback thread.
            worker = Thread({
                try { work(dir, client, licenses, gen) }
                catch (e: Exception) { Log.e(TAG, "download failed", e); set(gen, Phase.Failed, "Download failed: ${e.message ?: e.javaClass.simpleName}") }
                finally { runCatching { user.logOff() }; client.disconnect() }
            }, "omori-download-work").apply { isDaemon = true; start() }
        }
        manager.subscribe(DisconnectedCallback::class.java) {
            if (retrying && !pauseRequested) {
                retrying = false
                Thread.sleep(1500L * retries)
                client.connect()
            } else {
                if (!loggedOn && _state.value.phase == Phase.Waiting) {
                    set(gen, if (pauseRequested) Phase.Paused else Phase.Failed, if (pauseRequested) null else "Couldn't reach Steam. Check the Wi-Fi.")
                }
                done = true
            }
        }

        client.connect()
        // 90 s until the work starts; after that the session lasts as long as the download.
        val deadline = System.currentTimeMillis() + 90_000L
        while (!done && (worker != null || System.currentTimeMillis() < deadline)) {
            if (worker == null && pauseRequested) { set(gen, Phase.Paused); client.disconnect() }
            manager.runWaitCallbacks(1000L)
        }
        if (!done) {
            client.disconnect()
            if (_state.value.phase == Phase.Waiting) set(gen, Phase.Failed, "Steam didn't answer in time.")
        }
        worker?.join()
        // Steam dropped us mid-download without the work noticing: not stuck on "Downloading".
        if (gen == generation && (_state.value.phase == Phase.Waiting || _state.value.phase == Phase.Downloading)) {
            set(gen, if (pauseRequested) Phase.Paused else Phase.Failed, if (pauseRequested) null else "Steam ended the session. Try again.")
        }
    }

    private fun work(dir: File, client: SteamClient, licensesIn: List<License>, gen: Int) {
        val licenses = if (BuildConfig.DEBUG && debugNoLicenses) emptyList() else licensesIn
        appInfo(client)
        // Without OMORI on the account the downloader quietly fetches nothing (step 6 test):
        // check first and say so plainly.
        _state.update { it.copy(message = "Checking that your account has OMORI…") }
        if (!owns(client, licenses)) {
            Log.i(TAG, "account doesn't own OMORI (${licenses.size} licenses)")
            set(gen, Phase.Failed, "This Steam account doesn't have OMORI. Sign in with the account that owns it.")
            return
        }
        if (pauseRequested) { set(gen, Phase.Paused); return }
        dir.mkdirs()
        File(dir, INSTALL_FILE).delete() // not installed until the file check passes again
        _state.update { it.copy(installedGid = 0L) }
        val t0 = System.currentTimeMillis()
        var failure: Throwable? = null
        // The chunk callback's percent is 0–1 and its byte counts are running totals (Moon-DS,
        // 2026-12-15). Speed = growth of the total over about 3 s. Callbacks come from several
        // threads, so a total can arrive out of order: keep the max.
        var pct = 0f
        var bytes = 0L
        val window = ArrayDeque<Pair<Long, Long>>()
        var lastUi = 0L
        set(gen, Phase.Downloading, "Starting…", 0f)
        // Needs android:largeHeap: VZipUtil keeps an 8 MB buffer per worker thread (Moon-DS OOM at
        // 256 MB, 2026-12-18). 8 unpackers: unpacking is the bottleneck.
        val dd = DepotDownloader(client, licenses, debug = false, maxDownloads = 8, maxDecompress = 8, maxFileWrites = 4)
        dd.addListener(object : IDownloadListener {
            override fun onStatusUpdate(message: String) { Log.d(TAG, message) }
            override fun onDownloadFailed(item: DownloadItem, error: Throwable) { failure = error; Log.e(TAG, "failed", error) }
            override fun onChunkCompleted(depotId: Int, depotPercentComplete: Float, compressedBytes: Long, uncompressedBytes: Long) {
                val now = System.currentTimeMillis()
                val p: Float
                val speed: Long
                synchronized(window) {
                    pct = maxOf(pct, depotPercentComplete * 100f)
                    bytes = maxOf(bytes, compressedBytes)
                    window.addLast(now to bytes)
                    while (window.size > 1 && now - window.first().first > 3000) window.removeFirst()
                    if (now - lastUi < 250) return
                    lastUi = now
                    p = pct
                    val dt = window.last().first - window.first().first
                    speed = if (dt < 500) 0L else (window.last().second - window.first().second) * 1000 / dt
                }
                if (!pauseRequested && gen == generation) _state.update { it.copy(phase = Phase.Downloading, percent = p, speed = speed, message = null) }
            }
            override fun onDepotCompleted(depotId: Int, compressedBytes: Long, uncompressedBytes: Long) {
                Log.i(TAG, "depot $depotId done: ${compressedBytes / 1_048_576} MiB downloaded, ${uncompressedBytes / 1_048_576} MiB on disk, ${(System.currentTimeMillis() - t0) / 1000} s")
            }
        })
        try {
            dd.add(AppItem(APP_ID, installDirectory = dir.absolutePath, depot = listOf(DEPOT_ID)))
            dd.finishAdding()
            val completion = dd.getCompletion()
            while (true) {
                if (pauseRequested) {
                    Log.i(TAG, "paused after ${(System.currentTimeMillis() - t0) / 1000} s, ${bytes / 1_048_576} MiB")
                    set(gen, Phase.Paused)
                    return
                }
                if (gen != generation) return
                try { completion.get(500, TimeUnit.MILLISECONDS); break } catch (_: TimeoutException) {}
            }
        } catch (e: Exception) {
            failure = failure ?: e
        } finally {
            runCatching { dd.close() }
        }
        failure?.let { set(gen, Phase.Failed, "Download failed: ${it.message ?: it.javaClass.simpleName}"); return }
        set(gen, Phase.Checking, "Checking files…", 0f)
        val gid = verify(dir, gen) ?: return
        _state.update { it.copy(phase = Phase.Installed, installedGid = gid, percent = 100f, message = null) }
        Log.i(TAG, "OMORI installed in ${dir.path}: manifest $gid, ${(System.currentTimeMillis() - t0) / 1000} s")
    }

    /**
     * The key only, from an anonymous Steam session (step 2: Steam gives it without an account).
     * For a copied www/ without a key. Blocks (call off the main thread); returns the key or
     * throws with a message for the screen.
     */
    fun fetchKey(): String {
        val config = SteamConfiguration.create { it.withProtocolTypes(ProtocolTypes.WEB_SOCKET) }
        val client = SteamClient(config)
        val manager = CallbackManager(client)
        val user = client.getHandler(SteamUser::class.java)!!
        var done = false
        var key: String? = null
        var error: String? = null
        manager.subscribe(ConnectedCallback::class.java) { user.logOnAnonymous() }
        manager.subscribe(LoggedOnCallback::class.java) { cb ->
            if (cb.result != EResult.OK) { error = "Steam refused: ${cb.result}"; client.disconnect(); return@subscribe }
            Thread({
                key = runCatching { readKey(client) }.onFailure { error = it.message ?: it.javaClass.simpleName }.getOrNull()
                runCatching { user.logOff() }
                client.disconnect()
            }, "omori-key").apply { isDaemon = true; start() }
        }
        manager.subscribe(DisconnectedCallback::class.java) { done = true }
        client.connect()
        val deadline = System.currentTimeMillis() + 45_000L
        while (!done && System.currentTimeMillis() < deadline) manager.runWaitCallbacks(1000L)
        if (!done) client.disconnect()
        return key ?: throw IllegalStateException(error ?: if (done) "Steam sent no key." else "Couldn't reach Steam. Check the Wi-Fi.")
    }

    private fun readKey(client: SteamClient): String? {
        val apps = client.getHandler(SteamApps::class.java)!!
        val res = apps.picsGetProductInfo(listOf(PICSRequest(APP_ID)), emptyList()).toFuture().get(30, TimeUnit.SECONDS)
        var kv = res.results.flatMap { it.apps.values }.firstOrNull { it.id == APP_ID }?.keyValues ?: return null
        if (kv["config"] === KeyValue.INVALID && kv["appinfo"] !== KeyValue.INVALID) kv = kv["appinfo"]
        return keyFrom(kv)
    }

    private fun keyFrom(kv: KeyValue): String? {
        val launches = kv["config"]["launch"].children
        return (launches.filter { it["config"]["oslist"].value.orEmpty().contains("windows") } + launches)
            .firstNotNullOfOrNull { KEY_ARG.find(it["arguments"].value.orEmpty())?.groupValues?.get(1) }
    }

    /**
     * Whether one of the account's licenses (packages) contains OMORI: PICS package info lists
     * each package's app ids (Moon-DS ownedGames). Batches of 400, stops when found.
     */
    private fun owns(client: SteamClient, licenses: List<License>): Boolean {
        val apps = client.getHandler(SteamApps::class.java)!!
        for (batch in licenses.map { PICSRequest(it.packageID, it.accessToken) }.chunked(400)) {
            val res = apps.picsGetProductInfo(emptyList(), batch).toFuture().get(60, TimeUnit.SECONDS)
            if (res.results.any { cb -> cb.packages.values.any { p -> p.keyValues["appids"].children.any { it.asInteger() == APP_ID } } }) return true
        }
        return false
    }

    /** OMORI's PICS info: latest manifest + sizes into the state, the key into Prefs if the app has none. */
    private fun appInfo(client: SteamClient) {
        val apps = client.getHandler(SteamApps::class.java)!!
        val res = apps.picsGetProductInfo(listOf(PICSRequest(APP_ID)), emptyList()).toFuture().get(60, TimeUnit.SECONDS)
        val info = res.results.flatMap { it.apps.values }.firstOrNull { it.id == APP_ID } ?: run { Log.w(TAG, "no PICS info"); return }
        var kv = info.keyValues
        if (kv["config"] === KeyValue.INVALID && kv["appinfo"] !== KeyValue.INVALID) kv = kv["appinfo"]
        val pub = kv["depots"][DEPOT_ID.toString()]["manifests"]["public"]
        val gid = (pub["gid"].value ?: pub.value)?.toLongOrNull() ?: 0L
        _state.update { it.copy(latestGid = gid, installBytes = pub["size"].value?.toLongOrNull() ?: it.installBytes,
            downloadBytes = pub["download"].value?.toLongOrNull() ?: it.downloadBytes) }
        val key = keyFrom(kv)
        val prefs = Prefs(app)
        if (key != null && prefs.key.isNullOrBlank()) prefs.key = key
        Log.i(TAG, "PICS: manifest $gid, key ${if (key != null) "found" else "missing"}${if (key != null && key == prefs.key) " (= app key)" else ""}")
    }

    /** Every file of the depot's newest saved manifest: exists, right size, SHA-1 matches. Returns the gid. */
    private fun verify(dir: File, gen: Int): Long? {
        val cfg = File(dir, DepotDownloader.CONFIG_DIR)
        val mf = cfg.listFiles { f -> f.name.startsWith("${DEPOT_ID}_") && f.name.endsWith(".manifest") }?.maxByOrNull { it.lastModified() }
            ?: run { set(gen, Phase.Failed, "Steam sent no files for OMORI. Try again in a minute."); return null }
        val manifest = DepotManifest.loadFromFile(mf.path) ?: run { set(gen, Phase.Failed, "Couldn't read ${mf.name}."); return null }
        // Symlinks have no content to hash (and shared storage can't hold them): not checked.
        val files = manifest.files.filter { !it.flags.contains(EDepotFileFlag.Directory) && !it.flags.contains(EDepotFileFlag.Symlink) }
        val total = files.sumOf { it.totalSize }.coerceAtLeast(1)
        var doneBytes = 0L
        var bad = 0
        val buf = ByteArray(1 shl 16)
        var lastUi = 0L
        for (f in files) {
            if (gen != generation) return null
            val file = File(dir, f.fileName.replace('\\', '/'))
            doneBytes += f.totalSize
            if (!file.isFile || file.length() != f.totalSize) { bad++; Log.w(TAG, "missing or wrong size: ${f.fileName}"); continue }
            if (f.totalSize == 0L) continue // empty: the size is all there is to check
            val md = MessageDigest.getInstance("SHA-1")
            file.inputStream().use { s -> while (true) { val n = s.read(buf); if (n < 0) break; md.update(buf, 0, n) } }
            if (!md.digest().contentEquals(f.fileHash)) { bad++; Log.w(TAG, "hash mismatch: ${f.fileName}") }
            val now = System.currentTimeMillis()
            if (now - lastUi > 200) { lastUi = now; set(gen, Phase.Checking, "Checking files…", doneBytes * 100f / total) }
        }
        Log.i(TAG, "file check: ${files.size - bad} OK, $bad wrong (manifest ${manifest.manifestGID})")
        if (bad > 0) { set(gen, Phase.Failed, "$bad files didn't match Steam's list. Download again to repair."); return null }
        File(dir, INSTALL_FILE).writeText(JSONObject()
            .put("gid", manifest.manifestGID.toString()).put("bytes", total).put("at", System.currentTimeMillis()).toString())
        return manifest.manifestGID
    }
}
