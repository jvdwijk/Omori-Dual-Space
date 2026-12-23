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
 * Plays a mirrored RPG Maker battle animation (RELEASE ENERGY's hits, omorids/15-battle-visuals.js) over the
 * battle screen: the same cells from the player's img/animations sheets, at the game's rate and
 * speed, without its screen flashes. Each playback is a little different from the top screen
 * (player's wish): a random flip, a small shift, tilt and size change. Gone when it ends.
 */
@Composable
fun BattleAnimOverlay(anim: BattleAnim, onCard: Boolean = false) {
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
    val endFrame = anim.frames.size * anim.rate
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
        // No dim: the hits play straight over the battle page (player, 2026-12-04).
        if (gameFrame < 0) return@Canvas
        val fi = floor(gameFrame / anim.rate).toInt()
        val mirror = anim.mirror xor look.flip
        // On a target card (omorids/15-battle-visuals.js): centred on the card, sized so a 192-px cell about
        // fills it, head / centre / feet like the game; no random shift, only flip and tilt.
        // Otherwise on the 640×480 stage fitted to the screen.
        val tx: Float
        val ty: Float
        val sc: Float
        if (onCard) {
            sc = minOf(size.width, size.height) / 210f
            tx = size.width / 2
            ty = size.height / 2 + when (anim.position) { 0 -> -0.28f; 2 -> 0.28f; else -> 0f } * size.height
        } else {
            val s = minOf(size.width / STAGE_W, size.height / STAGE_H)
            val ox = (size.width - STAGE_W * s) / 2
            val oy = (size.height - STAGE_H * s) / 2
            // Where the animation sits on the stage: screen centre for full-screen ones, else
            // head / centre / feet height in the middle.
            val (ax, ay) = when (anim.position) {
                0 -> 320f to 160f
                2 -> 320f to 330f
                else -> 320f to 240f
            }
            sc = s
            tx = ox + (ax + look.dx) * s
            ty = oy + (ay + look.dy) * s
        }
        if (fi in anim.frames.indices) {
            withTransform({
                translate(tx, ty)
                rotate(look.rotation, pivot = Offset.Zero)
                scale(sc * look.scale, sc * look.scale, pivot = Offset.Zero)
            }) {
                for (cell in anim.frames[fi]) drawCell(cell, img1, img2, mirror)
            }
        }
        // The animation's screen flashes (purple/pink) are left out: only the hits themselves
        // play here (player, 2026-12-03).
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
