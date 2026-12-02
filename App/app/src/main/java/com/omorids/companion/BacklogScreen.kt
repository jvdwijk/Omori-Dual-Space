package com.omorids.companion

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Dialogue backlog (Select on the controller). The last lines the game showed, newest at the
 * bottom, each drawn like OMORI's own message: a black box with a white frame, the speaker's
 * name tag above it and the face box to its right. Scrolls by touch; opens at the newest line.
 */
@Composable
fun BacklogScreen(lines: List<BacklogLine>, onClose: () -> Unit) {
    val skin = LocalSkin.current
    val list = rememberLazyListState()
    // reverseLayout: index 0 = newest, drawn at the bottom; stay there when a new line comes in.
    val newestFirst = lines.asReversed()
    LaunchedEffect(lines.lastOrNull()?.id) { list.scrollToItem(0) }
    Column(
        Modifier.fillMaxSize().background(Color.Black).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            GameWindow(padding = 9.dp) { Text("BACKLOG", color = skin.text, fontSize = 15.sp) }
            Spacer(Modifier.weight(1f))
            GameWindow(Modifier.clickable(onClick = onClose), padding = 9.dp) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("CLOSE", color = skin.text, fontSize = 15.sp)
                    Text("  (SELECT)", color = skin.dim, fontSize = 11.sp)
                }
            }
        }
        if (lines.isEmpty()) {
            Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                Text("No dialogue yet.", color = skin.dim, fontSize = 16.sp)
            }
        } else {
            LazyColumn(
                Modifier.weight(1f).fillMaxWidth(),
                state = list,
                reverseLayout = true,
                verticalArrangement = Arrangement.spacedBy(10.dp, Alignment.Bottom),
            ) {
                // A divider where a new conversation starts (above its first line).
                items(newestFirst.size, key = { newestFirst[it].id }) { i ->
                    val line = newestFirst[i]
                    val older = newestFirst.getOrNull(i + 1)
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (older != null && older.conv != line.conv) ConversationDivider()
                        BacklogEntry(line)
                    }
                }
            }
        }
    }
}

private val FRAME = 2.dp

/** Between two conversations: a short dotted line, quiet. */
@Composable
private fun ConversationDivider() {
    Canvas(Modifier.fillMaxWidth().padding(vertical = 6.dp).height(2.dp)) {
        val w = size.width * 0.4f
        val x0 = (size.width - w) / 2
        val dot = 3.dp.toPx()
        var x = x0
        while (x < x0 + w) {
            drawRect(Color(0xFF6E6E74), topLeft = androidx.compose.ui.geometry.Offset(x, 0f), size = androidx.compose.ui.geometry.Size(dot, size.height))
            x += dot * 3
        }
    }
}

@Composable
private fun BacklogEntry(line: BacklogLine) {
    Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Column(Modifier.weight(1f)) {
            if (line.speaker.isNotBlank()) {
                // The game's name box: its own small black box, sitting on the message's top-left.
                Text(
                    line.speaker, color = Color.White, fontSize = 13.sp,
                    modifier = Modifier
                        .padding(start = 6.dp)
                        .background(Color.Black)
                        .border(FRAME, Color.White)
                        .padding(horizontal = 9.dp, vertical = 3.dp),
                )
            }
            Text(
                highlighted(line.text, Color(0xFFFFE08A)),
                color = Color.White, fontSize = 14.sp, lineHeight = 19.sp,
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color.Black)
                    .border(FRAME, Color.White)
                    .padding(horizontal = 12.dp, vertical = 9.dp),
            )
        }
        line.face?.let { face ->
            MessageFaceImage(face, Modifier.size(66.dp).border(FRAME, Color.White))
        }
    }
}

/** A message face (Window_Base.drawFace): img/faces/<sheet>, 106 px cells, cell [index]. */
@Composable
internal fun MessageFaceImage(face: MessageFace, modifier: Modifier) {
    val img = rememberGameImage("img/faces/${face.sheet}")
    Canvas(modifier.background(Color.Black)) {
        val sheet = img ?: return@Canvas
        val cols = (sheet.width / CELL).coerceAtLeast(1)
        val sx = (face.index % cols) * CELL
        val sy = (face.index / cols) * CELL
        if (sx + CELL > sheet.width || sy + CELL > sheet.height) return@Canvas
        drawImage(
            sheet, srcOffset = IntOffset(sx, sy), srcSize = IntSize(CELL, CELL),
            dstSize = IntSize(size.width.toInt(), size.height.toInt()), filterQuality = FilterQuality.Low,
        )
    }
}

private const val CELL = 106
