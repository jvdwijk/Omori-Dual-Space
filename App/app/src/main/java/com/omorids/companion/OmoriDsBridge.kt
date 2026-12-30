package com.omorids.companion

import android.webkit.JavascriptInterface
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject

/** Raw game state pushed by our patches (assets/omorids/). The app decides what to show. */
data class GameState(
    val scene: String? = null,
    val mapId: Int = 0,
    val world: Int = 0,
    val inBattle: Boolean = false,
    val message: Boolean = false,
    val battle: Battle? = null,
    // Traveling (present whenever a map is loaded and no battle runs)
    val player: Pair<Int, Int>? = null,
    /** RPG Maker direction the player faces: 2 down, 4 left, 6 right, 8 up. */
    val playerDir: Int = 2,
    val markers: List<Marker> = emptyList(),
    /** Exit signs on the room map in Faraway Town (omorids.exits, 22-town.js). */
    val exits: List<MapExit> = emptyList(),
    val quests: List<Quest> = emptyList(),
    /** Faraway Town errands (omorids/21-errands.js), empty elsewhere. */
    val errands: List<Errand> = emptyList(),
    /** Faraway Town's TOWN map (omorids/22-town.js), null outside town. */
    val town: Town? = null,
    /** False until the player has seen OMORI's quest log (via MARI), unless the option shows unlogged quests. */
    val questLog: Boolean = false,
    /** MARI's quest menu texts (header, INCOMPLETE, COMPLETE), from the game's language data. */
    val questMenu: QuestMenuText? = null,
    /** A logged quest's MARI line can play now (on the map, nothing else running). */
    val canTalk: Boolean = false,
    /** OPTIONS → SYSTEM → DIM WHEN IDLE: minutes without a touch before this screen dims (0 = off). */
    val dimIdle: Int = 0,
    /** When the player last pressed anything in the game (ms, 10 s steps): activity for DIM WHEN IDLE. */
    val activeAt: Long = 0,
    val party: List<Member> = emptyList(),
    /** Clams. */
    val gold: Int = 0,
    /** The game would show its clam counter now, and the CLAMS option moved it here. */
    val clamsUp: Boolean = false,
    /** Last dialogue lines, oldest first (backlog on Select). */
    val backlog: List<BacklogLine> = emptyList(),
    /** FOE FACTS! journal, only once the player owns it (item 128). */
    val foes: FoeFacts? = null,
    /** SNACKs usable from the menu right now, in the game's list order. */
    val snacks: List<Snack> = emptyList(),
    /** A snack can be used now (on the map, nothing else running). */
    val canUseItems: Boolean = false,
    /** The bag as OMORI's item menu splits it (omorids.inventory). */
    val inventory: List<ItemPocket> = emptyList(),
    /** The shop screen that's open now, else null (omorids.shop). */
    val shop: Shop? = null,
    /** Result of the last snack used from the 2nd screen; [UseResult.seq] grows per use. */
    val lastUse: UseResult? = null,
    /** Per party member: weapon / charm slots with what can go in them. */
    val gear: List<MemberGear> = emptyList(),
    /** Stat preview for the gear choice last asked for (omorids.previewEquip). */
    val equipPreview: EquipPreview? = null,
    /** Faraway day card; null outside Faraway (omorids.farawayDay). */
    val day: FarawayDay? = null,
    /** The player is in White Space: no map on the 2nd screen. */
    val whiteSpace: Boolean = false,
    /** omorids/10-mood.js: "" normal, "night" (night homes), "stairs" (FEAR OF HEIGHTS). */
    val mood: String = "",
    /** How far down the stairs Sunny is, 0..1 (mood "stairs"). */
    val moodDepth: Float = 0f,
    /** omorids.spook: "" normal, "field" / "dark" while OMORI is alone at night in Headspace. */
    val spook: String = "",
    /** Black letter vision (switch 1129): the map holds the room OMORI was in, static swells. */
    val vision: Boolean = false,
    /** omorids/16-story.js: 0 none, 1 cutscene, 2 long dialogue. */
    val storyKind: Int = 0,
    /** What to show for it, after the CUTSCENES / LONG DIALOGUE options: 0 normal, 1 logo, 2 dialogue. */
    val storyView: Int = 0,
    /** The deed selected in the title's DEEDS panel while it's open (omorids/18-achievements.js), else null. */
    val deed: Deed? = null,
    /** The last deed the game unlocked; a new [DeedUnlock.seq] = show the card. */
    val deedUnlock: DeedUnlock? = null,
    val updates: Long = 0,
)

/** chapter: the save menu's chapter text, live ("THREE DAYS LEFT..."). phase: DAY, SUNSET or NIGHT. */
/** day: 1 (THREE DAYS LEFT) … 4 (MOVING DAY), 0 when there is no calendar to show. */
data class FarawayDay(val chapter: String, val phase: String, val day: Int = 0)

/**
 * An RPG Maker battle animation as the game has it ($dataAnimations): per frame a list of cells
 * [pattern, x, y, scale %, rotation °, mirror, opacity, blend]; pattern < 100 → sheet1, else
 * sheet2 (192-px cells, 5 per row). One animation frame per [rate] game frames.
 */
data class BattleAnim(
    val seq: Int, val sheet1: String, val sheet2: String, val position: Int, val rate: Int,
    val delay: Int, val mirror: Boolean, val speed: Float, val frames: List<List<FloatArray>>,
    val flashes: List<AnimFlash>,
    /** System.nanoTime() when it arrived: playback counts from here, so it never replays. */
    val receivedAt: Long = System.nanoTime(),
    /** Who it plays on (omorids/15-battle-visuals.js): "enemy" (troop [targetIndex]) / "actor" ([targetActor]); "" = full screen. */
    val target: String = "",
    val targetIndex: Int = -1,
    val targetActor: Int = 0,
) {
    /** Game frames from arrival to the end of the animation (its delay included). */
    val lengthFrames: Float get() = delay + frames.size * rate.toFloat()
}
/** A screen flash at [frame]: RGBA (A = strength 0–255), fading over [duration] game frames. */
data class AnimFlash(val frame: Int, val color: IntArray, val duration: Int)

/** One frame of a full-screen battle picture: image path, source rect, opacity 0–255. */
/** A battle-encounter transition picture in game coordinates (640×480); origin 1 = centre. */
data class EncounterPic(
    val path: String, val x: Int, val y: Int, val origin: Int, val sx: Float, val sy: Float, val opacity: Int,
    /** Current cell [x, y, w, h] of a frame-animated picture, or null for the whole image. */
    val frame: List<Int>? = null,
    /** Sway it (the game runs it through a displacement filter). */
    val wobble: Boolean = false,
)
/** dark: how black the game's screen tone is, 0..1. */
data class Encounter(val pics: List<EncounterPic>, val dark: Float, val fear: Boolean = false)

data class BattlePicture(val path: String, val x: Int, val y: Int, val w: Int, val h: Int, val opacity: Int)

/** kind: "save", "shop", "npc", "pet" or "obj" (see omorids.markerKind). label: tap name tag, "" for none. */
data class Marker(val x: Int, val y: Int, val kind: String, val label: String = "", val id: Int = 0)

/**
 * Fog-of-war map rows: ' ' = not seen yet, '#' = blocked, '.' = walkable. On maps made of
 * separate rooms only the player's room is sent ([room] >= 0), cropped; player and markers
 * come relative to it.
 */
data class MapLayout(val id: Int, val name: String, val w: Int, val h: Int, val rows: List<String>, val room: Int = -1)

/**
 * text: \u0002…\u0003 marks the game's highlighted words.
 * pending: started (start switch ON) but not logged by MARI yet; shown only when the
 * "UNLOGGED QUESTS" option is SHOW. Pending quests have no text.
 */
/** A message face: img/faces/<sheet>, 106 px cells, 4 per row, cell [index] (Window_Base.drawFace). */
data class MessageFace(val sheet: String, val index: Int)

/** One dialogue line as the game showed it; [id] grows by one per line. */
/** conv: the event run (conversation) it came from; the backlog draws a divider where it changes. */
data class BacklogLine(val id: Int, val speaker: String, val text: String, val face: MessageFace?, val conv: Int = 0)

/** One journal entry, as the game's FOE FACTS! shows it once the foe has been met. */
data class Foe(val id: Int, val name: String, val text: String, val art: EnemyArt?, val bg: String?)

/** [total] = all entries in the journal; [foes] = the ones met so far, in the journal's order. */
data class FoeFacts(val total: Int, val foes: List<Foe>)

/** A SNACK as the game's item menu lists it; [all] = works on the whole party. */
data class Snack(val id: Int, val name: String, val count: Int, val text: String, val icon: ItemIcon?, val all: Boolean)

/** An item in the bag (ITEMS tab), as OMORI's item menu lists it. */
data class BagItem(val id: Int, val name: String, val count: Int, val text: String, val icon: ItemIcon?)

/** One item menu category (SNACKS / TOYS / IMPORTANT), [label] in the game's language. */
data class ItemPocket(val label: String, val items: List<BagItem>)

/** A row of an open shop's list: [kind] "i" item, "w" weapon, "a" charm; [have] = in the bag. */
data class ShopGood(val kind: String, val id: Int, val name: String, val icon: ItemIcon?, val text: String, val price: Int, val have: Int)

/** An open shop (omorids.shop): [sel] = the game's cursor row while its list is active, else -1. */
data class Shop(val buy: Boolean, val unit: String, val sel: Int, val goods: List<ShopGood>)

data class UseLine(val name: String, val hp: Int, val mp: Int)

/** [ok] false = the game refused (buzzer): nothing to heal, not usable now, … */
data class UseResult(val seq: Int, val item: String, val ok: Boolean, val results: List<UseLine>)

/** A weapon (kind "w") or charm ("a") as the equip menu lists it. */
data class GearItem(val kind: String, val id: Int, val name: String, val icon: ItemIcon?, val text: String, val count: Int)

/** One equip slot; [locked] = the game won't let it change; [options] = items that fit. */
data class GearSlot(val slot: Int, val label: String, val current: GearItem?, val locked: Boolean, val options: List<GearItem>)

data class MemberGear(val actorId: Int, val slots: List<GearSlot>)

data class StatChange(val name: String, val now: Int, val next: Int)

/** [key] = "<kind>:<id>", "none:0" for removing the item. */
data class EquipPreview(val actorId: Int, val slot: Int, val key: String, val stats: List<StatChange>)

data class QuestMenuText(val header: String, val open: String, val done: String)

/** An item icon cell: system sheet cut into cols × rows, cell [index] (Window_Base.drawItemIcon). */
data class ItemIcon(val sheet: String, val index: Int, val rows: Int, val cols: Int)

/**
 * updated: a newer quest replaces this one (omorids/08-quests.js loadQuestReplaces) but MARI hasn't logged it yet.
 * awaitingMari: done (complete = true) but MARI hasn't marked it yet (omorids.questsMariWouldComplete).
 */
data class Quest(val id: String, val name: String, val complete: Boolean, val pending: Boolean, val main: Boolean, val text: String, val updated: Boolean = false, val awaitingMari: Boolean = false)

/**
 * One Faraway errand: state "open", "missed" or "done"; text: its line for the step reached.
 * townPlace / townHouse: where its pin goes on the TOWN map (0 = none; house 0 = outside).
 */
/** [main]: today's main-story goal (omorids.STORY), shown first with a star. */
data class Errand(val id: String, val name: String, val place: String, val state: String, val text: String, val townPlace: Int = 0, val townHouse: Int = 0, val main: Boolean = false)

/**
 * The TOWN map: [here] = the place you're in (a map id, see TownPanel.kt), [house] = which of its
 * houses you're inside (1-based, 0 outside). Places you haven't been to aren't in [places].
 */
/** A road or door to another TOWN place, in room-map tiles; [name] "" until you've been there. */
data class MapExit(val x: Int, val y: Int, val name: String)

data class Town(val here: Int, val house: Int, val places: List<TownPlace>)
data class TownPlace(val id: Int, val name: String, val houses: List<TownHouse>)
/** A house on a street (or a shop): [name] is empty until you've been inside. */
data class TownHouse(val name: String, val seen: Boolean)

data class Skill(val name: String, val cost: Int)

/** Portrait: img/faces/<sheet>, 106 px frames, 3 per row, [row] follows the emotion. */
data class Face(val sheet: String, val row: Int)

data class Member(
    val actorId: Int,
    val name: String,
    val level: Int,
    val hp: Int, val mhp: Int, val mp: Int, val mmp: Int,
    val weapon: String?,
    val charm: String?,
    val weaponIcon: ItemIcon? = null,
    val charmIcon: ItemIcon? = null,
    val skills: List<Skill>,
    /** EXP progress in the current level, 0..1; -1 where the game hides LVL (Faraway). */
    val exp: Float = -1f,
    val atk: Int = 0, val def: Int = 0, val agi: Int = 0, val luk: Int = 0,
    val face: Face? = null,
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
    val face: Face? = null,
    /** Row in img/system/statelist (the game's emotion label). */
    val label: Int = 0,
    /** Tile in img/system/faceset_states (the photo background behind the face). */
    val back: Int = 0,
    val rates: Rates,
    val skillsSealed: Boolean,
    val vs: List<Matchup>,
)

/** An enemy's battle sprite sheet: frame w×h, motion row, frames per row. */
data class EnemyArt(val sheet: String, val w: Int, val h: Int, val row: Int, val frames: Int)

data class Enemy(
    val index: Int, val name: String, val emotion: Emotion?, val label: Int = 0, val art: EnemyArt? = null,
    /** What its emotion does to its stats (paramRate), null if not sent. */
    val rates: Rates? = null,
)

data class Command(val name: String, val enabled: Boolean)

/** The game's battle buttons while it waits for a command (option BATTLE BUTTONS = 2ND SCREEN). */
/** `sheet` holds one frame per command: `cols` across, `rows` down (frame i at column i % cols, row i / cols). */
data class Commands(val sheet: String, val cols: Int, val rows: Int, val index: Int, val items: List<Command>)

/** Sprite_StressBar: background frame (game px, can be fractional) + EKG line sheet row. */
data class EnergyBarArt(
    val bg: String, val fx: Float, val fy: Float, val fw: Float, val fh: Float,
    val line: String, val row: Int,
)

/**
 * kind "enemy" or "actor"; index = where the game's cursor is; items in the game's order.
 * Enemy items: enemy = troop index (→ Battle.enemies[].index), x = sprite x on the 640-px screen.
 * Actor items: i = battle status index, actorId.
 */
data class TargetPick(val kind: String, val index: Int, val canSwap: Boolean, val items: List<TargetItem>)
/** Actor items also carry col/row: the corner of their status box on the top screen. */
data class TargetItem(
    val i: Int, val enemy: Int = -1, val x: Int = 0, val visible: Boolean = true,
    val actorId: Int = 0, val dead: Boolean = false, val col: Int = 0, val row: Int = 0,
)

/** kind "skill" / "snacks" / "toys"; index = the game's cursor; cost -1 for items, count -1 for skills. */
data class ListPick(val kind: String, val index: Int, val items: List<ListItem>)
data class ListItem(val i: Int, val name: String, val cost: Int, val count: Int, val ok: Boolean, val desc: String)
/** picked = the direction the player chose ("" until then). */
data class ChainPick(val actorId: Int, val picked: String, val options: List<FollowUp>)

data class Battle(
    /** Player owns item 136 "EMOTION CHART". */
    val emotionChart: Boolean = false,
    val commands: Commands? = null,
    /** What B would cancel now ("skill", "item", "target", "command"), null = nothing. */
    val back: String? = null,
    /** Target picking (omorids.targetState), null while the game isn't asking for a target. */
    val target: TargetPick? = null,
    /** The game's SKILL / SNACK / TOY list while it's open (omorids.listState). */
    val list: ListPick? = null,
    /** Follow-ups while the game waits ~2 s for one after an ATTACK (omorids.chainState). */
    val chain: ChainPick? = null,
    val energy: Int,
    /** The game's energy bar art, only while the game shows its bar. */
    val energyBar: EnergyBarArt? = null,
    val actingActorId: Int,
    /** The acting member's skills and follow-ups (omorids.turnInfo), null at FIGHT/RUN. */
    val turn: TurnInfo? = null,
    /** Predicted turn order, fastest first (omorids.turnOrder). */
    val order: List<TurnSlot> = emptyList(),
    /** The victory text lines while the game's victory runs (omorids.victoryLines), else null. */
    val victory: List<String>? = null,
    val party: List<PartyMember>,
    val enemies: List<Enemy>,
)

/** ok = the game's canUse (enough JUICE, not sealed). */
data class TurnSkill(val name: String, val cost: Int, val ok: Boolean)
/** dir = the game's input (up / right / down / left); ready = the game's canUse (energy). */
data class FollowUp(val dir: String, val name: String, val cost: Int, val ready: Boolean, val icon: Int = -1)
data class TurnInfo(val skills: List<TurnSkill>, val followUps: List<FollowUp>)
/** kind "actor" (id = actorId) or "enemy" (id = troop index). */
data class TurnSlot(val kind: String, val id: Int, val speed: Int)

/** Exposed to JS as `window.omoridsNative`. Called on the WebView's JS bridge thread. */
class OmoriDsBridge(
    private val pad: ThorPad,
    private val onQuit: () -> Unit,
    private val onSpeed: (Double) -> Unit,
    private val onRumble: (ms: Int, amplitude: Int) -> Unit = { _, _ -> },
    private val sidebarInfo: () -> String = { "{}" },
    private val achievements: (String) -> String = { "{\"list\":[]}" },
) {
    private val _picture = MutableStateFlow<BattlePicture?>(null)
    /** A big battle animation the game is showing right now (omorids/15-battle-visuals.js), or null. */
    val picture: StateFlow<BattlePicture?> = _picture

    /** Called on every change (≤ once per game frame): JSON, or "" when there's none. */
    @JavascriptInterface
    fun battlePicture(json: String) {
        _picture.value = if (json.isBlank()) null else try {
            val o = JSONObject(json)
            BattlePicture(
                "img/pictures/" + o.getString("name"),
                o.optInt("x"), o.optInt("y"), o.optInt("w"), o.optInt("h"), o.optInt("opacity", 255),
            )
        } catch (e: Exception) { null }
    }

    private val _encounter = MutableStateFlow<Encounter?>(null)
    /** The battle encounter transition playing on the map right now (omorids/15-battle-visuals.js), or null. */
    val encounter: StateFlow<Encounter?> = _encounter

    @JavascriptInterface
    fun encounter(json: String) {
        _encounter.value = if (json.isBlank()) null else try {
            val o = JSONObject(json)
            val pa = o.optJSONArray("pics")
            Encounter(
                pics = List(pa?.length() ?: 0) { i ->
                    val p = pa!!.getJSONObject(i)
                    EncounterPic(
                        "img/pictures/" + p.getString("name"), p.optInt("x"), p.optInt("y"), p.optInt("origin"),
                        p.optDouble("sx", 100.0).toFloat(), p.optDouble("sy", 100.0).toFloat(), p.optInt("opacity", 255),
                        frame = p.optJSONArray("frame")?.takeIf { it.length() == 4 }?.let { a -> List(4) { a.optInt(it) } },
                        wobble = p.optBoolean("wobble"),
                    )
                },
                dark = o.optDouble("dark", 0.0).toFloat(),
                fear = o.optBoolean("fear"),
            )
        } catch (e: Exception) { null }
    }

    private val _animation = MutableStateFlow<BattleAnim?>(null)
    /** The last mirrored battle animation (omorids/15-battle-visuals.js); a new [BattleAnim.seq] = play it. */
    val animation: StateFlow<BattleAnim?> = _animation
    private var animSeq = 0

    @JavascriptInterface
    fun battleAnimation(json: String) {
        _animation.value = parseAnim(json) ?: return
    }

    private val _hits = MutableStateFlow<List<BattleAnim>>(emptyList())
    /** Attack / skill animations on single foes or friends (omorids/15-battle-visuals.js), newest last. */
    val hits: StateFlow<List<BattleAnim>> = _hits

    @JavascriptInterface
    fun battleHit(json: String) {
        val a = parseAnim(json) ?: return
        // Keep the last few seconds only; the overlay drops what has finished playing.
        val cutoff = System.nanoTime() - 6_000_000_000L
        _hits.value = (_hits.value.filter { it.receivedAt > cutoff } + a).takeLast(12)
    }

    private fun parseAnim(json: String): BattleAnim? {
        val o = try { JSONObject(json) } catch (e: Exception) { return null }
        val frames = o.optJSONArray("frames")?.let { fa ->
            List(fa.length()) { f ->
                val cells = fa.optJSONArray(f)
                List(cells?.length() ?: 0) { c ->
                    val cell = cells!!.optJSONArray(c)
                    FloatArray(8) { k -> cell?.optDouble(k, 0.0)?.toFloat() ?: 0f }
                }
            }
        } ?: return null
        return BattleAnim(
            seq = ++animSeq,
            sheet1 = o.optString("sheet1"), sheet2 = o.optString("sheet2"),
            position = o.optInt("position"), rate = o.optInt("rate", 4).coerceAtLeast(1),
            delay = o.optInt("delay"), mirror = o.optBoolean("mirror"),
            speed = o.optDouble("speed", 1.0).toFloat().coerceIn(0.25f, 8f),
            frames = frames,
            flashes = o.optJSONArray("flashes").objects().map { t ->
                val c = t.optJSONArray("color")
                AnimFlash(t.optInt("frame"), IntArray(4) { k -> c?.optInt(k) ?: 0 }, t.optInt("duration"))
            },
            target = o.optString("target"), targetIndex = o.optInt("index", -1), targetActor = o.optInt("actorId"),
        )
    }

    /** OMORI's achievement list + unlock state for the ACHIEVEMENTS screen (AchievementList). */
    @JavascriptInterface
    fun achievements(lang: String): String = achievements.invoke(lang)

    /** Battery + clock format for the sidebar clock (WebView has no Battery Status API). */
    @JavascriptInterface
    fun sidebarInfo(): String = sidebarInfo.invoke()

    /** The speed the game actually runs at (1 while a minigame / QTE forces it down). */
    @JavascriptInterface
    fun speedApplied(speed: Double) = onSpeed(speed)

    /** One rumble pulse from the game (omorids.rumble): length in ms, strength 1–255. */
    @JavascriptInterface
    fun rumble(ms: Int, amplitude: Int) = onRumble(ms.coerceIn(20, 1000), amplitude.coerceIn(1, 255))

    private val _state = MutableStateFlow(GameState())
    val state: StateFlow<GameState> = _state

    @JavascriptInterface
    fun padState(): String = pad.state()

    /** 0 = the companion has its own screen, else OneScreenLayout.mode. Set by GameActivity. */
    @Volatile var oneScreenMode = 0

    @JavascriptInterface
    fun oneScreen(): Int = oneScreenMode

    /** This app's version, shown under the game's version on the title screen. */
    @JavascriptInterface
    fun appVersion(): String = BuildConfig.VERSION_NAME

    /** The game asked to exit (title screen "Quit", or the in-game quit option). */
    @JavascriptInterface
    fun quit() = onQuit()

    /** RPG Maker image key ($dataSystem.encryptionKey) for GameAssets. */
    @JavascriptInterface
    fun setImageKey(hex: String) = GameAssets.setImageKey(hex)

    @JavascriptInterface
    fun setAtlas(json: String) = GameAssets.setAtlas(json)

    private val _map = MutableStateFlow<MapLayout?>(null)
    val map: StateFlow<MapLayout?> = _map

    @JavascriptInterface
    fun pushMap(json: String) {
        val o = try { JSONObject(json) } catch (e: Exception) { return }
        val rows = o.optJSONArray("rows") ?: return
        _map.value = MapLayout(
            id = o.optInt("id"),
            name = o.optString("name"),
            w = o.optInt("w"),
            h = o.optInt("h"),
            rows = (0 until rows.length()).map { rows.optString(it) },
            room = o.optInt("room", -1),
        )
    }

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
            player = o.optJSONArray("player")?.let { it.optInt(0) to it.optInt(1) },
            playerDir = o.optJSONArray("player")?.optInt(2, 2) ?: 2,
            markers = o.optJSONArray("markers").arrays().map { Marker(it.optInt(0), it.optInt(1), it.optString(2, "obj"), it.optString(3, ""), it.optInt(4)) },
            exits = o.optJSONArray("exits").arrays().map { MapExit(it.optInt(0), it.optInt(1), it.optString(2, "")) },
            quests = o.optJSONArray("quests").objects().map { q ->
                Quest(q.optString("id"), q.optString("name"), q.optBoolean("complete"), q.optBoolean("pending"), q.optBoolean("main"), q.optString("text"), q.optBoolean("updated"), q.optBoolean("awaitingMari"))
            },
            errands = o.optJSONArray("errands").objects().map { e ->
                val t = e.optJSONArray("town")
                Errand(e.optString("id"), e.optString("name"), e.optString("place"), e.optString("state", "open"), e.optString("text"), t?.optInt(0) ?: 0, t?.optInt(1) ?: 0, e.optBoolean("main"))
            },
            town = o.optJSONObject("town")?.let { t ->
                Town(t.optInt("here"), t.optInt("house"), t.optJSONArray("places").objects().map { p ->
                    TownPlace(p.optInt("id"), p.optString("name"), p.optJSONArray("houses").objects().map { h -> TownHouse(h.optString("name"), h.optBoolean("seen")) })
                })
            },
            questLog = o.optBoolean("questLog"),
            questMenu = o.optJSONObject("questMenu")?.let { QuestMenuText(it.optString("header"), it.optString("open"), it.optString("done")) },
            canTalk = o.optBoolean("canTalk"),
            dimIdle = o.optInt("dimIdle"),
            activeAt = o.optLong("activeAt"),
            snacks = o.optJSONArray("snacks").objects().map { n ->
                Snack(
                    id = n.optInt("id"), name = n.optString("name"), count = n.optInt("count"),
                    text = n.optString("text"), icon = n.optJSONObject("icon")?.let(::parseIcon), all = n.optBoolean("all"),
                )
            },
            canUseItems = o.optBoolean("canUseItems"),
            inventory = o.optJSONArray("inventory").objects().map { p ->
                ItemPocket(
                    p.optString("label"),
                    p.optJSONArray("items").objects().map { n ->
                        BagItem(n.optInt("id"), n.optString("name"), n.optInt("count"), n.optString("text"), n.optJSONObject("icon")?.let(::parseIcon))
                    },
                )
            },
            shop = o.optJSONObject("shop")?.let { sh ->
                Shop(
                    buy = sh.optBoolean("buy", true),
                    unit = sh.optString("unit"),
                    sel = sh.optInt("sel", -1),
                    goods = sh.optJSONArray("goods").objects().map { g ->
                        ShopGood(
                            g.optString("kind"), g.optInt("id"), g.optString("name"), g.optJSONObject("icon")?.let(::parseIcon),
                            g.optString("text"), g.optInt("price"), g.optInt("have"),
                        )
                    },
                )
            },
            gear = o.optJSONArray("gear").objects().map { g ->
                MemberGear(
                    actorId = g.optInt("actorId"),
                    slots = g.optJSONArray("slots").objects().map { sl ->
                        GearSlot(
                            slot = sl.optInt("slot"), label = sl.optString("label"),
                            current = sl.optJSONObject("current")?.let(::parseGearItem),
                            locked = sl.optBoolean("locked"),
                            options = sl.optJSONArray("options").objects().map(::parseGearItem),
                        )
                    },
                )
            },
            equipPreview = o.optJSONObject("equipPreview")?.let { e ->
                EquipPreview(
                    actorId = e.optInt("actorId"), slot = e.optInt("slot"), key = e.optString("key"),
                    stats = e.optJSONArray("stats").objects().map { st -> StatChange(st.optString("name"), st.optInt("now"), st.optInt("next")) },
                )
            },
            whiteSpace = o.optBoolean("whiteSpace"),
            storyKind = o.optInt("storyKind"),
            storyView = o.optInt("storyView"),
            mood = o.optJSONObject("mood")?.optString("kind").orEmpty(),
            moodDepth = o.optJSONObject("mood")?.optDouble("depth", 0.0)?.toFloat() ?: 0f,
            spook = o.optString("spook"),
            vision = o.optBoolean("vision"),
            deed = o.optJSONObject("deed")?.let { d ->
                Deed(d.optString("name"), d.optString("desc"), d.optString("icon"), d.optString("status"), d.optBoolean("unlocked"))
            },
            deedUnlock = o.optJSONObject("deedUnlock")?.let { u ->
                DeedUnlock(u.optInt("seq"), u.optString("name"), u.optString("desc"), u.optString("icon"), u.optInt("steam"))
            },
            day =o.optJSONObject("day")?.let { d -> FarawayDay(d.optString("chapter"), d.optString("phase"), d.optInt("day")) },
            lastUse = o.optJSONObject("lastUse")?.let { u ->
                UseResult(
                    seq = u.optInt("seq"), item = u.optString("item"), ok = u.optBoolean("ok"),
                    results = u.optJSONArray("results").objects().map { r -> UseLine(r.optString("name"), r.optInt("hp"), r.optInt("mp")) },
                )
            },
            foes = o.optJSONObject("foes")?.let { f ->
                FoeFacts(
                    total = f.optInt("total"),
                    foes = f.optJSONArray("foes").objects().map { e ->
                        Foe(
                            id = e.optInt("id"),
                            name = e.optString("name"),
                            text = e.optString("text"),
                            art = e.optJSONObject("art")?.let { a ->
                                EnemyArt(a.optString("sheet"), a.optInt("w"), a.optInt("h"), a.optInt("row"), a.optInt("frames", 1))
                            },
                            bg = e.optString("bg").takeIf { e.has("bg") && !e.isNull("bg") },
                        )
                    },
                )
            },
            backlog = o.optJSONArray("backlog").objects().map { l ->
                BacklogLine(
                    id = l.optInt("id"),
                    speaker = l.optString("speaker"),
                    text = l.optString("text"),
                    conv = l.optInt("conv"),
                    face = l.optJSONObject("face")?.let { MessageFace(it.optString("sheet"), it.optInt("index")) },
                )
            },
            gold = o.optInt("gold"),
            clamsUp = o.optBoolean("clamsUp"),
            party = o.optJSONArray("party").objects().map { m ->
                Member(
                    actorId = m.optInt("actorId"),
                    name = m.optString("name"),
                    level = m.optInt("level"),
                    hp = m.optInt("hp"), mhp = m.optInt("mhp"), mp = m.optInt("mp"), mmp = m.optInt("mmp"),
                    weapon = m.optString("weapon").takeIf { m.has("weapon") && !m.isNull("weapon") },
                    charm = m.optString("charm").takeIf { m.has("charm") && !m.isNull("charm") },
                    skills = m.optJSONArray("skills").objects().map { Skill(it.optString("name"), it.optInt("cost")) },
                    exp = m.optDouble("exp", -1.0).toFloat(),
                    atk = m.optInt("atk"), def = m.optInt("def"), agi = m.optInt("agi"), luk = m.optInt("luk"),
                    face = m.optJSONObject("face")?.let(::parseFace),
                    weaponIcon = m.optJSONObject("weaponIcon")?.let(::parseIcon),
                    charmIcon = m.optJSONObject("charmIcon")?.let(::parseIcon),
                )
            },
            updates = _state.value.updates + 1,
        )
    }

    private fun JSONArray?.arrays(): List<JSONArray> =
        if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONArray(it) }

    private fun parseIcon(o: JSONObject) = ItemIcon(
        o.optString("sheet"), o.optInt("index"), o.optInt("rows", 1).coerceAtLeast(1), o.optInt("cols", 1).coerceAtLeast(1),
    )

    private fun parseGearItem(o: JSONObject) = GearItem(
        o.optString("kind"), o.optInt("id"), o.optString("name"), o.optJSONObject("icon")?.let(::parseIcon),
        o.optString("text"), o.optInt("count"),
    )

    private fun parseBattle(b: JSONObject) = Battle(
        emotionChart = b.optBoolean("emotionChart"),
        back = if (b.isNull("back")) null else b.optString("back").ifEmpty { null },
        target = b.optJSONObject("target")?.let { t ->
            TargetPick(
                kind = t.optString("kind"), index = t.optInt("index"), canSwap = t.optBoolean("canSwap"),
                items = t.optJSONArray("items").objects().map { it ->
                    TargetItem(
                        i = it.optInt("i"), enemy = it.optInt("enemy", -1), x = it.optInt("x"),
                        visible = it.optBoolean("visible", true), actorId = it.optInt("actorId"), dead = it.optBoolean("dead"),
                        col = it.optInt("col"), row = it.optInt("row"),
                    )
                },
            )
        },
        commands = b.optJSONObject("commands")?.let { c ->
            Commands(
                sheet = c.optString("sheet"),
                cols = c.optInt("cols", 2).coerceAtLeast(1),
                rows = c.optInt("rows", 2).coerceAtLeast(1),
                index = c.optInt("index"),
                items = c.optJSONArray("items").objects().map { Command(it.optString("name"), it.optBoolean("enabled", true)) },
            )
        },
        energy = b.optInt("energy"),
        energyBar = b.optJSONObject("energyBar")?.let { e ->
            val f = e.optJSONArray("frame")
            EnergyBarArt(
                bg = e.optString("bg"),
                fx = f?.optDouble(0)?.toFloat() ?: 0f, fy = f?.optDouble(1)?.toFloat() ?: 0f,
                fw = f?.optDouble(2)?.toFloat() ?: 0f, fh = f?.optDouble(3)?.toFloat() ?: 0f,
                line = e.optString("line"),
                row = e.optInt("row"),
            )
        }?.takeIf { it.fw > 0f && it.fh > 0f },
        actingActorId = b.optInt("actingActorId"),
        turn = b.optJSONObject("turn")?.let { t ->
            TurnInfo(
                skills = t.optJSONArray("skills").objects().map { TurnSkill(it.optString("name"), it.optInt("cost"), it.optBoolean("ok")) },
                followUps = t.optJSONArray("followUps").objects().map {
                    FollowUp(it.optString("dir"), it.optString("name"), it.optInt("cost"), it.optBoolean("ready"))
                },
            )
        },
        order = b.optJSONArray("order").objects().map { TurnSlot(it.optString("kind"), it.optInt("id"), it.optInt("speed")) },
        list = b.optJSONObject("list")?.let { l ->
            ListPick(
                l.optString("kind"), l.optInt("index"),
                l.optJSONArray("items").objects().map {
                    ListItem(it.optInt("i"), it.optString("name"), it.optInt("cost", -1), it.optInt("count", -1), it.optBoolean("ok"), it.optString("desc"))
                },
            )
        },
        chain = b.optJSONObject("chain")?.let { c ->
            ChainPick(
                c.optInt("actorId"), c.optString("picked"),
                c.optJSONArray("options").objects().map { FollowUp(it.optString("dir"), it.optString("name"), it.optInt("cost"), it.optBoolean("ready"), it.optInt("icon", -1)) },
            )
        },
        victory = b.optJSONArray("victory")?.let { a -> (0 until a.length()).map { a.optString(it) } },
        party = b.optJSONArray("party").objects().map { p ->
            PartyMember(
                actorId = p.optInt("actorId"),
                name = p.optString("name"),
                dead = p.optBoolean("dead"),
                emotion = p.optJSONObject("emotion")?.let(::parseEmotion),
                face = p.optJSONObject("face")?.let(::parseFace),
                label = p.optInt("label"),
                back = p.optInt("back"),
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
            Enemy(
                e.optInt("index"), e.optString("name"), e.optJSONObject("emotion")?.let(::parseEmotion),
                label = e.optInt("label"),
                art = e.optJSONObject("art")?.let { a ->
                    EnemyArt(a.optString("sheet"), a.optInt("w"), a.optInt("h"), a.optInt("row"), a.optInt("frames", 1))
                        .takeIf { it.sheet.isNotEmpty() && it.w > 0 && it.h > 0 }
                },
                rates = e.optJSONObject("rates")?.let { r ->
                    Rates(r.optDouble("atk", 1.0), r.optDouble("def", 1.0), r.optDouble("agi", 1.0), r.optDouble("luk", 1.0))
                },
            )
        },
    )

    private fun parseFace(f: JSONObject) = Face(f.optString("sheet"), f.optInt("row")).takeIf { it.sheet.isNotEmpty() }

    private fun parseEmotion(e: JSONObject) =
        Emotion(e.optInt("id"), e.optString("name"), e.optString("family"), e.optInt("tier"))

    private fun JSONArray?.objects(): List<JSONObject> =
        if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }
}
