package com.omorids.companion

import android.app.Presentation
import android.os.Bundle
import android.view.Display
import android.view.KeyCharacterMap
import android.view.KeyEvent
import android.view.MotionEvent
import androidx.activity.ComponentActivity
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.togetherWith
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import kotlinx.coroutines.flow.StateFlow

/**
 * The bottom screen. Owned by GameActivity, so it lives exactly as long as the game is in
 * the foreground. Switches by context: battle → BattleScreen, on a map → TravelingScreen.
 */
class CompanionPresentation(
    private val activity: ComponentActivity,
    display: Display,
    private val state: StateFlow<GameState>,
    private val map: StateFlow<MapLayout?>,
    private val onCommand: (Int) -> Unit,
    private val onQuestLine: (String) -> Unit,
    private val backlogOpen: kotlinx.coroutines.flow.MutableStateFlow<Boolean>,
    private val onUseSnack: (Int, Int) -> Unit,
    private val onGear: (GearAction) -> Unit,
    private val onBattleVisible: (Boolean) -> Unit,
    private val picture: StateFlow<BattlePicture?>,
    private val onTarget: (String, Int) -> Unit,
    private val battleAnim: StateFlow<BattleAnim?>,
    private val encounter: StateFlow<Encounter?>,
) : Presentation(activity, display) {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val view = ComposeView(context).apply {
            setViewTreeLifecycleOwner(activity)
            setViewTreeSavedStateRegistryOwner(activity)
            setContent { CompanionScreen(state, map, onCommand, onQuestLine, backlogOpen, onUseSnack, onGear, onBattleVisible, picture, onTarget, battleAnim, encounter) }
        }
        setContentView(view)
    }

    // Touching the bottom screen moves Android's input focus to this display. Hand the
    // controller (and Back) to the game activity so it keeps working after a tap here.
    // Exception: the system back *gesture* (a swipe from this screen's edge, delivered as a
    // virtual-keyboard BACK) is dropped — forwarded, it opened the "Quit OMORI?" dialog while
    // the player was only swiping between companion tabs.
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK && event.deviceId == KeyCharacterMap.VIRTUAL_KEYBOARD) return true
        return activity.dispatchKeyEvent(event)
    }

    override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean =
        activity.dispatchGenericMotionEvent(event) || super.dispatchGenericMotionEvent(event)
}

@Composable
private fun CompanionScreen(
    stateFlow: StateFlow<GameState>,
    mapFlow: StateFlow<MapLayout?>,
    onCommand: (Int) -> Unit,
    onQuestLine: (String) -> Unit,
    backlogFlow: kotlinx.coroutines.flow.MutableStateFlow<Boolean>,
    onUseSnack: (Int, Int) -> Unit,
    onGear: (GearAction) -> Unit,
    onBattleVisible: (Boolean) -> Unit,
    pictureFlow: StateFlow<BattlePicture?>,
    onTarget: (String, Int) -> Unit,
    animationFlow: StateFlow<BattleAnim?>,
    encounterFlow: StateFlow<Encounter?>,
) {
    val s by stateFlow.collectAsState()
    val animation by animationFlow.collectAsState()
    val encounter by encounterFlow.collectAsState()
    val picture by pictureFlow.collectAsState()
    val map by mapFlow.collectAsState()
    val backlogOpen by backlogFlow.collectAsState()
    // Kept across battles, so you come back to the panel you left.
    var tab by remember { mutableStateOf(TravelTab.MAP) }
    // Context switch: the screen follows what the player is doing.
    val battle = s.battle
    // Story scenes (omorids.js 3l): the running dialogue, closed by hand → a cutscene falls back
    // to the logo, a long conversation to the normal screen, until the next scene/conversation.
    var storyClosed by remember { mutableStateOf(false) }
    val storyActive = s.storyKind != 0
    LaunchedEffect(storyActive) { if (storyActive) storyClosed = false }
    val storyShow = if (s.storyView == 2 && storyClosed) (if (s.storyKind == 1) 1 else 0) else s.storyView
    val context = when {
        backlogOpen -> Ctx.BACKLOG
        battle != null -> Ctx.BATTLE
        storyShow != 0 -> Ctx.STORY
        s.deed != null -> Ctx.DEEDS
        s.player != null && s.mapId > 0 -> Ctx.TRAVEL
        else -> Ctx.STATUS
    }
    // The last data of each context, so a screen animating away keeps drawing what it showed
    // (a battle that just ended has no battle data any more).
    var lastBattle by remember { mutableStateOf(battle) }
    if (battle != null) lastBattle = battle
    var lastTravel by remember { mutableStateOf(s) }
    if (context == Ctx.TRAVEL) lastTravel = s
    var lastDeed by remember { mutableStateOf(s.deed) }
    if (s.deed != null) lastDeed = s.deed
    // Battle buttons are on this screen only while its BATTLE page is showing (omorids.js 3b3).
    var battlePage by remember { mutableStateOf(true) }
    val buttonsHere = context == Ctx.BATTLE && battlePage
    LaunchedEffect(buttonsHere, context) {
        // Outside battles nothing reads it; report true so the default is restored.
        onBattleVisible(buttonsHere || context != Ctx.BATTLE && context != Ctx.BACKLOG)
    }
    // The game's own font (OMORI_GAME2.ttf from the player's game folder) for everything here.
    val font = GameAssets.font ?: FontFamily.Default
    // OMORI_GAME2 draws much smaller than Roboto at the same size: scale all text up with it.
    val d = LocalDensity.current
    val scale = if (GameAssets.font != null) GAME_FONT_SCALE else 1f
    CompositionLocalProvider(
        LocalDensity provides Density(d.density, d.fontScale * scale),
        LocalSkin provides Skin.forWorld(s.world),
    ) {
    ProvideTextStyle(LocalTextStyle.current.copy(fontFamily = font)) {
        // Behind the switcher: during a cross-fade both screens are half transparent, and the
        // Presentation window's own (white) background flashed through on SELECT. Same backdrop
        // as the screens, so a switch between two backdrop screens shows no change at all.
        Box(Modifier.fillMaxSize().worldBackdrop())
        AnimatedContent(
            targetState = context,
            transitionSpec = {
                // Into a battle: the battle screen grows in a little, like the game's battle
                // intro; everything else cross-fades.
                if (targetState == Ctx.BATTLE && initialState == Ctx.TRAVEL) {
                    (fadeIn(tween(260)) + scaleIn(tween(260), initialScale = 0.92f)) togetherWith fadeOut(tween(180))
                } else if (targetState == Ctx.STORY || initialState == Ctx.STORY) {
                    // Story scenes: a slow, quiet fade both ways.
                    fadeIn(tween(700)) togetherWith fadeOut(tween(500))
                } else {
                    fadeIn(tween(220)) togetherWith fadeOut(tween(180))
                }
            },
            label = "context",
        ) { c ->
            when (c) {
                // Select opens the backlog over whatever the screen shows.
                Ctx.BACKLOG -> BacklogScreen(s.backlog) { backlogFlow.value = false }
                Ctx.BATTLE -> lastBattle?.let { BattleScreen(it, onCommand, { page -> battlePage = page }, onTarget) }
                Ctx.TRAVEL -> TravelingScreen(lastTravel, map, tab, { tab = it }, onQuestLine, onUseSnack, onGear)
                Ctx.STORY -> androidx.compose.animation.Crossfade(
                    targetState = storyShow == 2,
                    animationSpec = tween(400),
                    label = "story",
                ) { dialogue ->
                    if (dialogue) BacklogScreen(s.backlog) { storyClosed = true } else StoryScreen()
                }
                Ctx.DEEDS -> lastDeed?.let { DeedScreen(it) }
                Ctx.STATUS -> StatusScreen(s)
            }
        }
        // A deed just unlocked: a card over whatever shows (the game sends it for 8 s only).
        val u = s.deedUnlock
        if (u != null) androidx.compose.runtime.key(u.seq) { DeedUnlockCard(u) }
        // A big battle animation (RELEASE ENERGY…) plays here too, over the battle screen.
        val p = picture
        if (p != null && context == Ctx.BATTLE) BattlePictureOverlay(p)
        // RELEASE ENERGY's hits (a mirrored battle animation), over the battle screen.
        val a = animation
        if (a != null && context == Ctx.BATTLE) androidx.compose.runtime.key(a.seq) { BattleAnimOverlay(a) }
        // The game's battle encounter transition (omorids.js 3n), over everything.
        EncounterOverlay(encounter, context == Ctx.BATTLE)
    }
    }
}

/**
 * The battle encounter transition, mirrored: the game's screen tone as black, then its
 * transition pictures (e.g. bt_general, a dithered black curtain sliding up) from the player's
 * img/pictures at the game's position, scaled so the 640×480 game screen covers the panel.
 * When the game is done with them the screen is black; it stays black here until the battle
 * screen is showing, then fades out like the game's own fade-in (or after 3 s, if the
 * encounter was called off).
 */
@Composable
private fun EncounterOverlay(e: Encounter?, inBattle: Boolean) {
    // The black the encounter ended on, carried over in composition itself: the game erases its
    // picture ~120 ms before the battle scene starts (screen still toned black), and an effect
    // only runs a frame later, so the map flashed through for one frame (player, 2026-12-03).
    var hold by remember { mutableStateOf(0f) }
    if (e != null) hold = e.dark
    val fade = remember { androidx.compose.animation.core.Animatable(0f) }
    LaunchedEffect(e == null, inBattle) {
        if (e != null) return@LaunchedEffect
        val start = maxOf(hold, fade.value)
        if (start <= 0f) return@LaunchedEffect
        if (!inBattle) kotlinx.coroutines.delay(3000)
        fade.snapTo(start)
        hold = 0f
        fade.animateTo(0f, tween(450))
    }
    val black = if (e != null) e.dark else maxOf(hold, fade.value)
    if (black > 0f) androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) { drawRect(Color.Black, alpha = black) }
    if (e != null) for (p in e.pics) androidx.compose.runtime.key(p.path) { EncounterPicture(p) }
}

@Composable
private fun EncounterPicture(p: EncounterPic) {
    val img = rememberGameImage(p.path)
    androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
        val sheet = img ?: return@Canvas
        // Cover the panel with the 640×480 game screen (crops the sides, never letterboxes).
        val s = maxOf(size.width / 640f, size.height / 480f)
        val offX = (size.width - 640f * s) / 2f
        val offY = (size.height - 480f * s) / 2f
        val w = sheet.width * p.sx / 100f * s
        val h = sheet.height * p.sy / 100f * s
        var x = offX + p.x * s
        var y = offY + p.y * s
        if (p.origin == 1) { x -= w / 2; y -= h / 2 }
        drawImage(
            sheet,
            dstOffset = androidx.compose.ui.unit.IntOffset(x.toInt(), y.toInt()),
            dstSize = androidx.compose.ui.unit.IntSize(w.toInt(), h.toInt()),
            alpha = (p.opacity / 255f).coerceIn(0f, 1f),
            filterQuality = androidx.compose.ui.graphics.FilterQuality.None,
        )
    }
}

/**
 * The game's current frame of a full-screen battle picture, from the player's own
 * img/pictures, at the game's opacity, over a dimmed battle screen. Fit to the width (4:3).
 */
@Composable
private fun BattlePictureOverlay(p: BattlePicture) {
    val img = rememberGameImage(p.path)
    val a = (p.opacity / 255f).coerceIn(0f, 1f)
    androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
        drawRect(Color.Black, alpha = a * 0.85f)
        val sheet = img ?: return@Canvas
        if (p.w <= 0 || p.h <= 0 || p.x + p.w > sheet.width || p.y + p.h > sheet.height) return@Canvas
        val scale = minOf(size.width / p.w, size.height / p.h)
        val dw = (p.w * scale).toInt()
        val dh = (p.h * scale).toInt()
        drawImage(
            sheet,
            srcOffset = androidx.compose.ui.unit.IntOffset(p.x, p.y),
            srcSize = androidx.compose.ui.unit.IntSize(p.w, p.h),
            dstOffset = androidx.compose.ui.unit.IntOffset(((size.width - dw) / 2).toInt(), ((size.height - dh) / 2).toInt()),
            dstSize = androidx.compose.ui.unit.IntSize(dw, dh),
            alpha = a,
            filterQuality = androidx.compose.ui.graphics.FilterQuality.Low,
        )
    }
}

private enum class Ctx { STATUS, TRAVEL, STORY, BATTLE, BACKLOG, DEEDS }

/**
 * During story scenes: nothing but OMORI's title logo on black, so the 2nd screen doesn't pull
 * the eye away from the scene. Put together like the game's title screen (Omori Title
 * Screen.js createTitleText): the lettering OMO_TITLE_BS has a gap for the second O, which is
 * the light bulb OMO_BULB_BS at (120, −2) of the logo, hanging on OMO_STRING_BS from above —
 * here from the top of the screen. All from the game's atlas in the player's folder; our name
 * in text if they can't be loaded.
 */
@Composable
private fun StoryScreen() {
    Box(Modifier.fillMaxSize().background(Color.Black), contentAlignment = Alignment.Center) {
        OmoriLogo(Modifier.fillMaxSize()) {
            Text("OMORI DUAL SPACE", color = Color(0x99FFFFFF), fontSize = 26.sp)
        }
    }
}

/**
 * OMORI's title logo as the title screen builds it (lettering + bulb as the second O, on its
 * string from the top of this area), centred, [widthFraction] of the width. [fallback] while the
 * pieces can't be loaded (no game art yet). Also used by the setup screen.
 */
@Composable
internal fun OmoriLogo(modifier: Modifier, widthFraction: Float = 0.62f, fallback: @Composable () -> Unit = {}) {
    val title = rememberGameImage("img/pictures/OMO_TITLE_BS")
    val bulb = rememberGameImage("img/pictures/OMO_BULB_BS")
    val string = rememberGameImage("img/pictures/OMO_STRING_BS")
    Box(modifier, contentAlignment = Alignment.Center) {
        if (title == null || bulb == null) {
            fallback()
            return@Box
        }
        androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
            val s = size.width * widthFraction / title.width
            val x0 = (size.width - title.width * s) / 2
            val y0 = (size.height - title.height * s) / 2
            val bx = x0 + 120 * s
            val by = y0 - 2 * s
            fun draw(img: androidx.compose.ui.graphics.ImageBitmap, x: Float, y: Float, w: Float, h: Float) = drawImage(
                img,
                srcOffset = androidx.compose.ui.unit.IntOffset.Zero,
                srcSize = androidx.compose.ui.unit.IntSize(img.width, img.height),
                dstOffset = androidx.compose.ui.unit.IntOffset(x.toInt(), y.toInt()),
                dstSize = androidx.compose.ui.unit.IntSize(w.toInt().coerceAtLeast(1), h.toInt().coerceAtLeast(1)),
                alpha = 0.85f,
                filterQuality = androidx.compose.ui.graphics.FilterQuality.Medium,
            )
            // The string: from the top of the screen down to where it meets the bulb (the game
            // stretches it to 300 px with its bottom at y 18 of the logo).
            if (string != null) draw(string, bx, 0f, string.width * s, y0 + 18 * s)
            draw(bulb, bx, by, bulb.width * s, bulb.height * s)
            draw(title, x0, y0, title.width * s, title.height * s)
        }
    }
}

private const val GAME_FONT_SCALE = 1.35f

/** Quiet screen outside maps and battles (start-up, title, save screen): one game window. */
@Composable
private fun StatusScreen(s: GameState) {
    val skin = LocalSkin.current
    val line = when {
        s.updates == 0L -> "Waiting for OMORI…"
        s.scene == "Scene_OmoriTitleScreen" -> "Load a save to begin."
        s.scene == "Scene_OmoriFile" -> "Choosing a save…"
        else -> "Loading…"
    }
    Box(Modifier.fillMaxSize().background(Color.Black).padding(32.dp), contentAlignment = Alignment.Center) {
        GameWindow(padding = 24.dp) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("OMORI DUAL SPACE", color = skin.text, fontSize = 30.sp)
                Text(line, color = skin.dim, fontSize = 18.sp)
            }
        }
    }
}
