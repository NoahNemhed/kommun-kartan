package com.example.kommunkartan.domain.model

import org.junit.Assert.*
import org.junit.Test

class SourceCriteriaTest {
    private val source = MunicipalSource("fixture", MunicipalityCode("1280"))

    @Test fun resolvesOnlyExplicitRelationshipsInMethodologyOrder() {
        val criteria = source.copy(criterionIds = setOf("05", "01", "unknown")).resolveCriteria()
        assertEquals(listOf("01", "05"), criteria.supported.map { it.number })
        assertEquals(setOf("unknown"), criteria.unknownIds)
        assertEquals(aiCriteria.first(), criteria.supported.first())
    }

    @Test fun neverInfersRelationshipsFromMetadata() {
        assertTrue(source.copy(title = "Kommunal AI-policy", url = "https://example.org/policy")
            .resolveCriteria().supported.isEmpty())
    }

    @Test fun sharedCriteriaStillSumToTheExistingIndexMaximum() {
        assertEquals(100, aiCriteria.sumOf { it.maximumPoints })
        assertEquals(5, aiCriteria.map { it.number }.distinct().size)
    }
}
