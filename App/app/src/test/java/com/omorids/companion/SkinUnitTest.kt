package com.omorids.companion

import kotlin.math.roundToInt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SkinUnitTest {
    @Test
    fun `no pixel centre falls between two skin pixels in the frame`() {
        for (i in 100..400) {
            val u = skinUnit(i / 100f)
            val corner = (24 * u).roundToInt()
            for (y in 0 until corner) {
                // (y + 0.5) * 24 / corner a whole number = a tie; only the plain middle may have one.
                val tie = (2 * y + 1) * 12 % corner == 0
                assertTrue("dp $i, corner $corner, row $y", !tie || (2 * y + 1) * 12 / corner == 12)
            }
        }
    }

    @Test
    fun `a size without ties stays exactly as it was`() {
        assertEquals(2.3f, skinUnit(2.3f), 0f) // the Thor: 55 px corners
    }
}
