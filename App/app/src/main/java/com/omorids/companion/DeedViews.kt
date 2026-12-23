package com.omorids.companion

import android.graphics.BitmapFactory
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

/** The deed selected in the title screen's DEEDS panel (omorids/18-achievements.js), shown large here. */
data class Deed(val name: String, val desc: String, val icon: String, val status: String, val unlocked: Boolean)

/**
 * A deed the game just unlocked (omorids/18-achievements.js). [steam]: 0 = goes to Steam when the player is
 * back on the setup screen, 1 = already on the Steam account, 2 = not signed in to Steam.
 */
data class DeedUnlock(val seq: Int, val name: String, val desc: String, val icon: String, val steam: Int)

/** A Steam achievement icon from the app's cache (fetched once from Steam if missing). */
@Composable
fun rememberDeedIcon(file: String): ImageBitmap? {
    val img by produceState<ImageBitmap?>(null, file) {
        value = if (file.isEmpty()) null else withContext(Dispatchers.IO) {
            runCatching { AchievementList.icon(file)?.let { BitmapFactory.decodeFile(it.path)?.asImageBitmap() } }.getOrNull()
        }
    }
    return img
}

@Composable
private fun DeedIcon(file: String, size: Dp, dim: Boolean = false) {
    val img = rememberDeedIcon(file)
    Canvas(Modifier.size(size)) {
        val bmp = img
        if (bmp == null) {
            drawRect(Color(0x33FFFFFF))
            return@Canvas
        }
        drawImage(
            bmp,
            srcOffset = IntOffset.Zero,
            srcSize = IntSize(bmp.width, bmp.height),
            dstSize = IntSize(this.size.width.toInt(), this.size.height.toInt()),
            alpha = if (dim) 0.7f else 1f,
            filterQuality = FilterQuality.None, // pixel art: keep it crisp
        )
    }
}

/** DEEDS is open on the top screen: the selected deed, large. */
@Composable
fun DeedScreen(d: Deed) {
    val skin = LocalSkin.current
    Box(Modifier.fillMaxSize().background(Color.Black).padding(24.dp), contentAlignment = Alignment.Center) {
        GameWindow(Modifier.fillMaxWidth(), padding = 20.dp) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                DeedIcon(d.icon, 192.dp, dim = !d.unlocked)
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(d.name, color = skin.text, fontSize = 30.sp)
                    Text(d.desc, color = skin.text, fontSize = 20.sp)
                    Text(d.status, color = skin.dim, fontSize = 16.sp)
                }
            }
        }
    }
}

/**
 * A card that drops in from the top for a few seconds when the game unlocks a deed, over
 * whatever the 2nd screen shows. One per [DeedUnlock.seq].
 */
@Composable
fun DeedUnlockCard(u: DeedUnlock) {
    var visible by remember { mutableStateOf(false) }
    LaunchedEffect(u.seq) {
        visible = true
        delay(5500)
        visible = false
    }
    val skin = LocalSkin.current
    Box(Modifier.fillMaxSize().padding(top = 16.dp), contentAlignment = Alignment.TopCenter) {
        AnimatedVisibility(
            visible = visible,
            enter = slideInVertically(tween(320)) { -it } + fadeIn(tween(320)),
            exit = slideOutVertically(tween(260)) { -it } + fadeOut(tween(260)),
        ) {
            GameWindow(Modifier.fillMaxWidth().padding(horizontal = 20.dp), padding = 14.dp) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    DeedIcon(u.icon, 72.dp)
                    Spacer(Modifier.width(16.dp))
                    Column {
                        Text("DEED UNLOCKED", color = skin.dim, fontSize = 14.sp)
                        Text(u.name, color = skin.text, fontSize = 24.sp)
                        Text(u.desc, color = skin.text, fontSize = 16.sp)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            when (u.steam) {
                                0 -> "Goes to your Steam account when you're back in the app's menu."
                                1 -> "Already on your Steam account."
                                else -> "Sign in with Steam in the app to send it to your account."
                            },
                            color = skin.dim, fontSize = 13.sp, textAlign = TextAlign.Start,
                        )
                    }
                }
            }
        }
    }
}
