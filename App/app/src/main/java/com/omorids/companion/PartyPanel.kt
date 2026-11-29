package com.omorids.companion

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
internal fun PartyPanel(party: List<Member>) {
    if (party.isEmpty()) {
        Text("No party yet.", color = Muted, fontSize = 13.sp)
        return
    }
    // Clams sit in the tab header on this tab (TravelingScreen).
    Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        for (m in party.take(4)) MemberColumn(m, Modifier.weight(1f).fillMaxHeight())
        repeat(4 - party.take(4).size) { Spacer(Modifier.weight(1f)) }
    }
}

@Composable
private fun MemberColumn(m: Member, modifier: Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(0.dp)) {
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
            Gear("WEAPON", m.weapon, m.weaponIcon)
            Gear("CHARM", m.charm, m.charmIcon)
            Row {
                StatCell("ATK", m.atk, Modifier.weight(1f))
                StatCell("DEF", m.def, Modifier.weight(1f))
            }
            Row {
                StatCell("SPD", m.agi, Modifier.weight(1f))
                StatCell("LUCK", m.luk, Modifier.weight(1f))
            }
            Text("SKILLS", color = Muted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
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
private fun Gear(label: String, name: String?, icon: ItemIcon?) {
    Column {
        Text(label, color = Muted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            if (icon != null) ItemIconImage(icon, Modifier.size(14.dp))
            Text(
                name ?: "—", color = if (name == null) Muted else Color.White, fontSize = 11.sp,
                maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
        }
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

/** The menu's clam counter: black box, white line, number + a drawn clam. */
@Composable
internal fun ClamsBox(gold: Int) {
    Row(
        Modifier.background(MenuBlack).border(1.5.dp, Color.White).padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text("$gold", color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold)
        ClamIcon(Modifier.size(width = 22.dp, height = 16.dp))
        Text("CLAMS", color = Muted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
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
