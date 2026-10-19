package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.paneTitle
import androidx.activity.compose.BackHandler
import com.example.kommunkartan.domain.model.MunicipalityScore
import com.example.kommunkartan.ui.theme.CornerRadius
import com.example.kommunkartan.ui.theme.Spacing

/** Uses existing total scores; no per-criterion results are inferred. */
@Composable
fun MunicipalityDetailScreen(
    municipality: MunicipalityScore,
    sourceCount: Int?,
    onShowSources: () -> Unit,
    onBack: () -> Unit,
    innerPadding: PaddingValues = PaddingValues()
) {
    BackHandler(onBack = onBack)
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(innerPadding).semantics { paneTitle = "Kommunanalys – ${municipality.municipalityName}" },
        contentPadding = PaddingValues(Spacing.ScreenHorizontal),
        verticalArrangement = Arrangement.spacedBy(Spacing.Large)
    ) {
        item { TextButton(onClick = onBack) { Text("Till kartan") } }
        item { Text("KOMMUNANALYS · KOD ${municipality.municipalityCode.value}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        item { SourceHeading(municipality.municipalityName) }
        item {
            SourceCard {
                Text("${municipality.readinessIndex.totalScore}", style = MaterialTheme.typography.displayLarge)
                Text("av 100 · ${municipality.readinessIndex.maturityLevel.label}", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        item {
            SourceCard {
                SourceHeading("Verifieringsunderlag")
                Text(
                    when (sourceCount) {
                        null -> "Antal källor kunde inte läsas in."
                        0 -> "Inga källdokument är kopplade till ${municipality.municipalityName} ännu."
                        else -> "$sourceCount registrerade källor"
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Button(
                    onClick = onShowSources,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(CornerRadius.Large),
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.onSurface, contentColor = MaterialTheme.colorScheme.surface)
                ) { Text("Visa källor") }
            }
        }
    }
}
