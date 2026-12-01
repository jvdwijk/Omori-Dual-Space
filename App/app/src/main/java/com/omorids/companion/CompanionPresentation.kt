package com.omorids.companion

import android.app.Presentation
import android.os.Bundle
import android.view.Display
import android.view.KeyCharacterMap
import android.view.KeyEvent
import android.view.MotionEvent
import androidx.activity.ComponentActivity
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.togetherWith
import androidx.compose.runtime.LaunchedEffect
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
    private val onBattleVisible: (Boolean) -> Unit,
    private val picture: StateFlow<BattlePicture?>,
) : Presentation(activity, display) {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val view = ComposeView(context).apply {
            setViewTreeLifecycleOwner(activity)
            setViewTreeSavedStateRegistryOwner(activity)
            setContent { CompanionScreen(state, map, onCommand, onQuestLine, backlogOpen, onUseSnack, onGear, onBattleVisible, picture) }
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
    onBattleVisible: (Boolean) -> Unit,
    pictureFlow: StateFlow<BattlePicture?>,
) {
    val s by stateFlow.collectAsState()
    val picture by pictureFlow.collectAsState()
    val map by mapFlow.collectAsState()
    val backlogOpen by backlogFlow.collectAsState()
    // Kept across battles, so you come back to the panel you left.
    var tab by remember { mutableStateOf(TravelTab.MAP) }
    // Context switch: the screen follows what the player is doing.
    val battle = s.battle
    val context = when {
        backlogOpen -> Ctx.BACKLOG
        battle != null -> Ctx.BATTLE
        s.player != null && s.mapId > 0 -> Ctx.TRAVEL
        else -> Ctx.STATUS
    }
    // The last data of each context, so a screen animating away keeps drawing what it showed
    // (a battle that just ended has no battle data any more).
    var lastBattle by remember { mutableStateOf(battle) }
    if (battle != null) lastBattle = battle
    var lastTravel by remember { mutableStateOf(s) }
    if (context == Ctx.TRAVEL) lastTravel = s
    // Battle buttons are on this screen only while its BATTLE page is showing (omorids.js 3b3).
    var battlePage by remember { mutableStateOf(true) }
    val buttonsHere = context == Ctx.BATTLE && battlePage
    LaunchedEffect(buttonsHere, context) {
        // Outside battles nothing reads it; report true so the default is restored.
        onBattleVisible(buttonsHere || context != Ctx.BATTLE && context != Ctx.BACKLOG)
    }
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
        AnimatedContent(
            targetState = context,
            transitionSpec = {
                // Into a battle: the battle screen grows in a little, like the game's battle
                // intro; everything else cross-fades.
                if (targetState == Ctx.BATTLE && initialState == Ctx.TRAVEL) {
                    (fadeIn(tween(260)) + scaleIn(tween(260), initialScale = 0.92f)) togetherWith fadeOut(tween(180))
                } else {
                    fadeIn(tween(220)) togetherWith fadeOut(tween(180))
                }
            },
            label = "context",
        ) { c ->
            when (c) {
                // Select opens the backlog over whatever the screen shows.
                Ctx.BACKLOG -> BacklogScreen(s.backlog) { backlogFlow.value = false }
                Ctx.BATTLE -> lastBattle?.let { BattleScreen(it, onCommand) { page -> battlePage = page } }
                Ctx.TRAVEL -> TravelingScreen(lastTravel, map, tab, { tab = it }, onQuestLine, onUseSnack, onGear)
                Ctx.STATUS -> StatusScreen(s)
            }
        }
        // A big battle animation (RELEASE ENERGY…) plays here too, over the battle screen.
        val p = picture
        if (p != null && context == Ctx.BATTLE) BattlePictureOverlay(p)
    }
    }
}

/**
 * The game's current frame of a full-screen battle picture, from the player's own
 * img/pictures, at the game's opacity, over a dimmed battle screen. Fit to the width (4:3).
 */
@Composable
private fun BattlePictureOverlay(p: BattlePicture) {
    val img = rememberGameImage(p.path)
    val a = (p.opacity / 255f).coerceIn(0f, 1f)
    androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
        drawRect(Color.Black, alpha = a * 0.85f)
        val sheet = img ?: return@Canvas
        if (p.w <= 0 || p.h <= 0 || p.x + p.w > sheet.width || p.y + p.h > sheet.height) return@Canvas
        val scale = minOf(size.width / p.w, size.height / p.h)
        val dw = (p.w * scale).toInt()
        val dh = (p.h * scale).toInt()
        drawImage(
            sheet,
            srcOffset = androidx.compose.ui.unit.IntOffset(p.x, p.y),
            srcSize = androidx.compose.ui.unit.IntSize(p.w, p.h),
            dstOffset = androidx.compose.ui.unit.IntOffset(((size.width - dw) / 2).toInt(), ((size.height - dh) / 2).toInt()),
            dstSize = androidx.compose.ui.unit.IntSize(dw, dh),
            alpha = a,
            filterQuality = androidx.compose.ui.graphics.FilterQuality.Low,
        )
    }
}

private enum class Ctx { STATUS, TRAVEL, BATTLE, BACKLOG }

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
