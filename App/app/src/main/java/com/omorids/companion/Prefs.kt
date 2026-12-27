package com.omorids.companion

import android.content.Context
import java.io.File
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.spec.IvParameterSpec
import javax.crypto.spec.SecretKeySpec

class Prefs(context: Context) {
    private val p = context.getSharedPreferences("omorids", Context.MODE_PRIVATE)

    var gameDir: String?
        get() = p.getString("gameDir", null)
        set(v) = p.edit().putString("gameDir", v).apply()

    var key: String?
        get() = p.getString("key", null)
        set(v) = p.edit().putString("key", v).apply()

    /** Folder picked for save backups (a persisted document-tree permission). */
    var backupFolder: String?
        get() = p.getString("backupFolder", null)
        set(v) = p.edit().putString("backupFolder", v).apply()

    /** When the last save backup succeeded (ms), 0 = never. Shown under PLAY. */
    var lastBackupAt: Long
        get() = p.getLong("lastBackupAt", 0L)
        set(v) = p.edit().putLong("lastBackupAt", v).apply()

    /** OMORI's title music on the launcher (SAVES & STEAM, TITLE MUSIC). */
    var launcherMusic: Boolean
        get() = p.getBoolean("launcherMusic", true)
        set(v) = p.edit().putBoolean("launcherMusic", v).apply()

    /** Time the game was on screen, all sessions together (ms). Counted by GameActivity. */
    var playMs: Long
        get() = p.getLong("playMs", 0L)
        set(v) = p.edit().putLong("playMs", v).apply()

    /** The "HOW DOES IT RUN?" card: 0 = not answered, 1 = NOT NOW once, 2 = done for good. */
    var runCardState: Int
        get() = p.getInt("runCardState", 0)
        set(v) = p.edit().putInt("runCardState", v).apply()

    /** Play time (ms) at which the card shows again after NOT NOW. */
    var runCardAgainAt: Long
        get() = p.getLong("runCardAgainAt", 0L)
        set(v) = p.edit().putLong("runCardAgainAt", v).apply()

    /** Whether the ready screen shows the card now (Task 1: 90 min, then once more 3 h after NOT NOW). */
    val runCardDue: Boolean
        get() = when (runCardState) {
            0 -> playMs >= RUN_CARD_FIRST
            1 -> playMs >= runCardAgainAt
            else -> false
        }

    fun runCardLater() {
        if (runCardState == 0) { runCardState = 1; runCardAgainAt = playMs + RUN_CARD_AGAIN } else runCardState = 2
    }

    fun runCardDone() { runCardState = 2 }

    companion object {
        const val DEFAULT_GAME_DIR = "/storage/emulated/0/OMORI/www"
        private const val RUN_CARD_FIRST = 90 * 60_000L
        private const val RUN_CARD_AGAIN = 3 * 60 * 60_000L
    }
}

/** Recompa, the catalog Omori Dual Space is listed in: players report there how a port runs. */
object Recompa {
    /** The OMORI page in Recompa's catalog (recompa.app/index.json, port "omorids"). */
    private const val PORT = "recompa://port/omorids"
    /** Recompa's home page, with its download button: reports are sent from its app only. */
    private const val SITE = "https://recompa.app/"

    /** Opens the OMORI page in the Recompa app, or Recompa's download page when it isn't installed. */
    fun open(context: Context) {
        fun view(uri: String) = context.startActivity(
            android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(uri))
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK),
        )
        try {
            view(PORT)
        } catch (e: android.content.ActivityNotFoundException) {
            try { view(SITE) } catch (e2: android.content.ActivityNotFoundException) { }
        }
    }
}

object GameKey {
    private val KEY_IN_PS = Regex("""OMORI\.exe\s+--([0-9a-fA-F]{32})""")

    /** True when [key] decrypts the game's data/System.KEL into JSON. */
    fun validate(gameDir: String, key: String): Boolean {
        if (key.length != 32) return false
        return try {
            val bytes = File(gameDir, "data/System.KEL").readBytes()
            val cipher = Cipher.getInstance("AES/CTR/NoPadding")
            cipher.init(
                Cipher.DECRYPT_MODE,
                SecretKeySpec(key.toByteArray(Charsets.UTF_8), "AES"),
                IvParameterSpec(bytes.copyOfRange(0, 16)),
            )
            val head = cipher.update(bytes, 16, minOf(64, bytes.size - 16))
            String(head, Charsets.UTF_8).trimStart().startsWith("{")
        } catch (e: Exception) {
            false
        }
    }

    /**
     * Reads the key Steam passes to OMORI.exe, from a copy running in DroidDeck right now.
     * Needs root (DroidDeck's processes belong to another app). Null if not found.
     */
    fun readFromRunningDroidDeck(): String? = try {
        val proc = ProcessBuilder("su", "-c", "ps -A -o ARGS").redirectErrorStream(true).start()
        val out = proc.inputStream.bufferedReader().readText()
        proc.waitFor(5, TimeUnit.SECONDS)
        KEY_IN_PS.find(out)?.groupValues?.get(1)
    } catch (e: Exception) {
        null
    }
}
