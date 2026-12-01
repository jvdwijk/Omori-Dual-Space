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
import androidx.compose.ui.Alignment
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
    private val onQuestLine: (String) -> Unit,
    private val backlogOpen: kotlinx.coroutines.flow.MutableStateFlow<Boolean>,
    private val onUseSnack: (Int, Int) -> Unit,
    private val onGear: (GearAction) -> Unit,
) : Presentation(activity, display) {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val view = ComposeView(context).apply {
            setViewTreeLifecycleOwner(activity)
            setViewTreeSavedStateRegistryOwner(activity)
            setContent { CompanionScreen(state, map, onCommand, onQuestLine, backlogOpen, onUseSnack, onGear) }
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
private fun CompanionScreen(
    stateFlow: StateFlow<GameState>,
    mapFlow: StateFlow<MapLayout?>,
    onCommand: (Int) -> Unit,
    onQuestLine: (String) -> Unit,
    backlogFlow: kotlinx.coroutines.flow.MutableStateFlow<Boolean>,
    onUseSnack: (Int, Int) -> Unit,
    onGear: (GearAction) -> Unit,
) {
    val s by stateFlow.collectAsState()
    val map by mapFlow.collectAsState()
    val backlogOpen by backlogFlow.collectAsState()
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
            // Select opens the backlog over whatever the screen shows.
            backlogOpen -> BacklogScreen(s.backlog) { backlogFlow.value = false }
            battle != null -> BattleScreen(battle, onCommand)
            s.player != null && s.mapId > 0 -> TravelingScreen(s, map, tab, { tab = it }, onQuestLine, onUseSnack, onGear)
            else -> StatusScreen(s)
        }
    }
    }
}

private const val GAME_FONT_SCALE = 1.35f

/** Quiet screen outside maps and battles (start-up, title, save screen): one game window. */
@Composable
private fun StatusScreen(s: GameState) {
    val skin = LocalSkin.current
    val line = when {
        s.updates == 0L -> "Waiting for OMORI…"
        s.scene == "Scene_OmoriTitleScreen" -> "Load a save to begin."
        s.scene == "Scene_OmoriFile" -> "Choosing a save…"
        else -> "Loading…"
    }
    Box(Modifier.fillMaxSize().background(Color.Black).padding(32.dp), contentAlignment = Alignment.Center) {
        GameWindow(padding = 24.dp) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("OMORI DUAL SPACE", color = skin.text, fontSize = 30.sp)
                Text(line, color = skin.dim, fontSize = 18.sp)
            }
        }
    }
}
