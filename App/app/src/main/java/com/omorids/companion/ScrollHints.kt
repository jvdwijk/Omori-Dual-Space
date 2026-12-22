package com.omorids.companion

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

/**
 * "▲ more" / "▼ more" on the edges of a list that runs past the screen (player, 2026-12-22:
 * first on POCKET, then on every bottom-screen list that can overflow). Shown only while there
 * is more that way; the whole strip is tappable and scrolls 75% of what's visible.
 *
 * [fade]: the list's own solid background (a black window, or the window skin's fill): the
 * edge fades into it and the words sit on the fade, in [ink]. null: the list sits on a busier
 * background, so the words go in a small box: a game window ([window] = true, for lists of
 * game windows such as QUESTS) or black with a white frame (lists of black rows).
 * (Player, 2026-12-22: the black box looked out of place on FOES and QUESTS.)
 */
@Composable
internal fun BoxScope.MoreEdges(
    canUp: Boolean,
    canDown: Boolean,
    viewport: () -> Int,
    scrollBy: suspend (Float) -> Unit,
    fade: Color? = null,
    ink: Color = Color.White,
    window: Boolean = false,
) {
    val scope = rememberCoroutineScope()
    fun go(dir: Int) = scope.launch { scrollBy(dir * viewport() * 0.75f) }
    if (canUp) Edge(Alignment.TopCenter, "▲ more", fade, ink, window) { go(-1) }
    if (canDown) Edge(Alignment.BottomCenter, "▼ more", fade, ink, window) { go(1) }
}

@Composable
internal fun BoxScope.MoreEdges(
    state: LazyListState, fade: Color? = null, ink: Color = Color.White, window: Boolean = false,
) = MoreEdges(
    state.canScrollBackward, state.canScrollForward,
    { state.layoutInfo.viewportSize.height }, { state.animateScrollBy(it) }, fade, ink, window,
)

@Composable
internal fun BoxScope.MoreEdges(
    state: LazyGridState, fade: Color? = null, ink: Color = Color.White, window: Boolean = false,
) = MoreEdges(
    state.canScrollBackward, state.canScrollForward,
    { state.layoutInfo.viewportSize.height }, { state.animateScrollBy(it) }, fade, ink, window,
)

@Composable
internal fun BoxScope.MoreEdges(
    state: ScrollState, fade: Color? = null, ink: Color = Color.White, window: Boolean = false,
) = MoreEdges(
    state.canScrollBackward, state.canScrollForward,
    { state.viewportSize }, { state.animateScrollBy(it) }, fade, ink, window,
)

@Composable
private fun BoxScope.Edge(align: Alignment, label: String, fade: Color?, ink: Color, window: Boolean, onTap: () -> Unit) {
    val top = align == Alignment.TopCenter
    if (fade != null) {
        Box(
            Modifier.align(align).fillMaxWidth().height(34.dp)
                .background(Brush.verticalGradient(if (top) listOf(fade, Color.Transparent) else listOf(Color.Transparent, fade)))
                .clickable(onClick = onTap),
            contentAlignment = align,
        ) { Text(label, color = ink, fontSize = 11.sp) }
    } else if (window) {
        // Right corner: the cards' titles start on the left and would be covered in the middle.
        val skin = LocalSkin.current
        val corner = if (top) Alignment.TopEnd else Alignment.BottomEnd
        GameWindow(Modifier.align(corner).padding(end = 10.dp, top = 2.dp, bottom = 2.dp).clickable(onClick = onTap), padding = 0.dp) {
            Text(label, color = skin.text, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 7.dp))
        }
    } else {
        Text(
            label, color = Color.White, fontSize = 12.sp,
            modifier = Modifier.align(align).padding(vertical = 4.dp)
                .background(Color.Black).border(1.5.dp, Color.White).clickable(onClick = onTap)
                .padding(horizontal = 14.dp, vertical = 5.dp),
        )
    }
}
