package com.omorids.companion

import android.webkit.JavascriptInterface
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject

/** Raw game state pushed by omorids.js. The app decides what to show. */
data class GameState(
    val scene: String? = null,
    val mapId: Int = 0,
    val world: Int = 0,
    val inBattle: Boolean = false,
    val message: Boolean = false,
    val battle: Battle? = null,
    val updates: Long = 0,
)

/** family: "happy" | "sad" | "angry" | "afraid"; tier 1–3. */
data class Emotion(val id: Int, val name: String, val family: String, val tier: Int)

/** Multipliers from the battler's traits (1.0 = unchanged). */
data class Rates(val atk: Double, val def: Double, val agi: Double, val luk: Double)

/** Basic-attack damage multipliers, from the game's own Game_Action.calcElementRate. */
data class Matchup(val enemyIndex: Int, val dealt: Double, val taken: Double)

data class PartyMember(
    val actorId: Int,
    val name: String,
    val dead: Boolean,
    val emotion: Emotion?,
    val rates: Rates,
    val skillsSealed: Boolean,
    val vs: List<Matchup>,
)

data class Enemy(val index: Int, val name: String, val emotion: Emotion?)

data class Battle(
    val energy: Int,
    val actingActorId: Int,
    val party: List<PartyMember>,
    val enemies: List<Enemy>,
)

/** Exposed to JS as `window.omoridsNative`. Called on the WebView's JS bridge thread. */
class OmoriDsBridge(
    private val pad: ThorPad,
    private val onQuit: () -> Unit,
    private val onSpeed: (Double) -> Unit,
) {
    /** The speed the game actually runs at (1 while a minigame / QTE forces it down). */
    @JavascriptInterface
    fun speedApplied(speed: Double) = onSpeed(speed)

    private val _state = MutableStateFlow(GameState())
    val state: StateFlow<GameState> = _state

    @JavascriptInterface
    fun padState(): String = pad.state()

    /** The game asked to exit (title screen "Quit", or the in-game quit option). */
    @JavascriptInterface
    fun quit() = onQuit()

    @JavascriptInterface
    fun push(json: String) {
        val o = try { JSONObject(json) } catch (e: Exception) { return }
        _state.value = GameState(
            scene = o.optString("scene").ifEmpty { null },
            mapId = o.optInt("mapId"),
            world = o.optInt("world"),
            inBattle = o.optBoolean("inBattle"),
            message = o.optBoolean("message"),
            battle = o.optJSONObject("battle")?.let(::parseBattle),
            updates = _state.value.updates + 1,
        )
    }

    private fun parseBattle(b: JSONObject) = Battle(
        energy = b.optInt("energy"),
        actingActorId = b.optInt("actingActorId"),
        party = b.optJSONArray("party").objects().map { p ->
            PartyMember(
                actorId = p.optInt("actorId"),
                name = p.optString("name"),
                dead = p.optBoolean("dead"),
                emotion = p.optJSONObject("emotion")?.let(::parseEmotion),
                rates = p.optJSONObject("rates").let { r ->
                    Rates(
                        atk = r?.optDouble("atk", 1.0) ?: 1.0,
                        def = r?.optDouble("def", 1.0) ?: 1.0,
                        agi = r?.optDouble("agi", 1.0) ?: 1.0,
                        luk = r?.optDouble("luk", 1.0) ?: 1.0,
                    )
                },
                skillsSealed = p.optBoolean("skillsSealed"),
                vs = p.optJSONArray("vs").objects().map { m ->
                    Matchup(m.optInt("enemyIndex"), m.optDouble("out", 1.0), m.optDouble("in", 1.0))
                },
            )
        },
        enemies = b.optJSONArray("enemies").objects().map { e ->
            Enemy(e.optInt("index"), e.optString("name"), e.optJSONObject("emotion")?.let(::parseEmotion))
        },
    )

    private fun parseEmotion(e: JSONObject) =
        Emotion(e.optInt("id"), e.optString("name"), e.optString("family"), e.optInt("tier"))

    private fun JSONArray?.objects(): List<JSONObject> =
        if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }
}
