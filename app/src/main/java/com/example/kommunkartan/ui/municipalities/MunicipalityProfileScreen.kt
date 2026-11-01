package com.example.kommunkartan.ui.municipalities

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.kommunkartan.domain.model.CriterionResult
import com.example.kommunkartan.domain.model.CriterionStatus
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.MunicipalityProfile
import com.example.kommunkartan.ui.map.indexColorFor
import com.example.kommunkartan.ui.sources.CriterionEvidenceSection
import com.example.kommunkartan.ui.theme.Bad
import com.example.kommunkartan.ui.theme.BadContainer
import com.example.kommunkartan.ui.theme.CornerRadius
import com.example.kommunkartan.ui.theme.Good
import com.example.kommunkartan.ui.theme.GoodContainer
import com.example.kommunkartan.ui.theme.PlexMono
import com.example.kommunkartan.ui.theme.Spacing
import com.example.kommunkartan.ui.theme.Warning
import com.example.kommunkartan.ui.theme.WarningContainer

/** Name, AI index, criterion results and sources for one municipality in the Kommuner tab. */
@Composable
fun MunicipalityProfileScreen(
    profile: MunicipalityProfile,
    onShowSources: () -> Unit,
    onBack: () -> Unit,
    innerPadding: PaddingValues = PaddingValues(),
    listState: LazyListState = rememberLazyListState(),
    findSource: (String) -> MunicipalSource? = { null },
    onOpenSource: (String) -> Unit = {}
) {
    val name = profile.municipality.municipalityName
    BackHandler(onBack = onBack)
    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize().padding(innerPadding).testTag("municipality-profile")
            .semantics { paneTitle = "Kommun – $name" },
        contentPadding = PaddingValues(horizontal = Spacing.ScreenHorizontal, vertical = Spacing.ScreenTop),
        verticalArrangement = Arrangement.spacedBy(Spacing.Medium)
    ) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = onBack, contentPadding = PaddingValues(0.dp)) {
                    Text("← Alla kommuner", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelLarge)
                }
                if (profile.assessment?.isDemo == true) {
                    Text("Exempeldata", style = MaterialTheme.typography.labelSmall, fontFamily = PlexMono, color = Warning,
                        modifier = Modifier.background(WarningContainer, RoundedCornerShape(CornerRadius.Small))
                            .padding(horizontal = Spacing.Small, vertical = 2.dp))
                }
            }
        }
        item { NameHeader(profile) }
        item { IndexCard(profile) }
        if (profile.hasMissingInformation) item { MissingInformationCard(profile) }
        item { CriteriaCard(profile, findSource, onOpenSource) }
        item { SourcesCard(profile, onShowSources) }
    }
}

@Composable
private fun NameHeader(profile: MunicipalityProfile) {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.XSmall)) {
        Text("KOMMUN · KOD ${profile.municipality.municipalityCode.value}", style = MaterialTheme.typography.labelSmall,
            fontFamily = PlexMono, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(profile.municipality.municipalityName, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineLarge)
    }
}

@Composable
private fun IndexCard(profile: MunicipalityProfile) {
    val index = profile.municipality.readinessIndex
    val color = indexColorFor(index.totalScore)
    ProfileCard {
        CardLabel("AI-MOGNADSINDEX")
        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(Spacing.Small)) {
            Text("${index.totalScore}", color = color, style = MaterialTheme.typography.displayLarge, fontSize = 52.sp, lineHeight = 52.sp)
            Text("av 100", Modifier.padding(bottom = Spacing.Small), style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text("Nivå ${profile.levelNumber} · ${index.maturityLevel.label}", style = MaterialTheme.typography.labelMedium, fontFamily = PlexMono,
            modifier = Modifier.border(1.5.dp, color, RoundedCornerShape(CornerRadius.Small)).padding(horizontal = Spacing.Small, vertical = 2.dp))
        ScoreBar(index.totalScore / 100f, "AI-mognadsindex: ${index.totalScore} av 100")
        Text("Plats ${profile.rank} av ${profile.municipalityCount} i Skåne", style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** Lists what is missing so absent data is never read as a low result. */
@Composable
private fun MissingInformationCard(profile: MunicipalityProfile) {
    val name = profile.municipality.municipalityName
    val missing = buildList {
        when {
            !profile.criteriaLoaded -> add("Kriterieresultaten kunde inte läsas in.")
            profile.assessedCriteriaCount == 0 -> add("Kriterieresultat saknas för $name. Indexet visas, men inte hur poängen fördelas.")
            profile.assessedCriteriaCount < profile.criteria.size ->
                add("Kriterieresultat saknas för ${profile.criteria.size - profile.assessedCriteriaCount} av ${profile.criteria.size} kriterier.")
        }
        when (profile.sourceCount) {
            null -> add("Källorna kunde inte läsas in.")
            0 -> add("Inga källor är registrerade för $name ännu.")
        }
    }
    Column(
        Modifier.fillMaxWidth().testTag("missing-information")
            .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(CornerRadius.Large))
            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(CornerRadius.Large)).padding(Spacing.Large),
        verticalArrangement = Arrangement.spacedBy(Spacing.Small)
    ) {
        Text("Uppgifter saknas", Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
        missing.forEach { Text("• $it", style = MaterialTheme.typography.bodyMedium) }
        Text("Saknade uppgifter visas som Saknas och räknas aldrig som 0 poäng.", style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun CriteriaCard(profile: MunicipalityProfile, findSource: (String) -> MunicipalSource?, onOpenSource: (String) -> Unit) {
    ProfileCard {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Kriterieresultat", Modifier.weight(1f).semantics { heading() }, style = MaterialTheme.typography.titleLarge)
            Text(
                profile.criteriaTotal?.let { "$it/100 P" } ?: "${profile.assessedCriteriaCount} AV ${profile.criteria.size} BEDÖMDA",
                style = MaterialTheme.typography.labelSmall, fontFamily = PlexMono, color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        profile.criteria.forEachIndexed { index, result ->
            if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
            CriterionRow(result)
            result.evidence?.let { CriterionEvidenceSection(result.criterion, it, findSource, onOpenSource) }
        }
        if (profile.assessment?.isDemo == true) {
            Text("Exempeldata: kriteriepoängen är fiktiva och visar appens funktion, inte en verifierad bedömning av kommunen.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun CriterionRow(result: CriterionResult) {
    val criterion = result.criterion
    Column(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(Spacing.Small)) {
        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.Medium)) {
            Text(criterion.number, Modifier.width(20.dp).padding(top = 2.dp), style = MaterialTheme.typography.labelMedium,
                fontFamily = PlexMono, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Spacing.XSmall)) {
                Text(criterion.title, style = MaterialTheme.typography.titleMedium)
                StatusChip(result.status)
            }
            Text("${result.points ?: "–"}/${criterion.maximumPoints}", style = MaterialTheme.typography.labelLarge, fontFamily = PlexMono)
        }
        ScoreBar(
            result.ratio,
            "${criterion.title}: ${result.points?.let { "$it av ${criterion.maximumPoints} poäng" } ?: "poäng saknas"}"
        )
    }
}

@Composable
private fun StatusChip(status: CriterionStatus) {
    val (background, content) = when (status) {
        CriterionStatus.MET -> GoodContainer to Good
        CriterionStatus.PARTIAL -> WarningContainer to Warning
        CriterionStatus.NOT_MET -> BadContainer to Bad
        CriterionStatus.MISSING -> MaterialTheme.colorScheme.surfaceVariant to MaterialTheme.colorScheme.onSurfaceVariant
    }
    Text(status.label, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold, color = content,
        modifier = Modifier.background(background, RoundedCornerShape(CornerRadius.Pill)).padding(horizontal = Spacing.Small, vertical = 2.dp))
}

@Composable
private fun SourcesCard(profile: MunicipalityProfile, onShowSources: () -> Unit) {
    val name = profile.municipality.municipalityName
    ProfileCard {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Källor", Modifier.weight(1f).semantics { heading() }, style = MaterialTheme.typography.titleLarge)
            Text(profile.sourceCount?.let { "$it DOKUMENT" } ?: "–", style = MaterialTheme.typography.labelSmall,
                fontFamily = PlexMono, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text(
            when (profile.sourceCount) {
                null -> "Källorna kunde inte läsas in just nu."
                0 -> "Inga källdokument är kopplade till $name ännu."
                1 -> "1 registrerad källa ligger till grund för underlaget."
                else -> "${profile.sourceCount} registrerade källor ligger till grund för underlaget."
            },
            style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        OutlinedButton(
            onClick = onShowSources,
            enabled = profile.sourceCount != null,
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
            shape = RoundedCornerShape(CornerRadius.Large),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.onSurface)
        ) { Text("Visa källor", style = MaterialTheme.typography.labelLarge) }
    }
}

@Composable
private fun ProfileCard(content: @Composable ColumnScope.() -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(CornerRadius.Card),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(Modifier.padding(Spacing.Large), verticalArrangement = Arrangement.spacedBy(Spacing.Medium), content = content)
    }
}

@Composable
private fun CardLabel(text: String) {
    Text(text, style = MaterialTheme.typography.labelSmall, fontFamily = PlexMono, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

/** A null ratio leaves the track empty: a missing value has no length to draw. */
@Composable
private fun ScoreBar(ratio: Float?, description: String) {
    Box(
        Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(CornerRadius.Pill))
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .semantics {
                contentDescription = description
                if (ratio != null) progressBarRangeInfo = ProgressBarRangeInfo(ratio, 0f..1f)
            }
    ) {
        if (ratio != null) Box(Modifier.fillMaxWidth(ratio).fillMaxHeight().clip(RoundedCornerShape(CornerRadius.Pill))
            .background(indexColorFor(ratio * 100)))
    }
}
