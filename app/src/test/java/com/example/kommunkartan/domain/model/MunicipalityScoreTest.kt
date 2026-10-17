package com.example.kommunkartan.domain.model

import org.junit.Assert.assertEquals
import org.junit.Test

class MunicipalityScoreTest {
    @Test
    fun `holds the municipality identity with its readiness index`() {
        val score = MunicipalityScore(
            municipalityCode = MunicipalityCode("1280"),
            municipalityName = "Malmö",
            readinessIndex = AiReadinessIndex(88)
        )

        assertEquals("1280", score.municipalityCode.value)
        assertEquals("Malmö", score.municipalityName)
        assertEquals(88, score.readinessIndex.totalScore)
    }

    @Test(expected = IllegalArgumentException::class)
    fun `rejects a malformed municipality code`() {
        MunicipalityCode("128")
    }

    @Test(expected = IllegalArgumentException::class)
    fun `rejects a blank municipality name`() {
        MunicipalityScore(MunicipalityCode("1280"), " ", AiReadinessIndex(88))
    }
}
