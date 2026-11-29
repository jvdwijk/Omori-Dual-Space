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

    // Re-check storage access when coming back from the Settings screen.
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            storageOk = Environment.isExternalStorageManager()
            refresh++
        }
    }

    val dirOk = remember(gameDir, storageOk, refresh) {
        storageOk && File(gameDir, "index.html").isFile && File(gameDir, "data/System.KEL").isFile
    }
    var keyOk by remember { mutableStateOf(false) }
    LaunchedEffect(gameDir, key, dirOk) {
        keyOk = dirOk && withContext(Dispatchers.IO) { GameKey.validate(gameDir, key.trim()) }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(Color(0xFF111111))
            .verticalScroll(rememberScrollState())
            .padding(32.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        Text("OMORI DUAL SPACE", fontSize = 34.sp, color = Color.White)
        Text("Uses your own copy of OMORI. Nothing from the game ships with this app.", color = Color.Gray)

        // At the top so it's on screen without scrolling once setup is done.
        Button(
            onClick = {
                prefs.gameDir = gameDir
                prefs.key = key.trim()
                onPlay()
            },
            enabled = storageOk && dirOk && keyOk,
            modifier = Modifier.fillMaxWidth(),
        ) { Text("PLAY", fontSize = 22.sp) }

        Step("1. Storage access", storageOk) {
            if (!storageOk) Button(onClick = onGrantStorage) { Text("Allow all-files access") }
        }

        Step("2. Game folder (OMORI's www)", dirOk) {
            OutlinedTextField(
                value = gameDir,
                onValueChange = { gameDir = it.trim() },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            if (!dirOk && storageOk) Text("No OMORI www/ found here (needs index.html + data/System.KEL).", color = Color(0xFFFF8A65))
        }

        Step("3. Decryption key", keyOk) {
            OutlinedTextField(
                value = key,
                onValueChange = { key = it.trim(); keyNote = null },
                singleLine = true,
                placeholder = { Text("32 characters, from Steam's launch of OMORI.exe") },
                modifier = Modifier.fillMaxWidth(),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedButton(onClick = {
                    scope.launch {
                        val found = withContext(Dispatchers.IO) { GameKey.readFromRunningDroidDeck() }
                        if (found != null) { key = found; keyNote = "Read from the running DroidDeck copy." }
                        else keyNote = "Not found. Start OMORI in DroidDeck first (needs root)."
                    }
                }) { Text("Read from DroidDeck (root)") }
                keyNote?.let { Text(it, color = Color.Gray) }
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
