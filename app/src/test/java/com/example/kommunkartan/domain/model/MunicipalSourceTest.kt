package com.example.kommunkartan.domain.model

import org.junit.Assert.*
import org.junit.Test

class MunicipalSourceTest {
    @Test fun titlesUseAnHonestFallback() {
        val source = MunicipalSource("fixture", MunicipalityCode("1280"))
        assertEquals("Källa utan titel", source.displayTitle)
        assertEquals("Källa utan titel", source.copy(title = " ").displayTitle)
        assertEquals("Testdokument", source.copy(title = "Testdokument").displayTitle)
    }
}
