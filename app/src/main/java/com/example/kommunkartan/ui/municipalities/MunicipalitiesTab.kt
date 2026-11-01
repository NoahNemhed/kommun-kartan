package com.example.kommunkartan.ui.municipalities

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.domain.model.CriterionAssessment
import com.example.kommunkartan.domain.model.CriterionEvidence
import com.example.kommunkartan.domain.model.MunicipalityProfile
import com.example.kommunkartan.domain.model.MunicipalityScore
import com.example.kommunkartan.ui.sources.SourceFlowScreen
import com.example.kommunkartan.ui.theme.Spacing

/**
 * The Kommuner tab: ranked list → municipality details → the municipality's sources.
 * Navigation stays inside the tab and keeps only the stable municipality code.
 *
 * Null [assessments] or [sourceRepository] means that data has not been loaded.
 * [unscored] lists the municipalities without a score by code, with their names.
 */
@Composable
fun MunicipalitiesTab(
    municipalities: List<MunicipalityScore>,
    innerPadding: PaddingValues = PaddingValues(),
    assessments: Map<String, CriterionAssessment>? = null,
    sourceRepository: MunicipalSourceRepository? = null,
    evidence: Map<String, Map<String, CriterionEvidence>> = emptyMap(),
    unscored: Map<String, String> = emptyMap()
) {
    var query by rememberSaveable { mutableStateOf("") }
    var selectedCode by rememberSaveable { mutableStateOf<String?>(null) }
    var showingSources by rememberSaveable(selectedCode) { mutableStateOf(false) }
    var openSourceId by rememberSaveable(selectedCode) { mutableStateOf<String?>(null) }
    val listState = rememberLazyListState()
    val profileState = rememberSaveable(selectedCode, saver = LazyListState.Saver) { LazyListState() }
    val selected = selectedCode?.let { code -> municipalities.firstOrNull { it.municipalityCode.value == code } }

    when {
        selectedCode == null -> MunicipalityListScreen(
            municipalities = municipalities,
            query = query,
            onQueryChange = { query = it },
            onMunicipalitySelected = { selectedCode = it },
            innerPadding = innerPadding,
            listState = listState,
            unscored = unscored
        )
        selected == null -> MunicipalityNotFound(innerPadding, onBack = { selectedCode = null })
        showingSources && sourceRepository != null -> SourceFlowScreen(
            municipality = selected,
            repository = sourceRepository,
            initialSourceId = openSourceId,
            innerPadding = innerPadding,
            onExit = {
                showingSources = false
                openSourceId = null
            },
            exitLabel = "Till ${selected.municipalityName}"
        )
        else -> MunicipalityProfileScreen(
            profile = MunicipalityProfile.create(
                municipality = selected,
                municipalities = municipalities,
                assessments = assessments,
                sourceCount = sourceRepository?.forMunicipality(selected.municipalityCode)?.size,
                evidence = evidence
            ),
            onShowSources = { showingSources = true },
            onBack = { selectedCode = null },
            innerPadding = innerPadding,
            listState = profileState,
            findSource = { id -> sourceRepository?.find(selected.municipalityCode, id) },
            onOpenSource = { id ->
                openSourceId = id
                showingSources = true
            }
        )
    }
}

/** A saved code can outlive the data it pointed to, e.g. after an app update. */
@Composable
private fun MunicipalityNotFound(innerPadding: PaddingValues, onBack: () -> Unit) {
    BackHandler(onBack = onBack)
    Column(
        Modifier.fillMaxSize().padding(innerPadding).padding(horizontal = Spacing.ScreenHorizontal, vertical = Spacing.ScreenTop),
        verticalArrangement = Arrangement.spacedBy(Spacing.Medium)
    ) {
        Text("Kommunen kunde inte hittas", Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        Text(
            "Kommunen finns inte längre i kommunregistret.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        TextButton(onClick = onBack) { Text("Till alla kommuner") }
    }
}
