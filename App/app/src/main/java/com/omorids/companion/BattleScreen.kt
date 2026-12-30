package com.omorids.companion

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.layout.RowScope
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.text.withStyle
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInParent
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlin.math.abs
import kotlin.math.roundToInt

object EmotionColors {
    val good = Color(0xFF7CF29A)
    val bad = Color(0xFFFF7A7A)
}


// The Thor's bottom panel is 1240×1080 px at density 369 → only ~539×469 dp.
/** Left column of the enemy rows (sprite + name + emotion label). */
private val ENEMY_COL = 150.dp
/** Member name column in the effect / matchup lines. */
private val NAME_COL = 74.dp
private val GAP = 6.dp
/** Inner padding of the row windows. */
private val ROW_PAD = 6.dp

// Left to right, as in the tab bar. Swipe left (finger moves left) = the page to the right.
private enum class BattleTab(val label: String) { MATCHUPS("MATCHUPS"), BATTLE("BATTLE"), CHART("CHART") }

/**
 * Bottom screen during a battle. The game already shows the party (portraits, HP, JUICE), so
 * this shows what it doesn't. Three pages: BATTLE in the middle (the game's battle buttons,
 * big), MATCHUPS to its left (emotion effects + per-enemy damage multipliers), CHART to its
 * right (HERO's emotion chart, only once the player owns it, item 136).
 */
@Composable
fun BattleScreen(
    b: Battle,
    onCommand: (Int) -> Unit = {},
    onBattlePage: (Boolean) -> Unit = {},
    onTarget: (String, Int) -> Unit = { _, _ -> },
) {
    val tabs = BattleTab.entries.filter { it != BattleTab.CHART || b.emotionChart }
    var selected by rememberSaveable { mutableStateOf(BattleTab.BATTLE) }
    val tab = if (selected in tabs) selected else BattleTab.BATTLE
    // The game shows its own buttons up top while the BATTLE page isn't on screen.
    LaunchedEffect(tab) { onBattlePage(tab == BattleTab.BATTLE) }
    val skin = LocalSkin.current
    Box(Modifier.fillMaxSize()) {
    Column(
        Modifier
            .fillMaxSize()
            .worldBackdrop()
            .pointerInput(tabs, tab) {
                val threshold = 48.dp.toPx()
                var dx = 0f
                detectHorizontalDragGestures(
                    onDragStart = { dx = 0f },
                    onDragEnd = {
                        if (abs(dx) > threshold) {
                            tabs.getOrNull(tabs.indexOf(tab) + if (dx < 0) 1 else -1)?.let { selected = it }
                        }
                    },
                ) { change, amount -> dx += amount; change.consume() }
            }
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            GameTabBar(tabs, tab, { it.label }) { selected = it }
            Spacer(Modifier.weight(1f))
            // Only once the game shows its own bar (not on early saves / some worlds). Beside the
            // battle on one screen there is no room for it, and the game's own is right there.
            if (!LocalNarrow.current) b.energyBar?.let { EnergyBar(it, b.energy, Modifier.padding(start = 8.dp).widthIn(max = 220.dp)) }
        }
        AnimatedContent(
            targetState = tab,
            transitionSpec = {
                // Slide like a page: the new page comes in from the side it sits on.
                val dir = if (targetState.ordinal > initialState.ordinal) 1 else -1
                (slideInHorizontally { it * dir } + fadeIn()) togetherWith (slideOutHorizontally { -it * dir } + fadeOut())
            },
            modifier = Modifier.weight(1f).fillMaxWidth(),
            label = "battleTab",
        ) { t ->
            when (t) {
                BattleTab.MATCHUPS -> Matchups(b)
                BattleTab.BATTLE -> CommandPage(b, onCommand, onTarget)
                BattleTab.CHART -> ChartPanel()
            }
        }
    }
    // A follow-up can be picked now (~2 s after a friend's ATTACK): big bubbles to tap.
    b.chain?.let { ChainOverlay(it, b, onTarget) }
    // The battle is won: the game's victory text (hidden up top), in the middle of this screen.
    // Tap anywhere on it for the next line, like A (player, 2026-12-05).
    b.victory?.let { if (it.isNotEmpty()) VictoryText(it) { onCommand(-2) } }
    }
}

/**
 * The game's SKILL / SNACK / TOY list as tappable cells, two per row like the game's window:
 * name, JUICE cost (skills) or how many you have (items), the description below. Greyed when
 * the game wouldn't allow it; the game's cursor row gets its hand. One tap = select + OK.
 */
// Scrolls on its own between the turn card and BACK (player, 2026-12-06: a long SNACKS list ran
// off the screen); the game's cursor row is kept in view, so moving with the pad scrolls it too.
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ListPicker(l: ListPick, scroll: ScrollState, onTarget: (String, Int) -> Unit, modifier: Modifier) {
    val skin = LocalSkin.current
    val hand = rememberGameImage("img/system/cursor_menu")
    // One requester per row; on every cursor move (not only when the list opens: player,
    // 2026-12-06) the cursor's row is scrolled into view once the layout has settled.
    val rows = l.items.chunked(2)
    val rowViews = remember(rows.size) { List(rows.size) { BringIntoViewRequester() } }
    LaunchedEffect(l.index, rows.size) {
        val r = rows.indexOfFirst { row -> row.any { it.i == l.index } }
        if (r < 0) return@LaunchedEffect
        withFrameMillis { }
        runCatching { rowViews[r].bringIntoView() }
    }
    Column(
        // (verticalScroll clips only top / bottom, plus ~30 dp at the sides: room for the hand)
        modifier.fillMaxWidth().verticalScroll(scroll),
        verticalArrangement = Arrangement.spacedBy(GAP),
    ) {
        if (l.items.isEmpty()) {
            GameWindow(Modifier.fillMaxWidth(), padding = 10.dp) {
                Text(if (l.kind == "skill") "No skills." else "Nothing here.", color = skin.dim, fontSize = 13.sp)
            }
        }
        for ((r, row) in rows.withIndex()) {
            Row(
                Modifier.fillMaxWidth().bringIntoViewRequester(rowViews[r]),
                horizontalArrangement = Arrangement.spacedBy(GAP),
            ) {
                for (it in row) {
                    Box(Modifier.weight(1f)) {
                        GameWindow(Modifier.fillMaxWidth().clickable { onTarget("list", it.i) }, padding = 7.dp) {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        it.name, color = if (it.ok) skin.text else skin.dim, fontSize = 13.sp, maxLines = 1,
                                        overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
                                    )
                                    if (it.cost > 0) {
                                        JuiceIcon(Modifier.padding(start = 4.dp, end = 3.dp).size(width = 13.dp, height = 11.375.dp), dim = !it.ok)
                                        Text("${it.cost}", color = if (it.ok) JuiceColor else skin.dim, fontSize = 12.sp)
                                    } else if (it.count >= 0) {
                                        Text("×${it.count}", color = skin.dim, fontSize = 12.sp)
                                    }
                                }
                                // Always two lines' room, so every card is the same height
                                // (player, 2026-12-06: HEADBUTT's two lines next to COUNTER's one).
                                Text(
                                    it.desc, color = skin.dim, fontSize = 10.sp, minLines = 2, maxLines = 2,
                                    lineHeight = 12.sp, overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                        if (it.i == l.index && hand != null) {
                            Image(
                                hand, null, filterQuality = FilterQuality.None,
                                modifier = Modifier.align(Alignment.CenterStart).offset(x = (-28).dp).size(width = 36.dp, height = 19.dp),
                            )
                        }
                    }
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

/**
 * BACK under a SKILL / SNACK / TOY list, with ▲ MORE and ▼ MORE at its sides when the list runs
 * past the screen: windows like BACK, clear of the cards (player, 2026-12-29: the black boxes
 * lay over the cards and the hand). Both stay in place, dimmed at the end of the list.
 */
@Composable
private fun ListButtons(scroll: ScrollState, modifier: Modifier, onBack: () -> Unit) {
    val overflows = scroll.canScrollBackward || scroll.canScrollForward
    Row(
        modifier.fillMaxWidth().height(IntrinsicSize.Min),
        horizontalArrangement = Arrangement.spacedBy(GAP * 2, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (overflows) MoreButton("▲ MORE", scroll, -1, scroll.canScrollBackward)
        BackButton(Modifier.fillMaxHeight(), onBack)
        if (overflows) MoreButton("▼ MORE", scroll, 1, scroll.canScrollForward)
    }
}

/** Scrolls 75% of what's visible, like the ▲ / ▼ more of the other lists (ScrollHints.kt). */
@Composable
private fun RowScope.MoreButton(label: String, scroll: ScrollState, dir: Int, can: Boolean) {
    val skin = LocalSkin.current
    val scope = rememberCoroutineScope()
    GameWindow(
        Modifier.weight(1f).fillMaxHeight().alpha(if (can) 1f else 0.45f).clickable(enabled = can) {
            scope.launch { scroll.animateScrollBy(dir * scroll.viewportSize * 0.75f) }
        },
        padding = 10.dp,
    ) {
        Text(label, color = skin.text, fontSize = 14.sp, maxLines = 1, modifier = Modifier.align(Alignment.Center))
    }
}

/**
 * Follow-ups while the game waits for one (~2 s after a friend's ATTACK; the top screen shows its
 * bubbles around the friend's box): the same choices as big bubbles in an arrow layout (up on
 * top, left/right at the sides, down below), tap = that direction (omorids.chainTap). Greyed
 * when there isn't enough energy; once one is picked the others fade.
 */
@Composable
private fun ChainOverlay(c: ChainPick, b: Battle, onTarget: (String, Int) -> Unit) {
    val skin = LocalSkin.current
    val who = b.party.firstOrNull { it.actorId == c.actorId }
    val sheet = rememberGameImage("img/system/ACS_Bubble")
    val arrows = rememberGameImage("img/system/ACSArrows")
    // The arrow bobs like the game's (Sprite_ACSBubble.updateArrowDirection: sin(frame * 0.13)).
    var frame by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) { while (true) withFrameMillis { frame = (it * 60 / 1000).toInt() } }
    @Composable
    fun bubble(dir: String) {
        val o = c.options.firstOrNull { it.dir == dir }
        if (o == null) { Spacer(Modifier.size(width = BUBBLE_W, height = BUBBLE_H + 14.dp)); return }
        val picked = c.picked == dir
        val faded = c.picked.isNotEmpty() && !picked
        val idx = listOf("up", "right", "down", "left").indexOf(dir)
        Column(
            Modifier
                .alpha(if (faded) 0.25f else if (o.ready) 1f else 0.7f)
                .clickable(enabled = o.ready && c.picked.isEmpty()) { onTarget("chain", idx) },
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            if (sheet != null && o.icon >= 0) {
                Canvas(Modifier.size(width = BUBBLE_W, height = BUBBLE_H)) {
                    val k = size.width / 128f
                    blit(sheet, (o.icon % 7) * 128, (o.icon / 7) * 97, 128, 97, 0f, 0f, size.width, size.height, FilterQuality.Low)
                    if (arrows != null) {
                        val (ax, ay) = bubbleArrowAt(o.icon, dir)
                        val bob = if (o.ready && !faded) (kotlin.math.sin(frame * 0.13) * 0.15 * 32).toFloat() else 0f
                        val vertical = dir == "up" || dir == "down"
                        val f = when (dir) { "down" -> 0; "right" -> 1; "left" -> 2; else -> 3 }
                        val cx = ax * k - (if (vertical) 0f else bob * k)
                        val cy = ay * k - (if (vertical) bob * k else 0f)
                        blit(arrows, f * 32, 0, 32, 29, cx - 16 * k, cy - 14.5f * k, 32 * k, 29 * k, FilterQuality.Low)
                    }
                    if (picked) drawRect(EnergyColor, style = Stroke(3.dp.toPx()))
                }
            } else {
                GameWindow(Modifier.size(width = BUBBLE_W, height = BUBBLE_H), padding = 6.dp) {
                    Text("${arrowOf(dir)}  ${o.name}", color = skin.text, fontSize = 14.sp, maxLines = 2, modifier = Modifier.align(Alignment.Center))
                }
            }
            Text("${o.cost} energy", color = if (o.ready) EnergyColor else skin.dim, fontSize = 11.sp, lineHeight = 14.sp)
        }
    }
    Box(
        Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.6f)),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text("FOLLOW-UP" + (who?.let { " · ${it.name}" } ?: ""), color = skin.text, fontSize = 14.sp)
            bubble("up")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                bubble("left")
                who?.let { FaceTile(it, Modifier.size(64.dp)) } ?: Spacer(Modifier.size(64.dp))
                bubble("right")
            }
            bubble("down")
        }
    }
}

/** A follow-up cloud on the 2nd screen: the game's 128x97 ACS_Bubble frame (fits 3 rows in 469 dp). */
private val BUBBLE_W = 120.dp
private val BUBBLE_H = 91.dp

/** Where the game puts the arrow inside a bubble (Sprite_ACSBubble.setBubbleIndex), in bubble px. */
private fun bubbleArrowAt(icon: Int, dir: String): Pair<Float, Float> {
    val t = when (icon) {
        in 4..6 -> mapOf("down" to (65 to 95), "left" to (5 to 55), "right" to (125 to 55), "up" to (65 to 10))
        in 7..9 -> mapOf("down" to (60 to 85), "left" to (5 to 45), "right" to (115 to 45), "up" to (60 to 5))
        in 10..12 -> mapOf("down" to (60 to 90), "left" to (5 to 50), "right" to (115 to 50), "up" to (60 to 15))
        else -> mapOf("down" to (70 to 85), "left" to (15 to 45), "right" to (120 to 45), "up" to (70 to 10))
    }
    val p = t[dir] ?: (64 to 48)
    return p.first.toFloat() to p.second.toFloat()
}

/**
 * The victory lines (party was victorious, EXP, CLAMS, items), drawn like the game's battle log:
 * a black box with a white frame, centred over a dimmed battle screen, newest line last.
 */
@Composable
private fun VictoryText(lines: List<String>, onTap: () -> Unit) {
    Box(
        Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.55f))
            .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { onTap() }
            .padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        // One fixed size for the whole victory (player, 2026-12-03: it grew and shrank with each
        // line): room for 5 lines, the newest 5 when there are more.
        Column(
            Modifier
                .widthIn(max = 460.dp)
                .fillMaxWidth()
                .height(200.dp)
                .background(Color.Black)
                .border(2.dp, Color.White)
                .padding(horizontal = 18.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            for (l in lines.takeLast(5)) Text(l, color = Color.White, fontSize = 17.sp, lineHeight = 22.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.weight(1f))
            Text("(A)", color = Color(0xFF9A9AA0), fontSize = 12.sp, modifier = Modifier.align(Alignment.End))
        }
    }
}

/**
 * Middle page: the game's battle buttons, big and centred, while it waits for a command.
 * BACK (= B, onCommand(-1)) whenever the game has something to cancel: under the buttons,
 * or alone while a skill / snack / target is being picked on the top screen.
 */
@Composable
private fun CommandPage(b: Battle, onCommand: (Int) -> Unit, onTarget: (String, Int) -> Unit) {
    val skin = LocalSkin.current
    val c = b.commands
    val back = b.back
    // Whose command this is: only while choosing for a member (not at FIGHT/RUN).
    val acting = b.party.firstOrNull { it.actorId == b.actingActorId }?.takeIf { c != null || back != null }
    val width = Modifier.widthIn(max = 480.dp).padding(horizontal = 16.dp)
    // Card + buttons as one centred block (player's pick from screenshots, 2026-12-02). The card
    // stays put while the part below changes (buttons ↔ "pick a target" text): that part gets a
    // fixed height (two ATTACK-sized rows + BACK), content at its top. Without a card (FIGHT /
    // RUN), the buttons are simply centred.
    BoxWithConstraints(Modifier.fillMaxSize()) {
    val gridW = minOf(maxWidth, 480.dp) - 32.dp
    val buttonH = (gridW - GAP * 2) / 2 * (55f / 178f)
    val below = buttonH * 2 + GAP * 2 + 12.dp + 56.dp
    val fixed = acting != null
    // SKILL / SNACK / TOY list: it takes everything below the card, which stays where the buttons
    // had it (its top remembered from that layout), with BACK pinned under the list.
    val listUp = c == null && (back == "skill" || back == "item") && b.list != null
    var cardTop by remember { mutableStateOf<Dp?>(null) }
    val density = LocalDensity.current
    Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
        if (acting != null) {
            val top = cardTop
            if (listUp && top != null) Spacer(Modifier.height(top)) else Spacer(Modifier.weight(1f))
            TurnCard(acting, b.enemies, b.turn, compact = listUp, modifier = width.onGloballyPositioned {
                if (!listUp) cardTop = with(density) { it.positionInParent().y.toDp() }
            })
            Spacer(Modifier.height(16.dp))
        }
        if (listUp) {
            Column(Modifier.weight(1f).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                val scroll = rememberScrollState()
                ListPicker(b.list!!, scroll, onTarget, width.weight(1f, fill = false))
                Spacer(Modifier.height(12.dp))
                ListButtons(scroll, width) { onCommand(-1) }
                Spacer(Modifier.height(12.dp))
            }
        } else {
        Box(
            if (fixed) Modifier.height(below).fillMaxWidth() else Modifier.weight(1f).fillMaxWidth(),
            contentAlignment = if (fixed) Alignment.TopCenter else Alignment.Center,
        ) {
        Column(
            Modifier.verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            when {
                c != null -> CommandGrid(c, onCommand, width)
                // Picking a target: tap it (one tap = pick + OK, like moving the cursor + A).
                back == "target" && b.target != null -> TargetPicker(b, b.target, onTarget, width)
                back != null -> Text(
                    when (back) {
                        "skill" -> "Pick a skill on the top screen."
                        "item" -> "Pick a snack or toy on the top screen."
                        "target" -> "Pick a target on the top screen."
                        else -> "Choosing on the top screen."
                    },
                    color = skin.text, fontSize = 16.sp,
                )
                // While the game isn't asking for anything (attacks playing out): nothing.
                else -> {}
            }
            if (back != null) BackButton { onCommand(-1) }
        }
        }
        if (fixed) Spacer(Modifier.weight(1f))
        }
    }
    }
}

/**
 * Whose move it is: the member's face (game portrait on their emotion background), name,
 * emotion label, what the emotion does to their stats, and their edge on each visible enemy.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TurnCard(p: PartyMember, enemies: List<Enemy>, turn: TurnInfo?, compact: Boolean = false, modifier: Modifier) {
    val skin = LocalSkin.current
    // Same foe, same edge: one row with a count (player, 2026-12-06: three U.F.O.s made three
    // identical rows and squeezed the skill list).
    val edges = enemies.mapNotNull { e ->
        val m = p.vs.firstOrNull { it.enemyIndex == e.index } ?: return@mapNotNull null
        if (m.dealt == 1.0 && m.taken == 1.0) null else e to m
    }.groupBy { (e, m) -> Triple(e.name, m.dealt, m.taken) }.values.map { it.first() to it.size }
    GameWindow(modifier.fillMaxWidth(), padding = 8.dp) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            FaceTile(p, Modifier.size(72.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(p.name, color = skin.text, fontSize = 16.sp, maxLines = 1)
                    StateLabel(p.label, Modifier.width(100.dp).aspectRatio(LABEL_W.toFloat() / LABEL_H))
                }
                statText(p, skin.dim)?.let { Text(it, fontSize = 11.sp, maxLines = 1) }
                if (edges.isEmpty()) {
                    Text("Even match with every foe.", color = skin.dim, fontSize = 11.sp)
                }
                for ((em, count) in edges) {
                    val (e, m) = em
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            "vs ${e.name}" + if (count > 1) " ×$count" else "", color = skin.text, fontSize = 11.sp, maxLines = 1,
                            overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1.4f),
                        )
                        Multiplier("hits", m.dealt, higherIsGood = true, Modifier.weight(1f))
                        Multiplier("hit by", m.taken, higherIsGood = false, Modifier.weight(1f))
                    }
                }
                // Equipped skills with JUICE cost (dim when the game wouldn't allow it), and the
                // follow-ups after ATTACK with their energy cost (lit once there's enough energy).
                // Rows wrap rather than cut a name off (OMORI's RELEASE ENERGY).
                // Left out while the skill/snack list is open below: it shows them already.
                if (!compact && turn != null && turn.skills.isNotEmpty()) {
                    FlowRow(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        for (s in turn.skills) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(s.name, color = if (s.ok) skin.text else skin.dim, fontSize = 11.sp, maxLines = 1)
                                if (s.cost > 0) {
                                    JuiceIcon(Modifier.padding(start = 4.dp, end = 3.dp).size(width = 13.dp, height = 11.375.dp), dim = !s.ok)
                                    Text("${s.cost}", color = if (s.ok) JuiceColor else skin.dim, fontSize = 11.sp, maxLines = 1)
                                }
                            }
                        }
                    }
                }
                if (!compact && turn != null && turn.followUps.isNotEmpty()) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        for (f in turn.followUps) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("${arrowOf(f.dir)} ${f.name}", color = if (f.ready) skin.text else skin.dim, fontSize = 11.sp, maxLines = 1)
                                Text(" ${f.cost}", color = if (f.ready) EnergyColor else skin.dim, fontSize = 11.sp, maxLines = 1)
                            }
                        }
                    }
                }
            }
        }
    }
}

private val JuiceColor = Color(0xFF7FE0D0)

/**
 * The game's own JUICE drop, cut from img/system/player_box (the battle status box, x 6-21,
 * y 145-158). In the game it sits on the box's white with a black outline, which on our dark
 * windows read as a white square (player, 2026-12-04): the light grey is cut away, the game's
 * dark-teal outline stays, so the drop sits cleanly on the dark windows.
 */
@Composable
private fun JuiceIcon(modifier: Modifier, dim: Boolean = false) {
    val img = rememberGameImage("img/system/player_box")
    val drop = remember(img) { img?.let { juiceDrop(it) } }
    Canvas(modifier) {
        drop?.let { blit(it, 0, 0, it.width, it.height, 0f, 0f, size.width, size.height, FilterQuality.None, alpha = if (dim) 0.45f else 1f) }
    }
}

private fun juiceDrop(src: ImageBitmap): ImageBitmap {
    val w = 16
    val h = 14
    val px = IntArray(w * h)
    src.readPixels(px, startX = 6, startY = 145, width = w, height = h)
    for (i in px.indices) {
        val c = px[i]
        val a = c ushr 24
        val r = (c shr 16) and 0xFF
        val g = (c shr 8) and 0xFF
        val b = c and 0xFF
        val avg = (r + g + b) / 3
        val neutral = maxOf(r, g, b) - minOf(r, g, b) < 40
        if (a < 40) px[i] = 0
        else if (neutral && avg > 0x60) {
            // The box's light grey (0xDE) and the pixels blended with it at the edge: transparent,
            // fading into the outline's dark teal (a white outline looked patchy, player 2026-12-05).
            val alpha = ((0xDE - avg) * 255 / (0xDE - 0x60)).coerceIn(0, 255)
            px[i] = if (alpha < 30) 0 else (alpha shl 24) or 0x072526
        }
    }
    return android.graphics.Bitmap.createBitmap(px, w, h, android.graphics.Bitmap.Config.ARGB_8888).asImageBitmap()
}
private val EnergyColor = Color(0xFFF2A0C8)

private fun arrowOf(dir: String) = when (dir) {
    "up" -> "↑"; "down" -> "↓"; "left" -> "←"; "right" -> "→"; else -> "•"
}

/**
 * Who acts in what order this turn, fastest first: friends as their battle portrait, foes as
 * their sprite. A prediction from speed (the game fixes the real order once all commands are
 * in; a skill with priority moves its user). The member choosing now is outlined.
 */
@Composable
private fun TurnOrderStrip(b: Battle, modifier: Modifier) {
    val skin = LocalSkin.current
    // Narrow panel (OneScreen.kt): the title goes above, and the faces share the width.
    val narrow = LocalNarrow.current
    GameWindow(modifier.fillMaxWidth(), padding = ROW_PAD * 2) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    if (narrow) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("TURN ORDER", color = skin.text, fontSize = 12.sp)
            Text("fastest first", color = skin.dim, fontSize = 10.sp)
        }
    }
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = if (narrow) Arrangement.spacedBy(5.dp) else Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (!narrow) {
            Column(Modifier.padding(end = 6.dp)) {
                Text("TURN ORDER", color = skin.text, fontSize = 12.sp)
                Text("fastest first", color = skin.dim, fontSize = 10.sp)
            }
        }
        for (slot in b.order) {
            val acting = slot.kind == "actor" && slot.id == b.actingActorId
            val tile = (if (narrow) Modifier.weight(1f, fill = false).widthIn(max = 50.dp).aspectRatio(1f) else Modifier.size(50.dp))
                .border(if (acting) 3.dp else 1.dp, if (acting) skin.line else skin.dim.copy(alpha = 0.5f))
            if (slot.kind == "actor") {
                val p = b.party.firstOrNull { it.actorId == slot.id } ?: continue
                FaceTile(p, tile)
            } else {
                val e = b.enemies.firstOrNull { it.index == slot.id } ?: continue
                Box(tile.background(Color(0xFF1B1B1F)).padding(2.dp)) { EnemySprite(e.art, Modifier.fillMaxSize()) }
            }
        }
    }
    }
    }
}

/**
 * The battle portrait as the game's status box draws it, square-cropped: faceset_states tile
 * (100 px, 4 per row, index statusBackIndex) behind the face (img/faces, 106 px frames, 3 per
 * row, row follows the emotion), animated like the game.
 */
@Composable
private fun FaceTile(p: PartyMember, modifier: Modifier) {
    val backs = rememberGameImage("img/system/faceset_states")
    val faces = rememberGameImage(p.face?.let { "img/faces/${it.sheet}" })
    var frame by remember { mutableIntStateOf(0) }
    LaunchedEffect(p.face?.sheet) {
        while (true) {
            delay(200)
            frame = (frame + 1) % 3
        }
    }
    Canvas(modifier.background(Color.Black)) {
        val u = size.width / 100f
        backs?.let { img ->
            val i = p.back.coerceAtLeast(0)
            blit(img, (i % 4) * 100, (i / 4) * 100, 100, 100, 0f, 0f, size.width, size.height, FilterQuality.None)
        }
        faces?.let { img ->
            val rows = img.height / 106
            val row = (p.face?.row ?: 0).coerceIn(0, (rows - 1).coerceAtLeast(0))
            // Same offset as the game (face at -3,-2 relative to the background tile).
            clipRect {
                blit(img, frame * 106, row * 106, 106, 106, -3f * u, -2f * u, 106f * u, 106f * u, FilterQuality.Low)
            }
        }
    }
}

/**
 * Target picking: the foes in the game's own order (left → right on screen, as the controller
 * walks them), or the party's four faces in their battle boxes. The game's current pick is
 * outlined (it follows the top screen's cursor). One tap = pick + OK (omorids.tapTarget); the
 * game refuses invalid picks itself (buzzer). SWITCH SIDE only for actions that allow it.
 */
@Composable
private fun TargetPicker(b: Battle, t: TargetPick, onTarget: (String, Int) -> Unit, modifier: Modifier) {
    val skin = LocalSkin.current
    Column(
        modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (t.kind == "enemy") {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(GAP * 2, Alignment.CenterHorizontally)) {
                for (item in t.items.filter { it.visible }) {
                    val e = b.enemies.firstOrNull { it.index == item.enemy }
                    TargetCard(item.i == t.index, Modifier.weight(1f, fill = false).widthIn(max = 150.dp), { onTarget("enemy", item.i) }) {
                        EnemySprite(e?.art, Modifier.size(84.dp))
                        Text(e?.name ?: "?", color = skin.text, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        } else {
            // Same corners as the party's status boxes on the top screen.
            for (r in 0..1) {
                Row(horizontalArrangement = Arrangement.spacedBy(GAP * 2)) {
                    for (c in 0..1) {
                        val item = t.items.firstOrNull { it.row == r && it.col == c }
                        val p = item?.let { i -> b.party.firstOrNull { it.actorId == i.actorId } }
                        if (item == null || p == null) {
                            Spacer(Modifier.width(150.dp))
                        } else {
                            // One line per friend (face + name), so both rows and BACK fit.
                            TargetCard(item.i == t.index, Modifier.width(150.dp), { onTarget("actor", item.i) }) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    FaceTile(p, Modifier.size(40.dp))
                                    Text(p.name, color = if (item.dead) skin.dim else skin.text, fontSize = 12.sp, maxLines = 1, modifier = Modifier.padding(end = 10.dp))
                                }
                            }
                        }
                    }
                }
            }
        }
        if (t.canSwap) {
            GameWindow(Modifier.clickable { onTarget("swap", 0) }, padding = 8.dp) {
                Text(if (t.kind == "enemy") "SWITCH TO FRIENDS" else "SWITCH TO FOES", color = skin.text, fontSize = 13.sp)
            }
        }
    }
}

@Composable
private fun TargetCard(selected: Boolean, modifier: Modifier, onClick: () -> Unit, content: @Composable () -> Unit) {
    // The game's current pick (its cursor up top): the game's hand points at it and the others
    // dim. A frame-coloured outline alone was invisible on the window's own frame (player, 2026-12-03).
    val hand = rememberGameImage("img/system/cursor_menu")
    Box(modifier) {
        // Fills the card's width, so every card in a row is the same size (player, 2026-12-03).
        GameWindow(
            Modifier.fillMaxWidth().clickable(onClick = onClick).then(if (selected) Modifier else Modifier.alpha(0.5f)),
            padding = 6.dp,
        ) {
            Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                content()
            }
        }
        if (selected && hand != null) {
            Image(
                hand, null, filterQuality = FilterQuality.None,
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .offset(x = (-12).dp, y = 6.dp)
                    .size(width = 44.dp, height = 23.dp),
            )
        }
    }
}

/** The game's cancel as a button, in the current window skin. */
@Composable
private fun BackButton(modifier: Modifier = Modifier, onClick: () -> Unit) {
    val skin = LocalSkin.current
    GameWindow(modifier.widthIn(min = 160.dp).clickable(onClick = onClick), padding = 10.dp) {
        Row(Modifier.align(Alignment.Center), verticalAlignment = Alignment.CenterVertically) {
            Text("BACK", color = skin.text, fontSize = 18.sp)
            Text("  (B)", color = skin.dim, fontSize = 12.sp)
        }
    }
}

/**
 * The battle buttons in the game's own art, laid out like the sheet: BattleCommands_<world>
 * (ATTACK / SKILL / SNACK / TOY, 2×2) or PartyCommands_<world> (FIGHT / RUN, stacked), one
 * frame per command as the game's createCommandSprites cuts them. The game's cursor position
 * is mirrored; a tap = cursor there + OK in the game.
 */
@Composable
private fun CommandGrid(c: Commands, onCommand: (Int) -> Unit, modifier: Modifier) {
    val sheet = rememberGameImage(c.sheet.ifEmpty { null })
    val hand = rememberGameImage("img/system/cursor_menu")
    val skin = LocalSkin.current
    // Button shape = one frame of the sheet (ATTACK 178×55, FIGHT 360×55).
    val aspect = sheet?.let { (it.width / c.cols).toFloat() / (it.height / c.rows) } ?: (178f / 55f)
    Column(modifier, verticalArrangement = Arrangement.spacedBy(GAP * 2)) {
      for (row in c.items.indices.chunked(c.cols)) {
      Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(GAP * 2)) {
        for (i in row) {
            val cmd = c.items[i]
            val on = i == c.index
            Box(
                Modifier
                    .weight(1f)
                    .aspectRatio(aspect)
                    .clickable { onCommand(i) },
            ) {
                Canvas(Modifier.fillMaxSize()) {
                    val img = sheet
                    if (img != null && i < c.cols * c.rows) {
                        val sw = img.width / c.cols
                        val sh = img.height / c.rows
                        blit(
                            img, (i % c.cols) * sw, (i / c.cols) * sh, sw, sh,
                            0f, 0f, size.width, size.height, FilterQuality.Low,
                            alpha = if (cmd.enabled) 1f else 0.35f,
                        )
                    } else {
                        drawRect(skin.fill)
                    }
                    if (on) {
                        drawRect(skin.line, Offset.Zero, size, style = Stroke(width = 3.dp.toPx()))
                    }
                }
                if (sheet == null || i >= c.cols * c.rows) {
                    Text(cmd.name, color = skin.text, fontSize = 13.sp, modifier = Modifier.align(Alignment.Center))
                }
                // The game's hand cursor on the selected button.
                if (on && hand != null) {
                    Image(
                        hand, null, filterQuality = FilterQuality.None,
                        modifier = Modifier
                            .align(Alignment.CenterStart)
                            .offset(x = (-10).dp)
                            .size(width = 44.dp, height = 23.dp),
                    )
                }
            }
        }
        // Short last row (e.g. 3 commands in 2 columns): keep the button width.
        repeat(c.cols - row.size) { Spacer(Modifier.weight(1f)) }
      }
      }
    }
}

/**
 * The game's energy bar, drawn like Sprite_StressBar: background frame (360 px wide, the row
 * the game picked for this energy), the EKG line (290×28 at 20,8; a 40 px trace sweeping
 * right at 60 px/s, as updateLine does once per frame) and the two-digit count at (320,7).
 */
@Composable
private fun EnergyBar(e: EnergyBarArt, energy: Int, modifier: Modifier) {
    val bg = rememberGameImage(e.bg)
    val line = rememberGameImage(e.line)
    var lx by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) {
        val start = withFrameMillis { it }
        while (true) {
            withFrameMillis { t -> lx = (((t - start) * 60 / 1000) % (EKG_W + EKG_SPACE)).toInt() }
        }
    }
    val density = LocalDensity.current
    BoxWithConstraints(modifier.aspectRatio(e.fw / e.fh)) {
        val k = maxWidth / e.fw // dp per game pixel
        Canvas(Modifier.fillMaxSize()) {
            val u = size.width / e.fw
            bg?.let { img ->
                val sy = e.fy.roundToInt()
                val sh = e.fh.roundToInt().coerceAtMost(img.height - sy)
                if (sh > 0) blit(img, e.fx.roundToInt(), sy, e.fw.roundToInt(), sh, 0f, 0f, size.width, size.height, FilterQuality.None)
            }
            line?.let { img ->
                val rows = img.height / EKG_H
                if (e.row in 0 until rows) {
                    val a = (lx - EKG_SPACE + 1).coerceAtLeast(0)
                    val b = minOf(lx, img.width - 1, EKG_W - 1)
                    if (b >= a) {
                        blit(
                            img, a, e.row * EKG_H, b - a + 1, EKG_H,
                            (20f + a) * u, 8f * u, (b - a + 1) * u, EKG_H * u, FilterQuality.None,
                        )
                    }
                }
            }
        }
        // The count: white, game font, 28 px in a 33×33 box at (320,7), soft dark outline.
        Box(
            Modifier.offset(x = k * 320f, y = k * 7f).size(k * 33f),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                energy.coerceIn(0, 10).toString().padStart(2, '0'),
                color = Color.White,
                fontSize = with(density) { (k * 24f).toSp() },
                style = LocalTextStyle.current.copy(shadow = Shadow(Color(0x80000000), blurRadius = 4f)),
                maxLines = 1,
            )
        }
    }
}

private const val EKG_W = 290
private const val EKG_H = 28
private const val EKG_SPACE = 40

/**
 * HERO's chart, the game's own picture (img/pictures/emotions_guide, 640×480). The paper sits in
 * a wide transparent border (it's a full-screen overlay in the game), so it's cropped to the
 * non-transparent part, found once from the pixels (also fits a translated / modded chart).
 */
@Composable
private fun ChartPanel() {
    val img = rememberGameImage("img/pictures/emotions_guide")
    val crop = remember(img) { img?.let(::opaqueBounds) }
    GameWindow(Modifier.fillMaxSize(), padding = 8.dp) {
        if (img != null && crop != null) {
            Canvas(Modifier.fillMaxSize()) {
                val (sx, sy, sw, sh) = crop
                // 90 % of a full fit: a little window colour around the paper (player, 2026-12-02).
                val scale = minOf(size.width / sw, size.height / sh) * 0.9f
                val dw = sw * scale
                val dh = sh * scale
                blit(img, sx, sy, sw, sh, (size.width - dw) / 2, (size.height - dh) / 2, dw, dh, FilterQuality.Medium)
            }
        }
    }
}

/** [x, y, w, h] of the pixels that aren't (nearly) transparent; the whole image if none. */
private fun opaqueBounds(img: ImageBitmap): List<Int> {
    val px = img.toPixelMap()
    var minX = img.width; var minY = img.height; var maxX = -1; var maxY = -1
    for (y in 0 until img.height) for (x in 0 until img.width) {
        if (px[x, y].alpha > 0.06f) {
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
        }
    }
    if (maxX < 0) return listOf(0, 0, img.width, img.height)
    return listOf(minX, minY, maxX - minX + 1, maxY - minY + 1)
}

// ── Matchups ────────────────────────────────────────────────────────────────

/**
 * What the game never shows in numbers. On top, what each member's emotion does to their
 * stats (only members whose stats change). Per visible enemy, the emotion matchups: how much
 * damage each member's attack does to it ("hits") and how much its attack does to them
 * ("hit by"), as multipliers. Only members with an edge either way are listed; ×1 = normal.
 */
@Composable
private fun Matchups(b: Battle) {
    val skin = LocalSkin.current
    // Scrolls when 3–4 foes plus the button bar don't fit.
    Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(GAP)) {
        if (b.order.size > 1) TurnOrderStrip(b, Modifier)
        PartyEffects(b)
        if (b.enemies.isEmpty()) {
            GameWindow(Modifier.fillMaxWidth()) { Text("No foes in sight.", color = skin.dim, fontSize = 12.sp) }
        }
        // One or two foes: bigger sprites, so the page isn't two thin strips.
        val big = b.enemies.size <= 2
        for (e in b.enemies) {
            GameWindow(Modifier.fillMaxWidth(), padding = if (big) ROW_PAD * 2 else ROW_PAD) {
                val info: @Composable () -> Unit = {
                    EnemyInfo(e, Modifier.width(if (big) ENEMY_COL + 80.dp else ENEMY_COL), if (big) 88.dp else 52.dp)
                }
                val numbers: @Composable () -> Unit = {
                    FoeEmotion(e, b.emotionChart)
                    Edges(b, e, Modifier.fillMaxWidth())
                }
                if (LocalNarrow.current) {
                    // No room beside the foe: the numbers go under it.
                    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) { info(); numbers() }
                } else {
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(GAP * 2),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        info()
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) { numbers() }
                    }
                }
            }
        }
    }
}

/**
 * What the foe's own emotion does: its stat changes (the game's paramRate, like the party's),
 * and, once the player owns HERO's chart, which emotion hits it harder (the chart's triangle:
 * HAPPY beats ANGRY, ANGRY beats SAD, SAD beats HAPPY). Nothing while NEUTRAL.
 */
@Composable
private fun FoeEmotion(e: Enemy, chart: Boolean) {
    val skin = LocalSkin.current
    val emo = e.emotion ?: return
    // A foe's stat going up is bad news for the party: red.
    val stats = e.rates?.let { statText(it, upGood = false, label = skin.text) }
    val weak = when (emo.family) {
        "angry" -> "HAPPY"; "sad" -> "ANGRY"; "happy" -> "SAD"; else -> null
    }
    if (stats != null) Text(stats, fontSize = 12.sp, maxLines = 1)
    if (chart && weak != null) Text("$weak friends hit it harder.", color = EmotionColors.good, fontSize = 11.sp, maxLines = 1)
}

/** Members whose emotion changes their stats, e.g. "AUBREY  ATK×1.5 DEF×0.5". */
@Composable
private fun PartyEffects(b: Battle) {
    val skin = LocalSkin.current
    val lines = b.party.filter { !it.dead }.mapNotNull { p -> statText(p, skin.text)?.let { p to it } }
    if (lines.isEmpty()) return
    GameWindow(Modifier.fillMaxWidth(), padding = ROW_PAD) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            for ((p, t) in lines) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    MemberName(p, acting = p.actorId == b.actingActorId)
                    Text(t, color = skin.text, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

/**
 * Only the stats an emotion actually changes, as signed percentages ("DEF +25%  SPD -20%"):
 * the number green when it's good for the player, red when bad (player's pick, 2026-12-03,
 * over "DEF×1.25"). [upGood]: true for a friend, false for a foe. Null if nothing changes.
 */
private fun statText(r: Rates, upGood: Boolean, label: Color, sealed: Boolean = false): androidx.compose.ui.text.AnnotatedString? {
    val parts = listOf("ATK" to r.atk, "DEF" to r.def, "SPD" to r.agi, "LCK" to r.luk).filter { it.second != 1.0 }
    if (parts.isEmpty() && !sealed) return null
    return androidx.compose.ui.text.buildAnnotatedString {
        for ((i, part) in parts.withIndex()) {
            val (name, v) = part
            val pct = ((v - 1.0) * 100).roundToInt()
            if (i > 0) append("   ")
            withStyle(androidx.compose.ui.text.SpanStyle(color = label)) { append("$name ") }
            val good = (pct > 0) == upGood
            withStyle(androidx.compose.ui.text.SpanStyle(color = if (good) EmotionColors.good else EmotionColors.bad)) {
                append(if (pct > 0) "+$pct%" else "-${-pct}%")
            }
        }
        if (sealed) {
            if (parts.isNotEmpty()) append("   ")
            withStyle(androidx.compose.ui.text.SpanStyle(color = EmotionColors.bad)) { append("no skills") }
        }
    }
}

private fun statText(p: PartyMember, label: Color) = statText(p.rates, upGood = true, label = label, sealed = p.skillsSealed)

/** Per living member with an emotion edge on this enemy: hits ×… / hit by ×…. */
@Composable
private fun Edges(b: Battle, e: Enemy, modifier: Modifier) {
    val skin = LocalSkin.current
    val rows = b.party.filter { !it.dead }.mapNotNull { p ->
        val m = p.vs.firstOrNull { it.enemyIndex == e.index } ?: return@mapNotNull null
        if (m.dealt == 1.0 && m.taken == 1.0) null else p to m
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        if (rows.isEmpty()) {
            // An emotional foe vs a neutral party: the damage triangle needs an emotional
            // attacker (YIN_OmoriFixes), so nobody has the edge yet.
            Text(
                if (e.emotion != null) "No friend has the edge on it yet." else "Even match: normal damage both ways.",
                color = skin.dim, fontSize = 11.sp,
            )
        }
        for ((p, m) in rows) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                MemberName(p, acting = p.actorId == b.actingActorId)
                Multiplier("hits", m.dealt, higherIsGood = true, Modifier.weight(1f))
                Multiplier("hit by", m.taken, higherIsGood = false, Modifier.weight(1f))
            }
        }
    }
}

/** Fixed-width name column; the member whose turn it is stands out. */
@Composable
private fun MemberName(p: PartyMember, acting: Boolean) {
    val skin = LocalSkin.current
    Text(
        p.name, color = if (acting) skin.text else skin.dim, fontSize = 12.sp,
        maxLines = 1, overflow = TextOverflow.Clip, modifier = Modifier.width(NAME_COL),
    )
}

@Composable
private fun EnemyInfo(e: Enemy, modifier: Modifier, sprite: Dp = 52.dp) {
    val skin = LocalSkin.current
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        EnemySprite(e.art, Modifier.size(sprite))
        Column(Modifier.weight(1f)) {
            Text(e.name, color = skin.text, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            StateLabel(e.label, Modifier.fillMaxWidth().aspectRatio(LABEL_W.toFloat() / LABEL_H))
        }
    }
}

/** The enemy's battle sprite (current motion row, which follows its emotion), animated. */
@Composable
internal fun EnemySprite(art: EnemyArt?, modifier: Modifier) {
    val img = rememberGameImage(art?.sheet)
    var frame by remember { mutableIntStateOf(0) }
    val frames = art?.frames ?: 1
    LaunchedEffect(art?.sheet, frames) {
        frame = 0
        while (frames > 1) {
            delay(200)
            frame = (frame + 1) % frames
        }
    }
    Canvas(modifier) {
        val sheet = img ?: return@Canvas
        val a = art ?: return@Canvas
        val rows = (sheet.height / a.h).coerceAtLeast(1)
        val row = a.row.coerceIn(0, rows - 1)
        val f = frame.coerceAtMost((sheet.width / a.w - 1).coerceAtLeast(0))
        // Fit the frame into the box, keep its aspect ratio, sit it on the bottom edge.
        val k = minOf(size.width / a.w, size.height / a.h)
        val w = a.w * k
        val h = a.h * k
        drawImage(
            sheet,
            srcOffset = IntOffset(f * a.w, row * a.h),
            srcSize = IntSize(a.w, a.h),
            dstOffset = IntOffset(((size.width - w) / 2).roundToInt(), (size.height - h).roundToInt()),
            dstSize = IntSize(w.roundToInt(), h.roundToInt()),
            filterQuality = FilterQuality.Low,
        )
    }
}

// img/system/statelist: 134×24 px per row (0 NEUTRAL, 3 HAPPY, 6 SAD, 9 ANGRY, …).
private const val LABEL_W = 134
private const val LABEL_H = 24

@Composable
private fun StateLabel(index: Int, modifier: Modifier) {
    val img = rememberGameImage("img/system/statelist")
    Canvas(modifier) { img?.let { drawLabel(it, index, Offset.Zero, size) } }
}

private fun DrawScope.drawLabel(img: ImageBitmap, index: Int, at: Offset, sz: Size) {
    val rows = img.height / LABEL_H
    if (index !in 0 until rows) return
    drawImage(
        img,
        srcOffset = IntOffset(0, index * LABEL_H),
        srcSize = IntSize(LABEL_W, LABEL_H),
        dstOffset = IntOffset(at.x.roundToInt(), at.y.roundToInt()),
        dstSize = IntSize(sz.width.roundToInt(), sz.height.roundToInt()),
        filterQuality = FilterQuality.None,
    )
}

private fun DrawScope.blit(
    img: ImageBitmap, sx: Int, sy: Int, sw: Int, sh: Int,
    dx: Float, dy: Float, dw: Float, dh: Float, q: FilterQuality, alpha: Float = 1f,
) {
    val x0 = dx.roundToInt()
    val y0 = dy.roundToInt()
    drawImage(
        img,
        srcOffset = IntOffset(sx, sy),
        srcSize = IntSize(sw, sh),
        dstOffset = IntOffset(x0, y0),
        dstSize = IntSize((dx + dw).roundToInt() - x0, (dy + dh).roundToInt() - y0),
        alpha = alpha,
        filterQuality = q,
    )
}

@Composable
private fun Multiplier(label: String, v: Double, higherIsGood: Boolean, modifier: Modifier = Modifier) {
    val skin = LocalSkin.current
    val color = when {
        v == 1.0 -> skin.dim
        (v > 1.0) == higherIsGood -> EmotionColors.good
        else -> EmotionColors.bad
    }
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Text("$label ", color = skin.dim, fontSize = 10.sp)
        Text("×${fmt(v)}", color = color, fontSize = 13.sp)
    }
}

private fun fmt(v: Double): String =
    if (v == Math.floor(v)) v.toInt().toString()
    else String.format(java.util.Locale.US, "%.2f", v).trimEnd('0').trimEnd('.')
