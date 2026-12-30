package com.omorids.companion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OneScreenLayoutTest {
    @Test
    fun `1080p has room beside a battle at 2x`() {
        val l = OneScreenLayout.of(1920, 1080)
        assertEquals(640, l.pane)
        assertTrue(l.beside)
        assertEquals(1, l.mode)
    }

    @Test
    fun `a 4 by 3 screen has no room beside a battle`() {
        val l = OneScreenLayout.of(1280, 960)
        assertFalse(l.beside)
        assertEquals(2, l.mode)
        assertEquals(461, l.pane)
    }

    @Test
    fun `720p scales to the full height where 1x is too small`() {
        val l = OneScreenLayout.of(1280, 720)
        assertEquals(320, l.pane)
        assertTrue(l.beside)
    }

    @Test
    fun `select brings back a panel that stepped aside`() {
        val p = PanelState()
        p.toggle()
        assertTrue(p.open.value)
        p.aside.value = true
        p.toggle()
        assertTrue(p.open.value)
        assertFalse(p.aside.value)
        p.toggle()
        assertFalse(p.open.value)
    }
}
