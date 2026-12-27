package com.omorids.companion

import android.graphics.Bitmap
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * The MAP panel, drawn like a page in a sketchbook: paper with faint grid lines, pastel floor,
 * pencil-hatched walls and a wobbly ink outline where floor meets wall. Our own drawing only,
 * no game art. Unseen tiles stay blank paper (fog of war).
 */
internal data class MapStyle(
    val paper: Color,
    val grid: Color,
    val floor: Color,
    val hatch: Color,
    val ink: Color,
    val npc: Color,
    val save: Color,
    val shop: Color,
    /** The printed town-map look: walls hatched only along the floor, small obstacles filled in. */
    val printed: Boolean = false,
)

internal fun styleFor(world: Int) = when (world) {
    // Faraway Town: muted, warm newsprint.
    2 -> MapStyle(
        paper = Color(0xFFEDE6D8), grid = Color(0x1A5A4A30), floor = Color(0xFFD8CCB4),
        hatch = Color(0x665A4A38), ink = Color(0xFF3B342B), npc = Color(0xFFD9A441),
        save = Color(0xFFE07A5F), shop = Color(0xFF81B29A),
    )
    // Headspace: pastel sketchbook.
    0, 1 -> MapStyle(
        paper = Color(0xFFF6F1E7), grid = Color(0x1F6B7FD7), floor = Color(0xFFDCD0F5),
        hatch = Color(0x5C3A3550), ink = Color(0xFF2E2A3F), npc = Color(0xFFF2A0C8),
        save = Color(0xFFF2C94C), shop = Color(0xFF7FD8BE),
    )
    // Night mood (omorids/10-mood.js): near-black paper, faint blue-grey ink, dim markers.
    NIGHT_WORLD -> MapStyle(
        paper = Color(0xFF111318), grid = Color(0x0FA0B4D2), floor = Color(0xFF232733),
        hatch = Color(0x40525C74), ink = Color(0xFF7D879C), npc = Color(0xFF8C7A4E),
        save = Color(0xFF8A4A3C), shop = Color(0xFF4E6B5E),
    )
    // White Space / anything else: plain.
    else -> MapStyle(
        paper = Color(0xFFFAFAFA), grid = Color(0x14000000), floor = Color(0xFFE2E2E2),
        hatch = Color(0x55000000), ink = Color(0xFF1E1E1E), npc = Color(0xFF9E9E9E),
        save = Color(0xFF424242), shop = Color(0xFF757575),
    )
}

/** What the floor is in Faraway Town, for the printed-map look. */
internal enum class Ground { STREET, PARK, INDOOR }

/**
 * Faraway Town as a printed town map rather than a sketchbook (player's idea 4, 2026-12-26):
 * off-white paper, charcoal ink, grey streets, green park and churchyard, warm floors indoors.
 * Headspace keeps its pastel sketchbook, so the change of world shows on the bottom screen too.
 * [sunset]: the same map in warm evening light (idea 3's sunset tint).
 */
internal fun farawayStyle(ground: Ground, sunset: Boolean = false) = MapStyle(
    paper = if (sunset) Color(0xFFF7EBDB) else Color(0xFFF3F1EB),
    grid = if (sunset) Color(0x16804A20) else Color(0x12344A5E),
    floor = when (ground) {
        Ground.STREET -> if (sunset) Color(0xFFE0D2C2) else Color(0xFFD7D7D2)
        Ground.PARK -> if (sunset) Color(0xFFD6D6AC) else Color(0xFFCBDAB4)
        Ground.INDOOR -> if (sunset) Color(0xFFEDD7BA) else Color(0xFFE8DDC7)
    },
    hatch = Color(0x4D4A4E54), ink = Color(0xFF34373B), npc = Color(0xFFD9A441),
    save = Color(0xFFE07A5F), shop = Color(0xFF6FA287), printed = true,
)

/** The ground of a TOWN place (its id, omorids/22-town.js). */
internal fun groundOf(place: Int) = when (place) {
    63, 40 -> Ground.PARK
    55 -> Ground.INDOOR
    else -> Ground.STREET
}

/** The ground where the player is: inside a house, a shop or the church is indoors. */
private fun groundHere(s: GameState): Ground {
    val t = s.town ?: return Ground.INDOOR
    return if (t.house > 0 || s.mapId == CHURCH_INSIDE) Ground.INDOOR else groundOf(t.here)
}

/** The church's inside (its grounds count as the churchyard). */
private const val CHURCH_INSIDE = 41

/** Deterministic wobble per grid vertex, so neighbouring edges meet at the same point. */
private fun jitter(x: Int, y: Int, axis: Int): Float {
    var h = x * 374761393 + y * 668265263 + axis * 1274126177
    h = (h xor (h ushr 13)) * 1274126177
    h = h xor (h ushr 16)
    return ((h and 0xFFFF) / 65535f - 0.5f) * 0.22f // ±0.11 tile
}

/**
 * Floor/wall geometry in tile units, built once per layout. [walls]: every seen wall tile;
 * [band]: the wall tiles next to floor, not islands (the printed look hatches only these);
 * [islands]: small wall patches inside the floor (trees, benches, fountains), with their own
 * thinner edge [islandEdges]; [outline]: the ink edge between floor and every other wall.
 */
private class MapGeometry(
    val outline: Path, val islandEdges: Path, val walls: Path, val band: Path, val islands: Path, val seenAny: Boolean,
)

/** Wall patches up to this many tiles, not touching the edge or fog, count as islands. */
private const val ISLAND_MAX = 30

private fun buildGeometry(map: MapLayout): MapGeometry {
    fun at(x: Int, y: Int): Char =
        if (x < 0 || y < 0 || y >= map.h) '#' else map.rows.getOrNull(y)?.getOrNull(x) ?: '#'
    fun vx(x: Int, y: Int) = x + jitter(x, y, 0)
    fun vy(x: Int, y: Int) = y + jitter(x, y, 1)
    val w = map.w
    val h = map.h
    // Islands: 4-connected wall patches that are small and wholly surrounded by known floor.
    val island = BooleanArray(w * h)
    val visited = BooleanArray(w * h)
    for (sy in 0 until h) for (sx in 0 until w) {
        if (visited[sy * w + sx] || at(sx, sy) != '#') continue
        val patch = ArrayList<Int>()
        var open = true
        val stack = ArrayDeque<Int>().apply { add(sy * w + sx) }
        visited[sy * w + sx] = true
        while (stack.isNotEmpty()) {
            val i = stack.removeLast()
            patch.add(i)
            val x = i % w
            val y = i / w
            if (x == 0 || y == 0 || x == w - 1 || y == h - 1) open = false
            for ((nx, ny) in listOf(x - 1 to y, x + 1 to y, x to y - 1, x to y + 1)) {
                if (nx !in 0 until w || ny !in 0 until h) continue
                val c = at(nx, ny)
                if (c == ' ') open = false
                if (c == '#' && !visited[ny * w + nx]) { visited[ny * w + nx] = true; stack.add(ny * w + nx) }
            }
        }
        if (open && patch.size <= ISLAND_MAX) for (i in patch) island[i] = true
    }
    fun isIsland(x: Int, y: Int) = x in 0 until w && y in 0 until h && island[y * w + x]
    fun nearFloor(x: Int, y: Int): Boolean {
        for (dy in -1..1) for (dx in -1..1) if (at(x + dx, y + dy) == '.') return true
        return false
    }
    val outline = Path()
    val islandEdges = Path()
    val walls = Path()
    val band = Path()
    val islands = Path()
    var seenAny = false
    for (y in 0 until h) {
        for (x in 0 until w) {
            val c = at(x, y)
            if (c != ' ') seenAny = true
            if (c == '#') {
                val r = Rect(x.toFloat(), y.toFloat(), x + 1f, y + 1f)
                walls.addRect(r)
                if (isIsland(x, y)) islands.addRect(r) else if (nearFloor(x, y)) band.addRect(r)
            }
            if (c != '.') continue
            // Ink edge on each side where walkable floor meets a seen wall or the map border.
            fun edge(nx: Int, ny: Int, ax: Int, ay: Int, bx: Int, by: Int) {
                if (at(nx, ny) != '#') return
                val p = if (isIsland(nx, ny)) islandEdges else outline
                p.moveTo(vx(ax, ay), vy(ax, ay)); p.lineTo(vx(bx, by), vy(bx, by))
            }
            edge(x, y - 1, x, y, x + 1, y)
            edge(x, y + 1, x, y + 1, x + 1, y + 1)
            edge(x - 1, y, x, y, x, y + 1)
            edge(x + 1, y, x + 1, y, x + 1, y + 1)
        }
    }
    return MapGeometry(outline, islandEdges, walls, band, islands, seenAny)
}

@Composable
internal fun MapPanel(s: GameState, map: MapLayout?) {
    // Night palette for the night scene and for dark rooms while OMORI is alone at night.
    val phase = s.day?.phase.orEmpty().uppercase()
    val style = when {
        // Faraway at night takes the night palette too, like the TOWN map.
        s.mood.isNotEmpty() || s.spook == "dark" || (s.world == 2 && phase == "NIGHT") -> styleFor(NIGHT_WORLD)
        s.world == 2 -> farawayStyle(groundHere(s), sunset = phase == "SUNSET")
        else -> styleFor(s.world)
    }
    // Stairs depth eased, so the light shrinks smoothly per step instead of jumping.
    val depth by androidx.compose.animation.core.animateFloatAsState(s.moodDepth, androidx.compose.animation.core.tween(600), label = "depth")
    // Seconds on a mood map, for the flicker / shadow / trembling / fingers (read in draw only).
    var moodTime by remember { mutableFloatStateOf(0f) }
    // Every change redraws the whole map (about 50% GPU when it ran at 120 fps), so only while
    // something moves: the passing shadow at ~30 fps, the trembling marker at ~60 (0.5.56).
    if (s.mood.isNotEmpty()) LaunchedEffect(s.mood) {
        val start = System.nanoTime()
        var moving = false
        while (true) {
            androidx.compose.runtime.withFrameNanos {
                val t = (it - start) / 1e9f
                val now = if (s.mood == "stairs") depth > TREMBLE_DEPTH else shadowProgress(t) != null
                if (now || moving) moodTime = t // once more after it ends, to clear it
                moving = now
            }
            kotlinx.coroutines.delay(if (!moving) 100L else if (s.mood == "stairs") 10L else 25L)
        }
    }
    // TOWN (Faraway Town only): pinch out past the whole map, or tap TOWN (TownPanel.kt).
    var showTown by remember { mutableStateOf(false) }
    // Moving between the levels: a pinch shrinks the room map (or grows TOWN) and fades it as it goes,
    // and the level you land on eases in from the other side. 0 = at rest, 1 = all the way over.
    val shift = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    fun pinchTo(to: Float) { scope.launch { shift.snapTo(to) } }
    fun settle() { scope.launch { shift.animateTo(0f, tween(160)) } }
    fun toLevel(townLevel: Boolean) {
        showTown = townLevel
        scope.launch { shift.snapTo(1f); shift.animateTo(0f, tween(260, easing = FastOutSlowInEasing)) }
    }
    val town = s.town
    if (showTown && town != null) {
        TownPanel(s, town, map, shift = { shift.value }, onPinch = ::pinchTo, onPinchEnd = ::settle) { toLevel(false) }
        return
    }
    val canTown by rememberUpdatedState(town != null)
    val paper = Modifier.fillMaxSize().clipToBounds().background(style.paper)
    if (map == null || map.id != s.mapId) {
        Box(paper.padding(12.dp)) { Text("Mapping this area…", color = style.ink.copy(alpha = 0.6f), fontSize = 13.sp) }
        return
    }
    val geometry = remember(map) { buildGeometry(map) }
    if (!geometry.seenAny) {
        Box(paper.padding(12.dp)) { Text("Walk around to map this area.", color = style.ink.copy(alpha = 0.6f), fontSize = 13.sp) }
        return
    }
    // Floor as one pixel per tile, scaled up without smoothing: cheap.
    val floorBitmap = remember(map, style) {
        val bmp = Bitmap.createBitmap(map.w.coerceAtLeast(1), map.h.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
        val floor = style.floor.toArgb()
        val pixels = IntArray(map.w * map.h)
        for (y in 0 until map.h) {
            val row = map.rows.getOrNull(y) ?: continue
            for (x in 0 until minOf(map.w, row.length)) if (row[x] == '.') pixels[y * map.w + x] = floor
        }
        bmp.setPixels(pixels, 0, map.w, 0, 0, map.w, map.h)
        bmp.asImageBitmap()
    }
    // View: screen = pan + zoom * base, where base is the whole map fitted into the box.
    var zoom by remember(map.id, map.room) { mutableFloatStateOf(1f) }
    var pan by remember(map.id, map.room) { mutableStateOf(Offset.Zero) }
    /** Keep the player centred while zoomed in; a drag/pinch by the player ends it. */
    var follow by remember(map.id, map.room) { mutableStateOf(true) }
    var placed by remember(map.id, map.room) { mutableStateOf(false) }
    var selected by remember(map.id, map.room) { mutableStateOf<Int?>(null) }
    var boxSize by remember { mutableStateOf(IntSize.Zero) }
    val density = LocalDensity.current
    val margin = with(density) { 10.dp.toPx() }
    val minCell = with(density) { 4.dp.toPx() }
    val textMeasurer = rememberTextMeasurer()
    val baseStyle = LocalTextStyle.current
    val player = s.player
    val markers = s.markers
    val currentMarkers by rememberUpdatedState(markers)
    val currentPlayer by rememberUpdatedState(player)

    fun view(w: Float, h: Float) = MapView.fit(map, w, h, margin)

    // Big maps start zoomed in to a readable tile size, centred on the player.
    LaunchedEffect(map.id, map.room, boxSize) {
        if (placed || boxSize == IntSize.Zero) return@LaunchedEffect
        val v = view(boxSize.width.toFloat(), boxSize.height.toFloat())
        zoom = when {
            // FEAR OF HEIGHTS: close on Sunny, ~14 tiles of stairs in view, so the light reads.
            s.mood == "stairs" && player != null -> (boxSize.height / (14f * v.cell)).coerceIn(1f, 10f)
            v.cell < minCell && player != null -> (minCell / v.cell).coerceAtMost(MAX_ZOOM)
            else -> 1f
        }
        follow = true
        placed = true
    }
    // Following: keep the player centred (only matters when zoomed in).
    LaunchedEffect(follow, player, zoom, boxSize) {
        val p = player ?: return@LaunchedEffect
        if (!follow || boxSize == IntSize.Zero) return@LaunchedEffect
        val w = boxSize.width.toFloat()
        val h = boxSize.height.toFloat()
        val v = view(w, h)
        pan = v.clamp(Offset(w / 2, h / 2) - v.center(p.first, p.second) * zoom, zoom, w, h)
    }

    Box(paper.onSizeChanged { boxSize = it }) {
        Canvas(
            Modifier
                .fillMaxSize()
                .pointerInput(map.id, map.room) {
                    // Pinch zoom + drag pan, the point under the fingers stays put.
                    awaitEachGesture {
                        awaitFirstDown(requireUnconsumed = false)
                        var out = 1f // pinch-out past the whole map, toward TOWN
                        var switched = false
                        do {
                            val event = awaitPointerEvent()
                            val zoomChange = event.calculateZoom()
                            if (zoom <= 1.001f && zoomChange < 1f) out *= zoomChange else if (zoomChange > 1f) out = 1f
                            if (canTown && (out < 1f || shift.value != 0f)) pinchTo(((1f - out) / (1f - TOWN_PINCH)).coerceIn(0f, 1f))
                            if (out < TOWN_PINCH && canTown) { switched = true; toLevel(true); break }
                            val panChange = event.calculatePan()
                            if (zoomChange != 1f || panChange != Offset.Zero) {
                                val w = size.width.toFloat()
                                val h = size.height.toFloat()
                                val centroid = event.calculateCentroid(useCurrent = false)
                                val newZoom = (zoom * zoomChange).coerceIn(1f, MAX_ZOOM)
                                val anchor = (centroid - pan) / zoom
                                pan = view(w, h).clamp(centroid - anchor * newZoom + panChange, newZoom, w, h)
                                zoom = newZoom
                                follow = false
                                event.changes.forEach { if (it.positionChanged()) it.consume() }
                            }
                        } while (event.changes.any { it.pressed })
                        if (!switched && canTown) settle()
                    }
                }
                .pointerInput(map.id, map.room) {
                    detectTapGestures(
                        onDoubleTap = { tap ->
                            // Toggle between the whole map and a close-up around the tap.
                            val w = size.width.toFloat()
                            val h = size.height.toFloat()
                            val newZoom = if (zoom > 1.05f) 1f else DOUBLE_TAP_ZOOM
                            val anchor = (tap - pan) / zoom
                            pan = view(w, h).clamp(tap - anchor * newZoom, newZoom, w, h)
                            zoom = newZoom
                            follow = false
                        },
                        onTap = { tap ->
                            // Nearest labelled marker within reach → name tag; the player → follow again.
                            val v = view(size.width.toFloat(), size.height.toFloat())
                            val reach = with(density) { 22.dp.toPx() }
                            fun dist(x: Int, y: Int) = (pan + v.center(x, y) * zoom - tap).getDistance()
                            val p = currentPlayer
                            if (p != null && dist(p.first, p.second) < reach) {
                                follow = true
                                selected = null
                                return@detectTapGestures
                            }
                            val hit = currentMarkers.filter { it.label.isNotEmpty() }
                                .minByOrNull { dist(it.x, it.y) }
                                ?.takeIf { dist(it.x, it.y) < reach }
                            selected = if (hit != null && hit.id != selected) hit.id else null
                        },
                    )
                }
                // After the gestures, so the fingers keep measuring in the unscaled box.
                .graphicsLayer {
                    val t = shift.value
                    scaleX = 1f - LEVEL_SCALE * t; scaleY = scaleX; alpha = 1f - LEVEL_FADE * t
                },
        ) {
            drawPaperGrid(style)
            val v = view(size.width, size.height)
            withTransform({ translate(pan.x, pan.y); scale(zoom, zoom, pivot = Offset.Zero) }) {
                withTransform({ translate(v.ox, v.oy); scale(v.cell, v.cell, pivot = Offset.Zero) }) {
                    // Tile units from here on.
                    drawImage(
                        floorBitmap,
                        srcOffset = IntOffset.Zero, srcSize = IntSize(map.w, map.h),
                        dstOffset = IntOffset.Zero, dstSize = IntSize(map.w, map.h),
                        filterQuality = FilterQuality.None,
                    )
                    val px = v.cell * zoom // screen px per tile
                    val thick = Stroke(width = 2.2f * density.density / px, cap = StrokeCap.Round, join = StrokeJoin.Round)
                    if (style.printed) {
                        // A printed plan: hatching only along the walls, small obstacles filled in
                        // a shade of the ground with a thin edge, so the paths read first.
                        drawHatching(geometry.band, map, style, px)
                        drawPath(geometry.islands, lerp(style.floor, style.ink, 0.22f))
                        drawPath(geometry.outline, style.ink, style = thick)
                        drawPath(
                            geometry.islandEdges, style.ink.copy(alpha = 0.6f),
                            style = Stroke(width = 1.1f * density.density / px, cap = StrokeCap.Round, join = StrokeJoin.Round),
                        )
                    } else {
                        drawHatching(geometry.walls, map, style, px)
                        drawPath(geometry.outline, style.ink, style = thick)
                        drawPath(geometry.islandEdges, style.ink, style = thick)
                    }
                }
            }
            // Markers in screen space: they grow with zoom, within limits.
            fun center(x: Int, y: Int) = pan + v.center(x, y) * zoom
            val r = (v.cell * zoom).coerceIn(7.dp.toPx(), 16.dp.toPx())
            for (e in s.exits) drawExitSign(textMeasurer, baseStyle, e, center(e.x, e.y), map, r, style)
            for (m in markers.sortedBy { markerOrder(it.kind) }) drawMarker(m, center(m.x, m.y), r, style)
            // Night mood: dark everywhere but a soft light around Sunny. On the stairs the light
            // shrinks and the dark thickens the deeper Sunny goes (player's picks, 2026-12-05).
            if ((s.mood.isNotEmpty() || s.spook == "dark") && player != null) {
                val stairs = s.mood == "stairs"
                val tiles = if (stairs) 6f + (1.6f - 6f) * depth else 5.5f
                val dark = if (stairs) 0.55f + (0.97f - 0.55f) * depth else 0.82f
                val radius = (tiles * v.cell * zoom).coerceAtLeast(40.dp.toPx())
                drawRect(
                    androidx.compose.ui.graphics.Brush.radialGradient(
                        0f to Color.Transparent,
                        0.45f to Color.Black.copy(alpha = dark * 0.35f),
                        1f to Color.Black.copy(alpha = dark),
                        center = center(player.first, player.second),
                        radius = radius,
                    ),
                )
            }
            // Unsettling touch (player's pick 4, 2026-12-05): in the night house a shadow now and
            // then drifts past an edge. (The light flicker was tried in 0.4.35 and dropped.)
            if (s.mood == "night") drawPassingShadow(moodTime)
            if (player != null) {
                // Deep on the stairs Sunny's marker trembles.
                val shake = if (s.mood == "stairs") ((depth - TREMBLE_DEPTH) / (1f - TREMBLE_DEPTH)).coerceIn(0f, 1f) * 2.2f.dp.toPx() else 0f
                val jitter = Offset(kotlin.math.sin(moodTime * 53f) * shake, kotlin.math.cos(moodTime * 41f) * shake)
                drawPlayer(center(player.first, player.second) + jitter, r, s.playerDir, style)
            }
            markers.firstOrNull { it.id == selected }?.let { m ->
                drawNameTag(textMeasurer, baseStyle, m.label, center(m.x, m.y) - Offset(0f, r * 0.9f), style)
            }
        }
        // OMORI alone at night: faint static over the map (player, 2026-12-20).
        if (s.spook.isNotEmpty() || s.vision) MapStatic(
            Modifier.matchParentSize(),
            if (s.spook == "dark") 11 else 16,
            burst = s.vision,
        )
        MapLegend(markers, style, Modifier.align(Alignment.BottomStart).padding(6.dp))
        if (town != null) TownChip("TOWN", style, Modifier.align(Alignment.TopEnd).padding(6.dp)) { toLevel(true) }
        Text(
            "pinch to zoom · tap someone",
            color = style.ink.copy(alpha = 0.55f), fontSize = 10.sp,
            modifier = Modifier.align(Alignment.BottomEnd).padding(6.dp)
                .background(style.paper.copy(alpha = 0.85f), RoundedCornerShape(4.dp)).padding(horizontal = 6.dp, vertical = 2.dp),
        )
    }
}

/** Small ink tab in the corner that switches between the room map and TOWN. */
@Composable
internal fun TownChip(label: String, style: MapStyle, modifier: Modifier, onTap: () -> Unit) {
    Box(
        modifier
            .clip(RoundedCornerShape(4.dp))
            .background(style.ink)
            .pointerInput(Unit) { detectTapGestures { onTap() } }
            .padding(horizontal = 8.dp, vertical = 3.dp),
    ) { Text(label, color = style.paper, fontSize = 11.sp, fontWeight = FontWeight.Bold) }
}

/** styleFor key of the night mood palette (not a real world number). */
internal const val NIGHT_WORLD = -100
private const val MAX_ZOOM = 6f
private const val DOUBLE_TAP_ZOOM = 2.5f
/** Pinch the whole map down to this to step out to TOWN. */
private const val TOWN_PINCH = 0.75f
/** How much a level shrinks (or grows) and fades while you pinch to the other one. */
internal const val LEVEL_SCALE = 0.15f
internal const val LEVEL_FADE = 0.6f

/** The whole map fitted into a box: origin (ox, oy) and px per tile at zoom 1. */
private class MapView(val ox: Float, val oy: Float, val cell: Float, val mw: Float, val mh: Float) {
    fun center(x: Int, y: Int) = Offset(ox + (x + 0.5f) * cell, oy + (y + 0.5f) * cell)

    /** Keep the map on screen; an axis where the zoomed map is smaller than the box stays centred. */
    fun clamp(p: Offset, z: Float, w: Float, h: Float): Offset {
        fun axis(v: Float, box: Float, off: Float, len: Float, m: Float): Float =
            if (len * z + 2 * m > box) v.coerceIn(box - m - (off + len) * z, m - off * z)
            else (box - len * z) / 2 - off * z
        return Offset(axis(p.x, w, ox, mw, 0f), axis(p.y, h, oy, mh, 0f))
    }

    companion object {
        fun fit(map: MapLayout, w: Float, h: Float, margin: Float): MapView {
            val cell = minOf((w - 2 * margin) / map.w, (h - 2 * margin) / map.h).coerceAtLeast(0.1f)
            val mw = map.w * cell
            val mh = map.h * cell
            return MapView((w - mw) / 2f, (h - mh) / 2f, cell, mw, mh)
        }
    }
}

/** Ink bubble with the name, its bottom tip at [anchor]. */
internal fun DrawScope.drawNameTag(tm: TextMeasurer, base: TextStyle, label: String, anchor: Offset, style: MapStyle) {
    val text = tm.measure(label, base.merge(TextStyle(color = style.paper, fontSize = 12.sp, fontWeight = FontWeight.Bold)))
    val padX = 6.dp.toPx()
    val padY = 3.dp.toPx()
    val tip = 5.dp.toPx()
    val w = text.size.width + 2 * padX
    val h = text.size.height + 2 * padY
    val left = (anchor.x - w / 2).coerceIn(2f, size.width - w - 2f)
    val top = (anchor.y - tip - h).coerceAtLeast(2f)
    drawRoundRect(style.ink, Offset(left, top), Size(w, h), CornerRadius(4.dp.toPx()))
    drawPath(
        Path().apply {
            moveTo(anchor.x - tip, top + h - 1f); lineTo(anchor.x + tip, top + h - 1f); lineTo(anchor.x, top + h + tip); close()
        },
        style.ink,
    )
    drawText(text, topLeft = Offset(left + padX, top + padY))
}

/**
 * Exit sign: an ink arrow pointing out of the map at the nearest edge, with the place it leads to
 * on a paper tab beside it (no name for a place not visited yet).
 */
private fun DrawScope.drawExitSign(tm: TextMeasurer, base: TextStyle, e: MapExit, c: Offset, map: MapLayout, r: Float, style: MapStyle) {
    val gaps = listOf(e.x, map.w - 1 - e.x, e.y, map.h - 1 - e.y)
    val out = when (gaps.indexOf(gaps.min())) {
        0 -> Offset(-1f, 0f)
        1 -> Offset(1f, 0f)
        2 -> Offset(0f, -1f)
        else -> Offset(0f, 1f)
    }
    val side = Offset(-out.y, out.x)
    // Big enough to see on a whole-map view, and nudged out past the wall line.
    val s = r * 0.8f
    val c = c + out * (r * 0.55f)
    val tip = c + out * s
    drawPath(Path().apply {
        moveTo(tip.x, tip.y)
        val back = c - out * s * 0.2f
        lineTo(back.x + side.x * s, back.y + side.y * s)
        lineTo(back.x - side.x * s, back.y - side.y * s)
        close()
    }, style.ink)
    if (e.name.isEmpty()) return
    val text = tm.measure(e.name, base.merge(TextStyle(color = style.ink, fontSize = 9.sp, fontWeight = FontWeight.Bold)))
    val pad = 3.dp.toPx()
    val tw = text.size.width + 2 * pad
    val th = text.size.height.toFloat()
    // Beside the arrow, on the map's side of it.
    val at = c - out * (s + pad + (if (out.x != 0f) tw / 2 else th / 2))
    val left = (at.x - tw / 2).coerceIn(2f, size.width - tw - 2f)
    val top = (at.y - th / 2).coerceIn(2f, size.height - th - 2f)
    drawRoundRect(style.paper.copy(alpha = 0.9f), Offset(left, top), Size(tw, th), CornerRadius(3.dp.toPx()))
    drawText(text, topLeft = Offset(left + pad, top))
}

private fun markerOrder(kind: String) = when (kind) { "obj" -> 0; "npc", "pet" -> 1; else -> 2 }

/** Faint grid lines, like squared sketchbook paper. */
internal fun DrawScope.drawPaperGrid(style: MapStyle) {
    val step = 14.dp.toPx()
    var x = step
    while (x < size.width) { drawLine(style.grid, Offset(x, 0f), Offset(x, size.height), 1f); x += step }
    var y = step
    while (y < size.height) { drawLine(style.grid, Offset(0f, y), Offset(size.width, y), 1f); y += step }
}

/** Diagonal pencil strokes over seen wall tiles (drawn in tile units). */
private fun DrawScope.drawHatching(walls: Path, map: MapLayout, style: MapStyle, cell: Float) {
    clipPath(walls) {
        val spacing = (5.dp.toPx() / cell).coerceAtLeast(0.25f)
        val stroke = 1.1f * density / cell
        var d = -map.h.toFloat()
        while (d < map.w) {
            drawLine(style.hatch, Offset(d, map.h.toFloat()), Offset(d + map.h, 0f), stroke)
            d += spacing
        }
    }
}

private fun DrawScope.drawMarker(m: Marker, c: Offset, r: Float, style: MapStyle) {
    val outline = Stroke(width = r * 0.14f)
    when (m.kind) {
        "npc" -> {
            drawCircle(style.npc, radius = r * 0.4f, center = c)
            drawCircle(style.ink, radius = r * 0.4f, center = c, style = outline)
        }
        "pet" -> {
            // Paw print: a pad and four toes.
            val thin = Stroke(width = r * 0.08f)
            val pad = c + Offset(0f, r * 0.17f)
            drawCircle(style.npc, radius = r * 0.29f, center = pad)
            drawCircle(style.ink, radius = r * 0.29f, center = pad, style = thin)
            for ((dx, dy) in listOf(-0.4f to -0.1f, -0.15f to -0.38f, 0.15f to -0.38f, 0.4f to -0.1f)) {
                val toe = c + Offset(r * dx, r * dy)
                drawCircle(style.npc, radius = r * 0.13f, center = toe)
                drawCircle(style.ink, radius = r * 0.13f, center = toe, style = thin)
            }
        }
        "obj" -> {
            val h = r * 0.22f
            drawRect(style.ink.copy(alpha = 0.55f), Offset(c.x - h, c.y - h), Size(2 * h, 2 * h), style = Stroke(width = r * 0.1f))
        }
        "save" -> {
            val star = starPath(c, r * 0.62f, r * 0.27f)
            drawPath(star, style.save)
            drawPath(star, style.ink, style = outline)
        }
        "shop" -> {
            val d = r * 0.42f
            val diamond = Path().apply {
                moveTo(c.x, c.y - d); lineTo(c.x + d, c.y); lineTo(c.x, c.y + d); lineTo(c.x - d, c.y); close()
            }
            drawPath(diamond, style.shop)
            drawPath(diamond, style.ink, style = outline)
        }
    }
}

private fun starPath(c: Offset, outer: Float, inner: Float) = Path().apply {
    for (i in 0 until 10) {
        val rad = if (i % 2 == 0) outer else inner
        val a = -PI / 2 + i * PI / 5
        val p = Offset(c.x + (rad * cos(a)).toFloat(), c.y + (rad * sin(a)).toFloat())
        if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
    }
    close()
}

/** White disc with an ink ring and a notch showing which way the player faces. */
/** Stable pseudo-random 0..1 for window [n], channel [k] (same result every frame). */
private fun hash01(n: Int, k: Int): Float {
    var h = n * 374761393 + k * 668265263
    h = (h xor (h ushr 13)) * 1274126177
    h = h xor (h ushr 16)
    return (h and 0xFFFF) / 65535f
}

/** Night house: in most 24 s windows a soft shadow slides along one edge over ~3 s. */
private fun DrawScope.drawPassingShadow(t: Float) {
    val p = shadowProgress(t) ?: return
    val n = (t / SHADOW_WINDOW).toInt()
    val w = size.width
    val h = size.height
    val out = 0.12f * minOf(w, h)
    val center = when ((hash01(n, 4) * 4).toInt()) {
        0 -> Offset(-out, h * (0.1f + 0.8f * p)) // down the left edge
        1 -> Offset(w + out, h * (0.9f - 0.8f * p)) // up the right edge
        2 -> Offset(w * (0.1f + 0.8f * p), -out) // across the top
        else -> Offset(w * (0.9f - 0.8f * p), h + out) // back along the bottom
    }
    val a = 0.6f * kotlin.math.sin(Math.PI.toFloat() * p)
    drawRect(
        androidx.compose.ui.graphics.Brush.radialGradient(
            0f to Color.Black.copy(alpha = a), 1f to Color.Transparent,
            center = center, radius = 0.42f * minOf(w, h),
        ),
    )
}

internal fun DrawScope.drawPlayer(c: Offset, r: Float, dir: Int, style: MapStyle) {
    val angle = when (dir) { 4 -> 180f; 6 -> 0f; 8 -> -90f; else -> 90f }
    drawCircle(style.ink.copy(alpha = 0.18f), radius = r * 0.95f, center = c)
    rotate(angle, pivot = c) {
        val tip = Path().apply {
            moveTo(c.x + r * 0.95f, c.y); lineTo(c.x + r * 0.3f, c.y - r * 0.42f); lineTo(c.x + r * 0.3f, c.y + r * 0.42f); close()
        }
        drawPath(tip, style.ink)
    }
    drawCircle(Color.White, radius = r * 0.5f, center = c)
    drawCircle(style.ink, radius = r * 0.5f, center = c, style = Stroke(width = r * 0.16f))
}

/** Tiny key for the marker kinds currently on the map. */
@Composable
private fun MapLegend(markers: List<Marker>, style: MapStyle, modifier: Modifier) {
    val kinds = markers.map { it.kind }.toSet()
    val entries = listOf("save" to "save", "shop" to "shop", "npc" to "people", "pet" to "pets", "obj" to "things").filter { it.first in kinds }
    if (entries.isEmpty()) return
    Row(
        modifier.background(style.paper.copy(alpha = 0.85f), RoundedCornerShape(4.dp)).padding(horizontal = 6.dp, vertical = 3.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        for ((kind, label) in entries) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                Canvas(Modifier.size(10.dp)) {
                    drawMarker(Marker(0, 0, kind), center, size.minDimension, style)
                }
                Text(label, color = style.ink, fontSize = 10.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

/** How deep on the stairs (0..1) Sunny's marker starts to tremble. */
private const val TREMBLE_DEPTH = 0.45f

/** Seconds per chance of a passing shadow. */
private const val SHADOW_WINDOW = 24f

/** How far along its edge the passing shadow is (0..1) at [t] seconds; null when there is none. */
private fun shadowProgress(t: Float): Float? {
    val n = (t / SHADOW_WINDOW).toInt()
    if (hash01(n, 3) < 0.3f) return null
    val p = (t - n * SHADOW_WINDOW - (3f + hash01(n, 5) * 15f)) / 3.2f
    return p.takeIf { it in 0f..1f }
}

private const val GRAIN_W = 120
private const val GRAIN_H = 90

/** Strongest grain during a black letter vision: heavy, the room still shows through. */
private const val BURST_ALPHA = 150

/**
 * Faint static over the map while OMORI is alone at night: grey grain at low opacity, redrawn
 * ~8 times a second (strongest grain [maxAlpha] of 255; 0.6.2 tried 26, too loud on black), with a slightly stronger band drifting down (the White Space static's idea,
 * as an overlay). Subtle on purpose, like the night house. [burst]: a black letter vision.
 */
@Composable
private fun MapStatic(modifier: Modifier, maxAlpha: Int, burst: Boolean = false) {
    val bitmap = remember { Bitmap.createBitmap(GRAIN_W, GRAIN_H, Bitmap.Config.ARGB_8888) }
    val image = remember(bitmap) { bitmap.asImageBitmap() }
    val pixels = remember { IntArray(GRAIN_W * GRAIN_H) }
    var frame by remember { androidx.compose.runtime.mutableIntStateOf(0) }
    // Fade in over 1.5 s with the colours (player, 2026-12-20: the switch looked abrupt).
    val fade = remember { androidx.compose.animation.core.Animatable(if (burst) 1f else 0f) }
    LaunchedEffect(Unit) { fade.animateTo(1f, androidx.compose.animation.core.tween(1500)) }
    // Black letter vision: the grain swells to heavy static in 0.4 s and settles over 1.2 s.
    val swell = androidx.compose.animation.core.animateFloatAsState(
        if (burst) 1f else 0f,
        androidx.compose.animation.core.tween(if (burst) 400 else 1200),
        label = "swell",
    )
    LaunchedEffect(Unit) {
        val rnd = java.util.Random()
        var band = 0f
        while (true) {
            // withFrame: stops while the screen isn't drawn.
            androidx.compose.runtime.withFrameMillis { }
            val sw = swell.value
            val top = (maxAlpha + sw * (BURST_ALPHA - maxAlpha)).toInt().coerceAtLeast(1)
            band = (band + 1.2f + sw * 6f) % (GRAIN_H + 30)
            for (y in 0 until GRAIN_H) {
                val d = kotlin.math.abs(y - (band - 15f))
                val lift = if (d < 15f) (top * 0.5f * (1f - d / 15f)).toInt() else 0
                val row = y * GRAIN_W
                for (x in 0 until GRAIN_W) {
                    val v = rnd.nextInt(256)
                    val a = (rnd.nextInt(top) + lift).coerceAtMost(255)
                    pixels[row + x] = (a shl 24) or (v shl 16) or (v shl 8) or v
                }
            }
            bitmap.setPixels(pixels, 0, GRAIN_W, 0, 0, GRAIN_W, GRAIN_H)
            frame++
            kotlinx.coroutines.delay(if (sw > 0f) 50 else 120)
        }
    }
    Canvas(modifier) {
        @Suppress("UNUSED_EXPRESSION") frame // redraw when a new frame is ready
        drawImage(
            image,
            srcOffset = IntOffset.Zero, srcSize = IntSize(GRAIN_W, GRAIN_H),
            dstOffset = IntOffset.Zero, dstSize = IntSize(size.width.toInt(), size.height.toInt()),
            filterQuality = FilterQuality.None,
            alpha = fade.value,
        )
    }
}
