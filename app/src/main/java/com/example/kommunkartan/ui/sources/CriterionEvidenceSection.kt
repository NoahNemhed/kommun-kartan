package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.kommunkartan.domain.model.AiCriterion
import com.example.kommunkartan.domain.model.CriterionEvidence
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.ui.theme.ComponentSize
import com.example.kommunkartan.ui.theme.CornerRadius
import com.example.kommunkartan.ui.theme.PlexMono
import com.example.kommunkartan.ui.theme.Spacing

/**
 * The evidence behind one criterion's points: the rationale and every verified quote,
 * each linked to its source. Collapsed by default so the criteria list stays scannable.
 * Text is shown as plain, selectable text and never interpreted as HTML.
 */
@Composable
fun CriterionEvidenceSection(
    criterion: AiCriterion,
    evidence: CriterionEvidence,
    findSource: (String) -> MunicipalSource?,
    onOpenSource: (String) -> Unit
) {
    var expanded by rememberSaveable(evidence) { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().testTag("criterion-evidence-${criterion.number}"), verticalArrangement = Arrangement.spacedBy(Spacing.Small)) {
        TextButton(onClick = { expanded = !expanded }, contentPadding = PaddingValues(0.dp),
            modifier = Modifier.heightIn(min = ComponentSize.TouchTarget)) {
            Text(if (expanded) "Dölj underlag" else "Visa underlag (${quoteCount(evidence.quotes.size)})",
                style = MaterialTheme.typography.labelLarge)
        }
        if (expanded) {
            evidence.rationale?.let { rationale ->
                Text("MOTIVERING", style = MaterialTheme.typography.labelSmall, fontFamily = PlexMono,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                SelectionContainer { Text(rationale, style = MaterialTheme.typography.bodyMedium) }
            }
            if (evidence.quotes.isEmpty()) {
                Text("Inga verifierade citat belägger ${criterion.title.replaceFirstChar { it.lowercase() }}.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            evidence.quotes.forEach { quote ->
                val source = findSource(quote.sourceId)
                Column(
                    Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(CornerRadius.Medium))
                        .padding(horizontal = Spacing.Medium, vertical = Spacing.Small),
                    verticalArrangement = Arrangement.spacedBy(Spacing.XSmall)
                ) {
                    SelectionContainer { Text("”${quote.quote}”", style = MaterialTheme.typography.bodyMedium) }
                    if (source != null) {
                        TextButton(onClick = { onOpenSource(source.id) }, contentPadding = PaddingValues(0.dp),
                            modifier = Modifier.heightIn(min = ComponentSize.TouchTarget)) {
                            Text("Källa: ${source.displayTitle} →", style = MaterialTheme.typography.labelMedium,
                                maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                    } else {
                        Text("Källan finns inte i källistan.", style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

private fun quoteCount(count: Int): String = if (count == 0) "inga citat" else "$count citat"
