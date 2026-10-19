package com.example.kommunkartan.data

import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.MunicipalityCode
import org.junit.Assert.*
import org.junit.Test

class MunicipalSourceRepositoryTest {
    private val malmo = MunicipalityCode("1280")
    private val lund = MunicipalityCode("1281")

    @Test fun filtersSourcesByMunicipality() {
        val source = MunicipalSource("fixture-malmo", malmo)
        val repository = MunicipalSourceRepository(listOf(source, MunicipalSource("fixture-lund", lund)))
        assertEquals(listOf(source), repository.forMunicipality(malmo))
        assertTrue(repository.forMunicipality(MunicipalityCode("1260")).isEmpty())
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsDuplicateStableIds() {
        MunicipalSourceRepository(listOf(MunicipalSource("same", malmo), MunicipalSource("same", lund)))
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsMissingIds() { MunicipalSource(" ", malmo) }

    @Test fun resolvesStableIdOnlyWithinTheRequestedMunicipality() {
        val source = MunicipalSource("fixture-malmo", malmo)
        val repository = MunicipalSourceRepository(listOf(source))
        assertEquals(source, repository.find(malmo, source.id))
        assertNull(repository.find(lund, source.id))
        assertNull(repository.find(malmo, "missing"))
    }
}
