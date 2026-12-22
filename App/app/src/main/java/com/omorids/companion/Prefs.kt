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

    companion object {
        const val DEFAULT_GAME_DIR = "/storage/emulated/0/OMORI/www"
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
