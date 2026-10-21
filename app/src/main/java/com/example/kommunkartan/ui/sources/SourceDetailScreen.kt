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
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.paneTitle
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
        modifier = Modifier.fillMaxSize().padding(innerPadding).semantics { paneTitle = "Källdetaljer – ${municipality.municipalityName}" },
        contentPadding = PaddingValues(Spacing.ScreenHorizontal),
        verticalArrangement = Arrangement.spacedBy(Spacing.Medium)
    ) {
        item { Text("KÄLLDETALJER · ${municipality.municipalityName}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        if (source == null) {
            item { Text("Källan kunde inte hittas för den här kommunen.") }
        } else {
            item { SourceHeading(source.displayTitle) }
            item {
                SourceCard {
                    SourceMetadata(source, municipality.municipalityName)
                    SourceExternalLink(source.url, label = "Öppna originalkälla")
                    Text("Käll-ID: ${source.id}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            item {
                SourceCard {
                    SourceHeading("Underlag och utdrag")
                    SourceEvidence("Evidens", source.evidence, "Ingen evidens har registrerats.")
                    SourceEvidence("Utdrag ur källan", source.snippet, "Inget källutdrag har registrerats.")
                }
            }
            item { SourceCard { SourceCriteriaSection(source, showDescriptions = true) } }
        }
    }
}
