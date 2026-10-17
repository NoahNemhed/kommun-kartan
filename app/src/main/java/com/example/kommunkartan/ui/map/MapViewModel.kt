package com.example.kommunkartan.ui.map

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import com.example.kommunkartan.data.MockMunicipalityIndexRepository
import com.example.kommunkartan.data.MunicipalityIndexRepository
import com.example.kommunkartan.data.MunicipalityReadiness
import kotlin.math.roundToInt

/** State consumed by the map screen. It deliberately contains no Compose UI types. */
data class MapUiState(
    val searchQuery: String = "",
    val selectedTab: Int = 0,
    val selectedMunicipalityCode: String? = null,
    val selectedMunicipalityName: String? = null,
    val municipalityIndexes: List<MunicipalityReadiness> = emptyList()
) {
    val selectedMunicipality: MunicipalityReadiness?
        get() = municipalityIndexes.firstOrNull { it.name == selectedMunicipalityName }

    val averageScore: Int
        get() = municipalityIndexes.takeIf { it.isNotEmpty() }
            ?.map { it.index.totalScore }
            ?.average()
            ?.roundToInt()
            ?: 0

    val highestMunicipality: MunicipalityReadiness?
        get() = municipalityIndexes.maxByOrNull { it.index.totalScore }

    val lowestMunicipality: MunicipalityReadiness?
        get() = municipalityIndexes.minByOrNull { it.index.totalScore }

    fun indexFor(name: String) = municipalityIndexes.firstOrNull { it.name == name }?.index
}

/** Owns map-screen state; composables render state and forward user events here. */
class MapViewModel(
    private val municipalityIndexRepository: MunicipalityIndexRepository = MockMunicipalityIndexRepository()
) : ViewModel() {
    var uiState by mutableStateOf(
        MapUiState(municipalityIndexes = municipalityIndexRepository.getMunicipalityIndexes())
    )
        private set

    fun updateSearchQuery(query: String) {
        uiState = uiState.copy(searchQuery = query)
    }

    fun selectTab(tab: Int) {
        uiState = uiState.copy(selectedTab = tab)
    }

    fun selectMunicipality(code: String, name: String) {
        uiState = uiState.copy(
            selectedMunicipalityCode = code,
            selectedMunicipalityName = name
        )
    }
}
