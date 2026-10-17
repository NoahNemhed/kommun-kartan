package com.example.kommunkartan.ui.map

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import com.example.kommunkartan.data.AssetMunicipalityScoreRepository
import com.example.kommunkartan.data.MunicipalityIndexRepository
import com.example.kommunkartan.domain.model.MunicipalityScore
import kotlin.math.roundToInt

/** State consumed by the map screen. It deliberately contains no Compose UI types. */
data class MapUiState(
    val searchQuery: String = "",
    val selectedTab: Int = 0,
    val selectedMunicipalityCode: String? = null,
    val municipalityScores: List<MunicipalityScore> = emptyList()
) {
    val selectedMunicipality: MunicipalityScore?
        get() = selectedMunicipalityCode?.let(::scoreFor)

    val averageScore: Int
        get() = municipalityScores.takeIf { it.isNotEmpty() }
            ?.map { it.readinessIndex.totalScore }
            ?.average()
            ?.roundToInt()
            ?: 0

    val highestMunicipality: MunicipalityScore?
        get() = municipalityScores.maxByOrNull { it.readinessIndex.totalScore }

    val lowestMunicipality: MunicipalityScore?
        get() = municipalityScores.minByOrNull { it.readinessIndex.totalScore }

    fun scoreFor(code: String): MunicipalityScore? =
        municipalityScores.firstOrNull { it.municipalityCode.value == code }
}

/** Owns map-screen state; composables render state and forward user events here. */
class MapViewModel(application: Application) : AndroidViewModel(application) {
    private val municipalityIndexRepository: MunicipalityIndexRepository =
        AssetMunicipalityScoreRepository(application.assets)

    var uiState by mutableStateOf(
        MapUiState(municipalityScores = municipalityIndexRepository.getMunicipalityScores())
    )
        private set

    fun updateSearchQuery(query: String) {
        uiState = uiState.copy(searchQuery = query)
    }

    fun selectTab(tab: Int) {
        uiState = uiState.copy(selectedTab = tab)
    }

    fun selectMunicipality(code: String) {
        uiState = uiState.copy(selectedMunicipalityCode = code)
    }
}
