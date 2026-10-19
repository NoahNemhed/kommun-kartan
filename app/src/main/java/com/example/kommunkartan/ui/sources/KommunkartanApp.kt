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
import com.example.kommunkartan.domain.model.SourceRoute
import com.example.kommunkartan.ui.map.MapScreen
import com.example.kommunkartan.ui.map.MapViewModel

@Composable
fun KommunkartanApp(
    incomingLink: String? = null,
    onLinkHandled: () -> Unit = {},
    sourceRepository: MunicipalSourceRepository? = null
) {
    val map: MapViewModel = viewModel()
    var routeUri by rememberSaveable { mutableStateOf<String?>(null) }
    var detailCode by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(incomingLink) {
        if (incomingLink != null) {
            routeUri = incomingLink
            onLinkHandled()
        }
    }
    val context = LocalContext.current
    val repository = remember(context, sourceRepository) { runCatching { sourceRepository ?: MunicipalSourceRepository.load(context.assets) } }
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
        Scaffold { padding ->
            MunicipalityDetailScreen(
                municipality = detailMunicipality,
                sourceCount = repository.getOrNull()?.forMunicipality(detailMunicipality.municipalityCode)?.size ?: 0,
                onShowSources = { routeUri = SourceRoute(detailMunicipality.municipalityCode).toUri() },
                onBack = { detailCode = null },
                innerPadding = padding
            )
        }
    } else {
        Scaffold { padding ->
            if (route != null && municipality != null && repository.isSuccess) {
                SourceFlowScreen(
                    municipality, repository.getOrThrow(), route.sourceId, padding,
                    onExit = { routeUri = null },
                    exitLabel = "Till kommunanalys – ${municipality.municipalityName}"
                )
            } else {
                BackHandler { routeUri = null }
                Column(Modifier.fillMaxSize().padding(padding)) {
                    TextButton(onClick = { routeUri = null }) { Text("Till kartan") }
                    Text(if (repository.isFailure) "Källorna kunde inte läsas in." else "Kommunen eller källänken kunde inte hittas.")
                }
            }
        }
    }
}
