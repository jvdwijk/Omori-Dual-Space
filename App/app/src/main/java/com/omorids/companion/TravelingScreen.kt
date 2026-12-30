package com.omorids.companion

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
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

enum class TravelTab(val label: String) { MAP("MAP"), ERRANDS("ERRANDS"), QUESTS("QUESTS"), PARTY("PARTY"), ITEMS("POCKET"), FOES("FOES"), LOG("LOG") }

private val Card = Color(0xFF1B1B1F)
private val Dim = Color(0xFF8A8A8E)
private val MainAccent = Color(0xFFF2A0C8)

/** The current story objective: the open main quest (logged before pending), or null. */
private fun mainObjective(quests: List<Quest>): Quest? =
    quests.filter { it.main && !it.complete }.minByOrNull { if (it.pending) 1 else 0 }

/** Bottom screen while walking around: tabs MAP (default) · QUESTS · PARTY. */
@Composable
fun TravelingScreen(
    s: GameState,
    map: MapLayout?,
    selected: TravelTab,
    onTab: (TravelTab) -> Unit,
    onQuestLine: (String) -> Unit = {},
    onUseSnack: (Int, Int) -> Unit = { _, _ -> },
    onGear: (GearAction) -> Unit = {},
) {
    // QUESTS only exists once the game would show quests (player has seen MARI's quest log),
    // or when the "UNLOGGED QUESTS" option is SHOW, and only in a world that has some: Faraway
    // has none, and MARI's empty Headspace list there looked broken (player, 2026-12-25).
    val narrow = LocalNarrow.current
    val tabs = TravelTab.entries.filter {
        when (it) {
            TravelTab.QUESTS -> s.questLog && s.quests.isNotEmpty()
            // Faraway Town only, once an errand has started (omorids/21-errands.js).
            TravelTab.ERRANDS -> s.errands.isNotEmpty()
            // FOE FACTS! only once the player owns the journal (item 128).
            TravelTab.FOES -> s.foes != null
            // The dialogue backlog, on one screen only; on a 2nd screen SELECT opens it.
            TravelTab.LOG -> narrow
            else -> true
        }
    }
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
    Box(Modifier.fillMaxSize().worldBackdrop()) {
    Column(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // Beside the tabs, or in the narrow panel below them.
        val corner: @Composable () -> Unit = {
            // Clams moved off the top screen (CLAMS option): shown here while the game would
            // show its counter (menu, shop, \$ in a message). PARTY shows them anyway.
            if (tab == TravelTab.PARTY || tab == TravelTab.ITEMS || s.clamsUp) {
                ClamsBox(s.gold, dollars = s.world == 2)
            } else if (tab == TravelTab.MAP && !s.whiteSpace && map != null && map.id == s.mapId && map.name.isNotBlank()) {
                GameWindow(padding = 9.dp) {
                    Text(map.name, color = skin.text, fontSize = 14.sp, maxLines = 1)
                }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            // Tabs in one game window, the game's hand cursor on the selected one.
            // POCKET (TravelTab.ITEMS) turns into SHOP while a shop screen is open (ItemsPanel).
            GameTabBar(tabs, tab, { if (it == TravelTab.ITEMS && s.shop != null) "SHOP" else it.label }, onTab)
            Spacer(Modifier.weight(1f))
            if (!narrow) corner()
        }
        if (narrow) corner()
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
                    // White Space: no map, only a soft white static on a pale sheet.
                    TravelTab.MAP -> GameWindow(Modifier.fillMaxSize(), padding = 7.dp) {
                        if (s.whiteSpace) WhiteStatic(Modifier.fillMaxSize()) else MapPanel(s, map)
                    }
                    TravelTab.QUESTS -> QuestsPanel(s.quests, s.questMenu, s.canTalk, onQuestLine)
                    TravelTab.ERRANDS -> ErrandsPanel(s.errands)
                    TravelTab.PARTY -> PartyPanel(s.party, s.snacks, s.canUseItems, s.lastUse, onUseSnack, s.gear, s.equipPreview, onGear)
                    TravelTab.ITEMS -> ItemsPanel(s, onUseSnack)
                    TravelTab.LOG -> BacklogList(s.backlog, Modifier.fillMaxSize())
                    TravelTab.FOES -> s.foes?.let { FoesPanel(it, s.canTalk) { onQuestLine(SCREEN_PREFIX + "foes") } }
                }
            }
        }
        // Story objective under the map; same visibility rule as the QUESTS tab. Tap → QUESTS.
        val objective = if (s.questLog) mainObjective(s.quests) else null
        if (tab == TravelTab.MAP && objective != null && !s.whiteSpace) {
            ObjectiveStrip(objective, Modifier.clickable { onTab(TravelTab.QUESTS) })
        }
        // Faraway: which day it is and the time of day, under the map.
        if (tab == TravelTab.MAP) s.day?.let { DayCard(it) }
    }
    // Edge strips on top of everything: drag from the side to switch tabs. Over the map they
    // are wider (its own drags pan) and start below the tab bar; elsewhere they only fill the
    // screen's margin. CompanionPresentation keeps Android's back gesture off both edges.
    val edge = (if (tab == TravelTab.MAP) Modifier.padding(top = 64.dp).width(EDGE_W) else Modifier.width(12.dp))
        .fillMaxHeight().then(swipeModifier)
    Box(Modifier.align(Alignment.CenterStart).then(edge))
    Box(Modifier.align(Alignment.CenterEnd).then(edge))
    }
}

private val EDGE_W = 28.dp

// ── White Space static ──────────────────────────────────────────────────────

private const val STATIC_W = 160
private const val STATIC_H = 120

/**
 * A soft white static for White Space: coarse grain a few shades around the pale sheet
 * (F2F2F0), redrawn ~12 times a second, with a faint lighter band drifting down. Kept low
 * contrast on purpose: eerie, never louder than the game.
 */
@Composable
fun WhiteStatic(modifier: Modifier = Modifier) {
    val bitmap = remember { android.graphics.Bitmap.createBitmap(STATIC_W, STATIC_H, android.graphics.Bitmap.Config.ARGB_8888) }
    val image = remember(bitmap) { bitmap.asImageBitmap() }
    val pixels = remember { IntArray(STATIC_W * STATIC_H) }
    var frame by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) {
        val rnd = java.util.Random()
        var band = 0f
        while (isActive) {
            band = (band + 0.9f) % (STATIC_H + 40)
            for (y in 0 until STATIC_H) {
                // Band: up to +4 brighter near its centre, fading over ~20 rows.
                val d = abs(y - (band - 20f))
                val lift = if (d < 20f) (4f * (1f - d / 20f)).toInt() else 0
                val row = y * STATIC_W
                for (x in 0 until STATIC_W) {
                    // 0xE8..0xF8 around the sheet; a rare darker fleck.
                    var v = 0xE8 + rnd.nextInt(17) + lift
                    if (rnd.nextInt(600) == 0) v -= 22
                    v = v.coerceIn(0, 255)
                    pixels[row + x] = (0xFF shl 24) or (v shl 16) or (v shl 8) or (v - 2).coerceAtLeast(0)
                }
            }
            bitmap.setPixels(pixels, 0, STATIC_W, 0, 0, STATIC_W, STATIC_H)
            frame++
            delay(83)
        }
    }
    Canvas(modifier.background(Color(0xFFF2F2F0))) {
        @Suppress("UNUSED_EXPRESSION") frame // redraw when a new frame is ready
        drawImage(
            image,
            srcSize = IntSize(STATIC_W, STATIC_H),
            dstSize = IntSize(size.width.toInt(), size.height.toInt()),
            filterQuality = FilterQuality.None,
        )
    }
}

// ── Faraway day card ────────────────────────────────────────────────────────

private val PhaseDay = Color(0xFFF2D16B)
private val PhaseSunset = Color(0xFFF28C4B)
private val PhaseNight = Color(0xFF8FB3EE)

/** "THREE DAYS LEFT..." (the save menu's own text, live) + DAY / SUNSET / NIGHT with a drawn sun or moon. */
@Composable
private fun DayCard(d: FarawayDay) {
    val skin = LocalSkin.current
    val color = when (d.phase) {
        "SUNSET" -> PhaseSunset
        "NIGHT" -> PhaseNight
        else -> PhaseDay
    }
    GameWindow(Modifier.fillMaxWidth(), padding = 9.dp) {
        // Sunset: the card warms from the sun's side (idea 3's sunset tint, 2026-12-26).
        if (d.phase == "SUNSET") Box(
            Modifier.matchParentSize().background(
                androidx.compose.ui.graphics.Brush.horizontalGradient(
                    0f to PhaseSunset.copy(alpha = 0.3f), 0.55f to PhaseSunset.copy(alpha = 0.08f), 1f to Color.Transparent,
                ),
                RoundedCornerShape(6.dp),
            ),
        )
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            PhaseIcon(d.phase, color, Modifier.size(34.dp))
            Column(Modifier.weight(1f)) {
                Text(d.chapter, color = skin.text, fontSize = 18.sp, maxLines = 1)
                Text(d.phase, color = color, fontSize = 12.sp)
            }
            if (d.day in 1..DAYS) DayCalendar(d.day, skin.text, skin.fill)
        }
    }
}

private const val DAYS = 4

/**
 * The last days as boxes, like days on a wall calendar: past days crossed out in pen, today
 * filled in (player, 2026-12-26: a red circle around it looked off). The last box has no number and a dashed edge: only the count the game shows
 * itself, nothing about what that day holds.
 */
@Composable
private fun DayCalendar(today: Int, ink: Color, paper: Color) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        for (day in 1..DAYS) {
            val past = day < today
            Box(Modifier.size(34.dp), contentAlignment = Alignment.Center) {
                Canvas(Modifier.fillMaxSize()) {
                    val s = size.minDimension
                    val inset = s * 0.12f
                    val box = androidx.compose.ui.geometry.Size(s - 2 * inset, s - 2 * inset)
                    val dash = if (day == DAYS) androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(s * 0.1f, s * 0.08f)) else null
                    drawRect(ink.copy(alpha = if (past) 0.5f else 1f), Offset(inset, inset), box, style = Stroke(width = s * 0.06f, pathEffect = dash))
                    if (past) drawLine(ink, Offset(inset * 1.3f, s - inset * 1.3f), Offset(s - inset * 1.3f, inset * 1.3f), s * 0.08f)
                    if (day == today) drawRect(ink, Offset(inset, inset), box)
                }
                if (day < DAYS) Text("$day", color = if (day == today) paper else ink.copy(alpha = if (past) 0.5f else 1f), fontSize = 15.sp)
            }
        }
    }
}

@Composable
private fun PhaseIcon(phase: String, color: Color, modifier: Modifier) {
    Canvas(modifier) {
        val c = Offset(size.width / 2, size.height / 2)
        val r = size.minDimension * 0.24f
        val stroke = size.minDimension * 0.07f
        fun rays(from: Int, to: Int, center: Offset) {
            for (i in from..to) {
                val a = Math.toRadians(i * 45.0)
                val dx = kotlin.math.cos(a).toFloat()
                val dy = -kotlin.math.sin(a).toFloat()
                drawLine(color, center + Offset(dx, dy) * (r * 1.45f), center + Offset(dx, dy) * (r * 1.95f), stroke)
            }
        }
        when (phase) {
            "NIGHT" -> {
                // Crescent: a disc with an offset disc cut away.
                val moon = androidx.compose.ui.graphics.Path().apply { addOval(androidx.compose.ui.geometry.Rect(c, r * 1.5f)) }
                val cut = androidx.compose.ui.graphics.Path().apply {
                    addOval(androidx.compose.ui.geometry.Rect(c + Offset(r * 0.9f, -r * 0.5f), r * 1.3f))
                }
                drawPath(androidx.compose.ui.graphics.Path.combine(androidx.compose.ui.graphics.PathOperation.Difference, moon, cut), color)
            }
            "SUNSET" -> {
                // Half a sun on the horizon.
                val h = Offset(c.x, size.height * 0.68f)
                drawArc(color, 180f, 180f, true, topLeft = h - Offset(r * 1.2f, r * 1.2f), size = androidx.compose.ui.geometry.Size(r * 2.4f, r * 2.4f))
                rays(0, 4, h)
                drawLine(color, Offset(0f, h.y + stroke), Offset(size.width, h.y + stroke), stroke)
            }
            else -> {
                drawCircle(color, r * 1.1f, c)
                rays(0, 7, c)
            }
        }
    }
}

// ── Quests ──────────────────────────────────────────────────────────────────

@Composable
private fun ObjectiveStrip(q: Quest, modifier: Modifier = Modifier) {
    val skin = LocalSkin.current
    GameWindow(modifier.fillMaxWidth(), padding = 9.dp) {
        Column {
            Text(q.name, color = MainAccent, fontSize = 11.sp, maxLines = 1)
            Text(
                highlighted(
                    when {
                        q.pending -> "Not logged yet. Talk to MARI to log it."
                        q.updated -> UPDATED_HINT
                        else -> q.text
                    },
                    skin.text,
                ),
                color = skin.dim, fontSize = 12.sp, lineHeight = 15.sp, maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

/** onQuestLine id prefix that opens a game screen on top instead (omorids.openGameScreen). */
internal const val SCREEN_PREFIX = "screen:"

/** A logged quest that has moved on (Quest.updated): MARI's line for it is the old one. */
private const val UPDATED_HINT = "Something new happened. Talk to MARI to update it."

/** Done, but MARI's log still has it open (Quest.awaitingMari). */
private const val AWAITING_HINT = "Done! Talk to MARI to mark it complete."

// MARI's quest menu colours (Window_OmoriQuestTypes.drawItem): INCOMPLETE red, COMPLETE green.
internal val QuestOpenRed = Color(0xFFE4320E)
private val QuestDoneGreen = Color(0xFF00A104)

/**
 * QUESTS, styled like MARI's quest menu (Omori Quest Menu.js): her header ("MARI'S ADVICE")
 * with her face, the INCOMPLETE / COMPLETE groups in the menu's colours. Tapping a logged
 * quest plays MARI's line for it on the top screen, like choosing it in her menu
 * (omorids.playQuestLine); only while the player is free to walk ([canTalk]).
 */
@Composable
private fun QuestsPanel(quests: List<Quest>, menu: QuestMenuText?, canTalk: Boolean, onQuestLine: (String) -> Unit) {
    val skin = LocalSkin.current
    // Open main quest pinned first, then new (not yet logged), then the rest.
    val open = quests.filter { !it.complete }.sortedBy {
        when {
            it.main -> 0
            it.pending -> 1
            else -> 2
        }
    }
    // Done-but-not-told-to-MARI first in COMPLETE: they're the news.
    val done = quests.filter { it.complete }.sortedBy { if (it.awaitingMari) 0 else 1 }
    // ▲ / ▼ more when the list runs past the screen (ScrollHints.kt; player, 2026-12-22).
    val list = androidx.compose.foundation.lazy.rememberLazyListState()
    Box {
    LazyColumn(state = list, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        item(key = "header") { MariHeader(menu?.header?.ifBlank { null } ?: "MARI'S ADVICE", canTalk, quests.any { !it.pending }) { onQuestLine(SCREEN_PREFIX + "quest") } }
        if (quests.isEmpty()) {
            item(key = "empty") { GameWindow(Modifier.fillMaxWidth()) { Text("No quests in this world yet.", color = skin.dim, fontSize = 13.sp) } }
        }
        if (open.isNotEmpty()) {
            item(key = "open") { QuestGroupLabel(menu?.open?.ifBlank { null } ?: "INCOMPLETE", QuestOpenRed) }
            items(open, key = { it.id }) { q -> QuestCard(q, canTalk, onQuestLine) }
        }
        if (done.isNotEmpty()) {
            item(key = "done") { QuestGroupLabel(menu?.done?.ifBlank { null } ?: "COMPLETE", QuestDoneGreen) }
            items(done, key = { it.id }) { q -> QuestCard(q, canTalk, onQuestLine) }
        }
    }
    MoreEdges(list, window = true)
    }
}

/**
 * ERRANDS (Faraway Town): every errand the player has started, grouped like MARI's quest menu
 * (open, then missed, then done). Each shows one line for the step reached: the giver's own
 * words from the game, or a short hint between steps (omorids/21-errands.js). Nothing to tap:
 * the lines are already here.
 */
@Composable
private fun ErrandsPanel(errands: List<Errand>) {
    val skin = LocalSkin.current
    val list = androidx.compose.foundation.lazy.rememberLazyListState()
    val groups = listOf(
        Triple("open", "TO DO", QuestOpenRed),
        Triple("missed", "MISSED", skin.dim),
        Triple("done", "DONE", QuestDoneGreen),
    )
    Box {
        LazyColumn(state = list, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            // Today's goal first, on its own: where the story says to go next.
            errands.firstOrNull { it.main }?.let { e -> item(key = "main") { ErrandCard(e) } }
            for ((state, label, color) in groups) {
                val rows = errands.filter { it.state == state && !it.main }
                if (rows.isEmpty()) continue
                item(key = "g-$state") { QuestGroupLabel(label, color) }
                items(rows, key = { it.id }) { e -> ErrandCard(e) }
            }
        }
        MoreEdges(list, window = true)
    }
}

@Composable
private fun ErrandCard(e: Errand) {
    val skin = LocalSkin.current
    val open = e.state == "open"
    GameWindow(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (e.main) {
                    androidx.compose.foundation.Canvas(Modifier.size(14.dp)) { drawPath(starPath(center, size.minDimension / 2), StarGold) }
                    Spacer(Modifier.width(6.dp))
                }
                Text(e.name, color = if (e.main) StarGold else if (open) skin.text else skin.dim, fontSize = 14.sp, modifier = Modifier.weight(1f))
                if (e.place.isNotBlank()) Text(e.place, color = skin.dim, fontSize = 11.sp, maxLines = 1)
            }
            if (e.text.isNotBlank()) {
                Text(highlighted(e.text, skin.text), color = if (open) skin.text else skin.dim, fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun MariHeader(title: String, canTalk: Boolean, anyLogged: Boolean, onOpen: () -> Unit) {
    val skin = LocalSkin.current
    // Tap → her own quest list on the top screen (omorids.openGameScreen).
    val tappable = canTalk && anyLogged
    GameWindow(Modifier.fillMaxWidth().then(if (tappable) Modifier.clickable { onOpen() } else Modifier), padding = 7.dp) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            MariFace(Modifier.size(52.dp))
            Column {
                Text(title, color = skin.text, fontSize = 16.sp)
                if (anyLogged) {
                    Text(
                        if (canTalk) "Tap a quest to hear MARI's advice, or here to open her list." else "MARI can talk once you're free to walk.",
                        color = skin.dim, fontSize = 11.sp,
                    )
                }
            }
        }
    }
}

/** MARI's face as her quest lines show it: img/faces/MainCharacter_Mari, 106 px cells, 4 per row. */
@Composable
private fun MariFace(modifier: Modifier) {
    val img = rememberGameImage("img/faces/MainCharacter_Mari")
    Canvas(modifier.background(Color.Black)) {
        val sheet = img ?: return@Canvas
        if (sheet.width < 106 || sheet.height < 106) return@Canvas
        drawImage(
            sheet, srcOffset = IntOffset(0, 0), srcSize = IntSize(106, 106),
            dstSize = IntSize(size.width.toInt(), size.height.toInt()), filterQuality = FilterQuality.Low,
        )
    }
}

@Composable
private fun QuestGroupLabel(text: String, color: Color) {
    Text(text, color = color, fontSize = 14.sp, modifier = Modifier.padding(start = 4.dp, top = 2.dp))
}

@Composable
private fun QuestCard(q: Quest, canTalk: Boolean, onQuestLine: (String) -> Unit) {
    val skin = LocalSkin.current
    val tappable = canTalk && !q.pending
    GameWindow(Modifier.fillMaxWidth().then(if (tappable) Modifier.clickable { onQuestLine(q.id) } else Modifier)) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    q.name, color = if (q.complete) skin.dim else skin.text,
                    fontSize = 14.sp, modifier = Modifier.weight(1f),
                )
                val badge = when {
                    q.awaitingMari -> Triple("TELL MARI", QuestDoneGreen, Color.Black)
                    q.pending -> Triple("NEW", Color(0xFFF2C94C), Color.Black)
                    q.updated -> Triple("UPDATED", Color(0xFFF2C94C), Color.Black)
                    q.main && !q.complete -> Triple("MAIN", MainAccent, Color.Black)
                    else -> null
                }
                badge?.let { (label, bg, fg) ->
                    Text(label, color = fg, fontSize = 10.sp, modifier = Modifier.background(bg).padding(horizontal = 6.dp, vertical = 1.dp))
                }
            }
            // No short descriptions exist in the game's data ($dataQuests has name + MARI's
            // lines only), and her lines now play on tap, so logged quests show their name only.
            if (q.pending) Text("Not logged yet. Talk to MARI to log it.", color = skin.dim, fontSize = 12.sp)
            if (q.updated) Text(UPDATED_HINT, color = skin.dim, fontSize = 12.sp)
            if (q.awaitingMari) Text(AWAITING_HINT, color = skin.dim, fontSize = 12.sp)
        }
    }
}

/**
 * \u0002#rrggbb…\u0003 (the game's \c[n] coloured words, with the game's own colour, omorids/08-quests.js
 * textHex) → that colour. Without a colour after \u0002: [strong].
 */
internal fun highlighted(text: String, strong: Color) = buildAnnotatedString {
    var color: Color? = null
    val buf = StringBuilder()
    fun flush() {
        if (buf.isEmpty()) return
        val c = color
        if (c != null) withStyle(SpanStyle(color = c)) { append(buf) } else append(buf)
        buf.clear()
    }
    var i = 0
    while (i < text.length) {
        val ch = text[i]
        when (ch) {
            '\u0002' -> {
                flush()
                val hex = text.substring(i + 1, minOf(i + 8, text.length))
                val parsed = if (hex.length == 7 && hex[0] == '#') hex.substring(1).toLongOrNull(16) else null
                color = if (parsed != null) Color(0xFF000000 or parsed) else strong
                if (parsed != null) i += 7
            }
            '\u0003' -> { flush(); color = null }
            else -> buf.append(ch)
        }
        i++
    }
    flush()
}
