package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.resolveCriteria
import com.example.kommunkartan.ui.theme.Spacing

@Composable
fun SourceCriteriaSection(source: MunicipalSource) {
    val criteria = source.resolveCriteria()
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.Small)) {
        Text("Kriterier som källan stöder", style = MaterialTheme.typography.titleSmall)
        if (source.criterionIds.isEmpty()) Text("Ingen kriteriekoppling har registrerats.")
        criteria.supported.forEach { criterion ->
            Text("${criterion.number} · ${criterion.title}", style = MaterialTheme.typography.bodyMedium)
        }
        if (criteria.unknownIds.isNotEmpty()) Text("En registrerad kriteriekoppling kunde inte identifieras.")
    }
}
