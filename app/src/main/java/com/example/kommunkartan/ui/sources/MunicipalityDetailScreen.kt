package com.example.kommunkartan.ui.sources

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.Color
import com.example.kommunkartan.ui.theme.PlexMono
import com.example.kommunkartan.domain.model.CriterionEvidence
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.MunicipalityAnalysis
import com.example.kommunkartan.domain.model.MunicipalityScore
import com.example.kommunkartan.ui.theme.Spacing

/** Native rendering of AnalysPage from the approved mockup. */
@Composable
fun MunicipalityDetailScreen(
    municipality: MunicipalityScore,
    sourceCount: Int?,
    onShowSources: () -> Unit,
    onBack: () -> Unit,
    innerPadding: PaddingValues = PaddingValues(),
    analysis: MunicipalityAnalysis = MunicipalityAnalysis(municipality, listOf(municipality)),
    onMunicipalityChange: (String) -> Unit = {},
    evidence: Map<String, CriterionEvidence>? = null,
    findSource: (String) -> MunicipalSource? = { null },
    onOpenSource: (String) -> Unit = {}
) {
    BackHandler(onBack = onBack)
    val listState = rememberLazyListState()
    LaunchedEffect(municipality.municipalityCode) { listState.scrollToItem(0) }
    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize().padding(innerPadding)
            .testTag("municipality-analysis").semantics { paneTitle = "Kommunanalys – ${municipality.municipalityName}" },
        contentPadding = PaddingValues(horizontal = Spacing.ScreenHorizontal, vertical = Spacing.ScreenTop),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = onBack, contentPadding = PaddingValues(0.dp)) {
                    Text("← ", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("Till kartan", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                }
                if (analysis.assessment?.isDemo == true) {
                    Text("Exempeldata", fontFamily = PlexMono, fontSize = 9.sp, lineHeight = 13.sp,
                        color = Color(0xFF8A5A00), modifier = Modifier.background(Color(0xFFFFF8E1), RoundedCornerShape(6.dp)).padding(horizontal = 5.dp, vertical = 2.dp))
                }
                var pickerOpen by rememberSaveable { mutableStateOf(false) }
                Box {
                    OutlinedButton(onClick = { pickerOpen = true }, shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                        colors = ButtonDefaults.outlinedButtonColors(containerColor = MaterialTheme.colorScheme.surface, contentColor = MaterialTheme.colorScheme.onSurface)) {
                        Text("${municipality.municipalityName}  ⌄", fontSize = 14.sp, fontWeight = FontWeight.Normal)
                    }
                    DropdownMenu(expanded = pickerOpen, onDismissRequest = { pickerOpen = false }) {
                        analysis.municipalities.sortedBy { it.municipalityName }.forEach { option ->
                            DropdownMenuItem(text = { Text(option.municipalityName) }, onClick = {
                                pickerOpen = false
                                onMunicipalityChange(option.municipalityCode.value)
                            })
                        }
                    }
                }
            }
        }
        item { AnalysisHeader(analysis) }
        item { AnalysisStatistics(analysis) }
        item { AnalysisSummary(analysis) }
        item { AnalysisCriteria(analysis, evidence, findSource, onOpenSource) }
        item { AnalysisNeighbors(analysis, onMunicipalityChange) }
        item { AnalysisSources(municipality, sourceCount, onShowSources) }
        item { AnalysisPager(analysis, onMunicipalityChange) }
        if (analysis.assessment?.isDemo == true) item {
            AnalysisMutedText("Exempeldata: kriteriepoäng och styrkor är fiktiva och återger mockupens demonstration, inte en verifierad kommunbedömning.")
        }
    }
}
