package com.example.kommunkartan.ui.map

import androidx.compose.ui.graphics.Color
import org.junit.Assert.assertEquals
import org.junit.Test

class MunicipalityIndexColorTest {
    @Test fun matchesTheMockupSrgbScale() {
        assertEquals(Color(0xFF3B9126),indexColorFor(88))
        assertEquals(Color(0xFF409323),indexColorFor(13f/15f*100f))
        assertEquals(Color(0xFFB91C1C),indexColorFor(-1))
        assertEquals(Color(0xFF15803D),indexColorFor(101))
    }
}
