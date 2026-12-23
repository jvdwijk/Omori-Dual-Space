package com.omorids.companion

import java.io.File
import java.util.concurrent.TimeUnit

/**
 * First-run setup helpers (PLAN: setup screen). Everything here reads the player's own install; nothing
 * from the game ships with the app. Root is only used when the player has it and only for:
 * copying OMORI out of DroidDeck's private folder, and reading the key from DroidDeck's Steam
 * data. Without root: the game folder is found in shared storage, the key comes from a copied
 * appinfo.vdf (picked in the app) or is pasted.
 */
object GameSetup {
    private const val SHARED = "/storage/emulated/0"
    /** Where the app copies OMORI to; also the first place it looks. */
    const val COPY_TARGET = "$SHARED/OMORI/www"
    /** Same folder seen from root (the storage below the shared-storage view). */
    private const val COPY_TARGET_RAW = "/data/media/0/OMORI/www"
    private const val DROIDDECK_STEAM = "/data/data/com.droiddeck.launcher/files/linuxfs/root/.local/share/Steam"
    const val DROIDDECK_WWW = "$DROIDDECK_STEAM/steamapps/common/OMORI/www"
    private const val DROIDDECK_APPINFO = "$DROIDDECK_STEAM/appcache/appinfo.vdf"

    /** OMORI's www folder: index.html + data/System.KEL (same check as before). */
    fun isGameDir(path: String?): Boolean =
        path != null && File(path, "index.html").isFile && File(path, "data/System.KEL").isFile

    /**
     * Looks for OMORI's www in shared storage: the usual places first, then any folder named
     * "www" up to 4 levels deep (skipping Android/ and hidden folders). Null if none.
     */
    fun findGameDir(): String? {
        listOf(COPY_TARGET, "$SHARED/Download/OMORI/www", "$SHARED/Games/OMORI/www", "$SHARED/OMORI/OMORI/www")
            .firstOrNull(::isGameDir)?.let { return it }
        val root = File(SHARED)
        var level = listOf(root)
        repeat(4) {
            val next = mutableListOf<File>()
            for (dir in level) {
                val kids = dir.listFiles() ?: continue
                for (k in kids) {
                    if (!k.isDirectory || k.name.startsWith(".") || (dir == root && k.name == "Android")) continue
                    if (k.name == "www" && isGameDir(k.path)) return k.path
                    next += k
                }
            }
            level = next
        }
        return null
    }

    // ── Root (only when the player has it) ──────────────────────────────────

    /**
     * Root shell in the device-wide mount namespace (`--mount-master`). Without it Magisk runs
     * the command in this app's own namespace, where Android 11+ hides other apps' /data/data
     * folders (app data isolation): DroidDeck's files looked missing even as root (seen on
     * device 2026-12-02: every command returned 1).
     */
    internal fun suCommand(cmd: String) = ProcessBuilder("su", "--mount-master", "-c", cmd)

    /**
     * Runs [cmd] as root with a real timeout: the output is read on its own thread, so a hung
     * `su` (an unanswered Magisk prompt) gives up after [timeoutSec] instead of blocking on the
     * read forever (review 2026-12-07: waitFor came after readBytes, so it never timed out).
     * [input] is piped in; stderr is merged into the output when [mergeErr], else discarded
     * (so it can't fill its pipe and stall the command). Null on timeout or failure.
     */
    internal fun runSu(cmd: String, input: ByteArray? = null, timeoutSec: Long = 10, mergeErr: Boolean = false): Pair<Int, ByteArray>? = try {
        val pb = suCommand(cmd)
        if (mergeErr) pb.redirectErrorStream(true) else pb.redirectError(File("/dev/null")) // (no Redirect.DISCARD on Android)
        val p = pb.start()
        var out = ByteArray(0)
        val reader = Thread { out = try { p.inputStream.readBytes() } catch (e: Exception) { ByteArray(0) } }.apply { isDaemon = true; start() }
        try {
            if (input != null) p.outputStream.use { it.write(input) } else p.outputStream.close()
        } catch (e: Exception) { /* the command closed its input early; its exit code tells */ }
        if (!p.waitFor(timeoutSec, TimeUnit.SECONDS)) {
            p.destroyForcibly()
            null
        } else {
            reader.join(2000)
            p.exitValue() to out
        }
    } catch (e: Exception) {
        null
    }

    private fun su(cmd: String, timeoutSec: Long = 10): Pair<Int, ByteArray>? = runSu(cmd, timeoutSec = timeoutSec)

    /** True when `su` works (asks the root manager the first time). */
    fun hasRoot(): Boolean = su("id", 15)?.let { (code, out) -> code == 0 && String(out).contains("uid=0") } == true

    /** DroidDeck has OMORI installed (root). */
    fun droidDeckHasOmori(): Boolean = su("test -f '$DROIDDECK_WWW/data/System.KEL' && echo yes")
        ?.let { String(it.second).contains("yes") } == true

    /** Size of DroidDeck's copy in KiB (root), for the progress bar. */
    fun droidDeckSizeKb(): Long = su("du -sk '$DROIDDECK_WWW'")?.let { String(it.second).trim().split(Regex("\\s+")).firstOrNull()?.toLongOrNull() } ?: 0L

    /**
     * Copies DroidDeck's OMORI www to [COPY_TARGET] (root), never over an existing folder: it
     * copies into a temporary folder, gives it the same owner/group/permissions as the rest of
     * shared storage (media_rw, group-writable), then renames it. [onProgress] gets 0..1.
     * Returns null when done, else a short reason.
     */
    fun copyFromDroidDeck(onProgress: (Float) -> Unit): String? {
        if (File(COPY_TARGET).exists()) return "There is already a folder at $COPY_TARGET."
        val total = droidDeckSizeKb().coerceAtLeast(1)
        val tmp = "$COPY_TARGET_RAW.copying"
        val cmd = "rm -rf '$tmp' && mkdir -p '${File(COPY_TARGET_RAW).parent}' && cp -r '$DROIDDECK_WWW' '$tmp' && " +
            "chown -R 1023:1023 '$tmp' && find '$tmp' -type d -exec chmod 2770 {} + && find '$tmp' -type f -exec chmod 660 {} + && " +
            "mv '$tmp' '$COPY_TARGET_RAW' && echo done"
        // stderr merged and drained on its own thread while we poll: many cp / chown errors
        // used to fill the unread stderr pipe, stall the copy and freeze the progress bar.
        val p = try { suCommand(cmd).redirectErrorStream(true).start() } catch (e: Exception) { return "Root isn't available." }
        p.outputStream.close()
        var out = ""
        val reader = Thread { out = try { p.inputStream.bufferedReader().readText() } catch (e: Exception) { "" } }.apply { isDaemon = true; start() }
        while (p.isAlive) {
            val now = su("du -sk '$tmp' 2>/dev/null")?.let { String(it.second).trim().split(Regex("\\s+")).firstOrNull()?.toLongOrNull() } ?: 0L
            onProgress((now.toFloat() / total).coerceIn(0f, 0.99f))
            Thread.sleep(600)
        }
        reader.join(5000)
        onProgress(1f)
        return if (out.contains("done") && isGameDir(COPY_TARGET)) null else "The copy didn't finish."
    }

    /** OMORI's key from DroidDeck's Steam data (root), without starting the game. */
    fun keyFromDroidDeck(): String? = su("cat '$DROIDDECK_APPINFO'", 20)?.second?.let(::keyFromAppinfo)

    // ── Game art for the setup screen (before the game itself runs) ──────────

    private fun decrypt(file: File, key: String): String? = try {
        val bytes = file.readBytes()
        val c = javax.crypto.Cipher.getInstance("AES/CTR/NoPadding")
        c.init(javax.crypto.Cipher.DECRYPT_MODE, javax.crypto.spec.SecretKeySpec(key.toByteArray(Charsets.UTF_8), "AES"),
            javax.crypto.spec.IvParameterSpec(bytes.copyOfRange(0, 16)))
        String(c.doFinal(bytes, 16, bytes.size - 16), Charsets.UTF_8)
    } catch (e: Exception) {
        null
    }

    /** The game's image key (System.json "encryptionKey"), from data/System.KEL. */
    fun imageKey(gameDir: String, key: String): String? = decrypt(File(gameDir, "data/System.KEL"), key)
        ?.let { runCatching { org.json.JSONObject(it).optString("encryptionKey") }.getOrNull() }
        ?.takeIf { it.length == 32 }

    /**
     * The game's atlas table (data/Atlas.PLUTO, YAML: per image `atlasName`, `rect`,
     * `sourceRect`) in the same JSON shape the page sends while playing (omorids/17-state-push.js →
     * GameAssets.setAtlas), so the title logo can be drawn before the game runs.
     */
    fun atlasJson(gameDir: String, key: String): String? {
        val text = decrypt(File(gameDir, "data/Atlas.PLUTO"), key) ?: return null
        val entry = Regex(
            // Android's regex engine (ICU) needs the closing brace escaped too.
            """\n\s*(img/[^\n:]+?)\.png:\s*\n\s*atlasName:\s*(\S+)\s*\n\s*rect:\s*\{x:\s*(-?\d+),\s*y:\s*(-?\d+),\s*width:\s*(\d+),\s*height:\s*(\d+)\s*\}\s*\n\s*sourceRect:\s*\{x:\s*(\d+),\s*y:\s*(\d+),\s*width:\s*(\d+)\s*,\s*height:\s*(\d+)\s*\}""",
        )
        val out = org.json.JSONObject()
        for (m in entry.findAll(text)) {
            val g = m.groupValues
            out.put(g[1], org.json.JSONObject()
                .put("atlas", "img/atlases/" + g[2])
                .put("dx", g[3].toInt()).put("dy", g[4].toInt()).put("w", g[5].toInt()).put("h", g[6].toInt())
                .put("sx", g[7].toInt()).put("sy", g[8].toInt()).put("sw", g[9].toInt()).put("sh", g[10].toInt()))
        }
        return if (out.length() > 0) out.toString() else null
    }

    // ── Key from Steam's appinfo.vdf (any device) ───────────────────────────

    /**
     * Steam keeps OMORI's launch entry in appcache/appinfo.vdf: "OMORI.exe" followed by the
     * argument "--<32 hex>". Older files have it right after; newer ones (field names in a string
     * table) have binary bytes in between (15 bytes on the player's PC). So: after each
     * "OMORI.exe", scan the next 512 bytes for "--" + 32 hex characters.
     */
    fun keyFromAppinfo(bytes: ByteArray): String? {
        val needle = "OMORI.exe".toByteArray()
        var i = 0
        while (i <= bytes.size - needle.size) {
            if (matchesAt(bytes, i, needle)) {
                val end = minOf(bytes.size - 34, i + needle.size + 512)
                for (j in i + needle.size..end) {
                    if (bytes[j] == '-'.code.toByte() && bytes[j + 1] == '-'.code.toByte() && (0 until 32).all { isHex(bytes[j + 2 + it]) }) {
                        return String(bytes, j + 2, 32, Charsets.US_ASCII)
                    }
                }
            }
            i++
        }
        return null
    }

    private fun matchesAt(b: ByteArray, at: Int, n: ByteArray) = n.indices.all { b[at + it] == n[it] }
    private fun isHex(b: Byte) = b.toInt().toChar().let { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }
}
