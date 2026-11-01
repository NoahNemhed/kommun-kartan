package com.example.kommunkartan.ui.map

import android.content.Context
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.TextButton
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.IntSize
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.kommunkartan.domain.model.MaturityLevel
import com.example.kommunkartan.domain.model.CriterionAssessment
import com.example.kommunkartan.domain.model.MunicipalityAnalysis
import com.example.kommunkartan.domain.model.MunicipalityScore
import com.example.kommunkartan.domain.model.aiCriteria
import com.example.kommunkartan.ui.theme.Accent
import com.example.kommunkartan.ui.theme.Bad
import com.example.kommunkartan.ui.theme.ComponentSize
import com.example.kommunkartan.ui.theme.CornerRadius
import com.example.kommunkartan.ui.theme.Good
import com.example.kommunkartan.ui.theme.Spacing
import com.example.kommunkartan.ui.theme.Warning
import com.example.kommunkartan.ui.methodology.MethodologyScreen
import com.example.kommunkartan.ui.municipalities.MunicipalitiesTab
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.cos

/**
 * AP-12's screen shell. Geographic data and municipality interaction are deliberately
 * kept out of this screen until AP-13 through AP-16.
 */
@Composable
fun MapScreen(viewModel: MapViewModel = viewModel(), onMunicipalityDetails: (String) -> Unit = {}) {
    val uiState = viewModel.uiState
    val context = androidx.compose.ui.platform.LocalContext.current
    val polygons = remember(context) { loadSkanePolygons(context) }
    // Municipalities on the map without a score, code to name. They are shown as
    // missing, never as 0 points, and are left out of averages and rankings.
    val unscored = remember(polygons, uiState.municipalityScores) {
        polygons.filter { uiState.scoreFor(it.code) == null }.associate { it.code to it.name }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        bottomBar = {
            AppBottomNavigation(
                selectedTab = uiState.selectedTab,
                onTabSelected = viewModel::selectTab
            )
        }
    ) { innerPadding ->
        val waitingForData = uiState.municipalityScores.isEmpty() && (uiState.isLoading || uiState.loadError != null)
        when {
            uiState.selectedTab == 2 -> MethodologyScreen(innerPadding = innerPadding)
            waitingForData -> MunicipalityDataStatus(
                isLoading = uiState.isLoading,
                error = uiState.loadError,
                onRetry = viewModel::loadMunicipalities,
                innerPadding = innerPadding
            )
            uiState.selectedTab == 1 -> MunicipalitiesTab(
                municipalities = uiState.municipalityScores,
                innerPadding = innerPadding,
                assessments = uiState.assessments,
                sourceRepository = uiState.sourceRepository,
                evidence = uiState.evidence,
                unscored = unscored
            )
            else -> MapContent(
                innerPadding = innerPadding,
                uiState = uiState,
                polygons = polygons,
                unscored = unscored,
                onQueryChanged = viewModel::updateSearchQuery,
                onMunicipalitySelected = viewModel::selectMunicipality,
                onMunicipalityDetails = onMunicipalityDetails
            )
        }
    }
}

/** Shown on the data tabs until the backend has answered. */
@Composable
private fun MunicipalityDataStatus(
    isLoading: Boolean,
    error: String?,
    onRetry: () -> Unit,
    innerPadding: androidx.compose.foundation.layout.PaddingValues
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(innerPadding)
            .padding(horizontal = Spacing.ScreenHorizontal),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        if (isLoading) {
            CircularProgressIndicator()
            Spacer(Modifier.height(Spacing.Medium))
            Text("Hämtar kommundata…", style = MaterialTheme.typography.bodyMedium)
        } else {
            Text(error.orEmpty(), style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center)
            Spacer(Modifier.height(Spacing.Medium))
            OutlinedButton(onClick = onRetry) { Text("Försök igen") }
        }
    }
}

@Composable
private fun MapContent(
    innerPadding: androidx.compose.foundation.layout.PaddingValues,
    uiState: MapUiState,
    polygons: List<MunicipalityPolygon>,
    unscored: Map<String, String>,
    onQueryChanged: (String) -> Unit,
    onMunicipalitySelected: (String) -> Unit,
    onMunicipalityDetails: (String) -> Unit
) {
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(horizontal = Spacing.ScreenHorizontal),
            verticalArrangement = Arrangement.spacedBy(Spacing.Large)
        ) {
            item { Spacer(Modifier.height(Spacing.XSmall)) }
            item { AppHeader() }
            item {
                SearchField(
                    query = uiState.searchQuery,
                    onQueryChanged = onQueryChanged
                )
            }
            if (uiState.searchQuery.isNotBlank()) {
                val matches = uiState.municipalityScores.filter {
                    it.municipalityName.contains(uiState.searchQuery.trim(), ignoreCase = true)
                }
                val unscoredMatches = unscored.filterValues { it.contains(uiState.searchQuery.trim(), ignoreCase = true) }.toList()
                if (matches.isEmpty() && unscoredMatches.isEmpty()) item { Text("Inga kommuner matchar sökningen.") }
                items(matches, key = { "search-${it.municipalityCode.value}" }) { municipality ->
                    TextButton(onClick = {
                        onMunicipalitySelected(municipality.municipalityCode.value)
                        onMunicipalityDetails(municipality.municipalityCode.value)
                    }, modifier = Modifier.fillMaxWidth()) { Text(municipality.municipalityName) }
                }
                // Without a score there is no analysis to open; select it on the map instead.
                items(unscoredMatches, key = { "search-${it.first}" }) { (code, name) ->
                    TextButton(onClick = { onMunicipalitySelected(code) }, modifier = Modifier.fillMaxWidth()) {
                        Text("$name · poäng saknas")
                    }
                }
            }
            item {
                Text(
                    text = "Kartläggning av hur Skånes kommuner arbetar med AI – från styrdokument och piloter till medborgarnära tjänster och öppna data.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            item { Statistics(uiState, unscored.size) }
            item {
                MapCard(
                    uiState = uiState,
                    polygons = polygons,
                    showNoScore = unscored.isNotEmpty(),
                    onMunicipalitySelected = onMunicipalitySelected
                )
            }
            val selectedCode = uiState.selectedMunicipalityCode
            val selectedWithoutScore = selectedCode?.let { unscored[it] }
            uiState.selectedMunicipality?.let { municipality ->
                item {
                    SelectedMunicipalityPanel(
                        municipality = municipality,
                        municipalities = uiState.municipalityScores,
                        assessment = uiState.assessments?.get(municipality.municipalityCode.value),
                        onOpenAnalysis = { onMunicipalityDetails(municipality.municipalityCode.value) }
                    )
                }
            }
            if (selectedCode != null && selectedWithoutScore != null) {
                item { NoScorePanel(selectedWithoutScore, selectedCode) }
            }
            item { Spacer(Modifier.height(Spacing.XLarge)) }
        }
    }

@Composable
private fun AppHeader() {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Medium))
                .background(
                    Brush.sweepGradient(
                        listOf(Bad, Warning, Good, Accent, Bad)
                    )
                )
        )
        Spacer(Modifier.width(Spacing.Medium))
        Column {
            Text(
                text = "Kommunkartan",
                style = MaterialTheme.typography.titleLarge
            )
            Text(
                text = "AI-mognadsindex i Skåne",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun SearchField(query: String, onQueryChanged: (String) -> Unit) {
    OutlinedTextField(
        value = query,
        onValueChange = onQueryChanged,
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = ComponentSize.SearchFieldHeight),
        singleLine = true,
        leadingIcon = { SearchIcon() },
        placeholder = { Text("Sök kommun") },
        shape = androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Large),
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = MaterialTheme.colorScheme.surface,
            unfocusedContainerColor = MaterialTheme.colorScheme.surface,
            focusedBorderColor = MaterialTheme.colorScheme.onSurface,
            unfocusedBorderColor = MaterialTheme.colorScheme.outline
        )
    )
}

@Composable
private fun SearchIcon() {
    val iconColor = MaterialTheme.colorScheme.onSurfaceVariant
    Canvas(modifier = Modifier.size(20.dp)) {
        val strokeWidth = 1.8.dp.toPx()
        val circleCenter = Offset(size.width * 0.43f, size.height * 0.43f)
        val radius = size.minDimension * 0.25f

        drawCircle(
            color = iconColor,
            radius = radius,
            center = circleCenter,
            style = Stroke(width = strokeWidth)
        )
        drawLine(
            color = iconColor,
            start = Offset(size.width * 0.61f, size.height * 0.61f),
            end = Offset(size.width * 0.84f, size.height * 0.84f),
            strokeWidth = strokeWidth
        )
    }
}

/** Snitt, Högst and Lägst cover scored municipalities only; [unscoredCount] is shown beside the count. */
@Composable
private fun Statistics(uiState: MapUiState, unscoredCount: Int) {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.Small)) {
        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.Small)) {
            StatCard("Snitt", uiState.averageScore.toString(), "/100", Modifier.weight(1f))
            StatCard(
                "Högst",
                uiState.highestMunicipality?.readinessIndex?.totalScore?.toString() ?: "–",
                uiState.highestMunicipality?.municipalityName ?: "–",
                Modifier.weight(1f),
                Good
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.Small)) {
            StatCard(
                "Lägst",
                uiState.lowestMunicipality?.readinessIndex?.totalScore?.toString() ?: "–",
                uiState.lowestMunicipality?.municipalityName ?: "–",
                Modifier.weight(1f),
                Bad
            )
            StatCard(
                "Kommuner",
                uiState.municipalityScores.size.toString(),
                if (unscoredCount == 0) "" else "av ${uiState.municipalityScores.size + unscoredCount}",
                Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun StatCard(
    label: String,
    value: String,
    suffix: String,
    modifier: Modifier,
    valueColor: Color = MaterialTheme.colorScheme.onSurface
) {
    Card(
        modifier = modifier,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        shape = androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Large)
    ) {
        Column(
            modifier = Modifier.padding(Spacing.Medium),
            verticalArrangement = Arrangement.spacedBy(Spacing.XSmall)
        ) {
            Text(
                text = label.uppercase(),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Row(verticalAlignment = Alignment.Bottom) {
                Text(
                    text = value,
                    style = MaterialTheme.typography.headlineMedium,
                    color = valueColor
                )
                if (suffix.isNotEmpty()) {
                    Spacer(Modifier.width(Spacing.XSmall))
                    Text(
                        text = suffix,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }
}

@Composable
private fun MapCard(
    uiState: MapUiState,
    polygons: List<MunicipalityPolygon>,
    showNoScore: Boolean,
    onMunicipalitySelected: (String) -> Unit
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        shape = androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Card)
    ) {
        Column(
            modifier = Modifier.padding(Spacing.Large),
            verticalArrangement = Arrangement.spacedBy(Spacing.Medium)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "GEOGRAFISK FÖRDELNING",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(ComponentSize.MapHeight)
                    .clip(androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Large))
                    .background(MaterialTheme.colorScheme.surfaceVariant)
                    .border(
                        width = 1.dp,
                        color = MaterialTheme.colorScheme.outline,
                        shape = androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Large)
                    ),
                contentAlignment = Alignment.Center
            ) {
                SkaneRegion(
                    polygons = polygons,
                    selectedMunicipalityCode = uiState.selectedMunicipalityCode,
                    scoreForMunicipalityCode = { code -> uiState.scoreFor(code)?.readinessIndex?.totalScore },
                    onMunicipalitySelected = onMunicipalitySelected
                )
            }
            MapLegend(showNoScore)
        }
    }
}

/** The mobile counterpart to the web mock-up's detail card beside the map. */
@Composable
private fun SelectedMunicipalityPanel(
    municipality: MunicipalityScore,
    municipalities: List<MunicipalityScore>,
    assessment: CriterionAssessment?,
    onOpenAnalysis: () -> Unit
) {
    val analysis = remember(municipality, municipalities, assessment) {
        MunicipalityAnalysis(municipality, municipalities, assessment)
    }
    val score = municipality.readinessIndex.totalScore
    val scoreColor = indexColorFor(score)

    Card(
        modifier = Modifier.testTag("selected-municipality-panel"),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        shape = androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Card)
    ) {
        Column(
            modifier = Modifier.padding(Spacing.Large),
            verticalArrangement = Arrangement.spacedBy(Spacing.Medium)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Spacing.XSmall)) {
                    Text(municipality.municipalityName, style = MaterialTheme.typography.headlineSmall)
                    Text(
                        text = "Nivå ${analysis.levelNumber}: ${municipality.readinessIndex.maturityLevel.label}",
                        style = MaterialTheme.typography.labelMedium,
                        color = scoreColor,
                        modifier = Modifier
                            .border(1.dp, scoreColor, androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Small))
                            .padding(horizontal = Spacing.Small, vertical = Spacing.XSmall)
                    )
                    Text(
                        text = "Rang ${analysis.rank} av ${municipalities.size} · kod ${municipality.municipalityCode.value}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Spacer(Modifier.width(Spacing.Medium))
                Column(horizontalAlignment = Alignment.End) {
                    Text(score.toString(), style = MaterialTheme.typography.displayMedium, color = scoreColor)
                    Text("av 100", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }

            if (assessment == null) {
                Text(
                    text = "Kriterieresultat saknas för ${municipality.municipalityName}.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            } else {
                aiCriteria.forEach { criterion ->
                    val points = assessment.points[criterion.number]
                    CriterionScoreRow(
                        title = criterion.title,
                        points = points,
                        maximum = criterion.maximumPoints,
                        color = scoreColor
                    )
                }
            }

            OutlinedButton(onClick = onOpenAnalysis, modifier = Modifier.fillMaxWidth()) {
                Text("Öppna kommunanalys")
            }
        }
    }
}

/** A tapped municipality without a score: shown as missing, never as 0 or the lowest level. */
@Composable
private fun NoScorePanel(name: String, code: String) {
    Card(
        modifier = Modifier.testTag("selected-municipality-panel"),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        shape = androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Card)
    ) {
        Column(
            modifier = Modifier.padding(Spacing.Large),
            verticalArrangement = Arrangement.spacedBy(Spacing.Medium)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Spacing.XSmall)) {
                    Text(name, style = MaterialTheme.typography.headlineSmall)
                    Text(
                        text = "Poäng saknas",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier
                            .border(1.dp, MaterialTheme.colorScheme.outline, androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Small))
                            .padding(horizontal = Spacing.Small, vertical = Spacing.XSmall)
                    )
                    Text(
                        text = "Ingen rang · kod $code",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Spacer(Modifier.width(Spacing.Medium))
                Column(horizontalAlignment = Alignment.End) {
                    Text("–", style = MaterialTheme.typography.displayMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("av 100", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Text(
                text = "$name har ännu ingen poäng i AI-mognadsindexet. Kommunen visas i grått på kartan och räknas inte med i snitt, högst, lägst eller rangordning.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun CriterionScoreRow(title: String, points: Int?, maximum: Int, color: Color) {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.XSmall)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(title, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
            Spacer(Modifier.width(Spacing.Medium))
            Text(
                text = points?.let { "$it/$maximum" } ?: "Saknas",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Pill))
                .background(MaterialTheme.colorScheme.surfaceVariant)
        ) {
            points?.let {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(it.toFloat() / maximum)
                        .fillMaxHeight()
                        .background(color)
                )
            }
        }
    }
}

/**
 * AP-15: renders Skåne and reports which municipality the user taps.
 * A municipality without a score is drawn grey, outside the index scale.
 */
@Composable
private fun SkaneRegion(
    polygons: List<MunicipalityPolygon>,
    selectedMunicipalityCode: String?,
    scoreForMunicipalityCode: (String) -> Int?,
    onMunicipalitySelected: (String) -> Unit
) {
    val noScoreFill = noScoreColor()
    var canvasSize by remember { mutableStateOf(IntSize.Zero) }
    val colors = MaterialTheme.colorScheme
    val isDarkTheme = colors.background.luminance() < 0.5f
    val municipalityBorderColor = if (isDarkTheme) {
        colors.outline.copy(alpha = 0.75f)
    } else {
        colors.surface
    }
    val selectedMunicipalityBorderColor = MaterialTheme.colorScheme.onSurfaceVariant

    Canvas(
        modifier = Modifier
            .fillMaxSize()
            .padding(Spacing.Large)
            .onSizeChanged { canvasSize = it }
            .pointerInput(polygons, canvasSize) {
                detectTapGestures { tapPosition ->
                    val projection = createRegionProjection(
                        polygons = polygons,
                        width = canvasSize.width.toFloat(),
                        height = canvasSize.height.toFloat()
                    ) ?: return@detectTapGestures
                    val tappedMunicipality = polygons.asReversed().firstOrNull { municipality ->
                        containsPoint(
                            point = tapPosition,
                            polygon = municipality.points,
                            projection = projection
                        )
                    }
                    tappedMunicipality?.let {
                        onMunicipalitySelected(it.code)
                    }
                }
            }
    ) {
        val projection = createRegionProjection(polygons, size.width, size.height) ?: return@Canvas
        var selectedMunicipality: Pair<Path, Color>? = null

        polygons.forEach { municipality ->
            val path = Path().apply {
                municipality.points.forEachIndexed { index, point ->
                    val canvasPoint = projection.toCanvasPoint(point)
                    if (index == 0) moveTo(canvasPoint.x, canvasPoint.y) else lineTo(canvasPoint.x, canvasPoint.y)
                }
                close()
            }
            val fillColor = scoreForMunicipalityCode(municipality.code)?.let { indexColorFor(it) } ?: noScoreFill
            drawPath(
                path = path,
                color = fillColor.copy(alpha = 0.92f)
            )
            drawPath(
                path = path,
                color = municipalityBorderColor,
                style = Stroke(width = 1.dp.toPx())
            )
            if (municipality.code == selectedMunicipalityCode) {
                selectedMunicipality = path to fillColor
            }
        }

        // Match TestKarta's layer ordering: draw the selected municipality after
        // every normal outline so its dark border remains visible above neighbours.
        selectedMunicipality?.let { (path, fillColor) ->
            drawPath(path = path, color = fillColor)
            drawPath(
                path = path,
                color = selectedMunicipalityBorderColor,
                style = Stroke(width = 2.5.dp.toPx())
            )
        }
    }
}

private data class GeoPoint(val longitude: Double, val latitude: Double)

private data class MunicipalityPolygon(
    val code: String,
    val name: String,
    val points: List<GeoPoint>
)

private data class RegionProjection(
    val longitudeScale: Double,
    val scale: Float,
    val offsetX: Float,
    val offsetY: Float
) {
    fun toCanvasPoint(point: GeoPoint): Offset = Offset(
        x = (point.longitude * longitudeScale).toFloat() * scale + offsetX,
        y = (-point.latitude).toFloat() * scale + offsetY
    )
}

private fun loadSkanePolygons(context: Context): List<MunicipalityPolygon> = runCatching {
    val json = context.assets.open("skane.geojson").bufferedReader().use { it.readText() }
    val features = JSONObject(json).getJSONArray("features")
    buildList {
        for (featureIndex in 0 until features.length()) {
            val feature = features.getJSONObject(featureIndex)
            val geometry = feature.getJSONObject("geometry")
            val properties = feature.getJSONObject("properties")
            val municipalityCode = properties.getString("kommunkod")
            val municipalityName = properties.getString("kommunnamn")
            val coordinates = geometry.getJSONArray("coordinates")
            when (geometry.getString("type")) {
                "Polygon" -> addOuterRing(coordinates, municipalityCode, municipalityName)
                "MultiPolygon" -> {
                    for (polygonIndex in 0 until coordinates.length()) {
                        addOuterRing(
                            coordinates.getJSONArray(polygonIndex),
                            municipalityCode,
                            municipalityName
                        )
                    }
                }
            }
        }
    }
}.getOrDefault(emptyList())

private fun MutableList<MunicipalityPolygon>.addOuterRing(
    polygonCoordinates: JSONArray,
    municipalityCode: String,
    municipalityName: String
) {
    if (polygonCoordinates.length() == 0) return
    val ring = polygonCoordinates.getJSONArray(0)
    add(
        MunicipalityPolygon(
            code = municipalityCode,
            name = municipalityName,
            points = List(ring.length()) { pointIndex ->
                val point = ring.getJSONArray(pointIndex)
                GeoPoint(longitude = point.getDouble(0), latitude = point.getDouble(1))
            }
        )
    )
}

private fun createRegionProjection(
    polygons: List<MunicipalityPolygon>,
    width: Float,
    height: Float
): RegionProjection? {
    if (polygons.isEmpty() || width <= 0f || height <= 0f) return null

    val allPoints = polygons.flatMap { it.points }
    val averageLatitude = allPoints.map { it.latitude }.average()
    val longitudeScale = cos(averageLatitude * PI / 180.0)
    val projectedPoints = allPoints.map { point ->
        Offset(
            x = (point.longitude * longitudeScale).toFloat(),
            y = (-point.latitude).toFloat()
        )
    }
    val minX = projectedPoints.minOf { it.x }
    val maxX = projectedPoints.maxOf { it.x }
    val minY = projectedPoints.minOf { it.y }
    val maxY = projectedPoints.maxOf { it.y }
    val horizontalPadding = 4.dp.value
    val verticalPadding = 4.dp.value
    val spanX = maxX - minX
    val spanY = maxY - minY
    if (spanX <= 0f || spanY <= 0f) return null

    val scale = minOf(
        (width - horizontalPadding * 2) / spanX,
        (height - verticalPadding * 2) / spanY
    )
    return RegionProjection(
        longitudeScale = longitudeScale,
        scale = scale,
        offsetX = (width - spanX * scale) / 2 - minX * scale,
        offsetY = (height - spanY * scale) / 2 - minY * scale
    )
}

private fun containsPoint(
    point: Offset,
    polygon: List<GeoPoint>,
    projection: RegionProjection
): Boolean {
    var inside = false
    var previousIndex = polygon.lastIndex
    polygon.indices.forEach { currentIndex ->
        val current = projection.toCanvasPoint(polygon[currentIndex])
        val previous = projection.toCanvasPoint(polygon[previousIndex])
        val intersects = (current.y > point.y) != (previous.y > point.y) &&
            point.x < (previous.x - current.x) * (point.y - current.y) /
            (previous.y - current.y) + current.x
        if (intersects) inside = !inside
        previousIndex = currentIndex
    }
    return inside
}

@Composable
private fun MapLegend(showNoScore: Boolean) {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.Small)) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(ComponentSize.LegendHeight)
                .clip(androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Pill))
                .background(Brush.horizontalGradient(listOf(Bad, Warning, Good)))
        )
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            MaturityLevel.entries.forEach { level ->
                Column {
                    Text(
                        text = "${level.minimumScore}–${level.maximumScore}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = level.label,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
        if (showNoScore) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(12.dp)
                        .clip(androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Small))
                        .background(noScoreColor())
                )
                Spacer(Modifier.width(Spacing.Small))
                Text(
                    text = "Grått: poäng saknas",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}
