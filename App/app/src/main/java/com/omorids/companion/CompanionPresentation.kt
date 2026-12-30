package com.omorids.companion

import android.app.Presentation
import androidx.compose.ui.graphics.drawscope.rotate
import android.graphics.Rect
import android.os.Bundle
import android.view.Display
import android.view.KeyCharacterMap
import android.view.KeyEvent
import android.view.MotionEvent
import androidx.activity.ComponentActivity
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import kotlinx.coroutines.delay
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
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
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
    private val hits: StateFlow<List<BattleAnim>>,
) : Presentation(activity, display) {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val view = ComposeView(context).apply {
            setViewTreeLifecycleOwner(activity)
            setViewTreeSavedStateRegistryOwner(activity)
            setContent { CompanionScreen(state, map, onCommand, onQuestLine, backlogOpen, onUseSnack, onGear, onBattleVisible, picture, onTarget, battleAnim, encounter, hits) }
        }
        // Swipes that start at the far left / right edge are ours, not Android's back gesture.
        // Stock Android honours only the bottom 200 dp of each edge; the rest needs its
        // system_gesture_exclusion_limit_dp raised.
        view.addOnLayoutChangeListener { v, l, t, r, b, _, _, _, _ ->
            val edge = (48 * v.resources.displayMetrics.density).toInt()
            val w = r - l
            val h = b - t
            v.systemGestureExclusionRects = listOf(Rect(0, 0, edge, h), Rect(w - edge, 0, w, h))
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

/** The window art that fits where the player is. */
internal fun companionSkin(s: GameState): Skin =
    // OMORI alone at night, dark rooms: the black-and-white windows, like the top screen.
    if (s.spook == "dark") Skin.BLACK else Skin.forWorld(s.world)

/**
 * [oneScreenTab]: only set in the panel over the game (OneScreen.kt), which comes and goes while
 * its tab stays. Shows just the travel tabs, the battle pages and the backlog then; what mirrors
 * the game's picture (effects, transitions) or fills an idle 2nd screen (logo, status, deeds,
 * dimming) is left out: the game itself is right there.
 */
@Composable
internal fun CompanionScreen(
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
    hitsFlow: StateFlow<List<BattleAnim>>,
    oneScreenTab: androidx.compose.runtime.MutableState<TravelTab>? = null,
) {
    val oneScreen = oneScreenTab != null
    val s by stateFlow.collectAsState()
    val animation by animationFlow.collectAsState()
    val encounter by encounterFlow.collectAsState()
    val hits by hitsFlow.collectAsState()
    val picture by pictureFlow.collectAsState()
    val map by mapFlow.collectAsState()
    val backlogOpen by backlogFlow.collectAsState()
    // Kept across battles, so you come back to the panel you left.
    val ownTab = remember { mutableStateOf(TravelTab.MAP) }
    var tab by (oneScreenTab ?: ownTab)
    // Context switch: the screen follows what the player is doing.
    val battle = s.battle
    // Story scenes (omorids/16-story.js): the running dialogue, closed by hand → a cutscene falls back
    // to the logo, a long conversation to the normal screen, until the next scene/conversation.
    var storyClosed by remember { mutableStateOf(false) }
    val storyActive = s.storyKind != 0
    LaunchedEffect(storyActive) { if (storyActive) storyClosed = false }
    val storyShow = if (s.storyView == 2 && storyClosed) (if (s.storyKind == 1) 1 else 0) else s.storyView
    // A shop opens ITEMS as SHOP by itself (player's pick C, 2026-12-22) and goes back to the
    // tab you were on when it closes. The shopkeeper's event is still running behind the shop
    // screen, so the shop wins over STORY.
    val shopOpen = s.shop != null && s.player != null && s.mapId > 0
    var tabBeforeShop by remember { mutableStateOf<TravelTab?>(null) }
    LaunchedEffect(shopOpen) {
        if (oneScreen) return@LaunchedEffect
        if (shopOpen) {
            if (tab != TravelTab.ITEMS) tabBeforeShop = tab
            tab = TravelTab.ITEMS
        } else {
            tabBeforeShop?.let { if (tab == TravelTab.ITEMS) tab = it }
            tabBeforeShop = null
        }
    }
    val context = when {
        backlogOpen -> Ctx.BACKLOG
        battle != null -> Ctx.BATTLE
        shopOpen || oneScreen -> Ctx.TRAVEL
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
    // (One screen: not the title's empty state, while the panel slides away.)
    if (context == Ctx.TRAVEL && (!oneScreen || s.player != null)) lastTravel = s
    var lastDeed by remember { mutableStateOf(s.deed) }
    if (s.deed != null) lastDeed = s.deed
    // Battle buttons are on this screen only while its BATTLE page is showing (omorids/12-battle-commands.js).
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
        LocalSkin provides companionSkin(s),
    ) {
    ProvideTextStyle(LocalTextStyle.current.copy(fontFamily = font)) {
        // OPTIONS → SYSTEM → DIM WHEN IDLE: no activity for that many minutes → this screen goes
        // dark (black overlay; the Thor's 2nd screen is AMOLED, so black pixels are off). Activity =
        // a touch here or playing the game (any button, s.activeAt). Not in battle or the backlog,
        // where the player uses it. A new context (battle, story, deed) wakes it too; a touch wakes
        // it without reaching the button underneath.
        var lastTouch by remember { mutableStateOf(System.currentTimeMillis()) }
        var now by remember { mutableStateOf(System.currentTimeMillis()) }
        LaunchedEffect(s.dimIdle) {
            while (s.dimIdle > 0) { now = System.currentTimeMillis(); delay(1000) }
        }
        LaunchedEffect(context, s.deedUnlock?.seq) { lastTouch = System.currentTimeMillis() }
        val dimmed = !oneScreen && s.dimIdle > 0 && context != Ctx.BATTLE && context != Ctx.BACKLOG &&
            now - maxOf(lastTouch, s.activeAt) > s.dimIdle * 60_000L
        val dimAlpha by animateFloatAsState(if (dimmed) DIM_ALPHA else 0f, tween(if (dimmed) 1500 else 200), label = "dim")
        // Fade the colours out over 1.5 s instead of snapping to grey (player, 2026-12-20).
        val mute by animateFloatAsState(if (s.spook == "field") 1f else 0f, tween(1500), label = "mute")
        Box(
            Modifier.fillMaxSize().muted(mute).pointerInput(dimmed) {
                awaitPointerEventScope {
                    while (true) {
                        val e = awaitPointerEvent(PointerEventPass.Initial)
                        lastTouch = System.currentTimeMillis()
                        now = lastTouch
                        if (dimmed) e.changes.forEach { it.consume() }
                    }
                }
            },
        ) {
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
        if (oneScreen) return@Box
        // A deed just unlocked: a card over whatever shows (the game sends it for 8 s only).
        val u = s.deedUnlock
        if (u != null) androidx.compose.runtime.key(u.seq) { DeedUnlockCard(u) }
        // A big battle animation (RELEASE ENERGY…) plays here too, over the battle screen.
        val p = picture
        if (p != null && context == Ctx.BATTLE) BattlePictureOverlay(p)
        // RELEASE ENERGY's hits (a mirrored battle animation), over the battle screen.
        val a = animation
        if (a != null && context == Ctx.BATTLE) androidx.compose.runtime.key(a.seq) { BattleAnimOverlay(a) }
        // Attack and skill effects on target cards (omorids/15-battle-visuals.js).
        if (context == Ctx.BATTLE) HitOverlay(hits, lastBattle)
        // The game's battle encounter transition (omorids/15-battle-visuals.js), over everything.
        EncounterOverlay(encounter, context == Ctx.BATTLE)
        if (dimAlpha > 0f) Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = dimAlpha)))
        }
    }
    }
}

/**
 * OMORI alone at night on open maps (player, 2026-12-20: "subtle like the night house"): the whole
 * screen drawn through a colour filter, 35% saturation and 85% brightness.
 */
private fun Modifier.muted(amount: Float): Modifier = if (amount <= 0f) this else drawWithContent {
    val f = mutedFilter(amount)
    drawIntoCanvas { c ->
        c.saveLayer(
            androidx.compose.ui.geometry.Rect(androidx.compose.ui.geometry.Offset.Zero, size),
            androidx.compose.ui.graphics.Paint().apply { colorFilter = f },
        )
    }
    drawContent()
    drawIntoCanvas { it.restore() }
}

/** amount 0 = full colour, 1 = 35% saturation and 85% brightness; in between while it fades. */
private fun mutedFilter(amount: Float): androidx.compose.ui.graphics.ColorFilter {
    if (amount >= 1f) return MUTED
    val b = 1f - 0.15f * amount
    return androidx.compose.ui.graphics.ColorFilter.colorMatrix(
        androidx.compose.ui.graphics.ColorMatrix().apply {
            setToSaturation(1f - 0.65f * amount)
            timesAssign(
                androidx.compose.ui.graphics.ColorMatrix(
                    floatArrayOf(
                        b, 0f, 0f, 0f, 0f,
                        0f, b, 0f, 0f, 0f,
                        0f, 0f, b, 0f, 0f,
                        0f, 0f, 0f, 1f, 0f,
                    ),
                ),
            )
        },
    )
}

private val MUTED = androidx.compose.ui.graphics.ColorFilter.colorMatrix(
    androidx.compose.ui.graphics.ColorMatrix().apply {
        setToSaturation(0.35f)
        timesAssign(
            androidx.compose.ui.graphics.ColorMatrix(
                floatArrayOf(
                    0.85f, 0f, 0f, 0f, 0f,
                    0f, 0.85f, 0f, 0f, 0f,
                    0f, 0f, 0.85f, 0f, 0f,
                    0f, 0f, 0f, 1f, 0f,
                ),
            ),
        )
    },
)

/** DIM WHEN IDLE: how dark the screen gets (not fully black, so it still looks on). */
private const val DIM_ALPHA = 0.85f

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
    // Fear effects (hands on the stairs…) end without a black hold: the map just comes back.
    if (e != null) hold = if (e.fear) 0f else e.dark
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
    if (e != null) for (p in e.pics) androidx.compose.runtime.key(p.path) { EncounterPicture(p, stretch = e.fear) }
}

/**
 * One mirrored picture on the 640×480 stage. Encounters cover the panel (crop the sides);
 * fear effects stretch the stage to the panel instead, so hands framing the game's edges sit
 * on our edges too (player, 2026-12-05). [EncounterPic.frame] = the current cell of a
 * frame-animated picture; [EncounterPic.wobble] = drawn in strips that sway, in place of the
 * game's displacement filter.
 */
@Composable
private fun EncounterPicture(p: EncounterPic, stretch: Boolean) {
    val img = rememberGameImage(p.path)
    var t by remember { androidx.compose.runtime.mutableFloatStateOf(0f) }
    if (p.wobble) LaunchedEffect(Unit) {
        val start = System.nanoTime()
        while (true) androidx.compose.runtime.withFrameNanos { t = (it - start) / 1e9f }
    }
    androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
        val sheet = img ?: return@Canvas
        val sx: Float
        val sy: Float
        if (stretch) { sx = size.width / 640f; sy = size.height / 480f } else { sx = maxOf(size.width / 640f, size.height / 480f); sy = sx }
        val offX = (size.width - 640f * sx) / 2f
        val offY = (size.height - 480f * sy) / 2f
        val f = p.frame
        val fx = f?.get(0) ?: 0
        val fy = f?.get(1) ?: 0
        val fw = (f?.get(2) ?: sheet.width).coerceAtMost(sheet.width - fx)
        val fh = (f?.get(3) ?: sheet.height).coerceAtMost(sheet.height - fy)
        if (fw <= 0 || fh <= 0) return@Canvas
        val w = fw * p.sx / 100f * sx
        val h = fh * p.sy / 100f * sy
        var x = offX + p.x * sx
        var y = offY + p.y * sy
        if (p.origin == 1) { x -= w / 2; y -= h / 2 }
        val alpha = (p.opacity / 255f).coerceIn(0f, 1f)
        if (!p.wobble) {
            drawImage(
                sheet,
                srcOffset = androidx.compose.ui.unit.IntOffset(fx, fy),
                srcSize = androidx.compose.ui.unit.IntSize(fw, fh),
                dstOffset = androidx.compose.ui.unit.IntOffset(x.toInt(), y.toInt()),
                dstSize = androidx.compose.ui.unit.IntSize(w.toInt(), h.toInt()),
                alpha = alpha,
                filterQuality = androidx.compose.ui.graphics.FilterQuality.None,
            )
            return@Canvas
        }
        // Sway: horizontal strips shifted by two slow sine waves running down the picture, so
        // the fingers ripple and stretch like the game's displacement filter.
        val strips = 40
        val amp = 7f * sx
        for (i in 0 until strips) {
            val s0 = fy + fh * i / strips
            val s1 = fy + fh * (i + 1) / strips
            if (s1 <= s0) continue
            val v = i.toFloat() / strips
            val dx = amp * (kotlin.math.sin(6.2832f * (t / 1.7f + v * 1.3f)) * 0.7f +
                kotlin.math.sin(6.2832f * (t / 0.9f - v * 2.9f)) * 0.3f)
            val d0 = y + h * (s0 - fy) / fh
            val d1 = y + h * (s1 - fy) / fh
            drawImage(
                sheet,
                srcOffset = androidx.compose.ui.unit.IntOffset(fx, s0),
                srcSize = androidx.compose.ui.unit.IntSize(fw, s1 - s0),
                dstOffset = androidx.compose.ui.unit.IntOffset((x + dx).toInt(), d0.toInt()),
                dstSize = androidx.compose.ui.unit.IntSize(w.toInt(), (d1.toInt() - d0.toInt()).coerceAtLeast(1)),
                alpha = alpha,
                filterQuality = androidx.compose.ui.graphics.FilterQuality.None,
            )
        }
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
internal fun OmoriLogo(
    modifier: Modifier,
    widthFraction: Float = 0.62f,
    alive: Boolean = false,
    fallback: @Composable () -> Unit = {},
) {
    val title = rememberGameImage("img/pictures/OMO_TITLE_BS")
    val bulb = rememberGameImage("img/pictures/OMO_BULB_BS")
    val string = rememberGameImage("img/pictures/OMO_STRING_BS")
    // alive (launcher): the bulb sways a little on its string and now and then flickers. Both
    // go by the wall clock, so the two screens' logos move and flicker together.
    var now by remember { androidx.compose.runtime.mutableLongStateOf(0L) }
    if (alive) LaunchedEffect(Unit) {
        // ~30 fps: plenty for a slow sway. withFrame so it also stops while the launcher is hidden.
        while (true) {
            androidx.compose.runtime.withFrameMillis { now = System.currentTimeMillis() }
            kotlinx.coroutines.delay(25)
        }
    }
    Box(modifier, contentAlignment = Alignment.Center) {
        if (title == null || bulb == null) {
            fallback()
            return@Box
        }
        val bulbAlpha = if (alive) bulbFlicker(now) else 0.85f
        val sway = if (alive) (0.45 * kotlin.math.sin(now * 2 * Math.PI / 6400.0)).toFloat() else 0f
        androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
            val s = size.width * widthFraction / title.width
            val x0 = (size.width - title.width * s) / 2
            val y0 = (size.height - title.height * s) / 2
            val bx = x0 + 120 * s
            val by = y0 - 2 * s
            fun draw(img: androidx.compose.ui.graphics.ImageBitmap, x: Float, y: Float, w: Float, h: Float, alpha: Float = 0.85f) = drawImage(
                img,
                srcOffset = androidx.compose.ui.unit.IntOffset.Zero,
                srcSize = androidx.compose.ui.unit.IntSize(img.width, img.height),
                dstOffset = androidx.compose.ui.unit.IntOffset(x.toInt(), y.toInt()),
                dstSize = androidx.compose.ui.unit.IntSize(w.toInt().coerceAtLeast(1), h.toInt().coerceAtLeast(1)),
                alpha = alpha,
                filterQuality = androidx.compose.ui.graphics.FilterQuality.Medium,
            )
            // The string: from the top of the screen down to where it meets the bulb (the game
            // stretches it to 300 px with its bottom at y 18 of the logo).
            // String and bulb swing round the string's top.
            val pivot = androidx.compose.ui.geometry.Offset(bx + (string?.width ?: bulb.width) * s / 2, 0f)
            rotate(sway, pivot) {
                if (string != null) draw(string, bx, 0f, string.width * s, y0 + 18 * s)
                draw(bulb, bx, by, bulb.width * s, bulb.height * s, bulbAlpha)
            }
            draw(title, x0, y0, title.width * s, title.height * s)
        }
    }
}

/**
 * The bulb's brightness at wall-clock [now]: steady 0.85, and in about half of each 7 s window
 * one short flicker (dip, catch, dip, slow return) at a time picked from that window's seed.
 */
private fun bulbFlicker(now: Long): Float {
    val window = 7000L
    val bucket = now / window
    val r = java.util.Random(bucket * 7919 + 17)
    if (r.nextFloat() > 0.5f) return 0.85f
    val start = bucket * window + 800 + (r.nextFloat() * 4500).toLong()
    val d = now - start
    return when {
        d < 0 -> 0.85f
        d < 70 -> 0.3f
        d < 150 -> 0.8f
        d < 240 -> 0.22f
        d < 640 -> 0.22f + (d - 240) / 400f * 0.63f
        else -> 0.85f
    }
}

internal const val GAME_FONT_SCALE = 1.35f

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
