package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.example.kommunkartan.domain.model.MunicipalityScore
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.ui.theme.Spacing
import com.example.kommunkartan.ui.theme.CornerRadius

@Composable
fun SourceListScreen(
    municipality: MunicipalityScore,
    repository: MunicipalSourceRepository,
    innerPadding: PaddingValues = PaddingValues(),
    onSourceSelected: ((String) -> Unit)? = null
) {
    val sources = repository.forMunicipality(municipality.municipalityCode)
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(innerPadding),
        contentPadding = PaddingValues(Spacing.ScreenHorizontal),
        verticalArrangement = Arrangement.spacedBy(Spacing.Medium)
    ) {
        item { Text("VERIFIERINGSUNDERLAG · ${municipality.municipalityName}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        item { SourceHeading("Källor – ${municipality.municipalityName}") }
        item { Text("${sources.size} registrerade källor", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        if (sources.isEmpty()) item {
            SourceCard {
                SourceHeading("Inga källor ännu")
                Text("Inga källor har registrerats för ${municipality.municipalityName}.")
            }
        }
        items(sources, key = { it.id }) { source ->
            SourceCard {
                    Text(source.displayTitle, style = MaterialTheme.typography.titleMedium)
                    SourceMetadata(source)
                    SourceCriteriaSection(source)
                    onSourceSelected?.let { open ->
                        Button(
                            onClick = { open(source.id) },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(CornerRadius.Large),
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.onSurface, contentColor = MaterialTheme.colorScheme.surface)
                        ) { Text("Visa källdetaljer") }
                    }
                    SourceExternalLink(source.url)
                }
        }
    }
}
