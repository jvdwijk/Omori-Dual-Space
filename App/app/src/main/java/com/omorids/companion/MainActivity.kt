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
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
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
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme()) {
                SetupScreen(
                    onGrantStorage = {
                        startActivity(
                            Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:$packageName"))
                        )
                    },
                    onPlay = ::launchGame,
                )
            }
        }
    }

    private fun launchGame() {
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
 * Setup (PLAN item N): checks everything by itself and offers one action per missing piece.
 *  1. Storage access (a system switch, no root).
 *  2. OMORI's www: found in shared storage automatically; if not, with root and OMORI in
 *     DroidDeck → "Copy OMORI from DroidDeck"; otherwise how to copy it from a PC.
 *  3. Key: with root read from DroidDeck's Steam data (or a running OMORI.exe); otherwise pick
 *     a copied appinfo.vdf from the PC's Steam folder; paste stays under ADVANCED.
 * Root is only asked for when something is missing, so a finished setup never prompts for it.
 */
@Composable
private fun SetupScreen(onGrantStorage: () -> Unit, onPlay: () -> Unit) {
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

    val dirOk = remember(gameDir, storageOk, refresh) { storageOk && GameSetup.isGameDir(gameDir) }
    // Save a working folder straight away (also when it was simply the default place).
    LaunchedEffect(dirOk, gameDir) { if (dirOk) prefs.gameDir = gameDir }
    var keyOk by remember { mutableStateOf(false) }
    LaunchedEffect(gameDir, key, dirOk) {
        keyOk = dirOk && withContext(Dispatchers.IO) { GameKey.validate(gameDir, key.trim()) }
        if (keyOk) prefs.key = key.trim()
    }

    // 2. Find the game by itself; if it isn't anywhere, see whether DroidDeck has it (root).
    LaunchedEffect(storageOk, dirOk, refresh) {
        if (!storageOk || dirOk) return@LaunchedEffect
        searching = true
        val found = withContext(Dispatchers.IO) { GameSetup.findGameDir() }
        searching = false
        if (found != null) {
            gameDir = found
            prefs.gameDir = found
        } else {
            val r = root ?: withContext(Dispatchers.IO) { GameSetup.hasRoot() }.also { root = it }
            droidDeck = r && withContext(Dispatchers.IO) { GameSetup.droidDeckHasOmori() }
        }
    }
    // 3. Key by itself with root: DroidDeck's Steam data, else a running OMORI.exe.
    LaunchedEffect(dirOk, keyOk) {
        if (!dirOk || keyOk) return@LaunchedEffect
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

    // Game art for this screen (font, window frames, title logo) as soon as OMORI and its key
    // are known: the image key from System.KEL and the atlas table from Atlas.PLUTO, read here
    // because the game (which normally hands both over) isn't running yet.
    var art by remember { mutableStateOf(false) }
    LaunchedEffect(dirOk, keyOk) {
        if (!dirOk || !keyOk || art) return@LaunchedEffect
        // Never lets a problem here stop setup: without the art the screen keeps its text title.
        art = withContext(Dispatchers.IO) {
            runCatching {
                GameAssets.init(gameDir)
                val ik = GameSetup.imageKey(gameDir, key.trim()) ?: return@runCatching false
                GameAssets.setImageKey(ik)
                GameSetup.atlasJson(gameDir, key.trim())?.let(GameAssets::setAtlas)
                true
            }.getOrDefault(false)
        }
    }

    val ready = storageOk && dirOk && keyOk
    val play = {
        prefs.gameDir = gameDir
        prefs.key = key.trim()
        onPlay()
    }
    val font = if (art) GameAssets.font else null
    val density = androidx.compose.ui.platform.LocalDensity.current
    androidx.compose.runtime.CompositionLocalProvider(
        // OMORI_GAME2 draws smaller than Roboto: same scale as the 2nd screen.
        androidx.compose.ui.platform.LocalDensity provides androidx.compose.ui.unit.Density(density.density, density.fontScale * (if (font != null) 1.35f else 1f)),
        LocalSkin provides Skin.forWorld(1),
    ) {
    androidx.compose.material3.ProvideTextStyle(androidx.compose.material3.LocalTextStyle.current.copy(fontFamily = font ?: androidx.compose.ui.text.font.FontFamily.Default)) {
    Row(Modifier.fillMaxSize().background(Color.Black)) {
        // Left: OMORI's title logo hanging from the top, like its title screen; our name in text
        // until the game's art can be read.
        OmoriLogo(Modifier.weight(1f).fillMaxSize(), widthFraction = 0.72f) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("OMORI", fontSize = 64.sp, color = Color.White)
                Text("DUAL SPACE", fontSize = 22.sp, color = Color.Gray)
            }
        }
    Column(
        Modifier
            .weight(1f)
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(32.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        Text("DUAL SPACE", fontSize = 30.sp, color = Color.White)
        Text("Uses your own copy of OMORI. Nothing from the game ships with this app.", color = Color.Gray)

        if (art && ready) {
            // PLAY as one of the game's own windows (its frame and font).
            GameWindow(Modifier.fillMaxWidth().clickable(onClick = play), padding = 14.dp) {
                Text("PLAY", fontSize = 26.sp, color = Color.White, modifier = Modifier.align(Alignment.Center))
            }
        } else {
            Button(onClick = play, enabled = ready, modifier = Modifier.fillMaxWidth()) {
                Text(if (ready) "PLAY" else "SETTING UP…", fontSize = 22.sp)
            }
        }

        Step("1. Storage access", storageOk) {
            if (!storageOk) {
                Text("Lets the app read your copy of OMORI and its saves.", color = Color.Gray)
                Button(onClick = onGrantStorage) { Text("Allow all-files access") }
            }
        }

        Step("2. Your copy of OMORI", dirOk) {
            when {
                dirOk -> Text(gameDir, color = Color.Gray)
                !storageOk -> Text("After step 1.", color = Color.Gray)
                searching -> Text("Looking for OMORI…", color = Color.Gray)
                copyProgress != null -> {
                    Text("Copying OMORI from DroidDeck…", color = Color.White)
                    androidx.compose.material3.LinearProgressIndicator(progress = { copyProgress ?: 0f }, modifier = Modifier.fillMaxWidth())
                }
                droidDeck -> {
                    Text("OMORI is installed in DroidDeck. The app can copy it here once (1.6 GB).", color = Color.Gray)
                    Button(onClick = {
                        copyError = null
                        copyProgress = 0f
                        scope.launch {
                            val err = withContext(Dispatchers.IO) { GameSetup.copyFromDroidDeck { p -> copyProgress = p } }
                            copyProgress = null
                            copyError = err
                            if (err == null) { gameDir = GameSetup.COPY_TARGET; prefs.gameDir = gameDir }
                            refresh++
                        }
                    }) { Text("Copy OMORI from DroidDeck") }
                }
                else -> {
                    Text(
                        "Not found on this device. Copy OMORI's www folder to Internal storage/OMORI/www " +
                            "and the app finds it by itself: from a PC with OMORI in Steam " +
                            "(steamapps/common/OMORI/www), or from DroidDeck with the Files app " +
                            "(DroidDeck › files › linuxfs › root › .local › share › Steam › steamapps › common › " +
                            "OMORI › www; menu: Show hidden files).",
                        color = Color.Gray,
                    )
                    OutlinedButton(onClick = { refresh++ }) { Text("Search again") }
                }
            }
            copyError?.let { Text(it, color = Color(0xFFFF8A65)) }
        }

        Step("3. Game key", keyOk) {
            when {
                keyOk -> keyNote?.let { Text(it, color = Color.Gray) }
                !dirOk -> Text("After step 2.", color = Color.Gray)
                else -> {
                    Text(
                        "OMORI's files are locked with a key from Steam. Pick Steam's appinfo.vdf: " +
                            "from DroidDeck (no root needed), in the picker open DroidDeck › files › linuxfs › root › " +
                            ".local › share › Steam › appcache (menu: Show hidden files). Or copy " +
                            "Steam/appcache/appinfo.vdf from a PC with OMORI to this device.",
                        color = Color.Gray,
                    )
                    Button(onClick = { pickAppinfo.launch(arrayOf("*/*")) }) { Text("Pick appinfo.vdf") }
                    keyNote?.let { Text(it, color = Color(0xFFFF8A65)) }
                }
            }
        }

        // ADVANCED: the old manual fields, for unusual setups.
        OutlinedButton(onClick = { showAdvanced = !showAdvanced }) { Text(if (showAdvanced) "Hide advanced" else "Advanced") }
        if (showAdvanced) {
            Text("Game folder (OMORI's www)", color = Color.White)
            OutlinedTextField(
                value = gameDir,
                onValueChange = { gameDir = it.trim(); prefs.gameDir = gameDir },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            if (!dirOk && storageOk) Text("No OMORI www/ here (needs index.html + data/System.KEL).", color = Color(0xFFFF8A65))
            Text("Key (32 characters)", color = Color.White)
            OutlinedTextField(
                value = key,
                onValueChange = { key = it.trim(); keyNote = null },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedButton(onClick = {
                scope.launch {
                    val found = withContext(Dispatchers.IO) { GameKey.readFromRunningDroidDeck() }
                    if (found != null) { key = found; keyNote = "Read from the running DroidDeck copy." }
                    else keyNote = "Not found. Start OMORI in DroidDeck first (needs root)."
                }
            }) { Text("Read from a running DroidDeck (root)") }
        }
    }
    }
    }
    }
}

@Composable
private fun Step(title: String, ok: Boolean, content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            (if (ok) "✓ " else "• ") + title,
            fontSize = 22.sp,
            color = if (ok) Color(0xFF8BC34A) else Color.White,
        )
        content()
    }
}
