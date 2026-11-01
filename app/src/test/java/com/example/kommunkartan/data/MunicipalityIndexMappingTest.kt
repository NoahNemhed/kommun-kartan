package com.example.kommunkartan.data

import com.example.kommunkartan.data.remote.CriterionEvidenceDto
import com.example.kommunkartan.data.remote.MunicipalitiesResponse
import com.example.kommunkartan.data.remote.MunicipalityDto
import com.example.kommunkartan.data.remote.QuoteDto
import com.example.kommunkartan.data.remote.SourceDto
import com.example.kommunkartan.domain.model.CriterionEvidence
import com.example.kommunkartan.domain.model.EvidenceQuote
import com.example.kommunkartan.domain.model.MunicipalityCode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class MunicipalityIndexMappingTest {
    private val response = MunicipalitiesResponse(
        version = 1,
        municipalities = listOf(
            MunicipalityDto(
                municipalityCode = "1280",
                municipalityName = "Malmö",
                totalScore = 30,
                points = mapOf("01" to 15, "02" to 0, "03" to 15, "04" to 0, "05" to 0),
                sources = listOf(
                    SourceDto(
                        id = "1280-a", title = "Riktlinjer för AI", type = "Webbsida", publicationDate = "2025-03-12",
                        url = "https://malmo.se/ai", criterionIds = listOf("01"), evidence = "Kommunal AI-policy: Antagna.",
                        snippet = "Kommunstyrelsen antog riktlinjer"
                    ),
                    SourceDto(id = "1280-b", title = " ", type = null)
                )
            ),
            MunicipalityDto(municipalityCode = "1281", municipalityName = "Lund", totalScore = 0)
        )
    )

    @Test
    fun `maps scores, criterion points and sources to domain models`() {
        val index = response.toMunicipalityIndex()

        assertEquals(listOf("Malmö" to 30, "Lund" to 0), index.scores.map { it.municipalityName to it.readinessIndex.totalScore })
        assertEquals(15, index.assessments.getValue("1280").points["03"])
        assertEquals(emptyMap<String, Int>(), index.assessments.getValue("1281").points)
        val source = index.sources.find(MunicipalityCode("1280"), "1280-a")!!
        assertEquals("https://malmo.se/ai", source.url)
        assertEquals(setOf("01"), source.criterionIds)
        assertEquals("Kommunstyrelsen antog riktlinjer", source.snippet)
        assertEquals(2, index.sources.forMunicipality(MunicipalityCode("1280")).size)
        assertNull(index.sources.find(MunicipalityCode("1281"), "1280-a"))
    }

    @Test
    fun `missing metadata stays missing instead of being invented`() {
        val source = response.toMunicipalityIndex().sources.find(MunicipalityCode("1280"), "1280-b")!!
        assertNull(source.title)
        assertNull(source.type)
        assertNull(source.publicationDate)
        assertEquals("Källa utan titel", source.displayTitle)
    }

    @Test
    fun `maps each criterion's rationale and quotes`() {
        val withEvidence = response.copy(municipalities = listOf(response.municipalities[0].copy(criteria = mapOf(
            "01" to CriterionEvidenceDto("Riktlinjer antagna.", listOf(QuoteDto("1280-a", "Kommunstyrelsen antog riktlinjer"), QuoteDto("1280-a", " "))),
            "02" to CriterionEvidenceDto(" ", emptyList()),
            "99" to CriterionEvidenceDto("Okänt kriterium.")
        ))))

        val evidence = withEvidence.toMunicipalityIndex().evidence.getValue("1280")

        assertEquals(CriterionEvidence("Riktlinjer antagna.", listOf(EvidenceQuote("1280-a", "Kommunstyrelsen antog riktlinjer"))), evidence["01"])
        assertEquals(CriterionEvidence(null, emptyList()), evidence["02"])
        assertEquals(setOf("01", "02"), evidence.keys)
    }

    @Test
    fun `a backend without evidence gives no evidence rather than empty evidence`() {
        assertEquals(emptyMap<String, Any>(), response.toMunicipalityIndex().evidence)
    }

    @Test
    fun `unknown criteria and impossible points are missing instead of failing the load`() {
        val odd = response.copy(municipalities = listOf(response.municipalities[0].copy(points = mapOf("01" to 16, "02" to 5, "99" to 3))))

        assertEquals(mapOf("02" to 5), odd.toMunicipalityIndex().assessments.getValue("1280").points)
    }

    @Test
    fun `a municipality without a valid total has no score but the others still load`() {
        val partly = response.copy(municipalities = response.municipalities + listOf(
            MunicipalityDto(municipalityCode = "1282", municipalityName = "Landskrona", totalScore = null),
            MunicipalityDto(municipalityCode = "1283", municipalityName = "Helsingborg", totalScore = 101)
        ))

        val index = partly.toMunicipalityIndex()

        assertEquals(listOf("1280", "1281"), index.scores.map { it.municipalityCode.value })
        assertNull(index.assessments["1282"])
    }

    @Test(expected = IllegalArgumentException::class)
    fun `rejects an unknown schema version`() {
        response.copy(version = 2).toMunicipalityIndex()
    }
}
