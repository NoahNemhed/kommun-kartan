package com.example.kommunkartan.domain.model

import org.junit.Assert.*
import org.junit.Test

class MunicipalityAnalysisTest {
    private val malmo = MunicipalityScore(MunicipalityCode("1280"), "Malmö", AiReadinessIndex(88))
    private val lund = MunicipalityScore(MunicipalityCode("1281"), "Lund", AiReadinessIndex(82))
    private val demo = CriterionAssessment(mapOf("01" to 13,"02" to 16,"03" to 19,"04" to 20,"05" to 20), isDemo = true)

    @Test fun calculatesRankAverageAndDifferenceFromTheActualRegistry() {
        val analysis = MunicipalityAnalysis(malmo, listOf(lund,malmo),demo,setOf("1281"))
        assertEquals(1,analysis.rank)
        assertEquals(85,analysis.average)
        assertEquals(3,analysis.difference)
        assertEquals(4,analysis.levelNumber)
        assertEquals(lund,analysis.next)
        assertNull(analysis.previous)
        assertEquals(listOf(malmo,lund),analysis.neighbors)
    }

    @Test fun matchesTheReferenceStrongestAndWeakestForDemoMalmo() {
        val analysis = MunicipalityAnalysis(malmo,listOf(malmo,lund),demo)
        assertEquals("04",analysis.strongest?.number)
        assertEquals("03",analysis.weakest?.number)
    }

    @Test fun missingAndPartialScoresNeverInventAComparativeStrength() {
        val analysis = MunicipalityAnalysis(malmo,listOf(malmo))
        assertNull(analysis.strongest)
        assertNull(analysis.weakest)
        assertNull(analysis.copy(assessment=CriterionAssessment(mapOf("01" to 10))).strongest)
    }

    @Test(expected=IllegalArgumentException::class)
    fun rejectsImpossibleCriterionPoints() { CriterionAssessment(mapOf("01" to 16)) }

    @Test(expected=IllegalArgumentException::class)
    fun rejectsUnknownCriterionIds() { CriterionAssessment(mapOf("99" to 1)) }
}
