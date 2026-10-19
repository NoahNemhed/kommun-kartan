package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.ui.theme.CornerRadius
import com.example.kommunkartan.ui.theme.Spacing

/** White outlined cards and muted metadata labels follow the approved reference. */
@Composable
fun SourceCard(content: @Composable ColumnScope.() -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(CornerRadius.Card),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(Spacing.XSmall / 4, MaterialTheme.colorScheme.outline)
    ) {
        Column(Modifier.padding(Spacing.Large), verticalArrangement = Arrangement.spacedBy(Spacing.Medium), content = content)
    }
}

@Composable
fun SourceHeading(text: String) {
    Text(text, modifier = Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
}

@Composable
fun SourceMetadata(source: MunicipalSource, municipalityName: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.Medium)) {
        if (source.isDemo) {
            Column(
                Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(CornerRadius.Large)).padding(Spacing.Medium),
                verticalArrangement = Arrangement.spacedBy(Spacing.XSmall)
            ) {
                Text("Demonstrationsdata", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onPrimaryContainer)
                Text(
                    "Fiktiv källa för att visa appens funktioner. Datum, utdrag och kriteriekopplingar är exempel, inte uppgifter om kommunen. Exempellänkar leder till example.org.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onPrimaryContainer
                )
            }
        }
        SourceMetadataField("Typ", source.displayType)
        SourceMetadataField("Publiceringsdatum", formatSourceDate(source.publicationDate))
        municipalityName?.let { SourceMetadataField("Kommun", it) }
        SourceMetadataField("Originalkälla", source.url?.takeIf { it.isNotBlank() } ?: "URL saknas")
    }
}

@Composable
private fun SourceMetadataField(label: String, value: String) {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.XSmall)) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        SelectionContainer { Text(value, style = MaterialTheme.typography.bodyMedium) }
    }
}
