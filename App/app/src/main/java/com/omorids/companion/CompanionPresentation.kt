package com.omorids.companion

import android.app.Presentation
import android.os.Bundle
import android.view.Display
import android.view.KeyEvent
import android.view.MotionEvent
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
) : Presentation(activity, display) {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val view = ComposeView(context).apply {
            setViewTreeLifecycleOwner(activity)
            setViewTreeSavedStateRegistryOwner(activity)
            setContent { CompanionScreen(state, map) }
        }
        setContentView(view)
    }

    // Touching the bottom screen moves Android's input focus to this display. Hand the
    // controller (and Back) to the game activity so it keeps working after a tap here.
    override fun dispatchKeyEvent(event: KeyEvent): Boolean = activity.dispatchKeyEvent(event)

    override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean =
        activity.dispatchGenericMotionEvent(event) || super.dispatchGenericMotionEvent(event)
}

@Composable
private fun CompanionScreen(stateFlow: StateFlow<GameState>, mapFlow: StateFlow<MapLayout?>) {
    val s by stateFlow.collectAsState()
    val map by mapFlow.collectAsState()
    // Kept across battles, so you come back to the panel you left.
    var tab by remember { mutableStateOf(TravelTab.MAP) }
    // Context switch: the screen follows what the player is doing.
    val battle = s.battle
    when {
        battle != null -> BattleScreen(battle)
        s.player != null && s.mapId > 0 -> TravelingScreen(s, map, tab) { tab = it }
        else -> StatusScreen(s)
    }
}

/** Fallback / debug screen until the traveling and quiet screens exist. */
@Composable
private fun StatusScreen(s: GameState) {
    Column(
        Modifier
            .fillMaxSize()
            .background(Color.Black)
            .padding(32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("OMORI-DS", color = Color.White, fontSize = 40.sp)
        Text(
            if (s.updates == 0L) "Waiting for the game…" else "Bridge OK · ${s.updates} updates",
            color = if (s.updates == 0L) Color.Gray else Color(0xFF8BC34A),
            fontSize = 22.sp,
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

@Composable
private fun Raw(label: String, value: String) {
    Text("$label: $value", color = Color.LightGray, fontSize = 22.sp, fontFamily = FontFamily.Monospace)
}
