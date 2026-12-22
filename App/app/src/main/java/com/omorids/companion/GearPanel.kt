package com.omorids.companion

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Preview (equip = false) or equip a gear choice; kind "w"/"a", or "none" with id 0 to remove. */
data class GearAction(val actorId: Int, val slot: Int, val kind: String, val id: Int, val equip: Boolean)

// The equip menu's preview colours (Window_OmoMenuEquipStatus.refresh).
private val Better = Color(0xFF69FF90)
private val Worse = Color(0xFFFF2B2B)

/**
 * GEAR page of the member sheet, like OMORI's equip menu: pick a slot (WEAPON / CHARM), pick
 * an item that fits (or REMOVE), see the menu's stat preview (now → after, green better, red
 * worse), then EQUIP. Locked slots can't change, same as the game.
 */
@Composable
internal fun GearPage(
    actorId: Int,
    gear: MemberGear?,
    preview: EquipPreview?,
    canUse: Boolean,
    onGear: (GearAction) -> Unit,
    modifier: Modifier = Modifier,
) {
    val skin = LocalSkin.current
    if (gear == null || gear.slots.isEmpty()) {
        Text("No gear slots.", color = skin.dim, fontSize = 13.sp, modifier = modifier)
        return
    }
    var slotIndex by rememberSaveable(actorId) { mutableIntStateOf(0) }
    val slot = gear.slots.getOrNull(slotIndex) ?: gear.slots.first()
    var chosen by rememberSaveable(actorId, slot.slot) { mutableStateOf<String?>(null) }
    fun choose(kind: String, id: Int) {
        chosen = "$kind:$id"
        onGear(GearAction(actorId, slot.slot, kind, id, equip = false))
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        // Slots with what is in them now.
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            gear.slots.forEachIndexed { i, s ->
                val on = i == slotIndex
                Column(
                    Modifier.weight(1f)
                        .background(if (on) skin.line else Color.Black)
                        .border(1.dp, skin.line)
                        .clickable { slotIndex = i }
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                ) {
                    Text(
                        s.label + if (s.locked) "  (LOCKED)" else "",
                        color = if (on) skin.fill else skin.dim, fontSize = 10.sp,
                    )
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        s.current?.icon?.let { ItemIconImage(it, Modifier.size(16.dp)) }
                        Text(
                            s.current?.name ?: "—", color = if (on) skin.fill else Color.White, fontSize = 12.sp,
                            maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
        // Choices for the selected slot.
        // ▲ / ▼ more once there are more charms than fit (ScrollHints.kt; player, 2026-12-22).
        val gearList = androidx.compose.foundation.lazy.rememberLazyListState()
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when {
                slot.locked -> Text("This slot can't be changed right now.", color = skin.dim, fontSize = 12.sp)
                slot.options.isEmpty() && slot.current == null -> Text("Nothing to equip here.", color = skin.dim, fontSize = 12.sp)
                else -> {
                    LazyColumn(state = gearList, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        if (slot.current != null) {
                            item(key = "none") {
                                GearRow(null, "REMOVE", "Take ${slot.current.name} off.", chosen == "none:0") { choose("none", 0) }
                            }
                        }
                        items(slot.options, key = { "${it.kind}:${it.id}" }) { g ->
                            GearRow(g, g.name, g.text, chosen == "${g.kind}:${g.id}") { choose(g.kind, g.id) }
                        }
                    }
                    MoreEdges(gearList)
                }
            }
        }
        // Preview + EQUIP, once the game has answered for the current choice.
        val p = preview?.takeIf { it.actorId == actorId && it.slot == slot.slot && it.key == chosen }
        if (p != null) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(Modifier.weight(1f)) {
                    p.stats.chunked(4).forEach { row ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            for (st in row) StatPreview(st, Modifier.weight(1f))
                            repeat(4 - row.size) { Box(Modifier.weight(1f)) }
                        }
                    }
                }
                Text(
                    "EQUIP",
                    color = if (canUse) skin.fill else skin.dim, fontSize = 14.sp,
                    modifier = Modifier
                        .background(if (canUse) skin.line else Color.Black)
                        .border(1.dp, skin.line)
                        .then(if (canUse) Modifier.clickable {
                            val (kind, id) = p.key.split(":").let { it[0] to (it.getOrNull(1)?.toIntOrNull() ?: 0) }
                            onGear(GearAction(actorId, slot.slot, kind, id, equip = true))
                            chosen = null
                        } else Modifier)
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
            if (!canUse) Text("Gear can be changed once you're free to walk.", color = skin.dim, fontSize = 11.sp)
        }
    }
}

@Composable
private fun GearRow(item: GearItem?, name: String, text: String, selected: Boolean, onClick: () -> Unit) {
    val skin = LocalSkin.current
    Row(
        Modifier.fillMaxWidth()
            .clickable(onClick = onClick)
            .background(Color.Black)
            .border(if (selected) 2.dp else 1.dp, if (selected) skin.line else skin.line.copy(alpha = 0.4f))
            .padding(horizontal = 8.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(Modifier.size(20.dp)) { item?.icon?.let { ItemIconImage(it, Modifier.size(20.dp)) } }
        Column(Modifier.weight(1f)) {
            Text(name, color = Color.White, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (text.isNotBlank()) {
                Text(text, color = Color(0xFF9A9A9A), fontSize = 10.sp, lineHeight = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        if (item != null && item.count > 1) Text("×${item.count}", color = Color.White, fontSize = 11.sp)
    }
}

/** "ATK 11→14" in green/red when the choice changes it, "DEF 7" when it doesn't. */
@Composable
private fun StatPreview(st: StatChange, modifier: Modifier) {
    val skin = LocalSkin.current
    val color = when {
        st.next > st.now -> Better
        st.next < st.now -> Worse
        else -> skin.dim
    }
    Column(modifier) {
        Text(st.name, color = skin.dim, fontSize = 9.sp, maxLines = 1)
        Text(
            if (st.next != st.now) "${st.now}→${st.next}" else "${st.now}",
            color = color, fontSize = 12.sp, maxLines = 1,
        )
    }
}
