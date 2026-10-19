package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.LineBreak
import com.example.kommunkartan.domain.model.MunicipalityScore
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.ui.theme.Spacing

@Composable
fun SourceListScreen(
    municipality: MunicipalityScore,
    repository: MunicipalSourceRepository,
    innerPadding: PaddingValues = PaddingValues()
) {
    val sources = repository.forMunicipality(municipality.municipalityCode)
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(innerPadding),
        contentPadding = PaddingValues(Spacing.ScreenHorizontal),
        verticalArrangement = Arrangement.spacedBy(Spacing.Medium)
    ) {
        item {
            Text("Källor · ${municipality.municipalityName}", style = MaterialTheme.typography.headlineMedium)
        }
        if (sources.isEmpty()) item {
            Text("Inga källor har registrerats för ${municipality.municipalityName}.")
        }
        items(sources, key = { it.id }) { source ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.padding(Spacing.Large),
                    verticalArrangement = Arrangement.spacedBy(Spacing.Small)
                ) {
                    Text(source.displayTitle, style = MaterialTheme.typography.titleMedium)
                    Text("Typ: ${source.displayType}", style = MaterialTheme.typography.bodyMedium)
                    Text(formatSourceDate(source.publicationDate), style = MaterialTheme.typography.bodyMedium)
                    SelectionContainer {
                        Text(
                            text = source.url?.takeIf { it.isNotBlank() } ?: "URL saknas",
                            modifier = Modifier.fillMaxWidth(),
                            style = MaterialTheme.typography.bodyMedium.merge(TextStyle(lineBreak = LineBreak.Paragraph))
                        )
                    }
                    SourceExternalLink(source.url)
                    SourceCriteriaSection(source)
                }
            }
        }
    }
}
