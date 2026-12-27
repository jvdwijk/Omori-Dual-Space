package com.omorids.companion

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * TOWN: the zoomed-out level of the MAP tab in Faraway Town (omorids/22-town.js). A hand-placed
 * sketch in the room map's pen style, laid out from where the streets' exits lead (scan of every
 * Faraway map, 2026-12-26): the crossroads runs north–south through the middle, the park at its
 * top with the shopping center east of it, two streets branching off each side, and the church
 * west of the lower-left street. Only places you've been are drawn; a house box fills in once
 * you've been inside, and tapping it shows whose it is (player, 2026-12-26). Open errands get a
 * red pin at their giver's house or street (ERRANDS, omorids/21-errands.js); tap it for the name.
 */
private class TownSpot(
    /** Road or area, in layout units (TOWN_W × TOWN_H). */
    val rect: Rect,
    val road: Boolean,
    /** House (or shop) centres, in door order, matching the place's houses list. */
    val houses: List<Offset> = emptyList(),
    /** Where the name goes: a road's label under it, an area's inside it. */
    val label: Offset = rect.center,
    /** The map's size in tiles, to put the player along the road; null = at the centre. */
    val tiles: Size? = null,
)

private const val TOWN_W = 24f
private const val TOWN_H = 13.4f
/** Pinch TOWN open this far to step back in to the room map. */
private const val ROOM_PINCH = 1.3f
private const val HOUSE_W = 1.1f
private const val SHOP_W = 0.8f

/** Keyed by place id (its day map, omorids.TOWN.places). */
private val TOWN_SPOTS: Map<Int, TownSpot> = mapOf(
    // Crossroads: north–south, the park at its top, streets at about a third and four fifths.
    75 to TownSpot(Rect(11.4f, 3.3f, 12.6f, 12.4f), road = true, label = Offset(12.9f, 8.5f), tiles = Size(21f, 53f)),
    // Upper streets: one each side.
    13 to TownSpot(Rect(1.2f, 5.5f, 11.4f, 6.5f), road = true, houses = streetHouses(2.4f), label = Offset(6.3f, 7.15f), tiles = Size(70f, 30f)),
    22 to TownSpot(Rect(12.6f, 5.5f, 22.8f, 6.5f), road = true, houses = streetHouses(14.1f), label = Offset(17.7f, 7.15f), tiles = Size(69f, 30f)),
    // Lower streets; the left one leads on west to the church.
    31 to TownSpot(Rect(3.8f, 10.5f, 11.4f, 11.5f), road = true, houses = List(4) { Offset(5.3f + it * 1.75f, 9.45f) }, label = Offset(7.6f, 12.15f), tiles = Size(58f, 30f)),
    45 to TownSpot(Rect(12.6f, 10.5f, 22.8f, 11.5f), road = true, houses = streetHouses(14.1f, 9.45f), label = Offset(17.7f, 12.15f), tiles = Size(60f, 30f)),
    40 to TownSpot(Rect(0.8f, 9.4f, 3.8f, 12.3f), road = false),
    // Park; shopping center to the east, shops along its top.
    63 to TownSpot(Rect(9.0f, 0.4f, 15.0f, 3.3f), road = false, label = Offset(12f, 2.7f), tiles = Size(54f, 42f)),
    55 to TownSpot(Rect(16.4f, 0.4f, 22.8f, 3.3f), road = false, houses = List(6) { Offset(17.15f + it * 1.04f, 1.15f) }, label = Offset(19.6f, 2.7f), tiles = Size(45f, 44f)),
)

/** Where a pin goes, in layout units: over its house's roof, or at the place itself. */
private fun pinAt(key: Pair<Int, Int>): Offset? {
    val spot = TOWN_SPOTS[key.first] ?: return null
    if (key.second >= 0) return spot.houses.getOrNull(key.second)?.let { it - Offset(0f, 1.05f) }
    val r = spot.rect
    return if (spot.road) Offset(r.left + r.width * 0.25f, r.top - 0.05f) else Offset(r.right - 0.6f, r.top + 0.6f)
}

private fun streetHouses(x0: Float, y: Float = 4.45f) = List(4) { Offset(x0 + it * 2.5f, y) }

/** The road joining the park to the shopping center, drawn once both are known. */
private val PARK_TO_SHOPS = Rect(15.0f, 1.55f, 16.4f, 2.35f)

/**
 * [shift] is how far a pinch has gone toward the room map (0..1; also eases from 1 to 0 on arrival):
 * TOWN grows and fades with it. [onPinch] follows the fingers, [onPinchEnd] eases back if you let go early.
 */
@Composable
internal fun TownPanel(
    s: GameState, town: Town, map: MapLayout?,
    shift: () -> Float, onPinch: (Float) -> Unit, onPinchEnd: () -> Unit, onRoom: () -> Unit,
) {
    val night = s.mood.isNotEmpty() || s.day?.phase.equals("NIGHT", ignoreCase = true)
    val sunset = s.day?.phase.equals("SUNSET", ignoreCase = true)
    val style = if (night) styleFor(NIGHT_WORLD) else farawayStyle(Ground.STREET, sunset)
    /** Each place's ground colour; at night everything takes the night floor. */
    fun floorOf(ground: Ground) = if (night) style.floor else farawayStyle(ground, sunset).floor
    val textMeasurer = rememberTextMeasurer()
    val baseStyle = LocalTextStyle.current
    val known = town.places.associateBy { it.id }
    /** Selected house or pin as place id to house index (-1 = a pin outside), for its name tag. */
    var selected by remember(town.here) { mutableStateOf<Pair<Int, Int>?>(null) }
    // Open errands by spot, only on places already drawn; today's goal (a star) wherever it is,
    // first in its spot so its pin and tag lead.
    val pins = s.errands.filter { it.state == "open" && it.townPlace != 0 && (it.townPlace in known || it.main) }
        .sortedByDescending { it.main }
        .groupBy { it.townPlace to it.townHouse - 1 }
    /** Today's goal in a place not visited yet: its outline only, dashed, so the star has a spot. */
    val hinted = s.errands.firstOrNull { it.main && it.state == "open" }?.townPlace?.takeIf { it != 0 && it !in known }
    val currentTown by rememberUpdatedState(town)
    val currentPins by rememberUpdatedState(pins)
    val back by rememberUpdatedState(onRoom)
    val pinch by rememberUpdatedState(onPinch)
    val pinchEnd by rememberUpdatedState(onPinchEnd)

    Box(Modifier.fillMaxSize().clipToBounds().background(style.paper)) {
        Canvas(
            Modifier
                .fillMaxSize()
                .pointerInput(Unit) {
                    // Pinch in to go back to the room map.
                    awaitEachGesture {
                        awaitFirstDown(requireUnconsumed = false)
                        var total = 1f
                        var switched = false
                        do {
                            val event = awaitPointerEvent()
                            total *= event.calculateZoom()
                            if (total > 1f || shift() != 0f) pinch(((total - 1f) / (ROOM_PINCH - 1f)).coerceIn(0f, 1f))
                            if (total > ROOM_PINCH) { switched = true; back(); break }
                        } while (event.changes.any { it.pressed })
                        if (!switched) pinchEnd()
                    }
                }
                .pointerInput(Unit) {
                    detectTapGestures { tap ->
                        val f = townFit(size.width.toFloat(), size.height.toFloat(), 10.dp.toPx())
                        val reach = 20.dp.toPx()
                        var best: Pair<Int, Int>? = null
                        var bestD = reach
                        for (p in currentTown.places) {
                            val spot = TOWN_SPOTS[p.id] ?: continue
                            p.houses.forEachIndexed { i, h ->
                                val c = spot.houses.getOrNull(i) ?: return@forEachIndexed
                                val d = (f.at(c) - tap).getDistance()
                                if ((h.seen || (p.id to i) in currentPins) && d < bestD) { best = p.id to i; bestD = d }
                            }
                        }
                        for (key in currentPins.keys) {
                            val at = pinAt(key) ?: continue
                            val d = (f.at(at) - tap).getDistance()
                            if (d < bestD) { best = key; bestD = d }
                        }
                        selected = if (best != null && best != selected) best else null
                    }
                }
                // After the gestures, so the fingers keep measuring in the unscaled box.
                .graphicsLayer {
                    val t = shift()
                    scaleX = 1f + LEVEL_SCALE * t; scaleY = scaleX; alpha = 1f - LEVEL_FADE * t
                },
        ) {
            drawPaperGrid(style)
            val f = townFit(size.width, size.height, 10.dp.toPx())
            val ink = Stroke(width = 2.2f * density)
            fun area(r: Rect) = Rect(f.at(r.topLeft), f.at(r.bottomRight))

            // Roads and areas first, then houses, labels and the player on top.
            if (63 in known && 55 in known) drawRect(floorOf(Ground.STREET), area(PARK_TO_SHOPS).topLeft, area(PARK_TO_SHOPS).size)
            for (p in town.places) {
                val spot = TOWN_SPOTS[p.id] ?: continue
                val r = area(spot.rect)
                val corner = CornerRadius(if (spot.road) 3.dp.toPx() else 8.dp.toPx())
                drawRoundRect(floorOf(groundOf(p.id)), r.topLeft, r.size, corner)
                drawRoundRect(style.ink, r.topLeft, r.size, corner, style = ink)
                if (spot.road) {
                    // A dashed centre line, like a street on a hand-drawn map.
                    val dash = PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 5.dp.toPx()))
                    val line = if (r.width > r.height) Offset(r.left + 6.dp.toPx(), r.center.y) to Offset(r.right - 6.dp.toPx(), r.center.y)
                    else Offset(r.center.x, r.top + 6.dp.toPx()) to Offset(r.center.x, r.bottom - 6.dp.toPx())
                    drawLine(style.ink.copy(alpha = 0.35f), line.first, line.second, 1.2f * density, pathEffect = dash)
                }
            }
            // Places not visited yet: a faint dashed outline, no name, so the town's shape reads early.
            for ((id, spot) in TOWN_SPOTS) {
                if (id in known || id == hinted) continue
                val r = area(spot.rect)
                val corner = CornerRadius(if (spot.road) 3.dp.toPx() else 8.dp.toPx())
                val dash = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx()))
                drawRoundRect(style.ink.copy(alpha = 0.2f), r.topLeft, r.size, corner, style = Stroke(width = 1.2f * density, pathEffect = dash))
            }
            hinted?.let { TOWN_SPOTS[it] }?.let { spot ->
                val r = area(spot.rect)
                val corner = CornerRadius(if (spot.road) 3.dp.toPx() else 8.dp.toPx())
                val dash = PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 4.dp.toPx()))
                drawRoundRect(style.ink.copy(alpha = 0.45f), r.topLeft, r.size, corner, style = Stroke(width = 1.4f * density, pathEffect = dash))
            }
            for (p in town.places) {
                val spot = TOWN_SPOTS[p.id] ?: continue
                val shops = p.id == 55
                p.houses.forEachIndexed { i, h ->
                    val c = spot.houses.getOrNull(i) ?: return@forEachIndexed
                    drawHouse(f, c, if (shops) SHOP_W else HOUSE_W, h.seen, !shops, style, floorOf(Ground.INDOOR))
                }
            }
            for (p in town.places) {
                val spot = TOWN_SPOTS[p.id] ?: continue
                val label = textMeasurer.measure(p.name, baseStyle.merge(TextStyle(color = style.ink, fontSize = 10.sp)))
                val at = f.at(spot.label)
                val left = if (p.id == 75) at.x else at.x - label.size.width / 2
                drawText(label, topLeft = Offset(left, at.y - label.size.height / 2))
            }
            // You are here: inside a house, on its box; on a road or in an area, where you stand.
            val spot = TOWN_SPOTS[town.here]
            if (spot != null) {
                val house = spot.houses.getOrNull(town.house - 1)
                val unit = f.scale
                val pos = when {
                    house != null -> house + Offset(0f, 0.05f)
                    spot.tiles != null && s.player != null && map != null && map.id == s.mapId ->
                        alongSpot(spot, s.player.first / map.w.toFloat(), s.player.second / map.h.toFloat())
                    else -> spot.rect.center
                }
                drawPlayer(f.at(pos), (unit * 0.5f).coerceIn(7.dp.toPx(), 12.dp.toPx()), if (house != null) 2 else s.playerDir, style)
            }
            // Errand pins, over everything but the name tag.
            for ((key, list) in pins) {
                val at = pinAt(key) ?: continue
                drawPin(f.at(at), (f.scale * 0.32f).coerceIn(5.dp.toPx(), 9.dp.toPx()), style, star = list.first().main)
            }
            selected?.let { key ->
                val (id, i) = key
                val c = (if (i >= 0) TOWN_SPOTS[id]?.houses?.getOrNull(i)?.let { it - Offset(0f, 0.75f) } else null)
                    ?: pinAt(key)?.let { it - Offset(0f, 0.55f) } ?: return@let
                val errands = pins[key].orEmpty()
                // A house not entered yet has no name; today's goal names its place in the line already.
                val house = (if (i >= 0) known[id]?.houses?.getOrNull(i)?.name.orEmpty() else "")
                    .ifEmpty { errands.firstOrNull()?.takeIf { it.main }?.place.orEmpty() }
                val errand = errands.firstOrNull()?.name?.let { if (errands.size > 1) "$it +${errands.size - 1}" else it }.orEmpty()
                val tag = listOf(house, errand).filter { it.isNotEmpty() }.joinToString(" · ")
                if (tag.isNotEmpty()) drawNameTag(textMeasurer, baseStyle, tag, f.at(c), style)
            }
        }
        TownChip("ROOM", style, Modifier.align(Alignment.TopEnd).padding(6.dp)) { onRoom() }
        Text(
            "pinch in for the room · tap a house",
            color = style.ink.copy(alpha = 0.45f), fontSize = 10.sp,
            modifier = Modifier.align(Alignment.BottomEnd).padding(8.dp),
        )
    }
}

/** Layout units → screen: the whole town fitted into the box, centred. */
private class TownFit(val ox: Float, val oy: Float, val scale: Float) {
    fun at(p: Offset) = Offset(ox + p.x * scale, oy + p.y * scale)
}

/** Room above the top row (the shops) for its pins and name tags, in layout units. */
private const val TOWN_HEADROOM = 1.0f

private fun townFit(w: Float, h: Float, margin: Float): TownFit {
    val tall = TOWN_H + TOWN_HEADROOM
    val scale = minOf((w - 2 * margin) / TOWN_W, (h - 2 * margin) / tall).coerceAtLeast(0.1f)
    return TownFit((w - TOWN_W * scale) / 2, (h - tall * scale) / 2 + TOWN_HEADROOM * scale, scale)
}

/**
 * Where the player stands: east–west streets follow the player's x across the map, the
 * north–south crossroads follows y (streets stack their day, sunset and night versions below
 * each other in one map, so only one axis is used on a road). Areas (park, shopping center)
 * follow both.
 */
private fun alongSpot(spot: TownSpot, fx: Float, fy: Float): Offset {
    val r = spot.rect
    val pad = 0.4f
    val x = r.left + pad + (r.width - 2 * pad) * fx.coerceIn(0f, 1f)
    val y = r.top + pad + (r.height - 2 * pad) * fy.coerceIn(0f, 1f)
    return when {
        !spot.road -> Offset(x, y)
        r.width >= r.height -> Offset(x, r.center.y)
        else -> Offset(r.center.x, y)
    }
}

/** A red map pin, its point at [tip]. */
/** An errand pin; [star]: today's goal, gold with a star in its head. */
private fun DrawScope.drawPin(tip: Offset, r: Float, style: MapStyle, star: Boolean = false) {
    val fill = if (star) StarGold else QuestOpenRed
    val head = tip - Offset(0f, r * 1.9f)
    val body = Path().apply {
        moveTo(tip.x, tip.y)
        lineTo(head.x - r * 0.72f, head.y + r * 0.7f)
        lineTo(head.x + r * 0.72f, head.y + r * 0.7f)
        close()
    }
    // Point first, then the head over its top edge, so no ink line crosses the head.
    drawPath(body, fill)
    drawPath(body, style.ink, style = Stroke(width = r * 0.18f))
    drawCircle(fill, radius = r, center = head)
    drawCircle(style.ink, radius = r, center = head, style = Stroke(width = r * 0.18f))
    if (star) drawPath(starPath(head, r * 0.72f), style.paper) else drawCircle(style.paper, radius = r * 0.38f, center = head)
}

/** Today's goal: the star on its pin and its ERRANDS card. */
internal val StarGold = Color(0xFFE2A93B)

/** A five-pointed star around [c], points [r] out. */
internal fun starPath(c: Offset, r: Float): Path = Path().apply {
    for (i in 0 until 10) {
        val a = Math.toRadians(-90.0 + i * 36.0)
        val d = if (i % 2 == 0) r else r * 0.45f
        val p = Offset(c.x + d * kotlin.math.cos(a).toFloat(), c.y + d * kotlin.math.sin(a).toFloat())
        if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
    }
    close()
}

/** A house: a box with a roof, filled once entered, dashed while not. Shops have flat roofs. */
private fun DrawScope.drawHouse(f: TownFit, c: Offset, w: Float, seen: Boolean, roof: Boolean, style: MapStyle, fill: Color) {
    val half = w / 2
    val bodyTop = c.y - half * 0.55f
    val body = Rect(f.at(Offset(c.x - half, bodyTop)), f.at(Offset(c.x + half, c.y + half * 0.75f)))
    val outline = Path().apply {
        moveTo(body.left, body.top)
        if (roof) lineTo(f.at(Offset(c.x, bodyTop - half * 0.7f)).x, f.at(Offset(c.x, bodyTop - half * 0.7f)).y)
        lineTo(body.right, body.top); lineTo(body.right, body.bottom); lineTo(body.left, body.bottom); close()
    }
    if (seen) {
        drawPath(outline, fill)
        drawPath(outline, style.ink, style = Stroke(width = 1.8f * density))
    } else {
        val dash = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 3.dp.toPx()))
        drawPath(outline, style.ink.copy(alpha = 0.45f), style = Stroke(width = 1.2f * density, pathEffect = dash))
    }
}
