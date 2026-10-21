package com.example.kommunkartan.data

import com.example.kommunkartan.data.remote.MunicipalitiesResponse
import com.example.kommunkartan.data.remote.MunicipalityDto
import com.example.kommunkartan.data.remote.SourceDto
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

    @Test(expected = IllegalArgumentException::class)
    fun `rejects an unknown schema version`() {
        response.copy(version = 2).toMunicipalityIndex()
    }
}
