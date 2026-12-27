package com.omorids.companion

import android.app.Presentation
import android.os.Bundle
import android.view.Display
import android.view.KeyCharacterMap
import android.view.KeyEvent
import android.view.MotionEvent
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import kotlinx.coroutines.flow.StateFlow
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/*
 * The launcher (player's pick, 2026-12-13, after In Stars and Time's): OMORI's hanging logo,
 * one PLAY that the controller's A starts, one line about saves and Steam, and everything
 * else on SAVES & STEAM. Setup steps only show while one is still missing.
 */

// Launcher text colours, all ≥ 4.5:1 (WCAG AA) on the Headspace backdrop (#43514C-#4F4250,
// measured 2026-12-22). Color.Gray was 2.4-2.7:1. Body = Skin.DREAM.dim (≈ 4.9:1).
internal val LauncherBody = Color(0xFFC9B8F2)
internal val LauncherGood = Color(0xFFA5D66F)
internal val LauncherBad = Color(0xFFFFAB91)

/**
 * A button as one of the game's windows. Focused (controller) it turns white with the skin colour as
 * text, like the game's selection. A / Enter / D-pad centre press it, taps too.
 */
@Composable
internal fun OmoButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    big: Boolean = false,
    focus: FocusRequester? = null,
    /** The window fills the width its caller gives it (PLAY does this too, being big). */
    wide: Boolean = false,
) {
    val skin = LocalSkin.current
    var focused by remember { mutableStateOf(false) }
    val click by rememberUpdatedState(onClick)
    var m = modifier
    if (focus != null) m = m.focusRequester(focus)
    // Not clickable(): its focus only exists outside touch mode, so on a fresh screen A had
    // nothing to press (found in In Stars and Time). focusable() always takes focus.
    m = m
        .onFocusChanged { focused = it.isFocused }
        .onPreviewKeyEvent { e ->
            val k = e.nativeKeyEvent.keyCode
            if (enabled && (k == KeyEvent.KEYCODE_BUTTON_A || k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER)) {
                if (e.type == KeyEventType.KeyUp) click()
                true
            } else false
        }
        .focusable(enabled)
        .pointerInput(enabled) { if (enabled) detectTapGestures { click() } }
        .alpha(if (enabled) 1f else 0.4f)
    Box(m) {
        // big = PLAY: fills the width its caller gives it.
        val size = if (big || wide) Modifier.fillMaxWidth() else Modifier
        val pad = if (big) 16.dp else 10.dp
        // Focused = white window with the skin's colour as text (OMORI's menu highlight). A
        // thicker white frame alone was too close to the normal white frame to see (2026-12-22).
        val window: @Composable (@Composable BoxScope.() -> Unit) -> Unit = { inner ->
            if (focused) Box(size.background(Color.White).padding(pad), content = inner)
            else GameWindow(size, padding = pad, content = inner)
        }
        window {
            Text(
                text,
                color = if (focused) skin.fill else skin.dim,
                fontSize = if (big) 30.sp else 17.sp,
                letterSpacing = if (big) 6.sp else 1.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier.align(Alignment.Center).padding(horizontal = if (big) 24.dp else 6.dp),
            )
        }
    }
}

/** Header + rule, for the SAVES & STEAM page. */
@Composable
internal fun LauncherSection(title: String, content: @Composable ColumnScope.() -> Unit) {
    val skin = LocalSkin.current
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, fontSize = 22.sp, color = Color.White, letterSpacing = 3.sp)
        Box(Modifier.fillMaxWidth().height(1.dp).background(skin.dim.copy(alpha = 0.5f)))
        content()
    }
}

/** "14:05" today, "12 Dec" before. */
internal fun whenText(t: Long): String {
    val then = Calendar.getInstance().apply { timeInMillis = t }
    val now = Calendar.getInstance()
    val today = then.get(Calendar.YEAR) == now.get(Calendar.YEAR) && then.get(Calendar.DAY_OF_YEAR) == now.get(Calendar.DAY_OF_YEAR)
    return SimpleDateFormat(if (today) "'today' HH:mm" else "d MMM", Locale.getDefault()).format(Date(t))
}

/**
 * The bottom screen while the launcher is open: the 2nd screen's Headspace backdrop, the small
 * hanging logo and a hint, so the second screen belongs to the game from the start.
 */
class LauncherPresentation(
    private val activity: ComponentActivity,
    display: Display,
    private val hint: StateFlow<String>,
) : Presentation(activity, display) {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(ComposeView(context).apply {
            setViewTreeLifecycleOwner(activity)
            setViewTreeSavedStateRegistryOwner(activity)
            setContent {
                val font = GameAssets.font
                val d = androidx.compose.ui.platform.LocalDensity.current
                CompositionLocalProvider(
                    // OMORI_GAME2 draws small: same scale as the companion.
                    androidx.compose.ui.platform.LocalDensity provides Density(d.density, d.fontScale * (if (font != null) 1.35f else 1f)),
                    LocalSkin provides Skin.forWorld(1),
                ) {
                    ProvideTextStyle(LocalTextStyle.current.copy(fontFamily = font ?: FontFamily.Default)) {
                        val text by hint.collectAsState()
                        Box(Modifier.fillMaxSize().worldBackdrop(Skin.forWorld(1))) {
                            OmoriLogo(Modifier.fillMaxSize().padding(bottom = 90.dp), widthFraction = 0.5f, alive = true) {
                                Text("OMORI", fontSize = 56.sp, color = Color.White)
                            }
                            if (text.isNotEmpty()) {
                                GameWindow(Modifier.align(Alignment.BottomCenter).padding(bottom = 48.dp), padding = 14.dp) {
                                    Text(text, fontSize = 20.sp, color = Color.White, modifier = Modifier.padding(horizontal = 18.dp))
                                }
                            }
                        }
                    }
                }
            }
        })
    }

    // Keys pressed while this display has focus (after a tap here) go to the launcher.
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK && event.deviceId == KeyCharacterMap.VIRTUAL_KEYBOARD) return true
        return activity.dispatchKeyEvent(event)
    }

    override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean =
        activity.dispatchGenericMotionEvent(event) || super.dispatchGenericMotionEvent(event)
}

/**
 * OMORI's title music (bgm user_title, what its title screen usually plays) quietly under
 * the launcher. The game's .rpgmvo is RPG Maker MV's audio format: a
 * 16-byte header, then the .ogg with its first 16 bytes XORed with the image key (System.KEL's
 * encryptionKey). Decrypted once into the app's cache; never shipped.
 */
object LauncherMusic {
    private const val VOLUME = 0.35f
    private var player: android.media.MediaPlayer? = null
    private var fade: android.animation.ValueAnimator? = null

    /** Starts (fading in) if not playing. [keyHex] = the image key, 32 hex characters. */
    fun start(context: android.content.Context, gameDir: String, keyHex: String) {
        if (player != null) return
        val ogg = runCatching { decrypt(context, gameDir, keyHex) }.getOrNull() ?: return
        val p = runCatching {
            android.media.MediaPlayer().apply {
                setAudioAttributes(
                    android.media.AudioAttributes.Builder()
                        .setUsage(android.media.AudioAttributes.USAGE_GAME)
                        .setContentType(android.media.AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build(),
                )
                setDataSource(ogg.path)
                isLooping = true
                setVolume(0f, 0f)
                prepare()
                start()
            }
        }.getOrNull() ?: return
        player = p
        fade = android.animation.ValueAnimator.ofFloat(0f, VOLUME).apply {
            duration = 2500
            addUpdateListener { a -> val v = a.animatedValue as Float; runCatching { p.setVolume(v, v) } }
            start()
        }
    }

    fun stop() {
        fade?.cancel()
        fade = null
        player?.let { runCatching { it.stop() }; it.release() }
        player = null
    }

    private fun decrypt(context: android.content.Context, gameDir: String, keyHex: String): java.io.File? {
        val src = java.io.File(gameDir, "audio/bgm/user_title.rpgmvo")
        if (!src.isFile || keyHex.length != 32) return null
        val out = java.io.File(context.cacheDir, "launcher_title.ogg")
        if (out.isFile && out.length() == src.length() - 16) return out
        val b = src.readBytes()
        if (b.size <= 32) return null
        val key = ByteArray(16) { i -> keyHex.substring(i * 2, i * 2 + 2).toInt(16).toByte() }
        val o = b.copyOfRange(16, b.size)
        for (i in 0 until 16) o[i] = (o[i].toInt() xor key[i].toInt()).toByte()
        if (String(o, 0, 4, Charsets.ISO_8859_1) != "OggS") return null
        out.writeBytes(o)
        return out
    }
}
