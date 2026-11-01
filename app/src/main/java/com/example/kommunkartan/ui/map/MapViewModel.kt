package com.example.kommunkartan.ui.map

import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.data.MunicipalityIndexRepository
import com.example.kommunkartan.data.RemoteMunicipalityIndexRepository
import com.example.kommunkartan.domain.model.CriterionAssessment
import com.example.kommunkartan.domain.model.CriterionEvidence
import com.example.kommunkartan.domain.model.MunicipalityScore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

/** State consumed by the map screen. It deliberately contains no Compose UI types. */
data class MapUiState(
    val searchQuery: String = "",
    val selectedTab: Int = 0,
    val selectedMunicipalityCode: String? = null,
    val municipalityScores: List<MunicipalityScore> = emptyList(),
    val assessments: Map<String, CriterionAssessment>? = null,
    /** Per municipality code, then criterion ID; empty when the backend sends none. */
    val evidence: Map<String, Map<String, CriterionEvidence>> = emptyMap(),
    val sourceRepository: MunicipalSourceRepository? = null,
    val isLoading: Boolean = false,
    val loadError: String? = null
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
class MapViewModel(
    private val municipalityIndexRepository: MunicipalityIndexRepository = RemoteMunicipalityIndexRepository()
) : ViewModel() {
    var uiState by mutableStateOf(MapUiState())
        private set

    init {
        loadMunicipalities()
    }

    /** Fetches scores, criterion points and sources from the backend. */
    fun loadMunicipalities() {
        uiState = uiState.copy(isLoading = true, loadError = null)
        viewModelScope.launch {
            uiState = try {
                val index = municipalityIndexRepository.getMunicipalityIndex()
                uiState.copy(
                    municipalityScores = index.scores,
                    assessments = index.assessments,
                    evidence = index.evidence,
                    sourceRepository = index.sources,
                    isLoading = false
                )
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                Log.w("MapViewModel", "Could not load municipalities from the backend.", error)
                uiState.copy(isLoading = false, loadError = "Kommundata kunde inte hämtas. Kontrollera anslutningen och försök igen.")
            }
        }
    }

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
