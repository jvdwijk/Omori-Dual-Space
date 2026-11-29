package com.omorids.companion

import android.app.Presentation
import android.os.Bundle
import android.view.Display
import android.view.KeyCharacterMap
import android.view.KeyEvent
import android.view.MotionEvent
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import kotlinx.coroutines.flow.StateFlow

/**
 * The bottom screen. Owned by GameActivity, so it lives exactly as long as the game is in
 * the foreground. Switches by context: battle → BattleScreen, on a map → TravelingScreen.
 */
class CompanionPresentation(
    private val activity: ComponentActivity,
    display: Display,
    private val state: StateFlow<GameState>,
    private val map: StateFlow<MapLayout?>,
    private val onCommand: (Int) -> Unit,
) : Presentation(activity, display) {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val view = ComposeView(context).apply {
            setViewTreeLifecycleOwner(activity)
            setViewTreeSavedStateRegistryOwner(activity)
            setContent { CompanionScreen(state, map, onCommand) }
        }
        setContentView(view)
    }

    // Touching the bottom screen moves Android's input focus to this display. Hand the
    // controller (and Back) to the game activity so it keeps working after a tap here.
    // Exception: the system back *gesture* (a swipe from this screen's edge, delivered as a
    // virtual-keyboard BACK) is dropped — forwarded, it opened the "Quit OMORI?" dialog while
    // the player was only swiping between companion tabs.
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK && event.deviceId == KeyCharacterMap.VIRTUAL_KEYBOARD) return true
        return activity.dispatchKeyEvent(event)
    }

    override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean =
        activity.dispatchGenericMotionEvent(event) || super.dispatchGenericMotionEvent(event)
}

@Composable
private fun CompanionScreen(stateFlow: StateFlow<GameState>, mapFlow: StateFlow<MapLayout?>, onCommand: (Int) -> Unit) {
    val s by stateFlow.collectAsState()
    val map by mapFlow.collectAsState()
    // Kept across battles, so you come back to the panel you left.
    var tab by remember { mutableStateOf(TravelTab.MAP) }
    // Context switch: the screen follows what the player is doing.
    val battle = s.battle
    // The game's own font (OMORI_GAME2.ttf from the player's game folder) for everything here.
    val font = GameAssets.font ?: FontFamily.Default
    // OMORI_GAME2 draws much smaller than Roboto at the same size: scale all text up with it.
    val d = LocalDensity.current
    val scale = if (GameAssets.font != null) GAME_FONT_SCALE else 1f
    CompositionLocalProvider(
        LocalDensity provides Density(d.density, d.fontScale * scale),
        LocalSkin provides Skin.forWorld(s.world),
    ) {
    ProvideTextStyle(LocalTextStyle.current.copy(fontFamily = font)) {
        when {
            battle != null -> BattleScreen(battle, onCommand)
            s.player != null && s.mapId > 0 -> TravelingScreen(s, map, tab) { tab = it }
            else -> StatusScreen(s)
        }
    }
    }
}

private const val GAME_FONT_SCALE = 1.35f

/** Fallback / debug screen until the traveling and quiet screens exist. */
@Composable
private fun StatusScreen(s: GameState) {
    val skin = LocalSkin.current
    Box(Modifier.fillMaxSize().background(Color.Black).padding(24.dp)) {
    GameWindow(Modifier.fillMaxWidth(), padding = 20.dp) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("OMORI-DS", color = skin.text, fontSize = 32.sp)
        Text(
            if (s.updates == 0L) "Waiting for OMORI…" else "Bridge OK · ${s.updates} updates",
            color = skin.dim,
            fontSize = 18.sp,
        )
        val world = when (s.world) {
            0, 1 -> "Dream World"
            2 -> "Faraway"
            else -> "other (${s.world})"
        }
        Raw("scene", s.scene ?: "—")
        Raw("map", s.mapId.toString())
        Raw("world (var 22)", world)
        Raw("in battle", s.inBattle.toString())
        Raw("message open", s.message.toString())
    }
    }
    }
}

@Composable
private fun Raw(label: String, value: String) {
    Text("$label: $value", color = LocalSkin.current.dim, fontSize = 13.sp)
}
