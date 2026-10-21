package com.example.kommunkartan.ui.map

import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.data.MunicipalityIndex
import com.example.kommunkartan.data.MunicipalityIndexRepository
import com.example.kommunkartan.domain.model.AiReadinessIndex
import com.example.kommunkartan.domain.model.MunicipalityCode
import com.example.kommunkartan.domain.model.MunicipalityScore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class MapViewModelTest {
    private val index = MunicipalityIndex(
        scores = listOf(MunicipalityScore(MunicipalityCode("1280"), "Malmö", AiReadinessIndex(30))),
        assessments = emptyMap(),
        sources = MunicipalSourceRepository(emptyList())
    )

    private class FakeRepository(var failures: Int, private val index: MunicipalityIndex) : MunicipalityIndexRepository {
        override suspend fun getMunicipalityIndex(): MunicipalityIndex {
            if (failures-- > 0) error("offline")
            return index
        }
    }

    @Before fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())
    @After fun tearDown() = Dispatchers.resetMain()

    @Test
    fun `loads municipalities from the repository`() {
        val state = MapViewModel(FakeRepository(failures = 0, index)).uiState

        assertFalse(state.isLoading)
        assertNull(state.loadError)
        assertEquals("Malmö", state.scoreFor("1280")?.municipalityName)
        assertNotNull(state.sourceRepository)
    }

    @Test
    fun `reports a failed load and retries`() {
        val viewModel = MapViewModel(FakeRepository(failures = 1, index))
        assertNotNull(viewModel.uiState.loadError)
        assertEquals(emptyList<MunicipalityScore>(), viewModel.uiState.municipalityScores)

        viewModel.loadMunicipalities()

        assertNull(viewModel.uiState.loadError)
        assertEquals(1, viewModel.uiState.municipalityScores.size)
    }
}
