package com.example.kommunkartan.data

import org.junit.Assert.assertEquals
import org.junit.Test

class MunicipalityScoreJsonParserTest {
    @Test
    fun `maps the bundled asset fields to a municipality score`() {
        val score = MunicipalityScoreJsonParser.toMunicipalityScore(
            municipalityCode = "1280",
            municipalityName = "Malmö",
            totalScore = 88
        )

        assertEquals("1280", score.municipalityCode.value)
        assertEquals("Malmö", score.municipalityName)
        assertEquals(88, score.readinessIndex.totalScore)
    }
}
