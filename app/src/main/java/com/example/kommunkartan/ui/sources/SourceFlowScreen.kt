package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.ui.Modifier
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.lazy.rememberLazyListState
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
    innerPadding: PaddingValues = PaddingValues(),
    onExit: () -> Unit = {},
    exitLabel: String = "Tillbaka"
) {
    var sourceId by rememberSaveable(municipality.municipalityCode.value, initialSourceId) { mutableStateOf(initialSourceId) }
    val listState = rememberLazyListState()
    val goBack: () -> Unit = { if (sourceId != null) sourceId = null else onExit() }
    BackHandler(onBack = goBack)
    Column(Modifier.fillMaxSize().padding(innerPadding)) {
        TextButton(onClick = goBack) {
            Text(if (sourceId != null) "Till källor – ${municipality.municipalityName}" else exitLabel)
        }
        Box(Modifier.weight(1f)) {
            if (sourceId == null) {
                SourceListScreen(municipality, repository, onSourceSelected = { sourceId = it }, listState = listState)
            } else {
                SourceDetailScreen(municipality, sourceId!!, repository)
            }
        }
    }
}
