package com.omorids.companion

import android.app.Presentation
import android.os.Bundle
import android.view.Display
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
 * the foreground. Milestone 1: raw bridge values only, to prove the pipe end to end.
 */
class CompanionPresentation(
    private val activity: ComponentActivity,
    display: Display,
    private val state: StateFlow<GameState>,
) : Presentation(activity, display) {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val view = ComposeView(context).apply {
            setViewTreeLifecycleOwner(activity)
            setViewTreeSavedStateRegistryOwner(activity)
            setContent { CompanionScreen(state) }
        }
        setContentView(view)
    }
}

@Composable
private fun CompanionScreen(stateFlow: StateFlow<GameState>) {
    val s by stateFlow.collectAsState()
    // Context switch: the screen follows what the player is doing.
    val battle = s.battle
    if (battle != null) {
        BattleScreen(battle)
        return
    }
    StatusScreen(s)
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
