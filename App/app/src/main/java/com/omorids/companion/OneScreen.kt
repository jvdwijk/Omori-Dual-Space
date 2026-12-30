package com.omorids.companion

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlin.math.floor
import kotlin.math.roundToInt

/**
 * The companion on a device with one screen. The Thor never uses this: with a 2nd display the
 * companion is a Presentation there (CompanionPresentation).
 *  - Walking: a panel slides in over the right side of the game (SELECT, or the handle at the
 *    edge). It steps aside for messages, cutscenes and the game's own menus, and comes back.
 *  - Battle: the game moves to the left and the companion fills the room beside it.
 */

/** True inside the narrow panel: tabs close together, and what sat beside them goes below. */
val LocalNarrow = staticCompositionLocalOf { false }

/**
 * Where everything goes on one screen.
 * [pane] = the panel's width in px; [beside] = there is room for it next to a battle.
 */
data class OneScreenLayout(val pane: Int, val beside: Boolean) {
    /** What omorids.setOneScreen takes (omorids/04-widescreen.js). */
    val mode get() = if (beside) 1 else 2

    companion object {
        /** The panel is laid out this wide (dp), whatever the screen: the tabs and the battle
         *  pages need it. On a 7" 1080p screen text comes out the size it has on the Thor. */
        const val PANE_DP = 390f

        fun of(width: Int, height: Int): OneScreenLayout {
            // The battle picture, as omorids/20-pixels-zoom.js scales it beside the companion.
            val fit = minOf(width / 640f, height / 480f)
            val whole = floor(fit)
            val scale = if (whole >= 1f && whole * 480 >= 0.8f * height) whole else fit
            val room = width - (640 * scale).roundToInt()
            return if (room >= width / 4) OneScreenLayout(minOf(room, width / 2), true)
            else OneScreenLayout((width * 0.36f).roundToInt(), false)
        }
    }
}

/** Whether the player wants the panel ([open]), and whether it made room for the game ([aside]). */
class PanelState {
    val open = MutableStateFlow(false)
    val aside = MutableStateFlow(false)
    /** The tab the panel shows, kept while it's closed. */
    val tab = mutableStateOf(TravelTab.MAP)

    fun toggle() {
        if (open.value && !aside.value) open.value = false
        else {
            aside.value = false
            open.value = true
        }
    }
}

/** A map is loaded (not the title screen or a loading screen). */
internal fun onMap(s: GameState): Boolean = s.player != null && s.mapId > 0

/** The player can walk: no message, cutscene or menu that needs the screen. */
internal fun walkingFree(s: GameState): Boolean =
    s.scene == "Scene_Map" && onMap(s) && !s.message && s.storyKind != 1

/**
 * Drawn over the whole game; only the panel and its handle take touches.
 * [onShift]: how far the game and the speed badge have to move to the left (px).
 */
@Composable
internal fun OneScreenCompanion(
    layout: OneScreenLayout,
    stateFlow: StateFlow<GameState>,
    panel: PanelState,
    onShift: (game: Float, badge: Float) -> Unit,
    onBattleEnd: () -> Unit,
    content: @Composable () -> Unit,
) {
    val s by stateFlow.collectAsState()
    val open by panel.open.collectAsState()
    val aside by panel.aside.collectAsState()
    val inBattle = s.battle != null
    val free = walkingFree(s)
    // Steps aside once the game needs the screen (a short wait, so a door or a one-frame event
    // doesn't make it flap), and is back as soon as the player can walk. Opened during a message
    // (to read back the log) it stays: only a panel that was already open steps aside.
    LaunchedEffect(free, inBattle) {
        if (free || inBattle) panel.aside.value = false
        else if (panel.open.value) {
            delay(ASIDE_MS)
            panel.aside.value = true
        }
    }
    LaunchedEffect(inBattle) { if (!inBattle) onBattleEnd() }
    val beside = inBattle && layout.beside
    val shown = beside || (open && !aside && (onMap(s) || inBattle))

    val slide by animateFloatAsState(if (shown) 1f else 0f, tween(220), label = "panel")
    val shift by animateFloatAsState(if (beside) 1f else 0f, tween(220), label = "game")
    // Follows the animations themselves: a SideEffect only ran when new game state came in, so the
    // picture stayed under the panel while a battle's opening message waited for a button.
    // The badge moves off an open panel, but stays in the panel's empty corner beside a battle: on the
    // picture it covered an emotion label.
    LaunchedEffect(layout) {
        snapshotFlow { shift to slide }.collect { (game, side) ->
            onShift(layout.pane / 2f * game, layout.pane * side * (1f - game))
        }
    }

    val pane = Density(layout.pane / OneScreenLayout.PANE_DP, LocalDensity.current.fontScale)
    CompositionLocalProvider(
        LocalDensity provides pane,
        LocalNarrow provides true,
        LocalSkin provides companionSkin(s),
    ) {
        ProvideTextStyle(LocalTextStyle.current.copy(fontFamily = GameAssets.font ?: FontFamily.Default)) {
            Box(Modifier.fillMaxSize()) {
                if (slide > 0f) {
                    Box(
                        Modifier
                            .align(Alignment.CenterEnd)
                            .offset { IntOffset((layout.pane * (1f - slide)).roundToInt(), 0) }
                            .width(OneScreenLayout.PANE_DP.dp)
                            .fillMaxHeight()
                            // Touches between the panel's own buttons stay off the game underneath.
                            .pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent() } },
                    ) { content() }
                }
                // The handle: at the screen's edge while the player can walk (not during any event), on
                // the panel's edge while it's open.
                val handle by animateFloatAsState(
                    if (beside) 0f else if (shown) 1f else if (free && s.canTalk) 0.6f else 0f, tween(220), label = "handle",
                )
                if (handle > 0f) {
                    Box(
                        Modifier
                            .align(Alignment.CenterEnd)
                            .offset { IntOffset(-(layout.pane * slide).roundToInt(), 0) }
                            .alpha(handle)
                            .size(width = 30.dp, height = 60.dp)
                            .clickable(remember { MutableInteractionSource() }, indication = null) { panel.toggle() },
                        contentAlignment = Alignment.Center,
                    ) {
                        GameWindow(padding = 6.dp) {
                            Text(if (shown) "▶" else "◀", color = LocalSkin.current.text, fontSize = 13.sp)
                        }
                    }
                }
                // A deed just unlocked: over the game, like the Thor's 2nd screen shows it.
                s.deedUnlock?.let { u ->
                    if (GameAssets.font != null) CompositionLocalProvider(
                        LocalDensity provides Density(pane.density, pane.fontScale * GAME_FONT_SCALE),
                    ) { DeedCard(u) } else DeedCard(u)
                }
            }
        }
    }
}

/** The deed card in a panel-sized area at the top right. */
@Composable
private fun DeedCard(u: DeedUnlock) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopEnd) {
        Box(Modifier.width(OneScreenLayout.PANE_DP.dp).fillMaxHeight()) { key(u.seq) { DeedUnlockCard(u) } }
    }
}

private const val ASIDE_MS = 350L
