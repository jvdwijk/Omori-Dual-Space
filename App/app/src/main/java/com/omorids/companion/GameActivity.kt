package com.omorids.companion

import android.app.AlertDialog
import android.hardware.display.DisplayManager
import android.os.Bundle
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.compose.ui.platform.ComposeView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/**
 * The game, full screen on the display this activity was launched on (the Thor's top
 * screen), plus the companion as a Presentation on the other display. With one screen the
 * companion is a panel over / beside the game instead (OneScreen.kt).
 */
class GameActivity : ComponentActivity() {
    private val pad = ThorPad()
    private lateinit var omorids: OmoriDsBridge
    private var webView: GameWebView? = null
    private var companion: CompanionPresentation? = null
    /** The player's OMORI folder, for SteamPresence's catch-up of offline unlocks. */
    private var gameDir: String? = null
    /** Dialogue backlog open on the 2nd screen (Select toggles it, its close button shuts it). */
    private val backlogOpen = kotlinx.coroutines.flow.MutableStateFlow(false)

    /** One screen only: where the panel goes, its state and its view, on top of the game. */
    private var oneScreen: OneScreenLayout? = null
    private val panel = PanelState()
    private var panelView: ComposeView? = null
    private lateinit var root: FrameLayout
    private lateinit var badge: TextView

    companion object {
        @Volatile private var current: GameActivity? = null
        /** The game is open (the setup screen won't restore saves under it). */
        val running get() = current != null
        /** A suspended game the player can go back to (not one that is closing). */
        val resumable get() = current?.isFinishing == false
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        current = this
        pad.onSelect = ::onSelect
        // L2: camera zoom, next level (omorids-zoom: 1× → 1.5× → 2×).
        pad.onL2 = { webView?.evaluateJavascript("window.omorids && omorids.cycleZoom && omorids.cycleZoom()", null) }
        val prefs = Prefs(this)
        val gameDir = prefs.gameDir
        val key = prefs.key
        if (gameDir == null || key == null) {
            finish()
            return
        }
        this.gameDir = gameDir

        // "2×" badge, top-right corner: sits in the sidebar next to the 4:3 game image.
        badge = TextView(this).apply {
            text = "2×"
            textSize = 22f
            setTextColor(android.graphics.Color.WHITE)
            // The game's own font, like the rest of the screen (player, 2026-12-06).
            typeface = runCatching {
                java.io.File(gameDir, "fonts/OMORI_GAME2.ttf").takeIf { it.isFile }
                    ?.let { android.graphics.Typeface.createFromFile(it) }
            }.getOrNull() ?: android.graphics.Typeface.DEFAULT_BOLD
            setPadding(28, 10, 28, 10)
            background = android.graphics.drawable.GradientDrawable().apply {
                cornerRadius = 24f
                setColor(0xAA000000.toInt())
            }
            visibility = View.GONE
            // Tap: next speed tier, 1.5× → 2× → 3× → 4× → 1.5× (omorids.nextFastSpeed).
            setOnClickListener { v ->
                v.animate().scaleX(0.85f).scaleY(0.85f).setDuration(70).withEndAction {
                    v.animate().scaleX(1f).scaleY(1f).setDuration(110).start()
                }.start()
                webView?.evaluateJavascript("window.omorids && omorids.nextFastSpeed && omorids.nextFastSpeed()", null)
            }
        }
        omorids = OmoriDsBridge(
            pad,
            onQuit = { runOnUiThread { finishAndRemoveTask() } },
            onSpeed = { speed ->
                runOnUiThread {
                    badge.text = (if (speed % 1.0 == 0.0) speed.toInt().toString() else speed.toString()) + "×"
                    badge.visibility = if (speed > 1.0) View.VISIBLE else View.GONE
                }
            },
            onRumble = ::rumble,
            sidebarInfo = ::sidebarInfo,
            achievements = { lang -> AchievementList.json(gameDir, lang) },
        )
        // Before the page starts: it asks once while loading.
        if (companionDisplay() == null) oneScreen = oneScreenLayout()
        omorids.oneScreenMode = oneScreen?.mode ?: 0
        SteamAccount.init(this)
        GameAssets.init(gameDir)
        val nwcompat = NwCompatBridge(gameDir, filesDir.path, key, BuildConfig.VERSION_NAME)
        val view = GameWebView(this, gameDir, nwcompat, omorids)
        webView = view
        root = FrameLayout(this).apply {
            setBackgroundColor(android.graphics.Color.BLACK)
            addView(view, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            addView(badge, FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.END,
            ).apply { setMargins(0, 32, 40, 0) })
        }
        setContentView(root)
        hideSystemBars()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = confirmQuit()
        })

        view.start()
    }

    // ── Controller ────────────────────────────────────────────────────────
    // Caught here, before the WebView: otherwise Android turns unhandled pad buttons into
    // Back / focus navigation (the stock port's "B opens a menu, A opens a numpad").

    override fun dispatchKeyEvent(event: KeyEvent): Boolean =
        pad.onKey(event) || super.dispatchKeyEvent(event)

    override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean =
        pad.onMotion(event) || super.dispatchGenericMotionEvent(event)

    // ── Lifecycle ─────────────────────────────────────────────────────────

    /** When the game came on screen (elapsedRealtime), 0 while paused: for Prefs.playMs. */
    private var shownSince = 0L

    override fun onResume() {
        super.onResume()
        shownSince = android.os.SystemClock.elapsedRealtime()
        hideSystemBars()
        webView?.onResume()
        webView?.evaluateJavascript("window.nw && nw.Window.get().dispatchEvent(new Event('restore'));", null)
        showCompanion()
        // In-game on Steam while the game is on screen; once online, send deeds unlocked offline.
        gameDir?.let { dir ->
            SteamPresence.start(onOnline = {
                val local = SteamSync.localAchievements(dir)
                if (local.any { it !in SteamAccount.state.value.onSteam }) SteamAccount.sync(local)
            })
        }
    }

    override fun onPause() {
        if (shownSince > 0) {
            val prefs = Prefs(this)
            prefs.playMs += android.os.SystemClock.elapsedRealtime() - shownSince
            shownSince = 0
        }
        pad.reset()
        SteamPresence.stop()
        webView?.evaluateJavascript("window.nw && nw.Window.get().dispatchEvent(new Event('minimize'));", null)
        webView?.onPause()
        companion?.dismiss()
        companion = null
        super.onPause()
    }

    override fun onDestroy() {
        // A game still closing must not clear the flag of a newly started one.
        if (current === this) current = null
        webView?.let {
            (it.parent as? ViewGroup)?.removeView(it)
            it.destroy()
        }
        webView = null
        super.onDestroy()
    }

    /** The display for the companion, null on a device with one screen. */
    private fun companionDisplay(): android.view.Display? {
        val myDisplay = display?.displayId
        return getSystemService(DisplayManager::class.java)
            .getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION)
            .firstOrNull { it.displayId != myDisplay }
    }

    private fun oneScreenLayout(): OneScreenLayout {
        val b = windowManager.currentWindowMetrics.bounds
        return OneScreenLayout.of(maxOf(b.width(), b.height()), minOf(b.width(), b.height()))
    }

    /** Select: the backlog on the 2nd screen. One screen: the panel, or beside a battle the backlog in it. */
    private fun onSelect() {
        val one = oneScreen
        val s = omorids.state.value
        when {
            one == null || (one.beside && s.battle != null) -> backlogOpen.value = !backlogOpen.value
            s.battle != null || onMap(s) -> panel.toggle()
        }
    }

    private fun showCompanion() {
        if (companion != null) return
        val target = companionDisplay()
        val one = if (target == null) oneScreen ?: oneScreenLayout() else null
        if (one != oneScreen) {
            // A 2nd screen came or went while the game was away.
            oneScreen = one
            backlogOpen.value = false
            omorids.oneScreenMode = one?.mode ?: 0
            webView?.evaluateJavascript("window.omorids && omorids.setOneScreen && omorids.setOneScreen(${omorids.oneScreenMode})", null)
        }
        if (one == null) removePanel() else if (panelView != null) return
        // Taps on the companion's battle buttons go into the page (main thread, like the game).
        // -1 = BACK (the game's cancel, same as B), -2 = A on the victory text.
        val onCommand: (Int) -> Unit = { i ->
            val js = when {
                i == -2 -> "omorids.tapOk()"
                i < 0 -> "omorids.tapBack()"
                else -> "omorids.tapCommand($i)"
            }
            webView?.evaluateJavascript("window.omorids && $js", null)
        }
        // Gear on PARTY: preview a choice, or equip it (the game checks it is allowed now).
        val onGear: (GearAction) -> Unit = { g ->
            val fn = if (g.equip) "equip" else "previewEquip"
            webView?.evaluateJavascript("window.omorids && omorids.$fn(${g.actorId}, ${g.slot}, ${org.json.JSONObject.quote(g.kind)}, ${g.id})", null)
        }
        // A SNACK used from PARTY on the 2nd screen (the game checks it can be used now).
        val onUseSnack: (Int, Int) -> Unit = { item, actor ->
            webView?.evaluateJavascript("window.omorids && omorids.useSnack($item, $actor)", null)
        }
        // Tap on a logged quest: MARI says her line for it on the top screen (when the player is free).
        // SCREEN_PREFIX + "quest" / "foes" instead opens MARI's advice / FOE FACTS! on the top screen.
        val onQuestLine: (String) -> Unit = { id ->
            val js = if (id.startsWith(SCREEN_PREFIX)) "omorids.openGameScreen(${org.json.JSONObject.quote(id.removePrefix(SCREEN_PREFIX))})"
            else "omorids.playQuestLine(${org.json.JSONObject.quote(id)})"
            webView?.evaluateJavascript("window.omorids && $js", null)
        }
        // Is the companion's BATTLE page on screen? If not, the game shows its own battle
        // buttons on the top screen again (omorids/12-battle-commands.js).
        val onBattleVisible: (Boolean) -> Unit = { v ->
            webView?.evaluateJavascript("window.omorids && omorids.setCompanionBattleVisible && omorids.setCompanionBattleVisible($v)", null)
        }
        // Tap on a target while the game asks for one ("enemy" / "actor" + index), or "swap" =
        // the game's own enemies ↔ friends switch, "list" + row = a SKILL / SNACK / TOY, "chain" +
        // direction (0 up, 1 right, 2 down, 3 left) = a follow-up while the game waits for one.
        val onTarget: (String, Int) -> Unit = { kind, i ->
            val js = when (kind) {
                "swap" -> "omorids.swapTargets()"
                "list" -> "omorids.tapListItem($i)"
                "chain" -> "omorids.chainTap($i)"
                else -> "omorids.tapTarget(${org.json.JSONObject.quote(kind)}, $i)"
            }
            webView?.evaluateJavascript("window.omorids && $js", null)
        }
        if (target == null) {
            if (one != null) addPanel(one) {
                CompanionScreen(omorids.state, omorids.map, onCommand, onQuestLine, backlogOpen, onUseSnack, onGear, onBattleVisible, omorids.picture, onTarget, omorids.animation, omorids.encounter, omorids.hits, panel.tab)
            }
            return
        }
        companion = CompanionPresentation(this, target, omorids.state, omorids.map, onCommand, onQuestLine, backlogOpen, onUseSnack, onGear, onBattleVisible, omorids.picture, onTarget, omorids.animation, omorids.encounter, omorids.hits).also { it.show() }
    }

    private fun addPanel(one: OneScreenLayout, content: @androidx.compose.runtime.Composable () -> Unit) {
        val view = ComposeView(this)
        view.setContent {
            OneScreenCompanion(
                one, omorids.state, panel,
                onShift = { game, side ->
                    webView?.translationX = -game
                    badge.translationX = -side
                },
                onBattleEnd = { backlogOpen.value = false },
                content = content,
            )
        }
        // Swipes at the panel's edge are ours, not Android's Back (as in CompanionPresentation).
        view.addOnLayoutChangeListener { v, l, t, r, b, _, _, _, _ ->
            val edge = (48 * v.resources.displayMetrics.density).toInt()
            v.systemGestureExclusionRects = listOf(android.graphics.Rect(r - l - edge, 0, r - l, b - t))
        }
        panelView = view
        // Under the speed badge, which stays in the panel's corner during a battle.
        root.addView(view, root.indexOfChild(badge), ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }

    private fun removePanel() {
        root.removeView(panelView ?: return)
        panelView = null
        webView?.translationX = 0f
        badge.translationX = 0f
    }

    /**
     * One pulse on the Thor's motor (Android's default vibrator: amplitude control, checked with
     * dumpsys vibrator_manager). The Odin controller has no motor of its own. Game usage, so the
     * system's media vibration intensity applies.
     */
    private val vibrator by lazy {
        getSystemService(android.os.VibratorManager::class.java)?.defaultVibrator
    }
    private val rumbleAttrs = android.media.AudioAttributes.Builder()
        .setUsage(android.media.AudioAttributes.USAGE_GAME)
        .build()

    private fun rumble(ms: Int, amplitude: Int) {
        val v = vibrator ?: return
        if (!v.hasVibrator()) return
        val amp = if (v.hasAmplitudeControl()) amplitude else android.os.VibrationEffect.DEFAULT_AMPLITUDE
        @Suppress("DEPRECATION")
        v.vibrate(android.os.VibrationEffect.createOneShot(ms.toLong(), amp), rumbleAttrs)
    }

    /** Sidebar clock (omorids/03-sidebars.js): battery % + charging, and the system's 12/24 h choice. */
    private fun sidebarInfo(): String {
        val bm = getSystemService(android.os.BatteryManager::class.java)
        val pct = bm?.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: -1
        val charging = bm?.isCharging ?: false
        val h24 = android.text.format.DateFormat.is24HourFormat(this)
        return org.json.JSONObject().put("pct", pct).put("charging", charging).put("h24", h24).toString()
    }

    private fun confirmQuit() {
        AlertDialog.Builder(this)
            .setTitle("Quit OMORI?")
            .setMessage("Unsaved progress is lost.")
            .setPositiveButton("Quit") { _, _ -> finishAndRemoveTask() }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun hideSystemBars() {
        WindowCompat.getInsetsController(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }
}
