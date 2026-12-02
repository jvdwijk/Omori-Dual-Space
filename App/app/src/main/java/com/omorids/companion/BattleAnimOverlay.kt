package com.omorids.companion

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import kotlin.math.floor
import kotlin.random.Random

private const val CELL = 192
private const val STAGE_W = 640f
private const val STAGE_H = 480f

/**
 * Plays a mirrored RPG Maker battle animation (RELEASE ENERGY's hits, omorids.js 3m) over the
 * battle screen: the same cells from the player's img/animations sheets, at the game's rate and
 * speed, with its screen flashes. Each playback is a little different from the top screen
 * (player's wish): a random flip, a small shift, tilt and size change. Gone when it ends.
 */
@Composable
fun BattleAnimOverlay(anim: BattleAnim) {
    val img1 = rememberGameImage(anim.sheet1.ifEmpty { null })
    val img2 = rememberGameImage(anim.sheet2.ifEmpty { null })
    val look = remember(anim.seq) {
        val r = Random(System.nanoTime())
        AnimLook(
            flip = r.nextBoolean(),
            dx = r.nextInt(-40, 41).toFloat(),
            dy = r.nextInt(-24, 25).toFloat(),
            rotation = r.nextInt(-6, 7).toFloat(),
            scale = 0.9f + r.nextFloat() * 0.2f,
        )
    }
    // Game frames since the animation started (after its delay), at the game's speed.
    var gameFrame by remember(anim.seq) { mutableFloatStateOf(-anim.delay.toFloat()) }
    var done by remember(anim.seq) { mutableStateOf(false) }
    val lastFlash = anim.flashes.maxOfOrNull { it.frame * anim.rate + it.duration } ?: 0
    val endFrame = maxOf(anim.frames.size * anim.rate, lastFlash)
    LaunchedEffect(anim.seq) {
        // Counted from when it arrived (not from when this was drawn), so opening the backlog
        // mid-animation and closing it again doesn't replay it from the start.
        while (true) {
            withFrameNanos { }
            gameFrame = (System.nanoTime() - anim.receivedAt) / 1e9f * 60f * anim.speed - anim.delay
            if (gameFrame >= endFrame) { done = true; break }
        }
    }
    if (done) return
    Canvas(Modifier.fillMaxSize()) {
        drawRect(Color.Black, alpha = 0.8f)
        if (gameFrame < 0) return@Canvas
        val s = minOf(size.width / STAGE_W, size.height / STAGE_H)
        val ox = (size.width - STAGE_W * s) / 2
        val oy = (size.height - STAGE_H * s) / 2
        // Where the animation sits on the 640×480 stage: screen centre for full-screen ones,
        // else head / centre / feet height in the middle.
        val (ax, ay) = when (anim.position) {
            0 -> 320f to 160f
            2 -> 320f to 330f
            else -> 320f to 240f
        }
        val fi = floor(gameFrame / anim.rate).toInt()
        val mirror = anim.mirror xor look.flip
        if (fi in anim.frames.indices) {
            withTransform({
                translate(ox + (ax + look.dx) * s, oy + (ay + look.dy) * s)
                rotate(look.rotation, pivot = Offset.Zero)
                scale(s * look.scale, s * look.scale, pivot = Offset.Zero)
            }) {
                for (cell in anim.frames[fi]) drawCell(cell, img1, img2, mirror)
            }
        }
        // Screen flashes (flashScope 2): the colour at its strength, fading out.
        for (f in anim.flashes) {
            val t = gameFrame - f.frame * anim.rate
            if (t < 0 || t >= f.duration || f.duration <= 0) continue
            val a = (f.color[3] / 255f) * (1f - t / f.duration)
            drawRect(
                Color(f.color[0] / 255f, f.color[1] / 255f, f.color[2] / 255f),
                topLeft = Offset(ox, oy), size = Size(STAGE_W * s, STAGE_H * s), alpha = a.coerceIn(0f, 1f),
            )
        }
    }
}

private data class AnimLook(val flip: Boolean, val dx: Float, val dy: Float, val rotation: Float, val scale: Float)

/** One cell, like Sprite_Animation.updateCellSprite: position, rotation, scale, mirror, opacity, blend. */
private fun DrawScope.drawCell(cell: FloatArray, img1: ImageBitmap?, img2: ImageBitmap?, mirror: Boolean) {
    val pattern = cell[0].toInt()
    if (pattern < 0) return
    val sheet = (if (pattern < 100) img1 else img2) ?: return
    val idx = pattern % 100
    val sx = (idx % 5) * CELL
    val sy = (idx / 5) * CELL
    if (sx + CELL > sheet.width || sy + CELL > sheet.height) return
    var x = cell[1]
    var rot = cell[4]
    var scaleX = cell[3] / 100f
    val scaleY = cell[3] / 100f
    if (mirror) { x = -x; rot = -rot; scaleX = -scaleX }
    if (cell[5] != 0f) scaleX = -scaleX
    val blend = when (cell[7].toInt()) {
        1 -> BlendMode.Plus
        2 -> BlendMode.Multiply
        3 -> BlendMode.Screen
        else -> BlendMode.SrcOver
    }
    withTransform({
        translate(x, cell[2])
        rotate(rot, pivot = Offset.Zero)
        scale(scaleX, scaleY, pivot = Offset.Zero)
    }) {
        drawImage(
            sheet,
            srcOffset = IntOffset(sx, sy), srcSize = IntSize(CELL, CELL),
            dstOffset = IntOffset(-CELL / 2, -CELL / 2), dstSize = IntSize(CELL, CELL),
            alpha = (cell[6] / 255f).coerceIn(0f, 1f),
            blendMode = blend,
            filterQuality = FilterQuality.Low,
        )
    }
}
