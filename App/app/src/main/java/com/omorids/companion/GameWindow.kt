package com.omorids.companion

import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt

/**
 * The game's window skins (img/system/Window_*, 192×192 RPG Maker MV layout), per world.
 * Colours are the skins' own palette entries, used as a fallback until the image is loaded
 * and for text/accents. World index = variable 22, as the game's battle/party command code
 * picks its art: ≤ 1 Headspace, 2 Faraway, ≥ 3 the third world.
 */
enum class Skin(val path: String, val fill: Color, val line: Color, val text: Color, val dim: Color) {
    DREAM("img/system/Window_DreamWorld", Color(0xFF5525C2), Color.White, Color.White, Color(0xFFC9B8F2)),
    FARAWAY("img/system/Window_Faraway", Color(0xFF3A3A0E), Color(0xFFEBE9CC), Color(0xFFEBE9CC), Color(0xFFA9A68A)),
    BLACK("img/system/Window_BlackSpace", Color.Black, Color(0xFFDEDEDE), Color.White, Color(0xFF9A9A9A));

    companion object {
        fun forWorld(world: Int) = when {
            world == 2 -> FARAWAY
            world >= 3 -> BLACK
            else -> DREAM
        }
    }
}

val LocalSkin = staticCompositionLocalOf { Skin.DREAM }

/**
 * A box drawn like the game's windows: the skin's background, then its frame as a 9-slice
 * (24 px corners, edges stretched — the edge bands are uniform, checked pixel by pixel, so
 * stretching equals the game's tiling). One game pixel = 1 dp, close to the top screen's
 * scale (640×480 shown at 1080 px high ≈ 2.25 px per game pixel; here 2.3 px per dp).
 */
@Composable
fun GameWindow(
    modifier: Modifier = Modifier,
    skin: Skin = LocalSkin.current,
    padding: Dp = 10.dp,
    content: @Composable BoxScope.() -> Unit,
) {
    val img = rememberGameImage(skin.path)
    Box(
        modifier
            .drawBehind { if (img != null) drawSkin(img) else drawFallback(skin) }
            .padding(padding),
        content = content,
    )
}

/**
 * Screen pixels per game pixel for the frame, close to [dp]. At some sizes of the 24 px corner
 * a screen pixel's centre falls exactly between two of the skin's pixels, and the GPU picks
 * either one: the line gets a dashed edge. Odd sizes that aren't a multiple of 3 never do that
 * (except in the plain middle), so other sizes move to the next one that is.
 */
internal fun skinUnit(dp: Float): Float {
    val corner = (24 * dp).roundToInt()
    if (corner < 24) return dp
    var c = corner
    while (c % 2 == 0 || c % 3 == 0) c++
    return if (c == corner) dp else c / 24f
}

/** MV draws the background inset by the window margin (4 px), then the frame on top. */
private fun DrawScope.drawSkin(img: ImageBitmap) {
    val u = skinUnit(1.dp.toPx())
    val w = size.width
    val h = size.height
    val inset = 4 * u
    blit(img, 0, 0, 96, 96, inset, inset, w - 2 * inset, h - 2 * inset)
    val p = 96
    // Corner size per axis: 24 px, or half the box when it is smaller. Small boxes crop the
    // corners (outer part kept, 1:1 pixels) rather than scaling them, so the line stays 3 px.
    val cx = minOf(24, (w / u / 2).toInt()).coerceAtLeast(1)
    val cy = minOf(24, (h / u / 2).toInt()).coerceAtLeast(1)
    val cw = cx * u
    val ch = cy * u
    // Edges (stretched; the bands are uniform along their length), then corners.
    blit(img, p + 24, 0, 48, cy, cw, 0f, w - 2 * cw, ch)                  // top
    blit(img, p + 24, 96 - cy, 48, cy, cw, h - ch, w - 2 * cw, ch)        // bottom
    blit(img, p, 24, cx, 48, 0f, ch, cw, h - 2 * ch)                      // left
    blit(img, p + 96 - cx, 24, cx, 48, w - cw, ch, cw, h - 2 * ch)        // right
    blit(img, p, 0, cx, cy, 0f, 0f, cw, ch)
    blit(img, p + 96 - cx, 0, cx, cy, w - cw, 0f, cw, ch)
    blit(img, p, 96 - cy, cx, cy, 0f, h - ch, cw, ch)
    blit(img, p + 96 - cx, 96 - cy, cx, cy, w - cw, h - ch, cw, ch)
}

private fun DrawScope.blit(img: ImageBitmap, sx: Int, sy: Int, sw: Int, sh: Int, dx: Float, dy: Float, dw: Float, dh: Float) {
    if (dw <= 0f || dh <= 0f) return
    val x0 = dx.roundToInt()
    val y0 = dy.roundToInt()
    drawImage(
        img,
        srcOffset = IntOffset(sx, sy),
        srcSize = IntSize(sw, sh),
        dstOffset = IntOffset(x0, y0),
        dstSize = IntSize((dx + dw).roundToInt() - x0, (dy + dh).roundToInt() - y0),
        filterQuality = FilterQuality.None,
    )
}

/** Same look without the image: fill, 1 px gap, 3 px line (the skin's frame layout). */
private fun DrawScope.drawFallback(skin: Skin) {
    val u = 1.dp.toPx()
    drawRect(skin.fill)
    val t = 3 * u
    val o = 1 * u
    val w = size.width
    val h = size.height
    drawRect(skin.line, Offset(o, o), Size(w - 2 * o, t))
    drawRect(skin.line, Offset(o, h - o - t), Size(w - 2 * o, t))
    drawRect(skin.line, Offset(o, o), Size(t, h - 2 * o))
    drawRect(skin.line, Offset(w - o - t, o), Size(t, h - 2 * o))
}

/**
 * Tab bar in a game window, like the game's menu categories (OPTIONS: GENERAL / AUDIO / …):
 * the game's hand cursor (img/system/cursor_menu, 29×15) points at the selected tab. Every
 * tab keeps a hand-sized slot, so labels don't shift when the selection moves; in the narrow
 * panel (OneScreen.kt) there is only room for the selected tab's.
 */
@Composable
fun <T> GameTabBar(tabs: List<T>, selected: T, label: (T) -> String, onSelect: (T) -> Unit) {
    val skin = LocalSkin.current
    val hand = rememberGameImage("img/system/cursor_menu")
    val narrow = LocalNarrow.current
    GameWindow(padding = 7.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            for (t in tabs) {
                val on = t == selected
                Row(
                    Modifier.clickable { onSelect(t) }.padding(horizontal = 4.dp, vertical = 3.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (on || !narrow) {
                        Box(Modifier.size(width = 21.dp, height = 11.dp)) {
                            if (on && hand != null) {
                                Image(hand, null, filterQuality = FilterQuality.None, modifier = Modifier.fillMaxSize())
                            }
                        }
                        Spacer(Modifier.width(3.dp))
                    }
                    Text(label(t), color = if (on) skin.text else skin.dim, fontSize = 13.sp, maxLines = 1)
                }
            }
        }
    }
}
