package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.resolveCriteria
import com.example.kommunkartan.ui.theme.Spacing
import com.example.kommunkartan.ui.theme.CornerRadius

@Composable
fun SourceCriteriaSection(source: MunicipalSource, showDescriptions: Boolean = false) {
    val criteria = source.resolveCriteria()
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.Small)) {
        Text("Kriterier som källan stöder", style = MaterialTheme.typography.titleSmall)
        if (source.criterionIds.isEmpty()) Text("Ingen kriteriekoppling har registrerats.")
        criteria.supported.forEach { criterion ->
            Text(
                "${criterion.number} · ${criterion.title}",
                modifier = Modifier.background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(CornerRadius.Small)).padding(Spacing.Small),
                style = MaterialTheme.typography.bodyMedium
            )
            if (showDescriptions) Text(criterion.description, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (criteria.unknownIds.isNotEmpty()) Text("En registrerad kriteriekoppling kunde inte identifieras.")
    }
}
