package com.omorids.companion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class GameFoldersTest {
    @Test fun internalStorage() {
        assertEquals("/storage/emulated/0/OMORI/www", GameFolders.pathOf("primary:OMORI/www"))
        assertEquals("/storage/emulated/0", GameFolders.pathOf("primary:"))
        assertEquals("/storage/emulated/0/Games/OMORI", GameFolders.pathOf("primary:Games/OMORI/"))
    }

    @Test fun sdCard() {
        assertEquals("/storage/1234-ABCD/Games/OMORI", GameFolders.pathOf("1234-ABCD:Games/OMORI"))
        assertEquals("/storage/0f1e-2D3c", GameFolders.pathOf("0f1e-2D3c:"))
    }

    @Test fun downloadsRaw() {
        assertEquals("/storage/emulated/0/Download/OMORI", GameFolders.pathOf("raw:/storage/emulated/0/Download/OMORI/"))
        assertNull(GameFolders.pathOf("raw:relative/path"))
    }

    @Test fun notAPath() {
        assertNull(GameFolders.pathOf("msf:1234"))
        assertNull(GameFolders.pathOf("home:Documents"))
        assertNull(GameFolders.pathOf("downloads"))
        assertNull(GameFolders.pathOf(""))
    }

    @Test fun wwwOrItsParent() {
        val games = setOf("/storage/emulated/0/OMORI/www")
        assertEquals("/storage/emulated/0/OMORI/www", GameFolders.wwwIn("/storage/emulated/0/OMORI/www") { it in games })
        assertEquals("/storage/emulated/0/OMORI/www", GameFolders.wwwIn("/storage/emulated/0/OMORI") { it in games })
        assertNull(GameFolders.wwwIn("/storage/emulated/0/Music") { it in games })
    }
}
