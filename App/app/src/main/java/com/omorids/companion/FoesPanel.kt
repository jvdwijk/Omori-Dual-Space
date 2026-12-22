package com.omorids.companion

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * FOE FACTS!, like the game's journal (Omori Bestiary.js): the foes met so far in the
 * journal's order, the selected one on its battle background (img/battlebacks1) with its
 * battle sprite, and the party's notes about it. Never shows foes the player hasn't met.
 */
@Composable
internal fun FoesPanel(facts: FoeFacts, canOpen: Boolean = false, onOpen: () -> Unit = {}) {
    val skin = LocalSkin.current
    if (facts.foes.isEmpty()) {
        GameWindow(Modifier.fillMaxWidth()) {
            Text("No foes filed yet. Meet one in battle first.", color = skin.dim, fontSize = 13.sp)
        }
        return
    }
    var selectedId by rememberSaveable { mutableIntStateOf(facts.foes.first().id) }
    val foe = facts.foes.firstOrNull { it.id == selectedId } ?: facts.foes.first()
    val hand = rememberGameImage("img/system/cursor_menu")
    Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        // List: names, the game's hand on the selected one, "filed" count on top.
        GameWindow(Modifier.width(186.dp).fillMaxHeight(), padding = 7.dp) {
            Column {
                Text("${facts.foes.size} / ${facts.total} FILED", color = skin.dim, fontSize = 11.sp,
                    modifier = Modifier.padding(start = 4.dp, bottom = 4.dp))
                // The game's own FOE FACTS! on the top screen (what using the book from POCKET does).
                if (canOpen) {
                    Text("OPEN ON TOP SCREEN", color = skin.text, fontSize = 11.sp,
                        modifier = Modifier.fillMaxWidth().clickable { onOpen() }.padding(start = 4.dp, top = 2.dp, bottom = 6.dp))
                }
                // ▲ / ▼ more once the filed list runs past the window (ScrollHints.kt; player, 2026-12-22).
                val foeList = androidx.compose.foundation.lazy.rememberLazyListState()
                Box {
                LazyColumn(state = foeList) {
                    items(facts.foes, key = { it.id }) { f ->
                        val on = f.id == foe.id
                        Row(
                            Modifier.fillMaxWidth().clickable { selectedId = f.id }.padding(vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Box(Modifier.size(width = 21.dp, height = 11.dp)) {
                                if (on && hand != null) {
                                    Image(hand, null, filterQuality = FilterQuality.None, modifier = Modifier.fillMaxSize())
                                }
                            }
                            Spacer(Modifier.width(4.dp))
                            Text(
                                f.name, color = if (on) skin.text else skin.dim, fontSize = 12.sp,
                                maxLines = 1, overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
                MoreEdges(foeList, fade = skin.fill, ink = skin.text)
                }
            }
        }
        // Entry: picture (battle background + sprite) and the notes.
        Column(Modifier.weight(1f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            GameWindow(Modifier.fillMaxWidth(), padding = 5.dp) {
                Box(Modifier.fillMaxWidth().height(150.dp).clipToBounds().background(Color.Black)) {
                    val bg = rememberGameImage(foe.bg)
                    if (bg != null) {
                        Image(
                            bg, null, contentScale = ContentScale.Crop, filterQuality = FilterQuality.Low,
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                    EnemySprite(foe.art, Modifier.fillMaxSize().padding(top = 8.dp, bottom = 4.dp))
                    // Name tag, like the journal's name window.
                    Text(
                        foe.name, color = Color.White, fontSize = 13.sp,
                        modifier = Modifier.align(Alignment.TopStart).padding(6.dp)
                            .background(Color.Black).padding(horizontal = 8.dp, vertical = 2.dp),
                    )
                }
            }
            GameWindow(Modifier.fillMaxWidth().weight(1f), padding = 9.dp) {
                Text(
                    foe.text, color = skin.text, fontSize = 13.sp, lineHeight = 17.sp,
                    modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
                )
            }
        }
    }
}
