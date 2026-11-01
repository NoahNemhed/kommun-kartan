package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.kommunkartan.domain.model.*
import com.example.kommunkartan.ui.map.indexColorFor
import com.example.kommunkartan.ui.theme.PlexMono
import kotlin.math.abs

@Composable
internal fun AnalysisLabel(text: String, modifier: Modifier = Modifier, size: Int = 11) {
    Text(text, modifier, fontFamily = PlexMono, fontWeight = FontWeight.Medium, fontSize = size.sp,
        lineHeight = 16.sp, letterSpacing = (size * .08).sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
internal fun AnalysisMutedText(text: String) {
    Text(text, fontSize = 13.sp, lineHeight = 19.5.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
internal fun AnalysisCard(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Card(modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)) {
        Column(Modifier.padding(16.dp), content = content)
    }
}

@Composable
internal fun AnalysisHeader(analysis: MunicipalityAnalysis) {
    val municipality = analysis.municipality
    val color = indexColorFor(municipality.readinessIndex.totalScore)
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Bottom) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            AnalysisLabel("KOMMUNANALYS · KOD ${municipality.municipalityCode.value}")
            Text(municipality.municipalityName, modifier = Modifier.semantics { heading() },
                fontSize = 32.sp, lineHeight = 35.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-.8).sp)
            Text("Nivå ${analysis.levelNumber}: ${municipality.readinessIndex.maturityLevel.label}",
                fontFamily = PlexMono, fontSize = 11.sp, lineHeight = 15.sp,
                modifier = Modifier.border(1.5.dp, color, RoundedCornerShape(6.dp)).padding(horizontal = 7.dp, vertical = 2.dp))
        }
        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("${municipality.readinessIndex.totalScore}", color = color, fontSize = 52.sp, lineHeight = 52.sp,
                fontWeight = FontWeight.ExtraBold, letterSpacing = (-1.56).sp)
            Text("av 100", fontSize = 11.sp, lineHeight = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
internal fun AnalysisStatistics(analysis: MunicipalityAnalysis) {
    val total = analysis.municipality.readinessIndex.totalScore
    val fontScale = LocalDensity.current.fontScale
    BoxWithConstraints {
        val wrap = maxWidth < 340.dp || fontScale > 1.3f
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                AnalysisStat("POÄNG", "$total", "/100", Modifier.weight(1f))
                AnalysisStat("RANG", "${analysis.rank}", "av ${analysis.municipalities.size}", Modifier.weight(1f))
                if (!wrap) {
                    AnalysisStat("NIVÅ", "${analysis.levelNumber}", analysis.municipality.readinessIndex.maturityLevel.label, Modifier.weight(1f))
                    AnalysisStat("MOT SNITT", signed(analysis.difference), "snitt ${analysis.average}", Modifier.weight(1f),
                        if (analysis.difference >= 0) Color(0xFF15803D) else Color(0xFFB91C1C))
                }
            }
            if (wrap) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                AnalysisStat("NIVÅ", "${analysis.levelNumber}", analysis.municipality.readinessIndex.maturityLevel.label, Modifier.weight(1f))
                AnalysisStat("MOT SNITT", signed(analysis.difference), "snitt ${analysis.average}", Modifier.weight(1f),
                    if (analysis.difference >= 0) Color(0xFF15803D) else Color(0xFFB91C1C))
            }
        }
    }
}

@Composable
private fun AnalysisStat(label: String, value: String, suffix: String, modifier: Modifier, color: Color = MaterialTheme.colorScheme.onSurface) {
    Card(modifier, shape = RoundedCornerShape(12.dp), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(label, fontFamily = PlexMono, fontSize = 9.sp, lineHeight = 14.sp, letterSpacing = .36.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            Text(value, fontSize = 20.sp, lineHeight = 30.sp, fontWeight = FontWeight.Bold, color = color)
            Text(suffix, fontSize = 11.sp, lineHeight = 17.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
internal fun AnalysisSummary(analysis: MunicipalityAnalysis) {
    val light = MaterialTheme.colorScheme.background.luminance() > .5f
    Column(Modifier.fillMaxWidth().border(1.dp, if (light) Color(0xFFCFE5D5) else MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp))
        .background(if (light) Color(0xFFEEF6F0) else MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(14.dp)).padding(18.dp, 16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)) {
        AnalysisLabel("SAMMANFATTNING")
        val summary = buildAnnotatedString {
            withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(analysis.municipality.municipalityName) }
            append(" får ${analysis.municipality.readinessIndex.totalScore} av 100 poäng och hamnar på plats ${analysis.rank} av ${analysis.municipalities.size} i Skåne, ${abs(analysis.difference)} poäng ${if (analysis.difference >= 0) "över" else "under"} snittet.")
            val strongest = analysis.strongest
            val weakest = analysis.weakest
            if (strongest.isNotEmpty() && weakest.isNotEmpty()) {
                append(" Starkast inom ")
                appendCriteria(strongest)
                append(", störst förbättringspotential inom ")
                appendCriteria(weakest)
                append(".")
            } else if (analysis.assessment != null && analysis.municipality.readinessIndex.totalScore == 0) {
                append(" Inget av kriterierna har belagts med underlag.")
            }
        }
        Text(summary, fontSize = 15.sp, lineHeight = 22.5.sp)
    }
}

/** "a", "a och b", "a, b och c", with each criterion title in semibold. */
private fun AnnotatedString.Builder.appendCriteria(criteria: List<AiCriterion>) {
    criteria.forEachIndexed { index, criterion ->
        if (index > 0) append(if (index == criteria.lastIndex) " och " else ", ")
        withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(criterion.title.replaceFirstChar { it.lowercase() }) }
    }
}

/** [evidence] is null when the backend sends none; the criteria are then shown without it. */
@Composable
internal fun AnalysisCriteria(
    analysis: MunicipalityAnalysis,
    evidence: Map<String, CriterionEvidence>? = null,
    findSource: (String) -> MunicipalSource? = { null },
    onOpenSource: (String) -> Unit = {}
) {
    val largeText = LocalDensity.current.fontScale > 1.3f
    AnalysisCard {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Granskningskriterier", Modifier.semantics { heading() }, fontSize = 17.sp, lineHeight = 22.sp, fontWeight = FontWeight.Bold)
            Text("5 kriterier · max 100 p", fontFamily = PlexMono, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Spacer(Modifier.height(14.dp))
        aiCriteria.forEachIndexed { index, criterion ->
            if (index > 0) {
                Spacer(Modifier.height(14.dp))
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                Spacer(Modifier.height(14.dp))
            }
            val points = analysis.assessment?.points?.get(criterion.number)
            val ratio = points?.toFloat()?.div(criterion.maximumPoints)
            val status = when { ratio == null -> "Saknas"; ratio >= .85f -> "Uppfyllt"; ratio >= .35f -> "Delvis"; else -> "Ej uppfyllt" }
            val statusBg = when(status) { "Uppfyllt" -> Color(0xFFDCFCE7); "Delvis" -> Color(0xFFFEF3C7); "Ej uppfyllt" -> Color(0xFFFEE2E2); else -> MaterialTheme.colorScheme.surfaceVariant }
            val statusInk = when(status) { "Uppfyllt" -> Color(0xFF166534); "Delvis" -> Color(0xFF92400E); "Ej uppfyllt" -> Color(0xFF991B1B); else -> MaterialTheme.colorScheme.onSurfaceVariant }
            if (largeText) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(criterion.number, fontFamily = PlexMono, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(criterion.title, Modifier.weight(1f), fontSize = 15.sp, lineHeight = 22.sp, fontWeight = FontWeight.SemiBold)
                }
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.End), verticalAlignment = Alignment.CenterVertically) {
                    AssessmentStatus(status, statusBg, statusInk)
                    AssessmentPoints(criterion, points)
                }
            } else Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(criterion.number, Modifier.width(20.dp), fontFamily = PlexMono, fontSize = 12.sp, lineHeight = 18.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Box(Modifier.weight(1f)) {
                    Text(criterion.title, Modifier.widthIn(max = 170.dp), fontSize = 15.sp, lineHeight = 22.sp, fontWeight = FontWeight.SemiBold)
                }
                AssessmentStatus(status, statusBg, statusInk)
                AssessmentPoints(criterion, points)
            }
            Spacer(Modifier.height(8.dp))
            Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(99.dp)).background(MaterialTheme.colorScheme.surfaceVariant)
                .semantics { contentDescription = "${criterion.title}: ${points?.let { "$it av ${criterion.maximumPoints} poäng" } ?: "poäng saknas"}"; if (ratio != null) progressBarRangeInfo = ProgressBarRangeInfo(ratio, 0f..1f) }) {
                if (ratio != null) Box(Modifier.fillMaxWidth(ratio).fillMaxHeight().clip(RoundedCornerShape(99.dp)).background(indexColorFor(ratio * 100)))
            }
            Spacer(Modifier.height(8.dp))
            AnalysisMutedText(criterion.description)
            evidence?.get(criterion.number)?.let { CriterionEvidenceSection(criterion, it, findSource, onOpenSource) }
        }
    }
}

@Composable
private fun AssessmentStatus(status: String, background: Color, color: Color) {
    Text(status, fontSize = 11.sp, lineHeight = 15.sp, fontWeight = FontWeight.SemiBold, color = color,
        modifier = Modifier.background(background, RoundedCornerShape(99.dp)).padding(horizontal = 8.dp, vertical = 2.dp))
}

@Composable
private fun AssessmentPoints(criterion: AiCriterion, points: Int?) {
    Text("${points ?: "–"}/${criterion.maximumPoints}", fontFamily = PlexMono, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, lineHeight = 19.5.sp)
}

@Composable
internal fun AnalysisNeighbors(analysis: MunicipalityAnalysis, onChange: (String) -> Unit) {
    AnalysisCard {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Jämförelse i närområdet", fontSize = 17.sp, fontWeight = FontWeight.Bold)
            Text("${analysis.neighbors.size - 1} grannar", fontFamily = PlexMono, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Spacer(Modifier.height(14.dp))
        analysis.neighbors.forEach { municipality ->
            val self = municipality.municipalityCode == analysis.municipality.municipalityCode
            val delta = municipality.readinessIndex.totalScore - analysis.municipality.readinessIndex.totalScore
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp))
                .background(if (self) MaterialTheme.colorScheme.primaryContainer.copy(alpha = .35f) else Color.Transparent)
                .clickable(role = Role.Button) { onChange(municipality.municipalityCode.value) }.padding(8.dp, 10.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("#${analysis.rankOf(municipality)}", modifier = Modifier.width(30.dp), fontFamily = PlexMono, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(municipality.municipalityName, Modifier.weight(1f), fontSize = 14.sp, fontWeight = if(self) FontWeight.SemiBold else FontWeight.Normal)
                Text(if(self) "–" else signed(delta), fontSize = 12.sp, color = if(delta < 0) Color(0xFFB91C1C) else MaterialTheme.colorScheme.onSurfaceVariant)
                Text("${municipality.readinessIndex.totalScore} p", fontFamily = PlexMono, fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
                    color = Color.White, modifier = Modifier.background(indexColorFor(municipality.readinessIndex.totalScore), RoundedCornerShape(6.dp)).padding(8.dp, 3.dp))
            }
        }
    }
}

@Composable
internal fun AnalysisSources(municipality: MunicipalityScore, sourceCount: Int?, onShowSources: () -> Unit) {
    AnalysisCard {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Verifieringsunderlag", fontSize = 17.sp, fontWeight = FontWeight.Bold)
            Text(sourceCount?.let { "$it dokument" } ?: "–", fontFamily = PlexMono, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Spacer(Modifier.height(14.dp))
        Text(when(sourceCount) {
            null -> "Antal källor kunde inte läsas in."
            0 -> "Inga källdokument är kopplade till ${municipality.municipalityName} ännu."
            else -> "$sourceCount registrerade källor"
        }, modifier = Modifier.fillMaxWidth().border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(12.dp)).padding(16.dp),
            fontSize = 14.sp, lineHeight = 21.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(10.dp))
        OutlinedButton(onClick = onShowSources, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
            shape = RoundedCornerShape(12.dp), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.onSurface)) {
            Text("Visa källor", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
internal fun AnalysisPager(analysis: MunicipalityAnalysis, onChange: (String) -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        listOf(analysis.previous, analysis.next).forEachIndexed { index, municipality ->
            if (municipality == null) Spacer(Modifier.weight(1f)) else {
                AnalysisCard(Modifier.weight(1f).clickable(role = Role.Button) { onChange(municipality.municipalityCode.value) }) {
                    Text(if(index == 0) "← #${analysis.rankOf(municipality)}" else "#${analysis.rankOf(municipality)} →",
                        fontFamily = PlexMono, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(municipality.municipalityName, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

private fun signed(value: Int): String = if (value > 0) "+$value" else "$value"
