package com.omorids.companion

/**
 * CHOOSE FOLDER on setup step 2: Android's folder picker hands back a document tree, but the
 * game runs from a real path (GameWebView, NwCompatBridge, GameSetup). The app already has
 * all-files access, so the picked folder is read by its path: nothing is copied or moved.
 * Plain Kotlin, no Android calls, so the unit tests can run it on the PC.
 */
object GameFolders {
    private const val SHARED = "/storage/emulated/0"
    private val VOLUME = Regex("^[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}$")

    /**
     * The path of a picked folder from its tree document id (DocumentsContract.getTreeDocumentId):
     * "primary:OMORI/www" (internal storage), "1234-ABCD:Games/OMORI" (SD card) or
     * "raw:/storage/…" (the Downloads provider). Null for anything else (Recent, cloud providers).
     */
    fun pathOf(treeDocId: String): String? {
        if (treeDocId.startsWith("raw:")) return treeDocId.removePrefix("raw:").takeIf { it.startsWith("/") }?.trimEnd('/')
        val colon = treeDocId.indexOf(':')
        if (colon < 0) return null
        val volume = treeDocId.substring(0, colon)
        val rest = treeDocId.substring(colon + 1).trim('/')
        val root = when {
            volume == "primary" -> SHARED
            VOLUME.matches(volume) -> "/storage/$volume"
            else -> return null
        }
        return if (rest.isEmpty()) root else "$root/$rest"
    }

    /**
     * OMORI's www for a picked folder: the folder itself, or its www (the OMORI folder was
     * picked). [isGameDir] is GameSetup.isGameDir in the app.
     */
    fun wwwIn(path: String, isGameDir: (String) -> Boolean): String? = when {
        isGameDir(path) -> path
        isGameDir("$path/www") -> "$path/www"
        else -> null
    }
}
