package com.omorids.companion

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

object EmotionColors {
    val happy = Color(0xFFF2C94C)
    val sad = Color(0xFF56A0F5)
    val angry = Color(0xFFEB5757)
    val afraid = Color(0xFFA48BD6)
    val neutral = Color(0xFF9E9E9E)
    val good = Color(0xFF6FCF97)
    val bad = Color(0xFFEB5757)

    fun of(family: String?) = when (family) {
        "happy" -> happy
        "sad" -> sad
        "angry" -> angry
        "afraid" -> afraid
        else -> neutral
    }
}

private val Bg = Color(0xFF0E0E10)
private val Card = Color(0xFF1B1B1F)
private val Dim = Color(0xFF8A8A8E)

// The Thor's bottom panel is 1080×1240 px at density 369 → only ~537×468 dp.
// Sizes below are tuned for that.
private val NAME_COL = 105.dp
private val TRIANGLE = 150.dp

/** Bottom screen during a battle. Only adds what the game doesn't show; no HP/JUICE mirror. */
@Composable
fun BattleScreen(b: Battle) {
    Column(
        Modifier
            .fillMaxSize()
            .background(Bg)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("BATTLE", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.weight(1f))
            EnergyMeter(b.energy)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.weight(1f)) {
            Column(Modifier.width(TRIANGLE), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                EmotionTriangle(
                    present = (b.party.mapNotNull { it.emotion?.family } + b.enemies.mapNotNull { it.emotion?.family }).toSet(),
                    modifier = Modifier.fillMaxWidth().aspectRatio(1f),
                )
                Text(
                    "Arrow = beats.\n×1.5 / ×2 / ×2.5 by the target's tier.",
                    color = Dim, fontSize = 10.sp, lineHeight = 13.sp,
                )
            }
            MatchupGrid(b, Modifier.weight(1f))
        }
    }
}

@Composable
private fun EnergyMeter(energy: Int) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        Text("ENERGY", color = Dim, fontSize = 11.sp)
        Spacer(Modifier.width(3.dp))
        for (i in 1..10) {
            Box(
                Modifier
                    .size(width = 9.dp, height = 15.dp)
                    .background(if (i <= energy) Color(0xFFFFD54F) else Color(0xFF2C2C30), RoundedCornerShape(2.dp))
            )
        }
        Spacer(Modifier.width(3.dp))
        Text("$energy", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold)
    }
}

/** HAPPY → ANGRY → SAD → HAPPY. Emotions present in this fight are drawn bright. */
@Composable
private fun EmotionTriangle(present: Set<String>, modifier: Modifier) {
    Canvas(modifier) {
        val r = size.minDimension * 0.15f
        val happy = Offset(size.width / 2, r)
        val angry = Offset(size.width - r, size.height - r * 1.15f)
        val sad = Offset(r, size.height - r * 1.15f)
        val arrowColor = Color(0xFF5A5A60)
        arrow(happy, angry, r, arrowColor)
        arrow(angry, sad, r, arrowColor)
        arrow(sad, happy, r, arrowColor)

        val paint = Paint().apply {
            isAntiAlias = true
            textAlign = Paint.Align.CENTER
            typeface = Typeface.DEFAULT_BOLD
            textSize = r * 0.42f
        }
        for ((pos, fam) in listOf(happy to "happy", angry to "angry", sad to "sad")) {
            val c = EmotionColors.of(fam)
            val on = fam in present
            drawCircle(if (on) c else c.copy(alpha = 0.22f), r, pos)
            if (on) drawCircle(Color.White, r, pos, style = Stroke(width = 2.5f))
            paint.color = (if (on) Color.Black else Color.White.copy(alpha = 0.6f)).toArgb()
            drawContext.canvas.nativeCanvas.drawText(
                fam.uppercase(), pos.x, pos.y - (paint.ascent() + paint.descent()) / 2, paint,
            )
        }
    }
}

private fun DrawScope.arrow(from: Offset, to: Offset, r: Float, color: Color) {
    val angle = atan2(to.y - from.y, to.x - from.x)
    val len = hypot(to.x - from.x, to.y - from.y)
    val start = Offset(from.x + cos(angle) * r * 1.15f, from.y + sin(angle) * r * 1.15f)
    val end = Offset(from.x + cos(angle) * (len - r * 1.45f), from.y + sin(angle) * (len - r * 1.45f))
    drawLine(color, start, end, strokeWidth = 4f)
    val head = r * 0.5f
    val path = Path().apply {
        moveTo(end.x + cos(angle) * head * 0.6f, end.y + sin(angle) * head * 0.6f)
        lineTo(end.x + cos(angle + 2.5f) * head, end.y + sin(angle + 2.5f) * head)
        lineTo(end.x + cos(angle - 2.5f) * head, end.y + sin(angle - 2.5f) * head)
        close()
    }
    drawPath(path, color)
}

/** Rows: party. Columns: visible enemies. Cell: damage dealt / taken multipliers. */
@Composable
private fun MatchupGrid(b: Battle, modifier: Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(5.dp)) {
        // Header: enemies with their emotion.
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Spacer(Modifier.width(NAME_COL))
            for (e in b.enemies) {
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(e.name, color = Color.White, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    EmotionChip(e.emotion)
                }
            }
            if (b.enemies.isEmpty()) Text("No enemies visible", color = Dim, fontSize = 11.sp)
        }
        for (p in b.party) {
            val acting = p.actorId == b.actingActorId
            Row(
                Modifier
                    .fillMaxWidth()
                    .background(Card, RoundedCornerShape(6.dp))
                    .then(if (acting) Modifier.border(1.5.dp, Color.White, RoundedCornerShape(6.dp)) else Modifier)
                    .padding(horizontal = 6.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.width(NAME_COL)) {
                    Text(
                        p.name, color = if (p.dead) Dim else Color.White,
                        fontSize = 13.sp, fontWeight = FontWeight.Bold, maxLines = 1,
                    )
                    EmotionChip(p.emotion)
                    StatLine(p)
                }
                for (e in b.enemies) {
                    val m = p.vs.firstOrNull { it.enemyIndex == e.index }
                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                        if (m == null || p.dead) {
                            Text("—", color = Dim, fontSize = 13.sp)
                        } else {
                            Multiplier("deal", m.dealt, higherIsGood = true)
                            Multiplier("take", m.taken, higherIsGood = false)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EmotionChip(e: Emotion?) {
    val color = EmotionColors.of(e?.family)
    Text(
        e?.name ?: "NEUTRAL",
        color = if (e == null) Dim else Color.Black,
        fontSize = 9.sp,
        fontWeight = FontWeight.Bold,
        maxLines = 1,
        modifier = Modifier
            .padding(top = 2.dp)
            .background(if (e == null) Color(0xFF2C2C30) else color, RoundedCornerShape(4.dp))
            .padding(horizontal = 4.dp, vertical = 1.dp),
    )
}

/** Only the stats the emotion actually changes, e.g. "ATK ×1.3 · DEF ×0.5". */
@Composable
private fun StatLine(p: PartyMember) {
    val parts = buildList {
        fun add(label: String, v: Double) { if (v != 1.0) add("$label ×${fmt(v)}") }
        add("ATK", p.rates.atk); add("DEF", p.rates.def); add("SPD", p.rates.agi); add("LUCK", p.rates.luk)
        if (p.skillsSealed) add("no skills")
    }
    if (parts.isNotEmpty()) {
        Text(
            parts.joinToString(" · "), color = Dim, fontSize = 9.sp, lineHeight = 11.sp,
            maxLines = 2, modifier = Modifier.padding(top = 2.dp),
        )
    }
}

@Composable
private fun Multiplier(label: String, v: Double, higherIsGood: Boolean) {
    val color = when {
        v == 1.0 -> Dim
        (v > 1.0) == higherIsGood -> EmotionColors.good
        else -> EmotionColors.bad
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text("$label ", color = Dim, fontSize = 9.sp)
        Text(
            "×${fmt(v)}", color = color, fontSize = 13.sp,
            fontWeight = if (v != 1.0) FontWeight.Bold else FontWeight.Normal,
        )
    }
}

private fun fmt(v: Double): String =
    if (v == Math.floor(v)) v.toInt().toString()
    else String.format(java.util.Locale.US, "%.2f", v).trimEnd('0').trimEnd('.')
