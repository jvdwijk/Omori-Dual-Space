package com.omorids.companion

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * OMORI's achievement list for the game's ACHIEVEMENTS screen (omorids.js 3n). Names,
 * descriptions, hidden flags and icon names come from Steam's own schema, cached by
 * [SteamAccount] in the app's private storage (nothing ships with the app). Unlock state =
 * Steam's unlock times + what OMORI unlocked in this app (save/nwcompat.json).
 */
object AchievementList {
    private const val CDN = "https://cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/1150690/"
    private val ICON_NAME = Regex("""[0-9a-f]{40}\.jpg""")
    @Volatile var filesDir: File? = null

    /** Steam language names in the schema, by the game's language code. */
    private val LANGS = mapOf("ja" to "japanese", "ko" to "koreana", "zh" to "schinese")

    fun json(gameDir: String, gameLang: String): String {
        val local = SteamSync.localAchievements(gameDir).toSet()
        val out = JSONObject().put("signedIn", SteamAccount.signedIn)
        val list = JSONArray()
        val cache = filesDir?.let { File(it, "steam_achievements.json") }?.takeIf { it.isFile }
        val lang = LANGS[gameLang.take(2).lowercase()] ?: "english"
        if (cache != null) runCatching {
            val o = JSONObject(cache.readText())
            val stats = o.getJSONObject("schema").optJSONObject("stats") ?: JSONObject()
            val unlocks = o.optJSONObject("unlocks") ?: JSONObject()
            for (sid in stats.keys().asSequence().sortedBy { it.toIntOrNull() ?: 0 }) {
                val bits = stats.optJSONObject(sid)?.optJSONObject("bits") ?: continue
                for (b in bits.keys().asSequence().sortedBy { it.toIntOrNull() ?: 0 }) {
                    val bit = bits.optJSONObject(b) ?: continue
                    val id = bit.optString("name")
                    if (id.isEmpty()) continue
                    val d = bit.optJSONObject("display") ?: JSONObject()
                    fun text(k: String) = d.optJSONObject(k)?.let { it.optString(lang).ifEmpty { it.optString("english") } } ?: ""
                    list.put(JSONObject()
                        .put("id", id)
                        .put("name", text("name"))
                        .put("desc", text("desc"))
                        .put("hidden", d.optString("hidden") == "1")
                        .put("icon", d.optString("icon"))
                        .put("iconGray", d.optString("icon_gray"))
                        .put("steamAt", unlocks.optJSONObject(sid)?.optLong(b, 0L) ?: 0L)
                        .put("here", id in local))
                }
            }
            out.put("cachedAt", o.optLong("time"))
        }
        if (list.length() == 0) {
            // No Steam list yet (not signed in): only what was unlocked here, by id.
            for (id in local.sorted()) list.put(JSONObject().put("id", id).put("name", id).put("desc", "").put("hidden", false).put("here", true).put("steamAt", 0L))
        }
        return out.put("list", list).toString()
    }

    /** Ids unlocked on the Steam account (from the cached list), for the re-show setting. */
    fun ownedOnSteam(): Set<String> {
        val cache = filesDir?.let { File(it, "steam_achievements.json") }?.takeIf { it.isFile } ?: return emptySet()
        return runCatching {
            val o = JSONObject(cache.readText())
            val stats = o.getJSONObject("schema").optJSONObject("stats") ?: return emptySet()
            val unlocks = o.optJSONObject("unlocks") ?: return emptySet()
            val owned = HashSet<String>()
            for (sid in unlocks.keys()) {
                val u = unlocks.optJSONObject(sid) ?: continue
                val bits = stats.optJSONObject(sid)?.optJSONObject("bits") ?: continue
                for (b in u.keys()) bits.optJSONObject(b)?.optString("name")?.takeIf { it.isNotEmpty() }?.let { owned += it }
            }
            owned
        }.getOrDefault(emptySet())
    }

    /**
     * An achievement icon from the on-device cache, fetched once from Steam's public image
     * server (the WebView can't draw cross-site images into the game's canvas). Null if unknown.
     */
    fun icon(name: String): File? {
        if (!ICON_NAME.matches(name)) return null
        val dir = File(filesDir ?: return null, "ach_icons").apply { mkdirs() }
        val f = File(dir, name)
        if (f.isFile && f.length() > 0) return f
        return runCatching {
            val c = URL(CDN + name).openConnection() as HttpURLConnection
            c.connectTimeout = 5000
            c.readTimeout = 8000
            if (c.responseCode != 200) return null
            val tmp = File(dir, "$name.part")
            c.inputStream.use { input -> tmp.outputStream().use { input.copyTo(it) } }
            if (!tmp.renameTo(f)) return null
            f
        }.getOrNull()
    }
}
