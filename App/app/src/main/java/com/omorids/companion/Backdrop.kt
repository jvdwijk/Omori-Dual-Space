package com.omorids.companion

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.unit.dp

/**
 * The page behind the 2nd screen's windows, per world, in the same spirit as the top screen's
 * WORLD sidebars (own drawing, no game art): Headspace a dimmed pastel sky with chalk dots,
 * Faraway olive newsprint hatching, the third world near-black with a faint ruled grid and a
 * vignette. Kept dark so the windows and the game stay the brightest things.
 */
fun Modifier.worldBackdrop(skin: Skin): Modifier = drawBehind {
    when (skin) {
        Skin.DREAM -> drawDream()
        Skin.FARAWAY -> drawFaraway()
        Skin.BLACK -> drawBlack()
    }
}

@Composable
fun Modifier.worldBackdrop(): Modifier = worldBackdrop(LocalSkin.current)

private fun DrawScope.drawDream() {
    // The sidebar gradient (#b8a6e3 → #efb3cf → #a6dccb) at ~38 % brightness.
    drawRect(
        Brush.verticalGradient(
            0f to Color(0xFF453E56),
            0.48f to Color(0xFF5A434E),
            1f to Color(0xFF3E534C),
        ),
    )
    val step = 16.dp.toPx()
    val r = 1.2.dp.toPx()
    val dot = Color.White.copy(alpha = 0.16f)
    val dot2 = Color.White.copy(alpha = 0.09f)
    var y = 0f
    while (y < size.height + step) {
        var x = 0f
        while (x < size.width + step) {
            drawCircle(dot, r, Offset(x, y))
            drawCircle(dot2, r, Offset(x + step / 2, y + step / 2))
            x += step
        }
        y += step
    }
}

private fun DrawScope.drawFaraway() {
    drawRect(Brush.verticalGradient(listOf(Color(0xFF2E2B17), Color(0xFF201E10))))
    hatch(7.dp.toPx(), Color(0xFFF0E8C8).copy(alpha = 0.07f), rising = true)
    hatch(11.dp.toPx(), Color.Black.copy(alpha = 0.20f), rising = false)
}

/** Diagonal lines every [gap] px, 1 px wide. */
private fun DrawScope.hatch(gap: Float, color: Color, rising: Boolean) {
    val w = size.width
    val h = size.height
    val stroke = 1.dp.toPx()
    var d = -h
    while (d < w) {
        if (rising) drawLine(color, Offset(d, h), Offset(d + h, 0f), stroke)
        else drawLine(color, Offset(d, 0f), Offset(d + h, h), stroke)
        d += gap
    }
}

private fun DrawScope.drawBlack() {
    drawRect(Color(0xFF050505))
    val step = 23.dp.toPx()
    val line = Color.White.copy(alpha = 0.05f)
    var x = 0f
    while (x < size.width) { drawLine(line, Offset(x, 0f), Offset(x, size.height), 1f); x += step }
    var y = 0f
    while (y < size.height) { drawLine(line, Offset(0f, y), Offset(size.width, y), 1f); y += step }
    drawRect(
        Brush.radialGradient(
            0.4f to Color.Transparent,
            1f to Color.Black.copy(alpha = 0.85f),
            center = Offset(size.width / 2, size.height / 2),
            radius = maxOf(size.width, size.height) * 0.75f,
        ),
    )
}
