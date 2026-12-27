package com.omorids.companion

import android.app.ActivityOptions
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.collectAsState
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.animation.togetherWith
import android.view.KeyEvent
import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

/** Setup: storage access, game folder, key — then PLAY launches the game on display 0. */
class MainActivity : ComponentActivity() {
    /** What the bottom screen says while the launcher is open. */
    private val hint = kotlinx.coroutines.flow.MutableStateFlow("")
    private var bottom: LauncherPresentation? = null
    private var leaving = false

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        if (intent.action == Updater.ACTION_STATUS) { Updater.onStatus(this, intent); return }
        if (BuildConfig.DEBUG) debugDownload(this, intent)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The installer's answer while its own dialog was on top: a fresh copy of this activity
        // got it. Pass it on and close, so the launcher underneath (same Updater.state) shows it.
        if (intent.action == Updater.ACTION_STATUS) {
            Updater.onStatus(this, intent)
            finish()
            return
        }
        // In-app download step 2: debug-only probe of Steam's app info (SteamProbe.kt).
        if (BuildConfig.DEBUG && intent.getBooleanExtra("steamProbe", false)) SteamProbe.run(this)
        // In-app download step 3: debug-only test over adb (--es dlTest <folder> / --ez dlPause true).
        if (BuildConfig.DEBUG) debugDownload(this, intent)
        if (BuildConfig.DEBUG) intent.getStringExtra("fakeUpdate")?.let { Updater.fake(it) }
        // Debug builds only (adb: --ez runCard true): the HOW DOES IT RUN? card now.
        // Debug builds only (adb: --ez noGame true): setup step 2 as if no game were found, to test
        // CHOOSE FOLDER on a device that has the game. Files and settings stay as they are.
        if (BuildConfig.DEBUG && intent.getBooleanExtra("noGame", false)) SetupDebug.noGame = true
        if (BuildConfig.DEBUG && intent.getBooleanExtra("runCard", false)) {
            // --ei runCardState 1: its second showing (DON'T ASK AGAIN). Shown even without Recompa.
            Prefs(this).runCardState = intent.getIntExtra("runCardState", 0); RunCardDebug.force = true
        }
        // Opened from the launcher while the game is suspended: straight back into it.
        if (GameActivity.resumable) {
            launchGame()
            return
        }
        // The game's font for the 2nd screen's hint as soon as the folder is known.
        Prefs(this).gameDir?.let { GameAssets.init(it) }
        // Full screen like the game: no Android status bar over the logo.
        androidx.core.view.WindowCompat.getInsetsController(window, window.decorView).apply {
            hide(androidx.core.view.WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        setContent {
            MaterialTheme(colorScheme = darkColorScheme()) {
                SetupScreen(
                    onGrantStorage = {
                        startActivity(
                            Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:$packageName"))
                        )
                    },
                    onPlay = ::launchGame,
                    setHint = { hint.value = it },
                )
            }
        }
    }

    // The 2nd screen shows the launcher's own page while this screen is open.
    override fun onStart() {
        super.onStart()
        if (leaving || bottom != null) return
        val dm = getSystemService(android.hardware.display.DisplayManager::class.java)
        val mine = display?.displayId
        val target = dm.getDisplays(android.hardware.display.DisplayManager.DISPLAY_CATEGORY_PRESENTATION)
            .firstOrNull { it.displayId != mine } ?: return
        bottom = runCatching { LauncherPresentation(this, target, hint).also { it.show() } }.getOrNull()
    }

    override fun onStop() {
        LauncherMusic.stop()
        bottom?.dismiss()
        bottom = null
        super.onStop()
    }

    private fun launchGame() {
        leaving = true
        LauncherMusic.stop()
        bottom?.dismiss()
        bottom = null
        // The Thor's top screen is display 0; the companion goes to the other one.
        val options = ActivityOptions.makeBasic().setLaunchDisplayId(0)
        startActivity(
            Intent(this, GameActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            options.toBundle(),
        )
        finish()
    }
}

/**
 * Setup (PLAN: setup screen): checks everything by itself and offers one action per missing piece.
 *  1. Storage access (a system switch, no root).
 *  2. OMORI's www: found in shared storage automatically; if not, with root and OMORI in
 *     DroidDeck → "Copy OMORI from DroidDeck"; otherwise how to copy it from a PC.
 *  3. Key: with root read from DroidDeck's Steam data (or a running OMORI.exe); otherwise pick
 *     a copied appinfo.vdf from the PC's Steam folder; paste stays under ADVANCED.
 * Root is only asked for when something is missing, so a finished setup never prompts for it.
 */
@Composable
private fun SetupScreen(onGrantStorage: () -> Unit, onPlay: () -> Unit, setHint: (String) -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val prefs = remember { Prefs(context) }
    val scope = rememberCoroutineScope()

    var storageOk by remember { mutableStateOf(Environment.isExternalStorageManager()) }
    var gameDir by remember { mutableStateOf(prefs.gameDir ?: Prefs.DEFAULT_GAME_DIR) }
    var key by remember { mutableStateOf(prefs.key ?: "") }
    var keyNote by remember { mutableStateOf<String?>(null) }
    var refresh by remember { mutableIntStateOf(0) }
    var searching by remember { mutableStateOf(false) }
    // Root: null = not asked yet (only asked when something is missing).
    var root by remember { mutableStateOf<Boolean?>(null) }
    var droidDeck by remember { mutableStateOf(false) }
    var copyProgress by remember { mutableStateOf<Float?>(null) }
    var copyError by remember { mutableStateOf<String?>(null) }
    var showAdvanced by remember { mutableStateOf(false) }

    // Re-check storage access when coming back from the Settings screen.
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            storageOk = Environment.isExternalStorageManager()
            refresh++
        }
    }

    var debugNoGame by remember { mutableStateOf(SetupDebug.noGame) }
    val dirOk = remember(gameDir, storageOk, refresh, debugNoGame) { !debugNoGame && storageOk && GameSetup.isGameDir(gameDir) }
    // Save a working folder straight away (also when it was simply the default place).
    LaunchedEffect(dirOk, gameDir) { if (dirOk) prefs.gameDir = gameDir }
    var keyOk by remember { mutableStateOf(false) }
    LaunchedEffect(gameDir, key, dirOk) {
        keyOk = dirOk && withContext(Dispatchers.IO) { GameKey.validate(gameDir, key.trim()) }
        if (keyOk) prefs.key = key.trim()
    }

    // 2. Find the game by itself. Not found: the main way is the Steam download below
    // (GameDownload, PLAN in-app download); DroidDeck (root) is only looked at under ADVANCED,
    // so a first run never gets a root prompt.
    LaunchedEffect(storageOk, dirOk, refresh, showAdvanced) {
        if (!storageOk || dirOk || debugNoGame) return@LaunchedEffect
        searching = true
        val found = withContext(Dispatchers.IO) { GameSetup.findGameDir() }
        searching = false
        if (found != null) {
            gameDir = found
            prefs.gameDir = found
        } else if (showAdvanced) {
            val r = root ?: withContext(Dispatchers.IO) { GameSetup.hasRoot() }.also { root = it }
            droidDeck = r && withContext(Dispatchers.IO) { GameSetup.droidDeckHasOmori() }
        }
    }
    // The Steam download: into Internal storage/OMORI, so www/ lands where the app looks first
    // and saves (www/save) survive an uninstall.
    remember { GameDownload.init(context); GameDownload.scan(DOWNLOAD_DIR); true }
    val dl by GameDownload.state.collectAsState()
    var dlError by remember { mutableStateOf<String?>(null) }
    fun startDownload() { dlError = GameDownload.start(DOWNLOAD_DIR) }
    // Android 13 asks before showing the progress notification; the download starts either way.
    val askNotify = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.RequestPermission(),
    ) { startDownload() }
    val download = {
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED
        ) askNotify.launch(android.Manifest.permission.POST_NOTIFICATIONS) else startDownload()
    }
    // Downloaded and checked: use it (the download also saved Steam's key when the app had none).
    LaunchedEffect(dl.phase) {
        if (dl.phase == GameDownload.Phase.Installed && dl.dir == DOWNLOAD_DIR.path && !dirOk) {
            gameDir = java.io.File(DOWNLOAD_DIR, "www").path
            prefs.gameDir = gameDir
            prefs.key?.let { if (key.isBlank()) key = it }
            refresh++
        }
    }
    // 3. Key by itself: from Steam (anonymous, no account needed), else with root from
    // DroidDeck's Steam data or a running OMORI.exe.
    var keyFetching by remember { mutableStateOf(false) }
    var keyTry by remember { mutableIntStateOf(0) }
    LaunchedEffect(dirOk, keyOk, keyTry) {
        if (!dirOk || keyOk) return@LaunchedEffect
        // Checked twice, a second apart: right after a download the first check once failed
        // with the right key (0.6.12 test, 2026-12-22; the retry a moment later passed).
        suspend fun opens(k: String) = withContext(Dispatchers.IO) {
            GameKey.validate(gameDir, k) || run { Thread.sleep(1000); GameKey.validate(gameDir, k) }
        }
        // The Steam download saves Steam's key itself: try that before asking Steam again.
        prefs.key?.trim()?.takeIf { it.length == 32 && it != key.trim() }?.let { k ->
            if (opens(k)) { key = k; keyNote = null; return@LaunchedEffect }
        }
        keyFetching = true
        val fromSteam = withContext(Dispatchers.IO) {
            runCatching { GameDownload.fetchKey() }.onFailure { keyNote = "Couldn't get the key from Steam: ${it.message}" }.getOrNull()
        }
        keyFetching = false
        if (fromSteam != null) {
            if (opens(fromSteam)) { key = fromSteam; keyNote = null; return@LaunchedEffect }
            keyNote = "Steam's key doesn't open this copy of OMORI."
        }
        val r = root ?: withContext(Dispatchers.IO) { GameSetup.hasRoot() }.also { root = it }
        if (!r) return@LaunchedEffect
        val found = withContext(Dispatchers.IO) {
            listOfNotNull(GameSetup.keyFromDroidDeck(), GameKey.readFromRunningDroidDeck())
                .firstOrNull { GameKey.validate(gameDir, it) }
        }
        if (found != null) { key = found; keyNote = "Read from DroidDeck's Steam data." }
    }
    // Key from a copied appinfo.vdf (no root needed).
    val pickAppinfo = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.OpenDocument(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val found = withContext(Dispatchers.IO) {
                runCatching { context.contentResolver.openInputStream(uri)?.use { it.readBytes() } }.getOrNull()
                    ?.let(GameSetup::keyFromAppinfo)
            }
            when {
                found == null -> keyNote = "No OMORI key in that file. Pick Steam/appcache/appinfo.vdf from a PC that has OMORI installed."
                !withContext(Dispatchers.IO) { GameKey.validate(gameDir, found) } -> keyNote = "That key doesn't open this copy of OMORI."
                else -> { key = found; keyNote = "Read from appinfo.vdf." }
            }
        }
    }

    // Save backup / restore (SaveBackup.kt): OMORI has no Steam Cloud, so saves are copied to a
    // folder the player picks (remembered) and back.
    var saveNote by remember { mutableStateOf<String?>(null) }
    var saveError by remember { mutableStateOf(false) }
    var saveBusy by remember { mutableStateOf(false) }
    var restoreFound by remember { mutableStateOf<SaveBackup.Found?>(null) }
    var localSlots by remember { mutableStateOf<List<Int>>(emptyList()) }
    LaunchedEffect(dirOk, refresh, saveNote) {
        if (dirOk) localSlots = withContext(Dispatchers.IO) { SaveBackup.slots(SaveBackup.localSaves(gameDir).map { it.name }) }
    }
    fun savedFolder(): Uri? = prefs.backupFolder?.let(Uri::parse)?.takeIf { u ->
        context.contentResolver.persistedUriPermissions.any { it.uri == u && it.isWritePermission }
    }
    fun runBackup(tree: Uri) {
        saveBusy = true
        scope.launch {
            val r = withContext(Dispatchers.IO) { SaveBackup.backup(context, tree, gameDir) }
            saveBusy = false
            saveNote = r.message
            saveError = !r.ok
            if (r.ok) prefs.lastBackupAt = System.currentTimeMillis()
        }
    }
    // CHOOSE FOLDER (setup step 2): the player's own copy, read where it is (GameFolders.kt).
    var folderNote by remember { mutableStateOf<String?>(null) }
    val pickGameFolder = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.OpenDocumentTree(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        val path = runCatching { android.provider.DocumentsContract.getTreeDocumentId(uri) }.getOrNull()?.let(GameFolders::pathOf)
        if (path == null) {
            folderNote = "Pick the folder from the device's storage (internal or SD card), not from Recent or Downloads."
            return@rememberLauncherForActivityResult
        }
        scope.launch {
            val www = withContext(Dispatchers.IO) { GameFolders.wwwIn(path, GameSetup::isGameDir) }
            if (www == null) folderNote = "No OMORI here. Pick the www folder, or the OMORI folder that holds it."
            else { folderNote = null; SetupDebug.noGame = false; debugNoGame = false; gameDir = www; prefs.gameDir = www; refresh++ }
        }
    }
    var pickFor by remember { mutableStateOf("backup") }
    val pickSaveFolder = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.OpenDocumentTree(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        runCatching {
            context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        }
        if (pickFor == "backup") {
            prefs.backupFolder = uri.toString()
            runBackup(uri)
        } else {
            scope.launch {
                val f = withContext(Dispatchers.IO) { SaveBackup.find(context, uri) }
                if (f == null) { saveNote = "No OMORI saves in that folder (file1.rpgsave …)."; saveError = true } else restoreFound = f
            }
        }
    }

    // Game art for this screen (font, window frames, title logo) as soon as OMORI and its key
    // are known: the image key from System.KEL and the atlas table from Atlas.PLUTO, read here
    // because the game (which normally hands both over) isn't running yet.
    var art by remember { mutableStateOf(false) }
    var imageKeyHex by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(dirOk, keyOk) {
        if (!dirOk || !keyOk || art) return@LaunchedEffect
        // Never lets a problem here stop setup: without the art the screen keeps its text title.
        art = withContext(Dispatchers.IO) {
            runCatching {
                GameAssets.init(gameDir)
                val ik = GameSetup.imageKey(gameDir, key.trim()) ?: return@runCatching false
                GameAssets.setImageKey(ik)
                imageKeyHex = ik
                GameSetup.atlasJson(gameDir, key.trim())?.let(GameAssets::setAtlas)
                true
            }.getOrDefault(false)
        }
    }

    // Steam achievements (PLAN: Steam achievements): the ones OMORI unlocked here, handed to DroidDeck's copy
    // (which has real Steam) whenever this screen opens. Root is only asked when there is
    // something to send.
    var steamLocal by remember { mutableStateOf<List<String>>(emptyList()) }
    var steamReport by remember { mutableStateOf<SteamSync.Report?>(null) }
    var steamNote by remember { mutableStateOf<String?>(null) }
    var steamChecked by remember { mutableStateOf(false) }
    remember { SteamAccount.init(context) }
    val steam by SteamAccount.state.collectAsState()
    LaunchedEffect(dirOk, refresh) {
        if (!dirOk) return@LaunchedEffect
        steamLocal = withContext(Dispatchers.IO) { SteamSync.localAchievements(gameDir) }
        steamChecked = true
        if (steamLocal.isEmpty()) return@LaunchedEffect
        // Signed in to Steam in this app: send what's missing straight to Steam.
        if (SteamAccount.signedIn) {
            if (steamLocal.any { it !in SteamAccount.state.value.onSteam }) SteamAccount.sync(steamLocal)
            return@LaunchedEffect
        }
        // Not signed in: nothing more by itself. The DroidDeck route needs root, so it only runs
        // from its own button on SAVES & STEAM (player, 2026-12-22: no root prompt on opening).
    }
    var droidDeckBusy by remember { mutableStateOf(false) }
    val sendViaDroidDeck: () -> Unit = {
        droidDeckBusy = true
        scope.launch {
            val r = root ?: withContext(Dispatchers.IO) { GameSetup.hasRoot() }.also { root = it }
            steamNote = when {
                !r -> "Sending them through DroidDeck needs root."
                !withContext(Dispatchers.IO) { GameSetup.droidDeckHasOmori() } -> "OMORI isn't installed in DroidDeck, so they can't reach Steam from here."
                else -> withContext(Dispatchers.IO) { SteamSync.sendToDroidDeck(context, steamLocal) }
            }
            if (r) steamReport = withContext(Dispatchers.IO) { SteamSync.lastReport() }
            droidDeckBusy = false
        }
    }

    val ready = storageOk && dirOk && keyOk
    val play = {
        prefs.gameDir = gameDir
        prefs.key = key.trim()
        onPlay()
    }
    var page by remember { mutableStateOf(Page.READY) }
    // OMORI's title music, quietly, while the launcher is open (refresh: back from the
    // background, where onStop stopped it).
    var musicOn by remember { mutableStateOf(prefs.launcherMusic) }
    LaunchedEffect(ready, imageKeyHex, musicOn, refresh) {
        val ik = imageKeyHex
        if (ready && musicOn && ik != null) LauncherMusic.start(context, gameDir, ik) else LauncherMusic.stop()
    }
    val onSaves = ready && page == Page.SAVES
    // While OMORI downloads the 2nd screen shows how far it is (whole percents, few updates).
    val dlHint = when (dl.phase) {
        GameDownload.Phase.Waiting -> "Connecting to Steam…"
        GameDownload.Phase.Downloading -> "Downloading OMORI · ${dl.percent.toInt()} %"
        GameDownload.Phase.Checking -> "Checking OMORI's files · ${dl.percent.toInt()} %"
        GameDownload.Phase.Paused -> if (!ready) "Download paused at ${dl.percent.toInt()} %" else null
        else -> null
    }
    val qrUp = steam.qrUrl != null
    LaunchedEffect(ready, onSaves, dlHint, qrUp) {
        setHint(
            when {
                qrUp -> "Scan the QR code on the top screen"
                dlHint != null -> dlHint
                !ready -> "Finish setting up on the top screen"
                onSaves -> "Press Ⓑ to go back"
                else -> "Press Ⓐ to play"
            },
        )
    }
    val font = if (art) GameAssets.font else null
    val density = androidx.compose.ui.platform.LocalDensity.current
    androidx.compose.runtime.CompositionLocalProvider(
        // OMORI_GAME2 draws smaller than Roboto: same scale as the 2nd screen.
        androidx.compose.ui.platform.LocalDensity provides androidx.compose.ui.unit.Density(density.density, density.fontScale * (if (font != null) 1.35f else 1f)),
        LocalSkin provides Skin.forWorld(1),
    ) {
    androidx.compose.material3.ProvideTextStyle(androidx.compose.material3.LocalTextStyle.current.copy(fontFamily = font ?: androidx.compose.ui.text.font.FontFamily.Default)) {
    val skin = LocalSkin.current

    // ADVANCED: the manual fields, for unusual setups (setup screen and SAVES & STEAM).
    // Split in toggle + options: setup shows the options in the left half (player, 2026-12-22),
    // SAVES & STEAM keeps them under the button.
    val advancedToggle: @Composable () -> Unit = {
        OmoButton(if (showAdvanced) "HIDE ADVANCED" else "ADVANCED", onClick = { showAdvanced = !showAdvanced })
    }
    val advancedOptions: @Composable () -> Unit = {
        // Only what helps with the step at hand, so the setup panel fits without scrolling
        // (player, 2026-12-22): step 2 (no game) = other ways + folder, step 3 (no key) =
        // appinfo.vdf + key, step 1 / ready (SAVES & STEAM) = folder + key.
        val advStep = when { !storageOk -> 1; !dirOk -> 2; !keyOk -> 3; else -> 0 }
        if (showAdvanced && advStep == 2) {
            // The older ways to get OMORI here, before the Steam download (PLAN, in-app download).
            Text("OTHER WAYS TO GET OMORI", color = Color.White, letterSpacing = 2.sp)
            when {
                copyProgress != null -> {
                    Text("Copying OMORI from DroidDeck…", color = Color.White)
                    androidx.compose.material3.LinearProgressIndicator(progress = { copyProgress ?: 0f }, modifier = Modifier.fillMaxWidth())
                }
                droidDeck -> {
                    Text("OMORI is installed in DroidDeck. The app can copy it here once (1.6 GB).", color = LauncherBody)
                    OmoButton("COPY OMORI FROM DROIDDECK", onClick = {
                        copyError = null
                        copyProgress = 0f
                        scope.launch {
                            val err = withContext(Dispatchers.IO) { GameSetup.copyFromDroidDeck { p -> copyProgress = p } }
                            copyProgress = null
                            copyError = err
                            if (err == null) { gameDir = GameSetup.COPY_TARGET; prefs.gameDir = gameDir }
                            refresh++
                        }
                    })
                }
                else -> {
                    Text(
                        "Copy OMORI's www folder to Internal storage/OMORI/www: from a PC (steamapps/common/OMORI/www) " +
                            "or with the Files app from DroidDeck (files › linuxfs › root › .local/share/Steam/" +
                            "steamapps/common/OMORI/www, show hidden files).",
                        color = LauncherBody,
                    )
                    OmoButton("SEARCH AGAIN", onClick = { refresh++ })
                }
            }
            copyError?.let { Text(it, color = LauncherBad) }
        }
        if (showAdvanced && advStep == 3) {
            Text(
                "Or pick Steam's appinfo.vdf: from DroidDeck (files › linuxfs › root › .local/share/Steam/appcache, " +
                    "show hidden files) or copied from a PC's Steam/appcache.",
                color = LauncherBody,
            )
            OmoButton("PICK APPINFO.VDF", onClick = { pickAppinfo.launch(arrayOf("*/*")) })
        }
        if (showAdvanced && advStep != 3) {
            PadTextField(gameDir, label = "Game folder (OMORI's www)", onValueChange = { gameDir = it.trim(); prefs.gameDir = gameDir })
            // Only for a folder typed in: for the default one it's just "not downloaded yet",
            // and an orange error looked wrong to a new user (2026-12-22).
            if (!dirOk && storageOk && gameDir != Prefs.DEFAULT_GAME_DIR) Text("No OMORI www/ here (needs index.html + data/System.KEL).", color = LauncherBad)
        }
        if (showAdvanced && advStep != 2) {
            PadTextField(key, label = "Key (32 characters)", onValueChange = { key = it.trim(); keyNote = null })
            OmoButton("READ KEY FROM DROIDDECK (ROOT)", onClick = {
                scope.launch {
                    val found = withContext(Dispatchers.IO) { GameKey.readFromRunningDroidDeck() }
                    if (found != null) { key = found; keyNote = "Read from the running DroidDeck copy." }
                    else keyNote = "Not found. Start OMORI in DroidDeck first (needs root)."
                }
            })
        }
    }

    when {
        !ready -> Row(Modifier.fillMaxSize().background(Color.Black)) {
            // First run or something missing: the step still to do on the right. The left half
            // shows what's being worked on (player, 2026-12-22): the ADVANCED options when open,
            // the Steam QR code while signing in (full size; under the text it was cut off),
            // else the logo. Controller: left / right moves between the halves.
            val stepNo = when { !storageOk -> 1; !dirOk -> 2; else -> 3 }
            val qrSignIn = stepNo == 2 && steam.account == null && steam.running
            // Fade + a short slide between logo / ADVANCED / QR code: a hard swap made the logo
            // pop in and out (player, 2026-12-22).
            val leftMode = when { showAdvanced -> 1; qrSignIn -> 2; else -> 0 }
            androidx.compose.animation.AnimatedContent(
                targetState = leftMode,
                modifier = Modifier.weight(1f).fillMaxSize(),
                transitionSpec = {
                    val dir = if (targetState > initialState) 1 else -1
                    (androidx.compose.animation.fadeIn(androidx.compose.animation.core.tween(320, delayMillis = 90)) +
                        androidx.compose.animation.slideInHorizontally(androidx.compose.animation.core.tween(320, delayMillis = 90)) { w -> dir * w / 12 }) togetherWith
                        (androidx.compose.animation.fadeOut(androidx.compose.animation.core.tween(160)) +
                            androidx.compose.animation.slideOutHorizontally(androidx.compose.animation.core.tween(160)) { w -> -dir * w / 12 })
                },
                label = "setupLeft",
            ) { mode ->
            when (mode) {
                // Tighter than the right half (24 sp heading, 12 dp gaps, 15 sp text) so each
                // step's options fit the screen without scrolling (player, 2026-12-22). The
                // scroll stays only as a safety net for long error texts.
                1 -> Column(
                    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 32.dp, vertical = 28.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text("ADVANCED", fontSize = 24.sp, color = Color.White, letterSpacing = 4.sp)
                    androidx.compose.material3.ProvideTextStyle(androidx.compose.material3.LocalTextStyle.current.copy(fontSize = 15.sp)) {
                        Text("For unusual setups. The steps on the right are all most people need.", color = LauncherBody)
                        advancedOptions()
                    }
                }
                2 -> Column(
                    Modifier.fillMaxSize().padding(32.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(20.dp, Alignment.CenterVertically),
                ) {
                    val qrUrl = steam.qrUrl
                    // Same square from the start: no jump when the code arrives or Steam refreshes it.
                    if (qrUrl != null) QrCode(qrUrl, Modifier.size(340.dp))
                    else Box(Modifier.size(340.dp).background(Color.White).padding(16.dp), contentAlignment = Alignment.Center) {
                        Text(steam.step, color = skin.fill, textAlign = TextAlign.Center)
                    }
                }
                else -> OmoriLogo(Modifier.fillMaxSize(), widthFraction = 0.72f, alive = true) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("OMORI", fontSize = 64.sp, color = Color.White)
                        Text("DUAL SPACE", fontSize = 22.sp, color = LauncherBody)
                    }
                }
            }
            }
            Column(
                Modifier.weight(1f).fillMaxSize().verticalScroll(rememberScrollState()).padding(32.dp),
                verticalArrangement = Arrangement.spacedBy(20.dp),
            ) {
                // Was "DUAL SPACE" twice (logo + this heading).
                Text("SET UP", fontSize = 30.sp, color = Color.White, letterSpacing = 4.sp)
                Text("Uses your own copy of OMORI. Nothing from the game ships with this app.", color = LauncherBody)
                Text("STEP $stepNo OF 3", fontSize = 18.sp, color = skin.dim, letterSpacing = 3.sp)
                when (stepNo) {
                    1 -> Step("Storage access", false) {
                        Text("Lets the app read your copy of OMORI and its saves.", color = LauncherBody)
                        OmoButton("ALLOW ALL-FILES ACCESS", onClick = onGrantStorage, focus = autoFocus())
                    }
                    2 -> Step("Download OMORI from Steam", false) {
                        val mainFocus = remember { FocusRequester() }
                        // Focus the step's main button whenever it changes, so A always works.
                        val mainKey = when { steam.account == null -> if (steam.running) 1 else 2; dl.running -> 3; else -> 4 }
                        val windowFocused = androidx.compose.ui.platform.LocalWindowInfo.current.isWindowFocused
                        // `searching` too: while "Looking for OMORI…" shows there's no button yet, the
                        // request failed and was never repeated, so nothing was selected (2026-12-22).
                        // Only once per state though: ADVANCED starts a search too, and its end then
                        // pulled focus off HIDE ADVANCED.
                        var focusedFor by remember { mutableStateOf(-1) }
                        LaunchedEffect(mainKey, windowFocused) { if (windowFocused && !searching && runCatching { mainFocus.requestFocus() }.isSuccess) focusedFor = mainKey }
                        LaunchedEffect(searching) { if (!searching && focusedFor != mainKey && runCatching { mainFocus.requestFocus() }.isSuccess) focusedFor = mainKey }
                        val gb = { b: Long -> "%.1f GB".format(b / 1e9) }
                        val sizeLine = "${gb(dl.downloadBytes.takeIf { it > 0 } ?: 1_747_243_040L)} download, " +
                            "${gb(dl.installBytes.takeIf { it > 0 } ?: 2_039_368_158L)} on this device"
                        when {
                            searching -> Text("Looking for OMORI…", color = LauncherBody)
                            steam.account == null -> {
                                // Short: the long version pushed ADVANCED below the screen (2026-12-22).
                                Text("Downloads OMORI from your own Steam account ($sizeLine). First sign in with the Steam app on your phone.", color = LauncherBody)
                                if (steam.running) {
                                    // The QR code itself is in the left half.
                                    if (steam.qrUrl != null) Text("Scan the code on the left with the Steam app on your phone, then approve.", color = Color.White)
                                    else if (steam.step.isNotEmpty()) Text(steam.step, color = Color.White)
                                    OmoButton("CANCEL", onClick = { SteamAccount.cancel() }, focus = mainFocus)
                                } else {
                                    OmoButton("SIGN IN WITH STEAM", onClick = { SteamAccount.signIn(steamLocal) }, focus = mainFocus)
                                }
                                steam.error?.let { Text(it, color = LauncherBad) }
                            }
                            dl.running -> {
                                val line = when (dl.phase) {
                                    GameDownload.Phase.Downloading -> "Downloading… ${dl.percent.toInt()} %  ·  ${"%.1f".format(dl.speed / 1_048_576.0)} MB/s"
                                    GameDownload.Phase.Checking -> "Checking the files… ${dl.percent.toInt()} %"
                                    else -> dl.message ?: "Connecting to Steam…"
                                }
                                Text(line, color = Color.White)
                                if (dl.phase == GameDownload.Phase.Waiting) androidx.compose.material3.LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                                else androidx.compose.material3.LinearProgressIndicator(progress = { dl.percent / 100f }, modifier = Modifier.fillMaxWidth())
                                Text("It keeps going if you leave the app (see the notification).", color = LauncherBody)
                                if (dl.phase != GameDownload.Phase.Checking) OmoButton("PAUSE", onClick = { GameDownload.pause() }, focus = mainFocus)
                            }
                            else -> {
                                Text("Signed in to Steam as ${steam.account}. OMORI ($sizeLine) goes to Internal storage/OMORI. Free: ${gb(GameDownload.freeBytes(DOWNLOAD_DIR))}.", color = LauncherBody)
                                val label = when (dl.phase) {
                                    GameDownload.Phase.Paused -> "RESUME DOWNLOAD (${dl.percent.toInt()} %)"
                                    GameDownload.Phase.Failed -> "TRY AGAIN"
                                    else -> "DOWNLOAD OMORI"
                                }
                                OmoButton(label, onClick = download, focus = mainFocus)
                                if (dl.phase == GameDownload.Phase.Failed) dl.message?.let { Text(it, color = LauncherBad) }
                                dlError?.let { Text(it, color = LauncherBad) }
                            }
                        }
                        // The player's own copy (from a PC, an SD card…): read where it is, never moved.
                        if (!searching && !dl.running) {
                            Text("Have the files already?", color = LauncherBody)
                            OmoButton("CHOOSE FOLDER", onClick = { folderNote = null; pickGameFolder.launch(null) })
                            // Scrolled into view: under the button it sat at the bottom edge, half off screen.
                            folderNote?.let { ShownNote(it) }
                        }
                    }
                    else -> Step("Game key", false) {
                        Text("OMORI's files are locked with a key that Steam hands out (no account needed).", color = LauncherBody)
                        if (keyFetching) Text("Getting the key from Steam…", color = Color.White)
                        else OmoButton("GET THE KEY FROM STEAM", onClick = { keyTry++ }, focus = autoFocus())
                        keyNote?.let { Text(it, color = LauncherBad) }
                    }
                }
                advancedToggle()
            }
        }

        onSaves -> {
            // SAVES & STEAM: saves + advanced left, Steam achievements right. B goes back.
            androidx.activity.compose.BackHandler { page = Page.READY }
            val back = remember { FocusRequester() }
            LaunchedEffect(Unit) { runCatching { back.requestFocus() } }
            Column(Modifier.fillMaxSize().background(Color.Black).worldBackdrop(skin).padding(horizontal = 32.dp, vertical = 22.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    OmoButton("◂ BACK", onClick = { page = Page.READY }, focus = back)
                    androidx.compose.foundation.layout.Spacer(Modifier.size(24.dp))
                    Text("SAVES & STEAM", fontSize = 28.sp, color = Color.White, letterSpacing = 4.sp)
                }
                androidx.compose.foundation.layout.Spacer(Modifier.size(18.dp))
                Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(36.dp)) {
                    Column(
                        Modifier.weight(1f).fillMaxSize().verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        // Saves: back up to / restore from a folder (OMORI has no Steam Cloud).
                        LauncherSection("SAVES") {
                            Text(
                                when (localSlots.size) { 0 -> "No saves yet. "; 1 -> "1 save on this device. "; else -> "${localSlots.size} saves on this device. " } +
                                    "OMORI doesn't sync saves through Steam, so back them up to a folder, for example Documents/OMORI. " +
                                    "The PC game keeps them in www/save.",
                                color = LauncherBody,
                            )
                            if (prefs.lastBackupAt > 0) Text("Last backup: ${whenText(prefs.lastBackupAt)}.", color = LauncherBody)
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                OmoButton("BACK UP", enabled = !saveBusy && localSlots.isNotEmpty(), onClick = {
                                    val f = savedFolder()
                                    if (f != null) runBackup(f) else { pickFor = "backup"; pickSaveFolder.launch(null) }
                                })
                                OmoButton("RESTORE", enabled = !saveBusy, onClick = {
                                    if (GameActivity.running) { saveNote = "Close the game first, then restore."; saveError = true }
                                    else { pickFor = "restore"; pickSaveFolder.launch(savedFolder()) }
                                })
                            }
                            if (savedFolder() != null) {
                                OmoButton("BACK UP TO ANOTHER FOLDER", enabled = !saveBusy, onClick = { pickFor = "backup"; pickSaveFolder.launch(savedFolder()) })
                            }
                            saveNote?.let { Text(it, color = if (saveError) LauncherBad else LauncherGood) }
                        }
                        LauncherSection("GAME") {
                            Text(gameDir, color = LauncherBody)
                            OmoButton(if (musicOn) "TITLE MUSIC: ON" else "TITLE MUSIC: OFF", onClick = {
                                musicOn = !musicOn
                                prefs.launcherMusic = musicOn
                            })
                            advancedToggle()
                            advancedOptions()
                        }
                        LauncherSection("HOW IT RUNS") {
                            Text("Tell other players how it runs on your device, on Recompa. Pick Omori Dual Space, then \"Report how it runs\". No account needed. Without the Recompa app this opens its download page.", color = LauncherBody)
                            OmoButton("REPORT HOW IT RUNS", onClick = { prefs.runCardDone(); Recompa.open(context) })
                        }
                    }
                    Column(
                        Modifier.weight(1.2f).fillMaxSize().verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        // Steam achievements: straight to Steam when signed in, else via DroidDeck.
                        LauncherSection("STEAM ACHIEVEMENTS") {
                            // Set once a QR code showed: focus then follows the sign-in (CANCEL →
                            // SEND NOW when signed in, SIGN IN when cancelled), so it never sits on a
                            // button that just went away (seen 2026-12-22).
                            var hadQr by remember { mutableStateOf(false) }
                            if (steam.account != null) {
                                Text("Signed in to Steam as ${steam.account}.", color = LauncherBody)
                                if (steamLocal.isEmpty()) {
                                    Text("None unlocked in this app yet. New ones go to your Steam account when you come back to this screen.", color = LauncherBody)
                                } else {
                                    val onSteam = steamLocal.count { it in steam.onSteam }
                                    Text(
                                        if (onSteam == steamLocal.size) "${steamLocal.size} unlocked in this app, all on Steam."
                                        else "${steamLocal.size} unlocked in this app, $onSteam on Steam.",
                                        color = LauncherBody,
                                    )
                                }
                                if (steam.step.isNotEmpty()) Text(steam.step, color = Color.White)
                                steam.note?.let { Text(it, color = LauncherGood) }
                                steam.error?.let { Text(it, color = LauncherBad) }
                                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                    // Not enabled = !running: a disabled button can't hold focus, so pressing
                                    // SEND NOW lost the controller's place. Presses while running do nothing.
                                    OmoButton("SEND NOW", onClick = { if (!steam.running) SteamAccount.sync(steamLocal) },
                                        focus = remember { FocusRequester() }.also { r -> LaunchedEffect(Unit) { if (hadQr) runCatching { r.requestFocus() } } })
                                    OmoButton("SIGN OUT", onClick = { if (!steam.running) SteamAccount.signOut() })
                                }
                                Text(
                                    if (steam.playingOn) "While you play, Steam shows you in OMORI and counts the hours (online only)."
                                    else "Steam doesn't show that you're playing and counts no hours.",
                                    color = LauncherBody,
                                )
                                OmoButton(if (steam.playingOn) "SHOW AS PLAYING: ON" else "SHOW AS PLAYING: OFF",
                                    onClick = { SteamAccount.setPlayingOn(!steam.playingOn) })
                            } else {
                                // While a sign-in runs: no intro, QR beside CANCEL (focused), so the code
                                // sits fully on screen (under the intro it was cut off, 2026-12-22).
                                // CANCEL / done → focus back on SIGN IN.
                                if (steam.running) {
                                    LaunchedEffect(Unit) { hadQr = true }
                                    Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                                        // The square is there from the start (no jump when the code
                                        // arrives); without a code it holds the step ("Connecting…").
                                        val qrUrl = steam.qrUrl
                                        if (qrUrl != null) QrCode(qrUrl, Modifier.size(260.dp))
                                        else Box(Modifier.size(260.dp).background(Color.White).padding(16.dp), contentAlignment = Alignment.Center) {
                                            Text(steam.step, color = LocalSkin.current.fill, textAlign = TextAlign.Center)
                                        }
                                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                            if (qrUrl != null && steam.step.isNotEmpty()) Text(steam.step, color = Color.White)
                                            OmoButton("CANCEL", onClick = { SteamAccount.cancel() },
                                                focus = remember { FocusRequester() }.also { r -> LaunchedEffect(Unit) { runCatching { r.requestFocus() } } })
                                        }
                                    }
                                } else {
                                    Text("Sign in by scanning a QR code with the Steam app on your phone. Achievements you get here then go to your Steam account. Your sign-in stays on this device, encrypted.", color = LauncherBody)
                                    OmoButton("SIGN IN WITH STEAM", onClick = { SteamAccount.signIn(steamLocal) },
                                        focus = remember { FocusRequester() }.also { r -> LaunchedEffect(Unit) { if (hadQr) runCatching { r.requestFocus() } } })
                                }
                                steam.error?.let { Text(it, color = LauncherBad) }
                                if (!steamChecked) {
                                    // still reading what this app unlocked
                                } else if (steam.running) {
                                    // signing in: the hints below would contradict it
                                    if (steamLocal.isNotEmpty()) Text("Unlocked in this app: ${steamLocal.size}.", color = LauncherBody)
                                } else if (steamLocal.isEmpty()) {
                                    Text("Without signing in: if you have root and OMORI in DroidDeck, they go to Steam the next time you start OMORI there.", color = LauncherBody)
                                } else {
                                    val onSteam = steamReport?.let { r -> steamLocal.filter { it in r.unlocked || it in r.already } } ?: emptyList()
                                    val waiting = steamLocal.size - onSteam.size
                                    Text("Unlocked in this app: ${steamLocal.size}.", color = LauncherBody)
                                    when {
                                        steamNote != null -> Text(steamNote ?: "", color = LauncherBad)
                                        waiting > 0 -> Text("Sign in above to send them to Steam.", color = LauncherBody)
                                        else -> Text("All of them are on Steam.", color = LauncherGood)
                                    }
                                    // The old route, for players with root and OMORI in DroidDeck.
                                    if (waiting > 0 && !SteamAccount.signedIn) {
                                        OmoButton(if (droidDeckBusy) "SENDING…" else "SEND THROUGH DROIDDECK (ROOT)", onClick = sendViaDroidDeck, enabled = !droidDeckBusy)
                                    }
                                    steamReport?.takeIf { it.time.isNotBlank() }?.let { r ->
                                        val t = r.time.replace('T', ' ').take(16)
                                        Text(
                                            if (r.steamStarted) "Last DroidDeck start: $t UTC, unlocked ${r.unlocked.size}." else "Last DroidDeck start: $t UTC, Steam wasn't running.",
                                            color = LauncherBody,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        else -> Row(Modifier.fillMaxSize().background(Color.Black)) {
            // Ready: the hanging logo left; PLAY (focused, A starts it), one status line and
            // SAVES & STEAM right.
            val playFocus = remember { FocusRequester() }
            LaunchedEffect(Unit) { runCatching { playFocus.requestFocus() } }
            // Asks for a Recompa report after 90 minutes of play, in the left half instead of the
            // logo: under PLAY it pushed SAVES & STEAM and its own buttons off the screen (0.7.16-17).
            var runCard by remember { mutableStateOf((prefs.runCardDue && Recompa.installed(context)) || RunCardDebug.force) }
            val runCardLast = remember { prefs.runCardLast }
            if (runCard) {
                Box(Modifier.weight(1f).fillMaxSize().padding(horizontal = 56.dp), contentAlignment = Alignment.Center) {
                    RunCard(
                        onOpen = { prefs.runCardDone(); RunCardDebug.force = false; runCard = false; Recompa.open(context) },
                        onLater = { prefs.runCardLater(); RunCardDebug.force = false; runCard = false },
                        last = runCardLast,
                        right = playFocus,
                    )
                }
            } else OmoriLogo(Modifier.weight(1f).fillMaxSize(), widthFraction = 0.72f, alive = true) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("OMORI", fontSize = 64.sp, color = Color.White)
                }
            }
            Column(
                Modifier.weight(1f).fillMaxSize().padding(horizontal = 40.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Text("DUAL SPACE", fontSize = 34.sp, color = Color.White, letterSpacing = 6.sp)
                VersionLine()
                androidx.compose.foundation.layout.Spacer(Modifier.size(40.dp))
                OmoButton("PLAY", onClick = play, modifier = Modifier.fillMaxWidth(), big = true, focus = playFocus)
                androidx.compose.foundation.layout.Spacer(Modifier.size(14.dp))
                val (line, lineColor) = readyLine(localSlots.size, prefs.lastBackupAt, steam)
                Text(line, fontSize = 14.sp, color = lineColor, maxLines = 1, softWrap = false, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                androidx.compose.foundation.layout.Spacer(Modifier.size(30.dp))
                OmoButton(if (steam.account != null) "SAVES & STEAM ›" else "SAVES · CONNECT STEAM ›", onClick = { page = Page.SAVES })
            }
        }
    }

    restoreFound?.let { f ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { restoreFound = null },
            title = { Text("Restore saves?") },
            text = {
                Text(
                    "From \"${f.folder}\": ${SaveBackup.describe(f.files.mapNotNull { it.name })}. " +
                        "These replace the same slots on this device. Your current saves are copied to the app's safety storage first.",
                )
            },
            confirmButton = {
                Button(onClick = {
                    val found = f
                    restoreFound = null
                    if (GameActivity.running) { saveNote = "Close the game first, then restore."; saveError = true; return@Button }
                    saveBusy = true
                    scope.launch {
                        val r = withContext(Dispatchers.IO) { SaveBackup.restore(context, found, gameDir) }
                        saveBusy = false
                        saveNote = r.message
                        saveError = !r.ok
                    }
                }) { Text("Restore") }
            },
            dismissButton = { OutlinedButton(onClick = { restoreFound = null }) { Text("Cancel") } },
        )
    }
    }
    }
}

private enum class Page { READY, SAVES }

/** Debug builds: setup step 2 shown although the game is there (--ez noGame true), until a folder is chosen. */
/** An error line that scrolls itself into view when it appears. */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
private fun ShownNote(note: String) {
    val bring = remember { BringIntoViewRequester() }
    Text(note, color = LauncherBad, modifier = Modifier.bringIntoViewRequester(bring))
    LaunchedEffect(note) { kotlinx.coroutines.delay(50); bring.bringIntoView() }
}

private object SetupDebug {
    var noGame = false
}

/**
 * "HOW DOES IT RUN?" on the ready screen (Prefs.runCardDue): asks for a report on Recompa, in the
 * same neutral words for everyone. PLAY keeps the focus; the D-pad or a tap reaches its buttons.
 */
private object RunCardDebug {
    /** Debug builds: shown at the next ready screen whatever the play time (--ez runCard true). */
    var force = false
}

@Composable
private fun RunCard(onOpen: () -> Unit, onLater: () -> Unit, last: Boolean, right: FocusRequester) {
    // D-pad right goes to PLAY: by position it landed on SAVES & STEAM (0.7.18 on the Thor).
    val toPlay = Modifier.focusProperties { this.right = right }
    GameWindow(Modifier.fillMaxWidth(), padding = 14.dp) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("HOW DOES IT RUN?", fontSize = 20.sp, color = Color.White, letterSpacing = 3.sp)
            Text(
                "Tell other players on Recompa. Pick Omori Dual Space, then \"Report how it runs\" at the bottom of the page. No account needed.",
                fontSize = 14.sp, lineHeight = 19.sp, color = LauncherBody,
            )
            // lineHeight: the launcher font's own spacing made the card taller than the screen (0.7.16 on the Thor).
            // One under the other at full width: side by side, DON'T ASK AGAIN wrapped onto three
            // lines (0.7.19 on the Thor), and both showings should look alike.
            Column(Modifier.padding(top = 6.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OmoButton("OPEN RECOMPA", onClick = onOpen, modifier = toPlay.fillMaxWidth(), wide = true)
                // The second showing is the last: its button says so (player, 2026-12-27).
                OmoButton(if (last) "DON'T ASK AGAIN" else "NOT NOW", onClick = onLater, modifier = toPlay.fillMaxWidth(), wide = true)
            }
        }
    }
}

/**
 * The version under DUAL SPACE, which is also the update notice (Updater.kt; player's pick after
 * two reviews, 2026-12-22): "v0.6.47" while up to date or offline, "v0.6.47 · UPDATE TO V0.6.48 ›"
 * (selectable, like a menu line) when GitHub has a newer release, then the download's progress
 * or what went wrong in the same spot. Not focused by itself: A on the ready screen stays PLAY.
 */
@Composable
private fun VersionLine() {
    val context = androidx.compose.ui.platform.LocalContext.current
    val skin = LocalSkin.current
    val scope = rememberCoroutineScope()
    val st by Updater.state.collectAsState()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(lifecycle) { lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { Updater.check() } }
    val go: (Updater.Release) -> Unit = { r -> scope.launch { Updater.update(context, r) } }
    val mine = "v${BuildConfig.VERSION_NAME}"
    fun mb(r: Updater.Release) = ((r.size + 500_000) / 1_000_000).let { if (it > 0) " · $it MB" else "" }
    val plain: @Composable (String, Color) -> Unit = { t, c -> Text(t, fontSize = 16.sp, color = c, textAlign = TextAlign.Center) }
    when (val s = st) {
        is Updater.State.Available -> LinkLine("$mine · UPDATE TO V${s.release.version} ›") { go(s.release) }
        is Updater.State.Downloading -> plain("$mine · downloading v${s.release.version}… ${s.percent}%${mb(s.release)}", skin.dim)
        Updater.State.Installing -> plain("$mine · installing the update…", skin.dim)
        is Updater.State.NeedsPermission -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
            LinkLine("$mine · UPDATE TO V${s.release.version} ›") { go(s.release) }
            Text("Allow \"Install unknown apps\" for Omori Dual Space first.", fontSize = 13.sp, color = LauncherBody, textAlign = TextAlign.Center)
        }
        is Updater.State.Failed -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
            val r = s.release
            if (r != null) LinkLine("$mine · TRY AGAIN ›") { go(r) } else plain(mine, skin.dim)
            Text(s.message, fontSize = 13.sp, color = LauncherBad, textAlign = TextAlign.Center)
        }
        else -> plain(mine, skin.dim)
    }
}

/**
 * One selectable line of text: "v0.6.48 · " in the version's grey, the action after it in the
 * launcher's green so it reads as tappable (player, 2026-12-22); the game's menu highlight
 * (white, skin-coloured text) when focused.
 */
@Composable
private fun LinkLine(text: String, onClick: () -> Unit) {
    val skin = LocalSkin.current
    var focused by remember { mutableStateOf(false) }
    val cut = text.indexOf(" · ").let { if (it < 0) 0 else it + 3 }
    val styled = androidx.compose.ui.text.buildAnnotatedString {
        if (focused) { append(text); return@buildAnnotatedString }
        withStyle(androidx.compose.ui.text.SpanStyle(color = skin.dim)) { append(text.substring(0, cut)) }
        withStyle(androidx.compose.ui.text.SpanStyle(color = LauncherGood)) { append(text.substring(cut)) }
    }
    Text(
        styled, fontSize = 16.sp, textAlign = TextAlign.Center,
        color = if (focused) skin.fill else Color.White,
        modifier = Modifier
            .onFocusChanged { focused = it.isFocused }
            .onPreviewKeyEvent { e ->
                val k = e.nativeKeyEvent.keyCode
                if (k == KeyEvent.KEYCODE_BUTTON_A || k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER) {
                    if (e.type == androidx.compose.ui.input.key.KeyEventType.KeyUp) onClick()
                    true
                } else false
            }
            .focusable()
            .pointerInput(Unit) { detectTapGestures { onClick() } }
            .background(if (focused) Color.White else Color.Transparent)
            .padding(horizontal = 10.dp, vertical = 4.dp),
    )
}

/** Where the Steam download goes: www/ lands at Prefs.DEFAULT_GAME_DIR (Internal storage/OMORI/www). */
private val DOWNLOAD_DIR = java.io.File(Prefs.DEFAULT_GAME_DIR).parentFile!!

/** The one line under PLAY: saves, last backup, Steam. */
private fun readyLine(slots: Int, lastBackup: Long, s: SteamAccount.State): Pair<String, Color> {
    if (s.running && s.step.isNotEmpty()) return s.step to LauncherBody
    val saves = when (slots) { 0 -> "No saves yet"; 1 -> "1 save"; else -> "$slots saves" }
    val backup = if (lastBackup > 0) "backup ${whenText(lastBackup)}" else if (slots > 0) "no backup" else null
    val steam = if (s.account != null) "Steam on" else "no Steam"
    val text = listOfNotNull(saves, backup, steam).joinToString(" · ")
    return text to if (s.error != null) LauncherBad else LauncherBody
}

/**
 * Focus for a screen's main button, asked again whenever the window gets focus: asked only once,
 * it could run before the window had focus and nothing showed as selected (fresh setup,
 * 2026-12-22).
 */
@Composable
private fun autoFocus(): FocusRequester {
    val r = remember { FocusRequester() }
    val windowFocused = androidx.compose.ui.platform.LocalWindowInfo.current.isWindowFocused
    LaunchedEffect(windowFocused) { if (windowFocused) runCatching { r.requestFocus() } }
    return r
}

/**
 * A text field for the controller: D-pad focus only selects it (white frame); A / Enter / tap
 * starts typing (keyboard), Done / B ends it and gives focus back. A plain OutlinedTextField
 * opened the keyboard as soon as the D-pad landed on it, and left / right then moved the
 * cursor instead of focus (player, 2026-12-22).
 */
@Composable
private fun PadTextField(value: String, label: String, onValueChange: (String) -> Unit) {
    var editing by remember { mutableStateOf(false) }
    var giveBack by remember { mutableStateOf(false) }
    if (editing) {
        val fieldFocus = remember { FocusRequester() }
        var hadFocus by remember { mutableStateOf(false) }
        val stop = { editing = false; giveBack = true }
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            singleLine = true,
            label = { Text(label) },
            keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(imeAction = androidx.compose.ui.text.input.ImeAction.Done),
            keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { stop() }),
            modifier = Modifier.fillMaxWidth()
                .focusRequester(fieldFocus)
                .onFocusChanged { if (it.isFocused) hadFocus = true else if (hadFocus) stop() }
                .onPreviewKeyEvent { e ->
                    val k = e.nativeKeyEvent.keyCode
                    // With the keyboard up, the IME takes the first BACK (hides it); the next one ends typing.
                    if (k == KeyEvent.KEYCODE_BUTTON_B || k == KeyEvent.KEYCODE_BACK) {
                        if (e.type == androidx.compose.ui.input.key.KeyEventType.KeyUp) stop()
                        true
                    } else false
                },
        )
        LaunchedEffect(Unit) { runCatching { fieldFocus.requestFocus() } }
    } else {
        val boxFocus = remember { FocusRequester() }
        var focused by remember { mutableStateOf(false) }
        Box(
            Modifier.fillMaxWidth()
                .focusRequester(boxFocus)
                .onFocusChanged { focused = it.isFocused }
                .onPreviewKeyEvent { e ->
                    val k = e.nativeKeyEvent.keyCode
                    if (k == KeyEvent.KEYCODE_BUTTON_A || k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER) {
                        if (e.type == androidx.compose.ui.input.key.KeyEventType.KeyUp) editing = true
                        true
                    } else false
                }
                .focusable()
                .pointerInput(Unit) { detectTapGestures { editing = true } }
                .border(if (focused) 3.dp else 1.dp, if (focused) Color.White else Color(0xFF8A8A8A), androidx.compose.foundation.shape.RoundedCornerShape(4.dp))
                .padding(horizontal = 16.dp, vertical = 10.dp),
        ) {
            // The label sits inside the frame (was a separate line above: the panel didn't fit).
            Column {
                Text(label, color = LauncherBody, fontSize = 12.sp)
                Text(
                    value.ifEmpty { if (focused) "Press Ⓐ to type" else " " },
                    color = if (value.isEmpty()) LauncherBody else Color.White,
                    maxLines = 1,
                )
            }
        }
        LaunchedEffect(Unit) { if (giveBack) { giveBack = false; runCatching { boxFocus.requestFocus() } } }
    }
}

/** A QR code for [text], black on white with a quiet border (ZXing). */
@Composable
private fun QrCode(text: String, modifier: Modifier) {
    val bmp = remember(text) {
        val m = com.google.zxing.qrcode.QRCodeWriter().encode(text, com.google.zxing.BarcodeFormat.QR_CODE, 512, 512)
        val b = android.graphics.Bitmap.createBitmap(m.width, m.height, android.graphics.Bitmap.Config.ARGB_8888)
        for (y in 0 until m.height) for (x in 0 until m.width) b.setPixel(x, y, if (m[x, y]) android.graphics.Color.BLACK else android.graphics.Color.WHITE)
        b.asImageBitmap()
    }
    androidx.compose.foundation.Image(bmp, "Steam login QR code", modifier.background(Color.White).padding(8.dp))
}

@Composable
private fun Step(title: String, ok: Boolean, content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            (if (ok) "✓ " else "• ") + title,
            fontSize = 22.sp,
            color = if (ok) LauncherGood else Color.White,
        )
        content()
    }
}

/** Debug-only download test over adb (in-app download step 3). */
private fun debugDownload(ctx: android.content.Context, i: android.content.Intent) {
        GameDownload.init(ctx)
        SteamAccount.init(ctx)
        if (i.hasExtra("dlNoLicenses")) GameDownload.debugNoLicenses = i.getBooleanExtra("dlNoLicenses", false)
        if (i.hasExtra("dlFreeBytes")) GameDownload.debugFreeBytes = i.getLongExtra("dlFreeBytes", -1L)
        if (i.getBooleanExtra("dlPause", false)) { GameDownload.pause(); return }
        val path = i.getStringExtra("dlTest") ?: return
        val dir = java.io.File(path)
        GameDownload.scan(dir)
        val err = GameDownload.start(dir)
        android.util.Log.i("OmoriDS-download", "debug start in $path: ${err ?: "started"}")
        Thread({
            while (true) {
                val st = GameDownload.state.value
                android.util.Log.i("OmoriDS-download", "state ${st.phase} ${"%.1f".format(st.percent)}% ${st.speed / 1_048_576} MB/s ${st.message ?: ""}")
                if (!st.running) break
                Thread.sleep(5000)
            }
        }, "dl-debug-log").apply { isDaemon = true }.start()
}
