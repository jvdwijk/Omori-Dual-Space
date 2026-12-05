package com.omorids.companion

import android.content.Context
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Save backup / restore (PLAN: Save backup / restore). OMORI has no Steam Cloud (not in its store features; its
 * Steam plugin's cloud calls are never used), so saves only live in www/save on this device.
 * Back up = copy the game's save files into a new "OMORI saves <date time>" folder inside a
 * folder the player picks (Downloads, a USB stick, a Drive/OneDrive folder...). The files are
 * the same as the PC game's www/save files. Restore = copy them back, after a safety copy of
 * the current saves into the app's private storage. config.rpgsave (this device's settings)
 * and nwcompat.json stay out of it.
 */
object SaveBackup {
    /** The game's own save files: slots, the shared global file, the title screen's world. */
    private val SAVE_NAME = Regex("""^(file\d+|global)\.rpgsave$|^TITLEDATA$""")
    private const val PREFIX = "OMORI saves "
    private const val MAX_SIZE = 16L * 1024 * 1024

    fun isSaveName(name: String) = SAVE_NAME.matches(name)

    fun localSaves(gameDir: String): List<File> =
        File(gameDir, "save").listFiles()?.filter { it.isFile && isSaveName(it.name) }?.sortedBy { it.name } ?: emptyList()

    /** Slot numbers present (file1.rpgsave → 1). */
    fun slots(files: List<String>): List<Int> =
        files.mapNotNull { Regex("""^file(\d+)\.rpgsave$""").find(it)?.groupValues?.get(1)?.toIntOrNull() }.sorted()

    data class Result(val ok: Boolean, val message: String)

    /** Copies the saves into a new dated folder inside [tree]. */
    fun backup(context: Context, tree: Uri, gameDir: String): Result {
        val files = localSaves(gameDir)
        if (files.none { it.name.startsWith("file") }) return Result(false, "No saves to back up yet.")
        val root = DocumentFile.fromTreeUri(context, tree) ?: return Result(false, "Can't open that folder.")
        val name = PREFIX + SimpleDateFormat("yyyy-MM-dd HHmm", Locale.US).format(Date())
        val dir = root.findFile(name) ?: root.createDirectory(name) ?: return Result(false, "Can't create a folder there.")
        for (f in files) {
            dir.findFile(f.name)?.delete()
            val out = dir.createFile("application/octet-stream", f.name) ?: return Result(false, "Can't write ${f.name}.")
            // Some providers append an extension; the PC game needs the exact name.
            if (out.name != f.name) out.renameTo(f.name)
            val ok = runCatching {
                context.contentResolver.openOutputStream(out.uri, "w")!!.use { o -> f.inputStream().use { it.copyTo(o) } }
            }.isSuccess
            if (!ok) return Result(false, "Copying ${f.name} failed.")
        }
        return Result(true, "Backed up ${describe(files.map { it.name })} to \"$name\".")
    }

    /** What a restore from [tree] would bring: the folder used (the newest backup inside, if the picked one has no saves) and its save files. */
    data class Found(val folder: String, val files: List<DocumentFile>)

    fun find(context: Context, tree: Uri): Found? {
        val root = DocumentFile.fromTreeUri(context, tree) ?: return null
        fun saves(d: DocumentFile) = d.listFiles().filter { it.isFile && isSaveName(it.name ?: "") && it.length() in 1..MAX_SIZE }
        saves(root).takeIf { list -> list.any { it.name!!.startsWith("file") } }?.let { return Found(root.name ?: "", it) }
        val newest = root.listFiles().filter { it.isDirectory && (it.name ?: "").startsWith(PREFIX) }.maxByOrNull { it.name!! } ?: return null
        return saves(newest).takeIf { list -> list.any { it.name!!.startsWith("file") } }?.let { Found(newest.name ?: "", it) }
    }

    /** Copies [found] into www/save, after a safety copy of the current saves. Files not in the backup stay. */
    fun restore(context: Context, found: Found, gameDir: String): Result {
        val save = File(gameDir, "save").apply { mkdirs() }
        val current = localSaves(gameDir)
        if (current.isNotEmpty()) {
            val safe = File(context.filesDir, "save_backups/" + SimpleDateFormat("yyyy-MM-dd_HHmmss", Locale.US).format(Date())).apply { mkdirs() }
            for (f in current) if (!runCatching { f.copyTo(File(safe, f.name), overwrite = true) }.isSuccess) {
                return Result(false, "Couldn't make a safety copy of ${f.name}; nothing was changed.")
            }
            pruneSafetyCopies(context)
        }
        for (d in found.files) {
            val name = d.name ?: continue
            val tmp = File(save, "$name.restoring")
            val ok = runCatching {
                context.contentResolver.openInputStream(d.uri)!!.use { i -> tmp.outputStream().use { i.copyTo(it) } }
                val target = File(save, name)
                if (target.exists()) target.delete()
                check(tmp.renameTo(target))
            }.isSuccess
            if (!ok) { tmp.delete(); return Result(false, "Copying $name failed. Your earlier saves are in the app's safety copy.") }
        }
        return Result(true, "Restored ${describe(found.files.mapNotNull { it.name })} from \"${found.folder}\".")
    }

    /** Keeps the 10 newest safety copies. */
    private fun pruneSafetyCopies(context: Context) {
        val dirs = File(context.filesDir, "save_backups").listFiles()?.filter { it.isDirectory }?.sortedByDescending { it.name } ?: return
        dirs.drop(10).forEach { it.deleteRecursively() }
    }

    fun describe(names: List<String>): String {
        val s = slots(names)
        return if (s.isEmpty()) "${names.size} files" else "slot" + (if (s.size > 1) "s " else " ") + s.joinToString(", ")
    }
}
