package com.omorids.companion

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import kotlinx.coroutines.delay

private const val FACE_PX = 106
private const val FACE_FRAMES = 3
/** The game's defaultDelay is 12 frames at 60 fps. */
private const val FACE_FRAME_MS = 200L

/**
 * An actor portrait from the player's own game files, animated like the game's
 * Sprite_OmoMenuStatusFace (3 frames per row). Draws nothing until the image is loaded.
 */
@Composable
fun FaceSprite(face: Face?, modifier: Modifier, animate: Boolean = true) {
    val img = rememberGameImage(face?.let { "img/faces/${it.sheet}" })
    var frame by remember { mutableIntStateOf(0) }
    if (animate) {
        LaunchedEffect(face?.sheet) {
            while (true) {
                delay(FACE_FRAME_MS)
                frame = (frame + 1) % FACE_FRAMES
            }
        }
    }
    Canvas(modifier) {
        val sheet = img ?: return@Canvas
        val f = face ?: return@Canvas
        val rows = sheet.height / FACE_PX
        val row = f.row.coerceIn(0, (rows - 1).coerceAtLeast(0))
        val side = minOf(size.width, size.height).toInt()
        drawImage(
            sheet,
            srcOffset = IntOffset(frame * FACE_PX, row * FACE_PX),
            srcSize = IntSize(FACE_PX, FACE_PX),
            dstOffset = IntOffset(((size.width - side) / 2).toInt(), ((size.height - side) / 2).toInt()),
            dstSize = IntSize(side, side),
        )
    }
}
