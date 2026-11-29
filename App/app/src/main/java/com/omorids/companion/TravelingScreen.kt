package com.omorids.companion

import android.graphics.Bitmap
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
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
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

enum class TravelTab(val label: String) { MAP("MAP"), QUESTS("QUESTS"), PARTY("PARTY") }

private val Bg = Color(0xFF0E0E10)
private val Card = Color(0xFF1B1B1F)
private val Dim = Color(0xFF8A8A8E)

/** Per-world map colours. First pass; the look & feel review will replace these. */
private data class MapPalette(val floor: Color, val wall: Color, val accent: Color)

private fun paletteFor(world: Int) = when (world) {
    2 -> MapPalette(Color(0xFFCFC4B0), Color(0xFF4A443A), Color(0xFFE0B860)) // Faraway: muted
    0, 1 -> MapPalette(Color(0xFFD9CCF2), Color(0xFF3A3550), Color(0xFF8FE3D0)) // Headspace: pastel
    else -> MapPalette(Color(0xFFBDBDBD), Color(0xFF3A3A3A), Color(0xFFFFFFFF))
}

/** Bottom screen while walking around: tabs MAP (default) · QUESTS · PARTY. */
@Composable
fun TravelingScreen(s: GameState, map: MapLayout?, selected: TravelTab, onTab: (TravelTab) -> Unit) {
    // QUESTS only exists once the game would show quests (player has seen MARI's quest log),
    // or when the "UNLOGGED QUESTS" option is SHOW.
    val tabs = TravelTab.entries.filter { it != TravelTab.QUESTS || s.questLog }
    val tab = if (selected in tabs) selected else TravelTab.MAP
    Column(Modifier.fillMaxSize().background(Bg).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            for (t in tabs) {
                val on = t == tab
                Text(
                    t.label,
                    color = if (on) Color.Black else Color.White,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier
                        .background(if (on) Color.White else Card, RoundedCornerShape(6.dp))
                        .clickable { onTab(t) }
                        .padding(horizontal = 12.dp, vertical = 5.dp),
                )
            }
            Spacer(Modifier.weight(1f))
            if (tab == TravelTab.MAP && map != null && map.id == s.mapId && map.name.isNotBlank()) {
                Text(map.name, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1)
            }
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (tab) {
                TravelTab.MAP -> MapPanel(s, map)
                TravelTab.QUESTS -> QuestsPanel(s.quests)
                TravelTab.PARTY -> PartyPanel(s.party)
            }
        }
    }
}

// ── Map ─────────────────────────────────────────────────────────────────────

@Composable
private fun MapPanel(s: GameState, map: MapLayout?) {
    if (map == null || map.id != s.mapId) {
        Text("Mapping this area…", color = Dim, fontSize = 13.sp)
        return
    }
    val palette = paletteFor(s.world)
    // One pixel per tile, drawn scaled up without smoothing: crisp and cheap.
    val bitmap = remember(map, palette) {
        val bmp = Bitmap.createBitmap(map.w.coerceAtLeast(1), map.h.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
        val floor = palette.floor.toArgb()
        val wall = palette.wall.toArgb()
        val pixels = IntArray(map.w * map.h)
        for (y in 0 until map.h) {
            val row = map.rows.getOrNull(y) ?: continue
            for (x in 0 until minOf(map.w, row.length)) {
                pixels[y * map.w + x] = when (row[x]) {
                    '.' -> floor
                    '#' -> wall
                    else -> 0 // not seen yet: transparent
                }
            }
        }
        bmp.setPixels(pixels, 0, map.w, 0, 0, map.w, map.h)
        bmp.asImageBitmap()
    }
    val seenAny = remember(map) { map.rows.any { row -> row.any { it != ' ' } } }
    if (!seenAny) {
        Text("Walk around to map this area.", color = Dim, fontSize = 13.sp)
        return
    }
    Canvas(Modifier.fillMaxSize()) {
        // Fit the whole map; if that would make tiles tiny, follow the player instead.
        val minCell = 6.dp.toPx()
        var cell = minOf(size.width / map.w, size.height / map.h)
        val player = s.player
        var ox: Float
        var oy: Float
        if (cell >= minCell || player == null) {
            ox = (size.width - map.w * cell) / 2f
            oy = (size.height - map.h * cell) / 2f
        } else {
            cell = minCell
            ox = size.width / 2f - (player.first + 0.5f) * cell
            oy = size.height / 2f - (player.second + 0.5f) * cell
            ox = ox.coerceIn(size.width - map.w * cell, 0f)
            oy = oy.coerceIn(size.height - map.h * cell, 0f)
        }
        drawImage(
            bitmap,
            srcOffset = IntOffset.Zero,
            srcSize = IntSize(map.w, map.h),
            dstOffset = IntOffset(ox.toInt(), oy.toInt()),
            dstSize = IntSize((map.w * cell).toInt(), (map.h * cell).toInt()),
            filterQuality = FilterQuality.None,
        )
        fun center(x: Int, y: Int) = Offset(ox + (x + 0.5f) * cell, oy + (y + 0.5f) * cell)
        for ((x, y) in s.markers) drawCircle(palette.accent, radius = cell * 0.32f, center = center(x, y))
        if (player != null) {
            val c = center(player.first, player.second)
            drawCircle(Color.White, radius = cell * 0.55f, center = c)
            drawCircle(Color.Black, radius = cell * 0.55f, center = c, style = Stroke(width = cell * 0.15f))
        }
    }
}

// ── Quests ──────────────────────────────────────────────────────────────────

@Composable
private fun QuestsPanel(quests: List<Quest>) {
    if (quests.isEmpty()) {
        Text("No quests in this world yet.", color = Dim, fontSize = 13.sp)
        return
    }
    // New (not yet logged) first, then open, then done.
    val sorted = quests.sortedBy { if (it.pending) 0 else if (!it.complete) 1 else 2 }
    LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        items(sorted, key = { it.id }) { q ->
            val (badge, badgeBg, badgeFg) = when {
                q.pending -> Triple("NEW", Color(0xFFF2C94C), Color.Black)
                q.complete -> Triple("DONE", Color(0xFF2C2C30), Dim)
                else -> Triple("OPEN", Color(0xFF8FE3D0), Color.Black)
            }
            Column(
                Modifier.fillMaxWidth().background(Card, RoundedCornerShape(6.dp)).padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        q.name, color = if (q.complete) Dim else Color.White,
                        fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f),
                    )
                    Text(
                        badge, color = badgeFg, fontSize = 10.sp, fontWeight = FontWeight.Bold,
                        modifier = Modifier
                            .background(badgeBg, RoundedCornerShape(4.dp))
                            .padding(horizontal = 6.dp, vertical = 1.dp),
                    )
                }
                when {
                    q.pending -> Text("Not logged yet. Talk to MARI to log it.", color = Dim, fontSize = 12.sp)
                    q.text.isNotBlank() -> Text(
                        highlighted(q.text), color = if (q.complete) Dim else Color(0xFFCCCCCC),
                        fontSize = 12.sp, lineHeight = 16.sp,
                    )
                }
            }
        }
    }
}

/** \u0002…\u0003 (the game's highlighted words) → bold. */
private fun highlighted(text: String) = buildAnnotatedString {
    var bold = false
    val buf = StringBuilder()
    fun flush() {
        if (buf.isEmpty()) return
        if (bold) withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = Color.White)) { append(buf) } else append(buf)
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

// ── Party ───────────────────────────────────────────────────────────────────

@Composable
private fun PartyPanel(party: List<Member>) {
    if (party.isEmpty()) {
        Text("No party yet.", color = Dim, fontSize = 13.sp)
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        for (pair in party.chunked(2)) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.weight(1f)) {
                for (m in pair) MemberCard(m, Modifier.weight(1f).fillMaxHeight())
                if (pair.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun MemberCard(m: Member, modifier: Modifier) {
    Column(
        modifier.background(Card, RoundedCornerShape(6.dp)).padding(8.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        Row(verticalAlignment = Alignment.Bottom) {
            Text(m.name, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            Text("LV ${m.level}", color = Dim, fontSize = 11.sp)
        }
        Bar("HEART", m.hp, m.mhp, Color(0xFFEB5757))
        Bar("JUICE", m.mp, m.mmp, Color(0xFF56CCF2))
        Text("⚔ ${m.weapon ?: "—"}", color = Color(0xFFCCCCCC), fontSize = 11.sp, maxLines = 1)
        Text("✦ ${m.charm ?: "no charm"}", color = if (m.charm == null) Dim else Color(0xFFCCCCCC), fontSize = 11.sp, maxLines = 1)
        for (sk in m.skills) {
            Row {
                Text(sk.name, color = Color.White, fontSize = 11.sp, modifier = Modifier.weight(1f), maxLines = 1)
                if (sk.cost > 0) Text("${sk.cost}", color = Color(0xFF56CCF2), fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun Bar(label: String, value: Int, max: Int, color: Color) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = Dim, fontSize = 9.sp, modifier = Modifier.width(38.dp))
        Box(Modifier.weight(1f).height(7.dp).background(Color(0xFF2C2C30), RoundedCornerShape(3.dp))) {
            val f = if (max > 0) (value.toFloat() / max).coerceIn(0f, 1f) else 0f
            Box(Modifier.fillMaxWidth(f).fillMaxHeight().background(color, RoundedCornerShape(3.dp)))
        }
        Text(" $value/$max", color = Color(0xFFCCCCCC), fontSize = 9.sp)
    }
}
