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
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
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
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextOverflow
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

private val Bg = Color(0xFF0E0E10)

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
    Column(
        Modifier
            .fillMaxSize()
            .background(Bg)
            .padding(12.dp)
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
            },
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            GameTabBar(tabs, tab, { it.label }) { selected = it }
            Spacer(Modifier.weight(1f))
            // Only once the game shows its own bar (not on early saves / some worlds).
            b.energyBar?.let { EnergyBar(it, b.energy, Modifier.padding(start = 8.dp).widthIn(max = 220.dp)) }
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
    Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
        if (acting != null) {
            Spacer(Modifier.weight(1f))
            TurnCard(acting, b.enemies, width)
            Spacer(Modifier.height(16.dp))
        }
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

/**
 * Whose move it is: the member's face (game portrait on their emotion background), name,
 * emotion label, what the emotion does to their stats, and their edge on each visible enemy.
 */
@Composable
private fun TurnCard(p: PartyMember, enemies: List<Enemy>, modifier: Modifier) {
    val skin = LocalSkin.current
    val edges = enemies.mapNotNull { e ->
        val m = p.vs.firstOrNull { it.enemyIndex == e.index } ?: return@mapNotNull null
        if (m.dealt == 1.0 && m.taken == 1.0) null else e to m
    }
    GameWindow(modifier.fillMaxWidth(), padding = 8.dp) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            FaceTile(p, Modifier.size(72.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(p.name, color = skin.text, fontSize = 16.sp, maxLines = 1)
                    StateLabel(p.label, Modifier.width(100.dp).aspectRatio(LABEL_W.toFloat() / LABEL_H))
                }
                statText(p)?.let { Text(it, color = skin.dim, fontSize = 11.sp, maxLines = 1) }
                if (edges.isEmpty()) {
                    Text("No emotion edge on any foe.", color = skin.dim, fontSize = 11.sp)
                }
                for ((e, m) in edges) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            "vs ${e.name}", color = skin.text, fontSize = 11.sp, maxLines = 1,
                            overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1.4f),
                        )
                        Multiplier("deals", m.dealt, higherIsGood = true, Modifier.weight(1f))
                        Multiplier("takes", m.taken, higherIsGood = false, Modifier.weight(1f))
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
                                    Text(p.name, color = if (item.dead) skin.dim else skin.text, fontSize = 12.sp, maxLines = 1)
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
    val skin = LocalSkin.current
    GameWindow(
        modifier.clickable(onClick = onClick).then(if (selected) Modifier.border(3.dp, skin.line) else Modifier),
        padding = 6.dp,
    ) {
        Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            content()
        }
    }
}

/** The game's cancel as a button, in the current window skin. */
@Composable
private fun BackButton(onClick: () -> Unit) {
    val skin = LocalSkin.current
    GameWindow(Modifier.widthIn(min = 160.dp).clickable(onClick = onClick), padding = 10.dp) {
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
 * damage each member's attack does to it ("deals") and how much its attack does to them
 * ("takes"), as multipliers. Only members with an edge either way are listed; ×1 = normal.
 */
@Composable
private fun Matchups(b: Battle) {
    val skin = LocalSkin.current
    // Scrolls when 3–4 foes plus the button bar don't fit.
    Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(GAP)) {
        PartyEffects(b)
        if (b.enemies.isEmpty()) {
            GameWindow(Modifier.fillMaxWidth()) { Text("No foes in sight.", color = skin.dim, fontSize = 12.sp) }
        }
        for (e in b.enemies) {
            GameWindow(Modifier.fillMaxWidth(), padding = ROW_PAD) {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(GAP * 2),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    EnemyInfo(e, Modifier.width(ENEMY_COL))
                    Edges(b, e, Modifier.weight(1f))
                }
            }
        }
    }
}

/** Members whose emotion changes their stats, e.g. "AUBREY  ATK×1.5 DEF×0.5". */
@Composable
private fun PartyEffects(b: Battle) {
    val skin = LocalSkin.current
    val lines = b.party.filter { !it.dead }.mapNotNull { p -> statText(p)?.let { p to it } }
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

/** Only the stats the emotion actually changes, e.g. "ATK×1.3 DEF×0.5"; null if none. */
private fun statText(p: PartyMember): String? {
    val parts = buildList {
        fun add(label: String, v: Double) { if (v != 1.0) add("$label×${fmt(v)}") }
        add("ATK", p.rates.atk); add("DEF", p.rates.def); add("SPD", p.rates.agi); add("LCK", p.rates.luk)
        if (p.skillsSealed) add("no skills")
    }
    return if (parts.isEmpty()) null else parts.joinToString(" ")
}

/** Per living member with an emotion edge on this enemy: deals ×… / takes ×…. */
@Composable
private fun Edges(b: Battle, e: Enemy, modifier: Modifier) {
    val skin = LocalSkin.current
    val rows = b.party.filter { !it.dead }.mapNotNull { p ->
        val m = p.vs.firstOrNull { it.enemyIndex == e.index } ?: return@mapNotNull null
        if (m.dealt == 1.0 && m.taken == 1.0) null else p to m
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        if (rows.isEmpty()) {
            Text("No emotion edge: normal damage both ways.", color = skin.dim, fontSize = 11.sp)
        }
        for ((p, m) in rows) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                MemberName(p, acting = p.actorId == b.actingActorId)
                Multiplier("deals", m.dealt, higherIsGood = true, Modifier.weight(1f))
                Multiplier("takes", m.taken, higherIsGood = false, Modifier.weight(1f))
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
private fun EnemyInfo(e: Enemy, modifier: Modifier) {
    val skin = LocalSkin.current
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        EnemySprite(e.art, Modifier.size(52.dp))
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
