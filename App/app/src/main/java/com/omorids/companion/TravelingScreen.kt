package com.omorids.companion

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.systemGestureExclusion
import androidx.compose.ui.input.pointer.pointerInput
import kotlin.math.abs
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

enum class TravelTab(val label: String) { MAP("MAP"), QUESTS("QUESTS"), PARTY("PARTY") }

private val Bg = Color(0xFF0E0E10)
private val Card = Color(0xFF1B1B1F)
private val Dim = Color(0xFF8A8A8E)
private val MainAccent = Color(0xFFF2A0C8)

/** The current story objective: the open main quest (logged before pending), or null. */
private fun mainObjective(quests: List<Quest>): Quest? =
    quests.filter { it.main && !it.complete }.minByOrNull { if (it.pending) 1 else 0 }

/** Bottom screen while walking around: tabs MAP (default) · QUESTS · PARTY. */
@Composable
fun TravelingScreen(s: GameState, map: MapLayout?, selected: TravelTab, onTab: (TravelTab) -> Unit) {
    // QUESTS only exists once the game would show quests (player has seen MARI's quest log),
    // or when the "UNLOGGED QUESTS" option is SHOW.
    val tabs = TravelTab.entries.filter { it != TravelTab.QUESTS || s.questLog }
    val tab = if (selected in tabs) selected else TravelTab.MAP
    // Swipe to the next/previous tab: finger moving left → next.
    fun swipe(dx: Float) {
        val i = tabs.indexOf(tab) + if (dx < 0) 1 else -1
        tabs.getOrNull(i)?.let(onTab)
    }
    val swipeModifier = Modifier.pointerInput(tabs, tab) {
        val threshold = 48.dp.toPx()
        var dx = 0f
        detectHorizontalDragGestures(
            onDragStart = { dx = 0f },
            onDragEnd = { if (abs(dx) > threshold) swipe(dx) },
        ) { change, amount -> dx += amount; change.consume() }
    }
    val skin = LocalSkin.current
    Box(Modifier.fillMaxSize().background(Bg)) {
    Column(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            // Tabs in one game window; the selected one inverted, like the game's menu tags.
            GameWindow(padding = 7.dp) {
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    for (t in tabs) {
                        val on = t == tab
                        Text(
                            t.label,
                            color = if (on) skin.fill else skin.text,
                            fontSize = 13.sp,
                            modifier = Modifier
                                .then(if (on) Modifier.background(skin.line) else Modifier)
                                .clickable { onTab(t) }
                                .padding(horizontal = 10.dp, vertical = 3.dp),
                        )
                    }
                }
            }
            Spacer(Modifier.weight(1f))
            // Clams moved off the top screen (CLAMS option): shown here while the game would
            // show its counter (menu, shop, \$ in a message). PARTY shows them anyway.
            if (tab == TravelTab.PARTY || s.clamsUp) {
                ClamsBox(s.gold)
            } else if (tab == TravelTab.MAP && map != null && map.id == s.mapId && map.name.isNotBlank()) {
                GameWindow(padding = 9.dp) {
                    Text(map.name, color = skin.text, fontSize = 14.sp, maxLines = 1)
                }
            }
        }
        // MAP uses drags itself (pan/zoom); the other tabs swipe anywhere.
        Box(Modifier.weight(1f).fillMaxWidth().then(if (tab == TravelTab.MAP) Modifier else swipeModifier)) {
            AnimatedContent(
                targetState = tab,
                transitionSpec = {
                    val dir = if (targetState.ordinal > initialState.ordinal) 1 else -1
                    (slideInHorizontally { it * dir / 4 } + fadeIn()) togetherWith (slideOutHorizontally { -it * dir / 4 } + fadeOut())
                },
                label = "travelTab",
            ) { t ->
                when (t) {
                    // The sketchbook page sits inside a game window frame.
                    TravelTab.MAP -> GameWindow(Modifier.fillMaxSize(), padding = 7.dp) { MapPanel(s, map) }
                    TravelTab.QUESTS -> QuestsPanel(s.quests)
                    TravelTab.PARTY -> PartyPanel(s.party)
                }
            }
        }
        // Story objective under the map; same visibility rule as the QUESTS tab. Tap → QUESTS.
        val objective = if (s.questLog) mainObjective(s.quests) else null
        if (tab == TravelTab.MAP && objective != null) {
            ObjectiveStrip(objective, Modifier.clickable { onTab(TravelTab.QUESTS) })
        }
    }
    // Edge strips on top of everything (also over the map): drag from the side to switch tabs.
    // With gesture navigation the system back gesture owns both edges; systemGestureExclusion
    // takes them back, but Android honours at most 200 dp of height per edge.
    val edge = Modifier.width(EDGE_W).height(EDGE_H).systemGestureExclusion().then(swipeModifier)
    Box(Modifier.align(Alignment.CenterStart).then(edge))
    Box(Modifier.align(Alignment.CenterEnd).then(edge))
    }
}

private val EDGE_W = 28.dp
private val EDGE_H = 200.dp

// ── Quests ──────────────────────────────────────────────────────────────────

@Composable
private fun ObjectiveStrip(q: Quest, modifier: Modifier = Modifier) {
    val skin = LocalSkin.current
    GameWindow(modifier.fillMaxWidth(), padding = 9.dp) {
        Column {
            Text(q.name, color = MainAccent, fontSize = 11.sp, maxLines = 1)
            Text(
                highlighted(if (q.pending) "Not logged yet. Talk to MARI to log it." else q.text, skin.text),
                color = skin.dim, fontSize = 12.sp, lineHeight = 15.sp, maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun QuestsPanel(quests: List<Quest>) {
    val skin = LocalSkin.current
    if (quests.isEmpty()) {
        GameWindow(Modifier.fillMaxWidth()) { Text("No quests in this world yet.", color = skin.dim, fontSize = 13.sp) }
        return
    }
    // Open main quest pinned first, then new (not yet logged), open, done.
    val sorted = quests.sortedBy {
        when {
            it.main && !it.complete -> 0
            it.pending -> 1
            !it.complete -> 2
            else -> 3
        }
    }
    LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        items(sorted, key = { it.id }) { q ->
            val (badge, badgeBg, badgeFg) = when {
                q.main && !q.complete && !q.pending -> Triple("MAIN", MainAccent, Color.Black)
                q.pending -> Triple("NEW", Color(0xFFF2C94C), Color.Black)
                q.complete -> Triple("DONE", skin.dim, skin.fill)
                else -> Triple("OPEN", skin.line, skin.fill)
            }
            GameWindow(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        q.name, color = if (q.complete) skin.dim else skin.text,
                        fontSize = 14.sp, modifier = Modifier.weight(1f),
                    )
                    Text(
                        badge, color = badgeFg, fontSize = 10.sp,
                        modifier = Modifier
                            .background(badgeBg)
                            .padding(horizontal = 6.dp, vertical = 1.dp),
                    )
                }
                when {
                    q.pending -> Text("Not logged yet. Talk to MARI to log it.", color = skin.dim, fontSize = 12.sp)
                    q.text.isNotBlank() -> Text(
                        highlighted(q.text, skin.text), color = skin.dim,
                        fontSize = 12.sp, lineHeight = 16.sp,
                    )
                }
            }
            }
        }
    }
}

/** \u0002…\u0003 (the game's highlighted words) → bold. */
private fun highlighted(text: String, strong: Color) = buildAnnotatedString {
    var bold = false
    val buf = StringBuilder()
    fun flush() {
        if (buf.isEmpty()) return
        if (bold) withStyle(SpanStyle(color = strong)) { append(buf) } else append(buf)
        buf.clear()
    }
    for (ch in text) {
        when (ch) {
            '\u0002' -> { flush(); bold = true }
            '\u0003' -> { flush(); bold = false }
            else -> buf.append(ch)
        }
    }
    flush()
}
