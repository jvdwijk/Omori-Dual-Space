package com.omorids.companion

import android.content.Context
import org.json.JSONObject
import java.io.File
import java.util.concurrent.TimeUnit

/**
 * Steam achievement sync (PLAN: Steam achievements). Achievements OMORI unlocks in Omori Dual Space are only
 * recorded in www/save/nwcompat.json (nwcompat's Steam stand-in; there is no Steam on Android).
 * With root and OMORI installed in DroidDeck (which runs real Steam: checked 2026-12-02,
 * Steam starts and knows all 84 achievements), the app hands that list to DroidDeck's copy:
 *  - js/omorids_steam.js (from the app's assets) + one <script> line in www/index.html
 *    (original kept as index.html.omorids-orig), re-added if a Steam update removed it;
 *  - save/omorids_achievements.json = the list.
 * When the player next starts OMORI in DroidDeck, the script unlocks each one that isn't
 * achieved yet and writes save/omorids_steam.json, which [lastReport] reads back.
 * Only achievements the game itself unlocked while playing in this app are ever sent.
 */
object SteamSync {
    private const val DD_WWW = GameSetup.DROIDDECK_WWW
    private const val SCRIPT_LINE = """    <script type="text/javascript" src="js/omorids_steam.js"></script>"""

    /** Achievement ids OMORI unlocked in this app (nwcompat.json → achievements[id] = true). */
    fun localAchievements(gameDir: String): List<String> = try {
        val o = JSONObject(File(gameDir, "save/nwcompat.json").readText())
        val a = o.optJSONObject("achievements") ?: JSONObject()
        a.keys().asSequence().filter { a.optBoolean(it) }.sorted().toList()
    } catch (e: Exception) {
        emptyList()
    }

    data class Report(val time: String, val steamStarted: Boolean, val unlocked: List<String>, val already: List<String>, val errors: List<String>)

    private fun su(cmd: String, input: ByteArray? = null, timeoutSec: Long = 15): Pair<Int, String>? = try {
        val p = GameSetup.suCommand(cmd).redirectErrorStream(true).start()
        if (input != null) p.outputStream.use { it.write(input) } else p.outputStream.close()
        val out = p.inputStream.bufferedReader().readText()
        if (!p.waitFor(timeoutSec, TimeUnit.SECONDS)) { p.destroy(); null } else p.exitValue() to out
    } catch (e: Exception) {
        null
    }

    /** What the last OMORI start in DroidDeck did (root), or null if it hasn't run yet. */
    fun lastReport(): Report? {
        val text = su("cat '$DD_WWW/save/omorids_steam.json' 2>/dev/null")?.second?.takeIf { it.trim().startsWith("{") } ?: return null
        return try {
            val o = JSONObject(text)
            fun list(k: String) = o.optJSONArray(k)?.let { a -> List(a.length()) { a.optString(it) } } ?: emptyList()
            Report(o.optString("time"), o.optBoolean("steamStarted"), list("unlocked"), list("already"), list("errors"))
        } catch (e: Exception) {
            null
        }
    }

    /**
     * Hands [ids] to DroidDeck's OMORI (root): installs/refreshes the script and the index.html
     * line, writes the list with DroidDeck's owner. Returns null when done, else a short reason.
     */
    fun sendToDroidDeck(context: Context, ids: List<String>): String? {
        if (ids.isEmpty()) return null
        val script = try { context.assets.open("droiddeck/omorids_steam.js").use { it.readBytes() } } catch (e: Exception) { return "Script missing from the app." }
        val list = JSONObject().put("from", "Omori Dual Space").put("time", System.currentTimeMillis())
            .put("achievements", JSONObject().apply { ids.forEach { put(it, true) } }).toString(1).toByteArray()
        // Owner of DroidDeck's game files (its app uid), so DroidDeck can read what we write.
        val owner = su("stat -c %u:%g '$DD_WWW'")?.second?.trim()?.takeIf { Regex("""\d+:\d+""").matches(it) } ?: return "DroidDeck's OMORI not found."
        val steps = listOf(
            // 1. the script (piped in), 2. the list (piped in)
            "cat > '$DD_WWW/js/omorids_steam.js'" to script,
            "cat > '$DD_WWW/save/omorids_achievements.json'" to list,
        )
        for ((cmd, bytes) in steps) {
            if (su("mkdir -p '$DD_WWW/save' && $cmd", bytes)?.first != 0) return "Couldn't write to DroidDeck's OMORI."
        }
        // 3. index.html: keep the original once, add the line after main.js if it's missing.
        val patch = "cd '$DD_WWW' && { [ -f index.html.omorids-orig ] || cp -p index.html index.html.omorids-orig; } && " +
            "{ grep -q omorids_steam index.html || sed -i 's#<script type=\"text/javascript\" src=\"js/main.js\"></script>#&\\n$SCRIPT_LINE#' index.html; } && " +
            "chown $owner js/omorids_steam.js save save/omorids_achievements.json index.html && " +
            "chmod 600 js/omorids_steam.js save/omorids_achievements.json && grep -q omorids_steam index.html && echo ok"
        val r = su(patch) ?: return "Root isn't available."
        return if (r.second.contains("ok")) null else "Couldn't add the script to DroidDeck's OMORI."
    }
}
