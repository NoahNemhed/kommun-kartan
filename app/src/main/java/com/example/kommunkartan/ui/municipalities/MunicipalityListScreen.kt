package com.example.kommunkartan.ui.municipalities

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.kommunkartan.domain.model.MunicipalityScore
import com.example.kommunkartan.domain.model.rankedByIndex
import com.example.kommunkartan.ui.map.indexColorFor
import com.example.kommunkartan.ui.map.noScoreColor
import com.example.kommunkartan.ui.theme.ComponentSize
import com.example.kommunkartan.ui.theme.CornerRadius
import com.example.kommunkartan.ui.theme.Ink
import com.example.kommunkartan.ui.theme.PlexMono
import com.example.kommunkartan.ui.theme.Spacing

/**
 * Every municipality ranked by AI readiness index; a row opens its details.
 * Municipalities without a score ([unscored], code to name) follow unranked, since
 * a missing score is never ranked as the lowest.
 */
@Composable
fun MunicipalityListScreen(
    municipalities: List<MunicipalityScore>,
    query: String,
    onQueryChange: (String) -> Unit,
    onMunicipalitySelected: (String) -> Unit,
    innerPadding: PaddingValues = PaddingValues(),
    listState: LazyListState = rememberLazyListState(),
    unscored: Map<String, String> = emptyMap()
) {
    val ranked = remember(municipalities) { municipalities.rankedByIndex() }
    val matches = ranked.withIndex().filter { it.value.municipalityName.contains(query.trim(), ignoreCase = true) }
    val unscoredMatches = unscored.entries.sortedBy { it.value }.filter { it.value.contains(query.trim(), ignoreCase = true) }
    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize().padding(innerPadding).testTag("municipality-list")
            .semantics { paneTitle = "Kommuner" },
        contentPadding = PaddingValues(horizontal = Spacing.ScreenHorizontal, vertical = Spacing.ScreenTop),
        verticalArrangement = Arrangement.spacedBy(Spacing.Small)
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.Small)) {
                Text("KOMMUNER · SKÅNE", style = MaterialTheme.typography.labelSmall, fontFamily = PlexMono,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text("Alla kommuner", Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineLarge)
                Text(
                    "${ranked.size} kommuner rankade efter AI-mognadsindex. Tryck på en kommun för att se detaljer." +
                        if (unscored.isEmpty()) "" else " ${unscored.size} saknar poäng och visas sist.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        item {
            OutlinedTextField(
                value = query,
                onValueChange = onQueryChange,
                modifier = Modifier.fillMaxWidth().padding(vertical = Spacing.Small).heightIn(min = ComponentSize.SearchFieldHeight),
                singleLine = true,
                placeholder = { Text("Sök kommun") },
                shape = RoundedCornerShape(CornerRadius.Large),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = MaterialTheme.colorScheme.surface,
                    unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                    focusedBorderColor = MaterialTheme.colorScheme.onSurface,
                    unfocusedBorderColor = MaterialTheme.colorScheme.outline
                )
            )
        }
        if (ranked.isEmpty() && unscored.isEmpty()) item {
            ListMessage("Inga kommuner kunde visas. Kommunregistret saknar poster.")
        } else if (matches.isEmpty() && unscoredMatches.isEmpty()) item {
            ListMessage("Inga kommuner matchar sökningen.")
        }
        items(matches, key = { it.value.municipalityCode.value }) { (index, municipality) ->
            MunicipalityRow(index + 1, municipality, onClick = { onMunicipalitySelected(municipality.municipalityCode.value) })
        }
        if (unscoredMatches.isNotEmpty()) item {
            Text("SAKNAR POÄNG", Modifier.padding(top = Spacing.Medium), style = MaterialTheme.typography.labelSmall,
                fontFamily = PlexMono, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        items(unscoredMatches, key = { "unscored-${it.key}" }) { (_, name) -> UnscoredMunicipalityRow(name) }
    }
}

/** Not clickable: there is no analysis to open without a score. */
@Composable
private fun UnscoredMunicipalityRow(name: String) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = ComponentSize.TouchTarget)
            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(CornerRadius.Large))
            .padding(horizontal = Spacing.Medium, vertical = Spacing.Medium),
        horizontalArrangement = Arrangement.spacedBy(Spacing.Medium),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text("–", Modifier.widthIn(min = 32.dp), style = MaterialTheme.typography.labelMedium, fontFamily = PlexMono,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        Column(Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.titleMedium)
            Text("Poäng saknas · ingen analys ännu", style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text(
            "–",
            Modifier.widthIn(min = 44.dp).background(noScoreColor(), RoundedCornerShape(CornerRadius.Small))
                .padding(horizontal = Spacing.Small, vertical = Spacing.XSmall),
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.labelLarge,
            fontFamily = PlexMono,
            fontWeight = FontWeight.SemiBold
        )
    }
}

@Composable
private fun MunicipalityRow(rank: Int, municipality: MunicipalityScore, onClick: () -> Unit) {
    val index = municipality.readinessIndex
    Card(
        modifier = Modifier.fillMaxWidth()
            .clickable(role = Role.Button, onClickLabel = "Visa detaljer", onClick = onClick),
        shape = RoundedCornerShape(CornerRadius.Large),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = ComponentSize.TouchTarget).padding(horizontal = Spacing.Medium, vertical = Spacing.Medium),
            horizontalArrangement = Arrangement.spacedBy(Spacing.Medium),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("#$rank", Modifier.widthIn(min = 32.dp), style = MaterialTheme.typography.labelMedium, fontFamily = PlexMono,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
            Column(Modifier.weight(1f)) {
                Text(municipality.municipalityName, style = MaterialTheme.typography.titleMedium)
                Text("Nivå ${index.maturityLevel.ordinal + 1} · ${index.maturityLevel.label}",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            val chipColor = indexColorFor(index.totalScore)
            Text(
                "${index.totalScore}",
                Modifier.widthIn(min = 44.dp).background(chipColor, RoundedCornerShape(CornerRadius.Small))
                    .padding(horizontal = Spacing.Small, vertical = Spacing.XSmall),
                color = contentColorOn(chipColor),
                textAlign = TextAlign.Center,
                style = MaterialTheme.typography.labelLarge,
                fontFamily = PlexMono,
                fontWeight = FontWeight.SemiBold
            )
        }
    }
}

/** Yellow and lime index colours need dark text; white on them fails WCAG contrast. */
internal fun contentColorOn(background: Color): Color = if (background.luminance() > 0.179f) Ink else Color.White

@Composable
private fun ListMessage(text: String) {
    Text(text, Modifier.padding(vertical = Spacing.Medium), style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant)
}
