package com.omorids.companion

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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.gestures.animateScrollBy
import kotlinx.coroutines.launch

private val Black = Color(0xFF000000)
private val Picked = Color(0xFF2C2836)
private val CellLine = Color(0xFF3A3A3A)
private val Muted = Color(0xFFB8B8B8)
private val NewBlue = Color(0xFF9FD8FF)
private val Warn = Color(0xFFFFB86B)
private val UseGold = Color(0xFFFFE08A)
private val TextOff = Color(0xFFD6D6D6)

/** OMORI's bag holds at most 99 of anything (Game_Party.maxItems; the shop caps at 99 too). */
private const val MAX_ITEMS = 99

private val CELL_H = 64.dp

/**
 * POCKET (player's pick B, 2026-12-22; named after the pause menu's POCKET): the bag as OMORI's item menu splits it (SNACKS / TOYS /
 * IMPORTANT), an icon grid with counts, tap one for its name and description. Snacks the menu
 * could use now get a button per party member (the same path as PARTY's snack sheet).
 * While a shop is open the tab is SHOP instead ([ShopPanel], pick C).
 */
@Composable
internal fun ItemsPanel(s: GameState, onUseSnack: (itemId: Int, actorId: Int) -> Unit) {
    val shop = s.shop
    if (shop != null) {
        ShopPanel(shop, s.gold)
        return
    }
    val pockets = s.inventory
    if (pockets.isEmpty()) {
        ShopWindow(Modifier.fillMaxWidth()) { Text("Nothing in your POCKET yet.", color = Muted, fontSize = 13.sp) }
        return
    }
    var pocket by rememberSaveable { mutableIntStateOf(0) }
    val p = pockets[pocket.coerceIn(0, pockets.lastIndex)]
    var pickedId by rememberSaveable { mutableStateOf(-1) }
    val picked = p.items.firstOrNull { it.id == pickedId } ?: p.items.firstOrNull()
    val important = pocket == 2
    // Only results of uses made from this tab.
    val openedAt = remember { s.lastUse?.seq ?: 0 }

    // Drawn like the game's own menu windows (black, white frame, hand cursor), the same as
    // SHOP (player, 2026-12-22: match the shop). Windows only as tall as their content.
    val hand = rememberGameImage("img/system/cursor_menu")
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ShopWindow(Modifier.fillMaxWidth().weight(1f, fill = false)) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                // The pockets as the game's menu lists them, hand cursor on the open one.
                Row(verticalAlignment = Alignment.CenterVertically) {
                    pockets.forEachIndexed { i, pk ->
                        val on = i == pocket
                        Row(
                            Modifier.clickable { pocket = i; pickedId = -1 }.padding(end = 18.dp, top = 2.dp, bottom = 2.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Box(Modifier.size(width = HAND_W, height = 11.dp)) {
                                if (on && hand != null) {
                                    androidx.compose.foundation.Image(
                                        hand, null, filterQuality = androidx.compose.ui.graphics.FilterQuality.None,
                                        modifier = Modifier.fillMaxSize(),
                                    )
                                }
                            }
                            Spacer(Modifier.width(5.dp))
                            Text(pk.label, color = if (on) Color.White else Muted, fontSize = 14.sp)
                            Text(" ${pk.items.size}", color = Muted, fontSize = 11.sp)
                        }
                    }
                }
                if (p.items.isEmpty()) {
                    Text("Nothing here.", color = Muted, fontSize = 13.sp)
                } else {
                    // 8 wide fits 24 (3 rows); past that 10 wide fits 30 before it has to scroll
                    // (player, 2026-12-22: "lets try 10 columns").
                    val grid = androidx.compose.foundation.lazy.grid.rememberLazyGridState()
                    val dense = p.items.size > 24
                    val scope = androidx.compose.runtime.rememberCoroutineScope()
                    Box {
                    LazyVerticalGrid(
                        GridCells.Fixed(if (dense) 10 else 8),
                        state = grid,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        items(p.items.size, key = { p.items[it].id }) { i ->
                            val it = p.items[i]
                            val on = it.id == picked?.id
                            // One fixed height for every cell: even rows, and 3 rows (24 items)
                            // fit without scrolling (save 11: 19 SNACKS, 2026-12-22). No tiles:
                            // only the picked item gets the white frame.
                            Box(
                                Modifier.height(CELL_H).border(2.dp, if (on) Color.White else Color.Transparent)
                                    .clickable { pickedId = it.id }.padding(3.dp),
                            ) {
                                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                                    // Dense (10 wide): smaller icon, so the count fits beside it
                                    // and names keep two lines; names one size down.
                                    if (it.icon != null) ItemIconImage(it.icon, Modifier.padding(top = 4.dp).size(if (dense) 22.dp else 26.dp))
                                    else Spacer(Modifier.height(if (dense) 26.dp else 30.dp))
                                    Text(
                                        it.name, color = if (on) Color.White else TextOff,
                                        fontSize = if (dense) 8.sp else 9.sp, lineHeight = if (dense) 9.sp else 10.sp,
                                        maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center,
                                        modifier = Modifier.padding(top = 2.dp),
                                    )
                                }
                                if (!important || it.count > 1) {
                                    Text(
                                        "×${it.count}", color = Color.White, fontSize = if (dense) 9.sp else 10.sp,
                                        modifier = Modifier.align(Alignment.TopEnd).padding(end = 1.dp),
                                    )
                                }
                            }
                        }
                    }
                    // Scrolled down: fade the top edge, so the half row up there reads as "more up".
                    // Tappable like "▼ more", scrolling back up (player, 2026-12-22).
                    if (grid.canScrollBackward) {
                        Box(
                            Modifier.align(Alignment.TopCenter).fillMaxWidth().height(34.dp)
                                .background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(Black, Color.Transparent)))
                                .clickable {
                                    scope.launch {
                                        grid.animateScrollBy(-grid.layoutInfo.viewportSize.height * 0.75f)
                                    }
                                },
                            contentAlignment = Alignment.TopCenter,
                        ) {
                            Text("▲ more", color = Color.White, fontSize = 11.sp)
                        }
                    }
                    // More below: fade the bottom edge and say so, or it looks cut off.
                    // Tap it to scroll down most of a screen (player, 2026-12-22); the whole
                    // faded strip is the touch target, not only the words.
                    if (grid.canScrollForward) {
                        Box(
                            Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(34.dp)
                                .background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(Color.Transparent, Black)))
                                .clickable {
                                    scope.launch {
                                        grid.animateScrollBy(grid.layoutInfo.viewportSize.height * 0.75f)
                                    }
                                },
                            contentAlignment = Alignment.BottomCenter,
                        ) {
                            Text("▼ more", color = Color.White, fontSize = 11.sp)
                        }
                    }
                    }
                }
            }
        }
        if (picked != null) {
            val snack = s.snacks.firstOrNull { it.id == picked.id }
            val result = s.lastUse?.takeIf { it.seq > openedAt }
            ShopWindow(Modifier.fillMaxWidth()) {
                Row(
                    Modifier.heightIn(min = 76.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(52.dp), contentAlignment = Alignment.Center) {
                        if (picked.icon != null) ItemIconImage(picked.icon, Modifier.size(46.dp))
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(picked.name, color = Color.White, fontSize = 17.sp, maxLines = 1)
                            if (!important || picked.count > 1) Text("${picked.count} of $MAX_ITEMS", color = Muted, fontSize = 12.sp)
                        }
                        Text(
                            highlighted(picked.text, Color.White), color = Color.White, fontSize = 12.sp, lineHeight = 15.sp,
                            maxLines = 3, overflow = TextOverflow.Ellipsis,
                        )
                        if (snack != null) {
                            when {
                                result != null -> Text(useText(result), color = if (result.ok) UseGold else Muted, fontSize = 11.sp, maxLines = 1)
                                !s.canUseItems -> Text("Snacks can be used once you're free to walk.", color = Muted, fontSize = 11.sp)
                            }
                        }
                    }
                    if (snack != null && s.canUseItems) UseButtons(snack, s.party, onUseSnack)
                }
            }
        }
    }
}

/** ALL for snacks that work on the whole party, else one button per member. */
@Composable
private fun UseButtons(snack: Snack, party: List<Member>, onUse: (Int, Int) -> Unit) {
    val targets = if (snack.all) party.take(1).map { "ALL" to it.actorId } else party.take(4).map { it.name to it.actorId }
    // 2 × 2, so four friends fit the detail strip's height.
    Column(Modifier.width(184.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text("USE ON", color = Muted, fontSize = 10.sp)
        for (pair in targets.chunked(2)) {
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                for ((label, id) in pair) {
                    Text(
                        label, color = Black, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.weight(1f).background(Color.White).clickable { onUse(snack.id, id) }
                            .padding(horizontal = 6.dp, vertical = 4.dp),
                    )
                }
                if (pair.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

/**
 * SHOP (player's pick C): the open shop's list with what the shop itself only shows for the
 * row under its cursor: how many you already have. Drawn like the game's own shop windows on
 * the top screen (black, white frame, the hand cursor on the picked row) instead of the
 * world's window skin (player, 2026-12-22: black tiles on the blue skin looked ugly). The
 * row the game's cursor is on is picked and scrolled to; a tap picks another until the
 * cursor moves. Buying stays on the top screen.
 */
@Composable
private fun ShopPanel(shop: Shop, gold: Int) {
    val goods = shop.goods
    var picked by remember { mutableIntStateOf(shop.sel.coerceAtLeast(0)) }
    val list = rememberLazyListState()
    LaunchedEffect(shop.sel) {
        if (shop.sel in goods.indices) {
            picked = shop.sel
            val seen = list.layoutInfo.visibleItemsInfo.map { it.index }
            if (shop.sel !in seen.drop(1).dropLast(1)) list.animateScrollToItem((shop.sel - 1).coerceAtLeast(0))
        }
    }
    val unit = shop.unit.ifBlank { "CLAMS" }
    val hand = rememberGameImage("img/system/cursor_menu")
    Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        ShopWindow(Modifier.weight(1f)) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    if (shop.buy) "BUYING · buy on the top screen" else "SELLING · sell on the top screen",
                    color = Color.White, fontSize = 13.sp,
                )
                if (goods.isEmpty()) {
                    Text(if (shop.buy) "Nothing for sale." else "Nothing to sell.", color = Muted, fontSize = 13.sp)
                    return@Column
                }
                Row(Modifier.padding(start = HAND_W + ICON + 12.dp, end = 4.dp, top = 2.dp)) {
                    Text("", modifier = Modifier.weight(1f))
                    Text("YOU HAVE", color = Muted, fontSize = 10.sp, modifier = Modifier.width(HAVE_W))
                    Text("PRICE", color = Muted, fontSize = 10.sp, textAlign = TextAlign.End, modifier = Modifier.width(PRICE_W))
                }
                LazyColumn(state = list) {
                    items(goods.size) { i -> ShopRow(goods[i], i == picked, hand, shop.buy, gold, unit) { picked = i } }
                }
            }
        }
        goods.getOrNull(picked)?.let { ShopDetail(it, shop.buy, gold, unit, Modifier.width(196.dp)) }
    }
}

private val HAND_W = 21.dp
private val ICON = 24.dp
private val HAVE_W = 50.dp
private val PRICE_W = 62.dp

/** The game's shop window: black with a white frame (Window_OmoriShop* on the top screen). */
@Composable
private fun ShopWindow(modifier: Modifier, content: @Composable () -> Unit) {
    Box(
        modifier.background(Black).border(2.dp, Color.White).padding(horizontal = 12.dp, vertical = 10.dp),
    ) { content() }
}

private fun haveLine(g: ShopGood) = when {
    g.have == 0 -> "new" to NewBlue
    g.have >= MAX_ITEMS -> "×$MAX_ITEMS full" to Warn
    else -> "×${g.have}" to Color.White
}

@Composable
private fun ShopRow(
    g: ShopGood, on: Boolean, hand: androidx.compose.ui.graphics.ImageBitmap?, buy: Boolean, gold: Int, unit: String,
    onPick: () -> Unit,
) {
    val poor = buy && g.price > gold
    val (have, haveColor) = haveLine(g)
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onPick).padding(vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        // The game's hand cursor on the picked row; every row keeps the slot so nothing shifts.
        Box(Modifier.size(width = HAND_W, height = 11.dp)) {
            if (on && hand != null) {
                androidx.compose.foundation.Image(
                    hand, null, filterQuality = androidx.compose.ui.graphics.FilterQuality.None, modifier = Modifier.fillMaxSize(),
                )
            }
        }
        Spacer(Modifier.width(6.dp))
        Box(Modifier.size(ICON)) { if (g.icon != null) ItemIconImage(g.icon, Modifier.size(ICON)) }
        Text(
            g.name, color = if (on) Color.White else TextOff, fontSize = 14.sp, lineHeight = 16.sp, maxLines = 2, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f).padding(start = 6.dp, end = 8.dp),
        )
        Text(have, color = haveColor, fontSize = 14.sp, modifier = Modifier.width(HAVE_W))
        Text(
            "${g.price} $unit", color = if (poor) Color(0xFF8A8A8A) else if (on) Color.White else TextOff, fontSize = 14.sp,
            textAlign = TextAlign.End, maxLines = 1, modifier = Modifier.width(PRICE_W),
            textDecoration = if (poor) androidx.compose.ui.text.style.TextDecoration.LineThrough else null,
        )
    }
}

@Composable
private fun ShopDetail(g: ShopGood, buy: Boolean, gold: Int, unit: String, modifier: Modifier) {
    val full = buy && g.have >= MAX_ITEMS
    val poor = buy && g.price > gold
    ShopWindow(modifier) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (g.icon != null) ItemIconImage(g.icon, Modifier.size(40.dp))
                Text(g.name, color = Color.White, fontSize = 16.sp, lineHeight = 18.sp)
            }
            Text(
                highlighted(g.text, Color.White), color = Color.White, fontSize = 12.sp, lineHeight = 15.sp,
                maxLines = 5, overflow = TextOverflow.Ellipsis,
            )
            Box(Modifier.fillMaxWidth().height(1.dp).background(CellLine))
            val rows = if (buy) listOf(
                "You have" to "${g.have}",
                "After 1 more" to if (full) "$MAX_ITEMS (max)" else "${g.have + 1}",
                "Costs" to "${g.price} $unit",
                "Left after" to if (poor) "not enough" else "${gold - g.price}",
            ) else listOf(
                "You have" to "${g.have}",
                "After selling 1" to "${(g.have - 1).coerceAtLeast(0)}",
                "Sells for" to "${g.price} $unit",
                "Then you have" to "${gold + g.price}",
            )
            for ((k, v) in rows) {
                Row {
                    Text(k, color = Muted, fontSize = 12.sp, modifier = Modifier.weight(1f))
                    Text(v, color = Color.White, fontSize = 12.sp)
                }
            }
            when {
                full -> Text("You can carry $MAX_ITEMS at most.", color = Warn, fontSize = 12.sp)
                poor -> Text("You need ${g.price - gold} more $unit.", color = Warn, fontSize = 12.sp)
            }
        }
    }
}
