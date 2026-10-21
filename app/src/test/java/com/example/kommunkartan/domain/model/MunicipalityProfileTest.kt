package com.example.kommunkartan.domain.model

import org.junit.Assert.*
import org.junit.Test

class MunicipalityProfileTest {
    private val malmo = MunicipalityScore(MunicipalityCode("1280"), "Malmö", AiReadinessIndex(88))
    private val lund = MunicipalityScore(MunicipalityCode("1281"), "Lund", AiReadinessIndex(82))
    private val bjuv = MunicipalityScore(MunicipalityCode("1260"), "Bjuv", AiReadinessIndex(31))
    private val all = listOf(bjuv, lund, malmo)
    private val demo = CriterionAssessment(mapOf("01" to 13, "02" to 16, "03" to 19, "04" to 20, "05" to 20), isDemo = true)

    @Test fun ranksByIndexAndKeepsTiesStableByCode() {
        val tied = MunicipalityScore(MunicipalityCode("1279"), "Tie", AiReadinessIndex(82))
        assertEquals(listOf(malmo, tied, lund, bjuv), (all + tied).rankedByIndex())
        assertEquals(3, MunicipalityProfile.create(lund, all + tied, emptyMap(), 0).rank)
    }

    @Test fun completeAssessmentHasStatusesAndASum() {
        val profile = MunicipalityProfile.create(malmo, all, mapOf("1280" to demo), 2)
        assertEquals(1, profile.rank)
        assertEquals(3, profile.municipalityCount)
        assertEquals(4, profile.levelNumber)
        assertEquals(88, profile.criteriaTotal)
        assertEquals(5, profile.assessedCriteriaCount)
        assertEquals(listOf(CriterionStatus.MET, CriterionStatus.PARTIAL, CriterionStatus.PARTIAL, CriterionStatus.MET, CriterionStatus.MET),
            profile.criteria.map { it.status })
        assertFalse(profile.hasMissingInformation)
    }

    @Test fun statusThresholdsMatchTheMapAnalysis() {
        val policy = aiCriteria.first { it.number == "01" }
        assertEquals(CriterionStatus.MET, CriterionResult(policy, 13).status)
        assertEquals(CriterionStatus.PARTIAL, CriterionResult(policy, 12).status)
        assertEquals(CriterionStatus.PARTIAL, CriterionResult(policy, 6).status)
        assertEquals(CriterionStatus.NOT_MET, CriterionResult(policy, 5).status)
        assertEquals(CriterionStatus.NOT_MET, CriterionResult(policy, 0).status)
        assertEquals(CriterionStatus.MISSING, CriterionResult(policy, null).status)
    }

    @Test fun missingAssessmentIsNeverShownAsZeroPoints() {
        val profile = MunicipalityProfile.create(bjuv, all, emptyMap(), 0)
        assertTrue(profile.criteriaLoaded)
        assertNull(profile.assessment)
        assertEquals(0, profile.assessedCriteriaCount)
        assertNull(profile.criteriaTotal)
        assertTrue(profile.criteria.all { it.points == null && it.ratio == null && it.status == CriterionStatus.MISSING })
        assertTrue(profile.hasMissingInformation)
    }

    @Test fun partialAssessmentHasNoSum() {
        val partial = CriterionAssessment(mapOf("01" to 10, "03" to 0))
        val profile = MunicipalityProfile.create(lund, all, mapOf("1281" to partial), 1)
        assertEquals(2, profile.assessedCriteriaCount)
        assertNull(profile.criteriaTotal)
        assertEquals(CriterionStatus.NOT_MET, profile.criteria[2].status)
        assertEquals(CriterionStatus.MISSING, profile.criteria[1].status)
        assertTrue(profile.hasMissingInformation)
    }

    @Test fun unreadableDataIsSeparateFromEmptyData() {
        val unreadable = MunicipalityProfile.create(malmo, all, null, null)
        assertFalse(unreadable.criteriaLoaded)
        assertNull(unreadable.sourceCount)
        assertTrue(unreadable.hasMissingInformation)

        val noSources = MunicipalityProfile.create(malmo, all, mapOf("1280" to demo), 0)
        assertTrue(noSources.criteriaLoaded)
        assertEquals(0, noSources.sourceCount)
        assertTrue(noSources.hasMissingInformation)
    }
}
