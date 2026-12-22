package com.omorids.companion

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Typeface
import android.util.Log
import android.util.LruCache
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.font.FontFamily
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/**
 * OMORI's own assets for the second screen, read at runtime from the player's game folder
 * (the same files the game itself runs from). Nothing from the game is shipped in the APK.
 *
 * Images are RPG Maker MV ".rpgmvp": a 16-byte "RPGMV" header, then a PNG whose first 16
 * bytes are XORed with $dataSystem.encryptionKey (game's Decrypter.decryptArrayBuffer). The
 * key arrives from the page via omoridsNative.setImageKey once the database is loaded.
 */
object GameAssets {
    private const val TAG = "OmoriDS-assets"
    @Volatile private var gameDir: String? = null
    @Volatile private var imageKey: ByteArray? = null
    private val cache = LruCache<String, ImageBitmap>(48)

    fun init(dir: String) { gameDir = dir }

    fun setImageKey(hex: String) {
        if (hex.length != 32) return
        imageKey = ByteArray(16) { i -> hex.substring(i * 2, i * 2 + 2).toInt(16).toByte() }
    }

    val ready: Boolean get() = gameDir != null && imageKey != null

    /** The game's font (www/fonts/OMORI_GAME2.ttf), or null if missing. */
    // Not a lazy: a read before the game folder was known (or after it changed) would stay
    // stuck on that answer. Loaded once per folder.
    @Volatile private var fontFor: String? = null
    @Volatile private var fontCache: FontFamily? = null
    val font: FontFamily?
        get() {
            val dir = gameDir ?: return null
            if (dir == fontFor) return fontCache
            val loaded = try {
                val f = File(dir, "fonts/OMORI_GAME2.ttf")
                if (f.isFile) FontFamily(Typeface.createFromFile(f)) else null
            } catch (e: Exception) {
                Log.w(TAG, "font: $e"); null
            }
            fontCache = loaded
            fontFor = dir
            return loaded
        }

    fun cached(path: String): ImageBitmap? = cache.get(path)

    /** One image inside a game atlas: cut (sx,sy,sw,sh) out of `atlas`, put at (dx,dy) on w×h. */
    private class AtlasEntry(
        val atlas: String, val sx: Int, val sy: Int, val sw: Int, val sh: Int,
        val dx: Int, val dy: Int, val w: Int, val h: Int,
    )

    @Volatile private var atlas: Map<String, AtlasEntry> = emptyMap()

    /**
     * The game's atlas table ($atlasData.source, from the page): like the game's
     * ImageManager, an image listed there comes from its atlas, not from its own file.
     */
    fun setAtlas(json: String) {
        val o = try { org.json.JSONObject(json) } catch (e: Exception) { return }
        val m = HashMap<String, AtlasEntry>()
        for (k in o.keys()) {
            val e = o.optJSONObject(k) ?: continue
            m[k] = AtlasEntry(
                e.optString("atlas"), e.optInt("sx"), e.optInt("sy"), e.optInt("sw"), e.optInt("sh"),
                e.optInt("dx"), e.optInt("dy"), e.optInt("w"), e.optInt("h"),
            )
        }
        atlas = m
        cache.evictAll()
    }

    /** "img/faces/01_OMORI_BATTLE" → decoded image (atlas first, then .rpgmvp, then .png). Blocking. */
    fun image(path: String): ImageBitmap? {
        cache.get(path)?.let { return it }
        atlas[path]?.let { a -> fromAtlas(path, a)?.let { return it } }
        val dir = gameDir ?: return null
        val bmp = try {
            val enc = File(dir, "$path.rpgmvp")
            when {
                enc.isFile -> decode(enc.readBytes())
                File(dir, "$path.png").isFile -> BitmapFactory.decodeFile(File(dir, "$path.png").path)
                else -> null
            }
        } catch (e: Exception) {
            Log.w(TAG, "$path: $e"); null
        } ?: return null
        return bmp.asImageBitmap().also { cache.put(path, it) }
    }

    private fun fromAtlas(path: String, a: AtlasEntry): ImageBitmap? {
        if (a.w <= 0 || a.h <= 0 || a.sw <= 0 || a.sh <= 0) return null
        val sheet = image(a.atlas)?.asAndroidBitmap() ?: return null
        if (a.sx + a.sw > sheet.width || a.sy + a.sh > sheet.height) return null
        val out = Bitmap.createBitmap(a.w, a.h, Bitmap.Config.ARGB_8888)
        android.graphics.Canvas(out).drawBitmap(
            sheet,
            android.graphics.Rect(a.sx, a.sy, a.sx + a.sw, a.sy + a.sh),
            android.graphics.Rect(a.dx, a.dy, a.dx + a.sw, a.dy + a.sh),
            null,
        )
        return out.asImageBitmap().also { cache.put(path, it) }
    }

    private fun decode(bytes: ByteArray): Bitmap? {
        val key = imageKey ?: return null
        if (bytes.size <= 32) return null
        val png = bytes.copyOfRange(16, bytes.size)
        for (i in 0 until 16) png[i] = (png[i].toInt() xor key[i].toInt()).toByte()
        return BitmapFactory.decodeByteArray(png, 0, png.size)
    }
}

/** Loads a game image off the main thread; null until loaded (or if missing). */
@Composable
fun rememberGameImage(path: String?): ImageBitmap? {
    val img by produceState<ImageBitmap?>(initialValue = path?.let { peek(it) }, path, GameAssets.ready) {
        value = if (path == null || !GameAssets.ready) null else withContext(Dispatchers.IO) { GameAssets.image(path) }
    }
    return img
}

/** Cache hit only — never decodes on the main thread. */
private fun peek(path: String): ImageBitmap? = GameAssets.cached(path)
