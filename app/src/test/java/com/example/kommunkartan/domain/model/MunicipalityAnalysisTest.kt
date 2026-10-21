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
        assertEquals(listOf("04","05"),analysis.strongest.map { it.number })
        assertEquals(listOf("03"),analysis.weakest.map { it.number })
    }

    @Test fun tiesNameEveryCriterionAndZeroScoresNameNone() {
        val helsingborg = MunicipalityAnalysis(malmo,listOf(malmo),CriterionAssessment(mapOf("01" to 15,"02" to 20,"03" to 25,"04" to 20,"05" to 0)))
        assertEquals(listOf("01","02","03","04"),helsingborg.strongest.map { it.number })
        assertEquals(listOf("05"),helsingborg.weakest.map { it.number })
        val zero = CriterionAssessment(aiCriteria.associate { it.number to 0 })
        assertTrue(helsingborg.copy(assessment=zero).strongest.isEmpty())
        assertTrue(helsingborg.copy(assessment=zero).weakest.isEmpty())
    }

    @Test fun missingAndPartialScoresNeverInventAComparativeStrength() {
        val analysis = MunicipalityAnalysis(malmo,listOf(malmo))
        assertTrue(analysis.strongest.isEmpty())
        assertTrue(analysis.weakest.isEmpty())
        assertTrue(analysis.copy(assessment=CriterionAssessment(mapOf("01" to 10))).strongest.isEmpty())
    }

    @Test(expected=IllegalArgumentException::class)
    fun rejectsImpossibleCriterionPoints() { CriterionAssessment(mapOf("01" to 16)) }

    @Test(expected=IllegalArgumentException::class)
    fun rejectsUnknownCriterionIds() { CriterionAssessment(mapOf("99" to 1)) }
}
