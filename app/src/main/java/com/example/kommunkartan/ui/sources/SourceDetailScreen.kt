package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.domain.model.MunicipalityScore
import com.example.kommunkartan.ui.theme.Spacing

@Composable
fun SourceDetailScreen(
    municipality: MunicipalityScore,
    sourceId: String,
    repository: MunicipalSourceRepository,
    innerPadding: PaddingValues = PaddingValues()
) {
    val source = repository.find(municipality.municipalityCode, sourceId)
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(innerPadding),
        contentPadding = PaddingValues(Spacing.ScreenHorizontal),
        verticalArrangement = Arrangement.spacedBy(Spacing.Medium)
    ) {
        item { Text("Källdetaljer · ${municipality.municipalityName}", style = MaterialTheme.typography.headlineMedium) }
        if (source == null) {
            item { Text("Källan kunde inte hittas för den här kommunen.") }
        } else {
            item { Text(source.displayTitle, style = MaterialTheme.typography.titleLarge) }
        }
    }
}
