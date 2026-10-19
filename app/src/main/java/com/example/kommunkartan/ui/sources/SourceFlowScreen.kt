package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.domain.model.MunicipalityScore

/** Keep the stable selected ID, never a list index or a record serialized into a route. */
@Composable
fun SourceFlowScreen(
    municipality: MunicipalityScore,
    repository: MunicipalSourceRepository,
    initialSourceId: String? = null,
    innerPadding: PaddingValues = PaddingValues()
) {
    var sourceId by rememberSaveable(municipality.municipalityCode.value, initialSourceId) { mutableStateOf(initialSourceId) }
    if (sourceId == null) {
        SourceListScreen(municipality, repository, innerPadding, onSourceSelected = { sourceId = it })
    } else {
        SourceDetailScreen(municipality, sourceId!!, repository, innerPadding)
    }
}
