package com.omorids.companion

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Frames a card stays up after its animation ends (game frames at 60/s). */
private const val LINGER_FRAMES = 18f

/**
 * Attack and skill effects (omorids/15-battle-visuals.js): every battle animation the game plays on a battler
 * also plays here, on a small card with that foe's sprite or that friend's face. Hits on several
 * targets at once (a group attack) show side by side, at most four. A card goes once its
 * animation is over.
 */
@Composable
fun HitOverlay(hits: List<BattleAnim>, battle: Battle?) {
    if (hits.isEmpty() || battle == null) return
    var now by remember { mutableLongStateOf(System.nanoTime()) }
    LaunchedEffect(hits) {
        while (true) {
            withFrameNanos { }
            now = System.nanoTime()
            if (hits.none { alive(it, now) }) break
        }
    }
    // Newest hit per target, oldest target first, so cards keep their place while hits land.
    val active = hits.filter { alive(it, now) }
        .groupBy { it.target to (if (it.target == "actor") it.targetActor else it.targetIndex) }
        .map { (_, list) -> list.last() }
        .takeLast(4)
    if (active.isEmpty()) return
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterHorizontally),
        ) {
            for (a in active) key(a.target, a.targetIndex, a.targetActor) { HitCard(a, battle) }
        }
    }
}

private fun alive(a: BattleAnim, now: Long): Boolean {
    val age = (now - a.receivedAt) / 1e9f * 60f * a.speed
    return age < a.lengthFrames + LINGER_FRAMES
}

@Composable
private fun HitCard(a: BattleAnim, battle: Battle) {
    val enemy = if (a.target == "enemy") battle.enemies.firstOrNull { it.index == a.targetIndex } else null
    val member = if (a.target == "actor") battle.party.firstOrNull { it.actorId == a.targetActor } else null
    val shape = RoundedCornerShape(10.dp)
    Column(
        Modifier
            .background(Color(0xE6000000), shape)
            .border(2.dp, Color.White, shape)
            .padding(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.size(150.dp), contentAlignment = Alignment.Center) {
            when {
                enemy != null -> EnemySprite(enemy.art, Modifier.fillMaxSize())
                member != null -> FaceSprite(member.face, Modifier.fillMaxSize())
            }
            key(a.seq) { BattleAnimOverlay(a, onCard = true) }
        }
        val name = enemy?.name ?: member?.name ?: ""
        if (name.isNotEmpty()) Text(
            name, color = Color.White, fontSize = 18.sp, textAlign = TextAlign.Center,
            modifier = Modifier.padding(top = 4.dp),
        )
    }
}
