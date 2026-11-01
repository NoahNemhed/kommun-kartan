package com.example.kommunkartan.ui.sources

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.activity.compose.BackHandler
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.data.MunicipalityBoundaries
import com.example.kommunkartan.domain.model.MunicipalityAnalysis
import com.example.kommunkartan.domain.model.SourceRoute
import com.example.kommunkartan.ui.map.MapScreen
import com.example.kommunkartan.ui.map.MapViewModel
import com.example.kommunkartan.ui.map.AppBottomNavigation

@Composable
fun KommunkartanApp(
    incomingLink: String? = null,
    onLinkHandled: () -> Unit = {},
    sourceRepository: MunicipalSourceRepository? = null,
    map: MapViewModel = viewModel()
) {
    var routeUri by rememberSaveable { mutableStateOf<String?>(null) }
    var detailCode by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(incomingLink) {
        if (incomingLink != null) {
            routeUri = incomingLink
            onLinkHandled()
        }
    }
    val context = LocalContext.current
    val repository = sourceRepository ?: map.uiState.sourceRepository
    val boundaries = remember(context) { runCatching { MunicipalityBoundaries.load(context.assets) }.getOrNull() }
    val selectTab: (Int) -> Unit = { tab ->
        map.selectTab(tab)
        routeUri = null
        detailCode = null
    }
    val route = SourceRoute.parse(routeUri)
    val municipality = route?.let { map.uiState.scoreFor(it.municipalityCode.value) }
    LaunchedEffect(route?.municipalityCode) {
        route?.let {
            map.selectMunicipality(it.municipalityCode.value)
            detailCode = it.municipalityCode.value
        }
    }
    val detailMunicipality = detailCode?.let { map.uiState.scoreFor(it) }
    if (routeUri == null && detailMunicipality == null) {
        MapScreen(map, onMunicipalityDetails = { code ->
            map.selectMunicipality(code)
            detailCode = code
        })
    } else if (routeUri == null && detailMunicipality != null) {
        Scaffold(bottomBar = { AppBottomNavigation(map.uiState.selectedTab, selectTab) }) { padding ->
            MunicipalityDetailScreen(
                municipality = detailMunicipality,
                sourceCount = repository?.forMunicipality(detailMunicipality.municipalityCode)?.size,
                onShowSources = { routeUri = SourceRoute(detailMunicipality.municipalityCode).toUri() },
                onBack = { detailCode = null },
                innerPadding = padding,
                analysis = MunicipalityAnalysis(detailMunicipality, map.uiState.municipalityScores,
                    map.uiState.assessments?.get(detailMunicipality.municipalityCode.value),
                    boundaries?.neighborCodes(detailMunicipality.municipalityCode.value) ?: emptySet()),
                onMunicipalityChange = { code ->
                    map.selectMunicipality(code)
                    detailCode = code
                },
                evidence = map.uiState.evidence[detailMunicipality.municipalityCode.value],
                findSource = { id -> repository?.find(detailMunicipality.municipalityCode, id) },
                onOpenSource = { id -> routeUri = SourceRoute(detailMunicipality.municipalityCode, id).toUri() }
            )
        }
    } else {
        Scaffold(bottomBar = { AppBottomNavigation(map.uiState.selectedTab, selectTab) }) { padding ->
            if (route != null && municipality != null && repository != null) {
                SourceFlowScreen(
                    municipality, repository, route.sourceId, padding,
                    onExit = { routeUri = null },
                    exitLabel = "Till kommunanalys – ${municipality.municipalityName}"
                )
            } else {
                BackHandler { routeUri = null }
                Column(Modifier.fillMaxSize().padding(padding)) {
                    TextButton(onClick = { routeUri = null }) { Text("Till kartan") }
                    Text(when {
                        map.uiState.isLoading -> "Hämtar kommundata…"
                        map.uiState.loadError != null -> map.uiState.loadError!!
                        else -> "Kommunen eller källänken kunde inte hittas."
                    })
                }
            }
        }
    }
}
