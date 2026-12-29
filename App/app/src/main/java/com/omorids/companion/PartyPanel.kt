package com.omorids.companion

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * PARTY, laid out like OMORI's pause menu (Window_OmoMainMenuActorStatus): one column per
 * member with a light name box, a black LVL strip with the EXP gradient, HEART and JUICE
 * bars with "cur/max" inside — then what the menu needs extra screens for: gear, stats,
 * skills. Portraits and icons come from the player's game files; colours from the menu code.
 */
private val MenuBlack = Color(0xFF000000)
private val MenuLight = Color(0xFFE9E9E9)
private val MenuLine = Color(0xFF1A1A1A)
private val ExpFrom = Color(0xFF3300C4) // rgba(51, 0, 196) in the menu code
private val ExpTo = Color(0xFFFE91F6)   // rgba(254, 145, 246)
private val HeartRed = Color(0xFFE2463F)
private val HeartTrack = Color(0xFF5E1D1A)
private val JuiceTeal = Color(0xFF58B8AE)
private val JuiceTrack = Color(0xFF1C3D3A)
private val Muted = Color(0xFF9A9A9A)
private val PORTRAIT = 92.dp

@Composable
internal fun PartyPanel(
    party: List<Member>,
    snacks: List<Snack> = emptyList(),
    canUseItems: Boolean = false,
    lastUse: UseResult? = null,
    onUseSnack: (itemId: Int, actorId: Int) -> Unit = { _, _ -> },
    gear: List<MemberGear> = emptyList(),
    equipPreview: EquipPreview? = null,
    onGear: (GearAction) -> Unit = {},
) {
    if (party.isEmpty()) {
        Text("No party yet.", color = Muted, fontSize = 13.sp)
        return
    }
    // Tap a member → their sheet (SNACKS / GEAR).
    var snackFor by rememberSaveable { mutableStateOf<Int?>(null) }
    val target = party.firstOrNull { it.actorId == snackFor }
    if (target != null) {
        SnackSheet(
            target, snacks, canUseItems, lastUse, onUse = { onUseSnack(it, target.actorId) },
            gear = gear.firstOrNull { it.actorId == target.actorId }, preview = equipPreview, onGear = onGear,
        ) { snackFor = null }
        return
    }
    // Clams sit in the tab header on this tab (TravelingScreen).
    Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        for (m in party.take(4)) MemberColumn(m, Modifier.weight(1f).fillMaxHeight()) { snackFor = m.actorId }
        repeat(4 - party.take(4).size) { Spacer(Modifier.weight(1f)) }
    }
}

/**
 * "Give <NAME> a snack": the member's portrait and HEART/JUICE (live), the SNACK list as the
 * game's item menu shows it (icon, name, count, description), tap one to use it on them (or
 * on everyone for "all" items) through the game's own item code. The game's answer shows on
 * top: what it healed, or that it had no effect.
 */
@Composable
private fun SnackSheet(
    m: Member,
    snacks: List<Snack>,
    canUse: Boolean,
    lastUse: UseResult?,
    onUse: (Int) -> Unit,
    gear: MemberGear?,
    preview: EquipPreview?,
    onGear: (GearAction) -> Unit,
    onClose: () -> Unit,
) {
    val skin = LocalSkin.current
    var gearPage by rememberSaveable(m.actorId) { mutableStateOf(false) }
    // Only results of uses made while this sheet is open.
    val openedAt = androidx.compose.runtime.remember(m.actorId) { lastUse?.seq ?: 0 }
    Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Column(Modifier.width(150.dp)) {
            FaceSprite(m.face, Modifier.fillMaxWidth().height(PORTRAIT))
            Text(
                m.name, color = Color.Black, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1,
                modifier = Modifier.fillMaxWidth().background(MenuLight).border(2.dp, MenuLine)
                    .padding(horizontal = 7.dp, vertical = 3.dp),
            )
            Column(
                Modifier.fillMaxWidth().background(MenuLight).border(2.dp, MenuLine).padding(5.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                StatBar(m.hp, m.mhp, HeartRed, HeartTrack) { HpIcon(Modifier.size(16.dp)) }
                StatBar(m.mp, m.mmp, JuiceTeal, JuiceTrack) { MpIcon(Modifier.size(16.dp)) }
            }
        }
        GameWindow(Modifier.weight(1f).fillMaxHeight(), padding = 8.dp) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    for ((label, isGear) in listOf("SNACKS" to false, "GEAR" to true)) {
                        val on = gearPage == isGear
                        Text(
                            label, color = if (on) skin.fill else skin.text, fontSize = 13.sp,
                            modifier = Modifier.then(if (on) Modifier.background(skin.line) else Modifier)
                                .clickable { gearPage = isGear }.padding(horizontal = 8.dp, vertical = 2.dp),
                        )
                    }
                    Spacer(Modifier.weight(1f))
                    Text(
                        "CLOSE", color = skin.fill, fontSize = 12.sp,
                        modifier = Modifier.background(skin.line).clickable(onClick = onClose).padding(horizontal = 8.dp, vertical = 2.dp),
                    )
                }
                if (gearPage) {
                    GearPage(m.actorId, gear, preview, canUse, onGear, Modifier.weight(1f))
                    return@Column
                }
                val result = lastUse?.takeIf { it.seq > openedAt }
                when {
                    result != null -> Text(useText(result), color = if (result.ok) Color(0xFFFFE08A) else skin.dim, fontSize = 12.sp)
                    !canUse -> Text("Snacks can be used once you're free to walk.", color = skin.dim, fontSize = 12.sp)
                }
                if (snacks.isEmpty()) {
                    Text("No snacks to use right now.", color = skin.dim, fontSize = 13.sp)
                }
                // ▲ / ▼ more when the snacks run past the sheet (ScrollHints.kt; player, 2026-12-22).
                val snackList = androidx.compose.foundation.lazy.rememberLazyListState()
                Box {
                androidx.compose.foundation.lazy.LazyColumn(state = snackList, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    items(snacks.size, key = { snacks[it].id }) { i ->
                        val s = snacks[i]
                        Row(
                            Modifier.fillMaxWidth()
                                .then(if (canUse) Modifier.clickable { onUse(s.id) } else Modifier)
                                .background(MenuBlack).border(1.dp, skin.line.copy(alpha = 0.5f))
                                .padding(horizontal = 8.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            if (s.icon != null) ItemIconImage(s.icon, Modifier.size(22.dp))
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(s.name, color = Color.White, fontSize = 13.sp, maxLines = 1,
                                        overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                                    if (s.all) {
                                        Text(" ALL", color = JuiceTeal, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                                if (s.text.isNotBlank()) {
                                    Text(s.text, color = Muted, fontSize = 10.sp, lineHeight = 12.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                }
                            }
                            Text("×${s.count}", color = Color.White, fontSize = 12.sp)
                        }
                    }
                }
                MoreEdges(snackList)
                }
            }
        }
    }
}

/** "AUBREY +20 HEART · KEL +20 HEART", or why nothing happened. */
internal fun useText(r: UseResult): String {
    if (!r.ok) return "${r.item}: no effect right now."
    val parts = r.results.mapNotNull { l ->
        val bits = buildList {
            if (l.hp != 0) add("${if (l.hp > 0) "+" else ""}${l.hp} HEART")
            if (l.mp != 0) add("${if (l.mp > 0) "+" else ""}${l.mp} JUICE")
        }
        if (bits.isEmpty()) null else "${l.name} ${bits.joinToString(" ")}"
    }
    return if (parts.isEmpty()) "Used ${r.item}." else "${r.item}: ${parts.joinToString(" · ")}"
}

@Composable
private fun MemberColumn(m: Member, modifier: Modifier, onSnacks: () -> Unit) {
    Column(modifier.clickable(onClick = onSnacks), verticalArrangement = Arrangement.spacedBy(0.dp)) {
        // Portrait from the player's game files, sitting on the name box like in the menu.
        FaceSprite(m.face, Modifier.fillMaxWidth().height(PORTRAIT))
        // Name box
        Text(
            m.name, color = Color.Black, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.fillMaxWidth().background(MenuLight).border(2.dp, MenuLine)
                .padding(horizontal = 7.dp, vertical = 3.dp),
        )
        // LVL strip with EXP gradient (hidden where the game hides it)
        if (m.exp >= 0f) {
            Box(Modifier.fillMaxWidth().height(17.dp).background(MenuBlack)) {
                Box(
                    Modifier.fillMaxWidth(m.exp.coerceIn(0f, 1f)).fillMaxHeight()
                        .background(Brush.horizontalGradient(listOf(ExpFrom, ExpTo))),
                )
                Text(
                    "LVL. ${m.level}", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.align(Alignment.CenterStart).padding(start = 7.dp),
                )
            }
        }
        // HEART / JUICE
        Column(
            Modifier.fillMaxWidth().background(MenuLight).border(2.dp, MenuLine).padding(5.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            StatBar(m.hp, m.mhp, HeartRed, HeartTrack) { HpIcon(Modifier.size(16.dp)) }
            StatBar(m.mp, m.mmp, JuiceTeal, JuiceTrack) { MpIcon(Modifier.size(16.dp)) }
        }
        Spacer(Modifier.height(5.dp))
        // Gear, stats, skills: black box with a white line, like the menu's other windows.
        Column(
            Modifier.fillMaxWidth().weight(1f).background(MenuBlack).border(1.5.dp, Color.White)
                .padding(horizontal = 7.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            Gear("No weapon", m.weapon, m.weaponIcon)
            Gear("No charm", m.charm, m.charmIcon)
            Row {
                StatCell("ATK", m.atk, Modifier.weight(1f))
                StatCell("DEF", m.def, Modifier.weight(1f))
            }
            Row {
                StatCell("SPD", m.agi, Modifier.weight(1f))
                StatCell("LUCK", m.luk, Modifier.weight(1f))
            }
            // A thin line instead of a SKILLS label (the juice costs already mark them).
            Box(Modifier.padding(vertical = 3.dp).fillMaxWidth().height(1.dp).background(Muted.copy(alpha = 0.5f)))
            for (sk in m.skills) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        sk.name, color = Color.White, fontSize = 11.sp, maxLines = 1,
                        overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
                    )
                    if (sk.cost > 0) {
                        Text("${sk.cost}", color = JuiceTeal, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        MpIcon(Modifier.padding(start = 2.dp).size(10.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun StatBar(value: Int, max: Int, fill: Color, track: Color, icon: @Composable () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        icon()
        Box(
            Modifier.weight(1f).height(15.dp)
                .background(track, RoundedCornerShape(4.dp))
                .border(1.5.dp, MenuLine, RoundedCornerShape(4.dp)),
        ) {
            val f = if (max > 0) (value.toFloat() / max).coerceIn(0f, 1f) else 0f
            Box(Modifier.fillMaxWidth(f).fillMaxHeight().padding(1.5.dp).background(fill, RoundedCornerShape(3.dp)))
            Text(
                "$value/$max", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.align(Alignment.CenterEnd).padding(end = 5.dp),
            )
        }
    }
}

@Composable
private fun Gear(empty: String, name: String?, icon: ItemIcon?) {
    // No WEAPON / CHARM label above it any more (player, 2026-12-22): the item's own icon says
    // which it is, and the 4th skill got cut off. An empty slot says so in words instead.
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        if (icon != null) ItemIconImage(icon, Modifier.size(14.dp))
        Text(
            name ?: empty, color = if (name == null) Muted else Color.White, fontSize = 11.sp,
            maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
    }
}

/** The game's item icon (Window_Base.drawItemIcon): one cell of its system sheet. */
@Composable
internal fun ItemIconImage(icon: ItemIcon, modifier: Modifier) {
    val img = rememberGameImage(icon.sheet)
    Canvas(modifier) {
        val sheet = img ?: return@Canvas
        val w = sheet.width / icon.cols
        val h = sheet.height / icon.rows
        if (w <= 0 || h <= 0) return@Canvas
        drawImage(
            sheet,
            srcOffset = IntOffset((icon.index % icon.cols) * w, (icon.index / icon.cols) * h),
            srcSize = IntSize(w, h),
            dstSize = IntSize(size.width.toInt(), size.height.toInt()),
            filterQuality = FilterQuality.Low,
        )
    }
}

/** The game's HEART / JUICE icons (img/system/hp_icon, mp_icon, 16×16); drawn ones until loaded. */
@Composable
internal fun HpIcon(modifier: Modifier) = SystemIcon("img/system/hp_icon", modifier) { HeartIcon(it) }

@Composable
internal fun MpIcon(modifier: Modifier) = SystemIcon("img/system/mp_icon", modifier) { DropIcon(it) }

@Composable
private fun SystemIcon(path: String, modifier: Modifier, fallback: @Composable (Modifier) -> Unit) {
    val img = rememberGameImage(path)
    if (img == null) fallback(modifier)
    else Image(img, null, filterQuality = FilterQuality.None, modifier = modifier)
}

@Composable
private fun StatCell(label: String, value: Int, modifier: Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = Muted, fontSize = 9.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(end = 4.dp))
        Text("$value", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold)
    }
}

/** An amount in the shop's currency: "$5" in Faraway Town, "5 CLAMS" elsewhere. */
internal fun money(amount: Int, unit: String) = if (unit == "$") "$" + amount else "$amount $unit"

/** The menu's money counter: black box, white line, number + a drawn clam; "$5" in Faraway Town. */
@Composable
internal fun ClamsBox(gold: Int, dollars: Boolean) {
    Row(
        Modifier.background(MenuBlack).border(1.5.dp, Color.White).padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(if (dollars) money(gold, "$") else "$gold", color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold)
        if (!dollars) {
            ClamIcon(Modifier.size(width = 22.dp, height = 16.dp))
            Text("CLAMS", color = Muted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
internal fun HeartIcon(modifier: Modifier) {
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        val p = Path().apply {
            moveTo(w / 2, h * 0.95f)
            cubicTo(w * -0.15f, h * 0.45f, w * 0.15f, h * -0.15f, w / 2, h * 0.28f)
            cubicTo(w * 0.85f, h * -0.15f, w * 1.15f, h * 0.45f, w / 2, h * 0.95f)
            close()
        }
        drawPath(p, HeartRed)
        drawPath(p, MenuLine, style = Stroke(width = w * 0.11f))
    }
}

@Composable
internal fun DropIcon(modifier: Modifier) {
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        val p = Path().apply {
            moveTo(w / 2, h * 0.04f)
            cubicTo(w * 0.62f, h * 0.3f, w * 0.95f, h * 0.5f, w * 0.92f, h * 0.68f)
            cubicTo(w * 0.88f, h * 0.98f, w * 0.12f, h * 0.98f, w * 0.08f, h * 0.68f)
            cubicTo(w * 0.05f, h * 0.5f, w * 0.38f, h * 0.3f, w / 2, h * 0.04f)
            close()
        }
        drawPath(p, JuiceTeal)
        drawPath(p, MenuLine, style = Stroke(width = w * 0.11f))
    }
}

/** A fan-shaped shell with ridges. */
@Composable
private fun ClamIcon(modifier: Modifier) {
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        val base = Offset(w / 2, h * 0.92f)
        val shell = Path().apply {
            moveTo(w * 0.08f, h * 0.7f)
            cubicTo(w * 0.1f, h * 0.05f, w * 0.9f, h * 0.05f, w * 0.92f, h * 0.7f)
            lineTo(w * 0.62f, h * 0.92f)
            lineTo(w * 0.38f, h * 0.92f)
            close()
        }
        drawPath(shell, Color(0xFFE8E2D6))
        for (i in 1..4) {
            val t = i / 5f
            val x = w * (0.12f + 0.76f * t)
            val y = h * (0.62f - 0.42f * (1 - kotlin.math.abs(t - 0.5f) * 2))
            drawLine(Color(0xFF8C8577), base, Offset(x, y), strokeWidth = w * 0.05f)
        }
        drawPath(shell, Color(0xFF4A463F), style = Stroke(width = w * 0.06f))
    }
}
