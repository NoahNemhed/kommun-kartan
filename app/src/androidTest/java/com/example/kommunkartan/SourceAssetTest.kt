package com.example.kommunkartan

import androidx.test.platform.app.InstrumentationRegistry
import com.example.kommunkartan.data.*
import com.example.kommunkartan.domain.model.*
import org.junit.Assert.*
import org.junit.Test

class SourceAssetTest {
    @Test fun everyBundledMunicipalityHasAValidIndependentSourceRoute() {
        val assets = InstrumentationRegistry.getInstrumentation().targetContext.assets
        val municipalities = AssetMunicipalityScoreRepository(assets).getMunicipalityScores()
        val sources = MunicipalSourceRepository.load(assets)
        assertEquals(33, municipalities.size)
        assertEquals(33, municipalities.map { it.municipalityCode }.distinct().size)
        municipalities.forEach { municipality ->
            val route = SourceRoute(municipality.municipalityCode)
            assertEquals(route, SourceRoute.parse(route.toUri()))
            assertTrue(sources.forMunicipality(municipality.municipalityCode).all { it.municipalityCode == municipality.municipalityCode })
        }
    }

    @Test fun parsesControlledSourceFixtureWithoutInventingMissingMetadata() {
        val repository = MunicipalSourceRepository.fromJson("""
            {"version":1,"sources":[{"id":"test-only","municipalityCode":"1280",
              "title":"Testkälla","type":null,"publicationDate":"2024-02-29",
              "url":"https://example.org/test","criterionIds":["01","05","unknown"],
              "evidence":"Testevidens","snippet":"Testutdrag"}]}
        """.trimIndent())
        val source = repository.find(MunicipalityCode("1280"), "test-only")!!
        assertEquals("Testkälla", source.title)
        assertNull(source.type)
        assertEquals("2024-02-29", source.publicationDate)
        assertEquals("https://example.org/test", source.url)
        assertEquals("Testevidens", source.evidence)
        assertEquals("Testutdrag", source.snippet)
        assertEquals(listOf("01", "05"), source.resolveCriteria().supported.map { it.number })
        assertEquals(setOf("unknown"), source.resolveCriteria().unknownIds)
        assertNull(repository.find(MunicipalityCode("1281"), source.id))
        assertTrue(MunicipalSourceRepository.fromJson("""{"version":1,"sources":[]}""").sources.isEmpty())
    }
}
