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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.IntSize
import com.example.kommunkartan.ui.theme.Accent
import com.example.kommunkartan.ui.theme.Bad
import com.example.kommunkartan.ui.theme.ComponentSize
import com.example.kommunkartan.ui.theme.CornerRadius
import com.example.kommunkartan.ui.theme.Good
import com.example.kommunkartan.ui.theme.Ink
import com.example.kommunkartan.ui.theme.Spacing
import com.example.kommunkartan.ui.theme.Warning
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.cos

/**
 * AP-12's screen shell. Geographic data and municipality interaction are deliberately
 * kept out of this screen until AP-13 through AP-16.
 */
@Composable
fun MapScreen() {
    var searchQuery by rememberSaveable { mutableStateOf("") }
    var selectedTab by rememberSaveable { mutableIntStateOf(0) }
    var selectedMunicipalityCode by rememberSaveable { mutableStateOf<String?>(null) }
    var selectedMunicipalityName by rememberSaveable { mutableStateOf<String?>(null) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        bottomBar = {
            BottomNavigation(
                selectedTab = selectedTab,
                onTabSelected = { selectedTab = it }
            )
        }
    ) { innerPadding ->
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
                    query = searchQuery,
                    onQueryChanged = { searchQuery = it }
                )
            }
            item {
                Text(
                    text = "Kartläggning av hur Skånes kommuner arbetar med AI – från styrdokument och piloter till medborgarnära tjänster och öppna data.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            item { Statistics() }
            item {
                MapCard(
                    selectedMunicipalityCode = selectedMunicipalityCode,
                    selectedMunicipalityName = selectedMunicipalityName,
                    onMunicipalitySelected = { code, name ->
                        selectedMunicipalityCode = code
                        selectedMunicipalityName = name
                    }
                )
            }
            item { Spacer(Modifier.height(Spacing.XLarge)) }
        }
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

@Composable
private fun Statistics() {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.Small)) {
        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.Small)) {
            StatCard("Snitt", averageMunicipalityScore.toString(), "/100", Modifier.weight(1f))
            StatCard(
                "Högst",
                highestMunicipalityIndex.score.toString(),
                highestMunicipalityIndex.name,
                Modifier.weight(1f),
                Good
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.Small)) {
            StatCard(
                "Lägst",
                lowestMunicipalityIndex.score.toString(),
                lowestMunicipalityIndex.name,
                Modifier.weight(1f),
                Bad
            )
            StatCard("Kommuner", "33", "", Modifier.weight(1f))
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
    selectedMunicipalityCode: String?,
    selectedMunicipalityName: String?,
    onMunicipalitySelected: (String, String) -> Unit
) {
    val selectedIndex = selectedMunicipalityName?.let(::municipalityIndexFor)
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
                    selectedMunicipalityCode = selectedMunicipalityCode,
                    onMunicipalitySelected = onMunicipalitySelected
                )
            }
            Text(
                text = selectedMunicipalityName?.let {
                    "Vald kommun: $it · ${selectedIndex?.score}/100 · ${selectedIndex?.score?.let(::indexLevelFor)?.label}"
                }
                    ?: "Tryck på en kommun för att välja den.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            MapLegend()
        }
    }
}

/** AP-15: renders Skåne and reports which municipality the user taps. */
@Composable
private fun SkaneRegion(
    selectedMunicipalityCode: String?,
    onMunicipalitySelected: (String, String) -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val polygons = remember(context) { loadSkanePolygons(context) }
    var canvasSize by remember { mutableStateOf(IntSize.Zero) }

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
                        onMunicipalitySelected(it.code, it.name)
                    }
                }
            }
    ) {
        val projection = createRegionProjection(polygons, size.width, size.height) ?: return@Canvas

        polygons.forEach { municipality ->
            val path = Path().apply {
                municipality.points.forEachIndexed { index, point ->
                    val canvasPoint = projection.toCanvasPoint(point)
                    if (index == 0) moveTo(canvasPoint.x, canvasPoint.y) else lineTo(canvasPoint.x, canvasPoint.y)
                }
                close()
            }
            drawPath(path = path, color = indexColorFor(municipalityIndexFor(municipality.name).score))
            if (municipality.code == selectedMunicipalityCode) {
                drawPath(
                    path = path,
                    color = Ink.copy(alpha = 0.6f),
                    style = Stroke(width = 2.5.dp.toPx())
                )
            }
        }

        // A municipal border is shared by two polygons. Draw every geographical
        // segment only once, so inner borders have the same weight as outer ones.
        uniqueBoundarySegments(polygons).forEach { segment ->
            drawLine(
                color = Color.White.copy(alpha = 0.10f),
                start = projection.toCanvasPoint(segment.start),
                end = projection.toCanvasPoint(segment.end),
                strokeWidth = 1.dp.toPx()
            )
        }
    }
}

private data class GeoPoint(val longitude: Double, val latitude: Double)

private data class BoundarySegment(val start: GeoPoint, val end: GeoPoint)

private data class BoundaryKey(val first: String, val second: String)

private data class MunicipalityPolygon(
    val code: String,
    val name: String,
    val points: List<GeoPoint>
)

private fun uniqueBoundarySegments(polygons: List<MunicipalityPolygon>): List<BoundarySegment> {
    val segments = linkedMapOf<BoundaryKey, BoundarySegment>()

    polygons.forEach { municipality ->
        val ring = municipality.points.let { points ->
            if (points.size > 1 && points.first() == points.last()) points.dropLast(1) else points
        }

        ring.indices.forEach { index ->
            val start = ring[index]
            val end = ring[(index + 1) % ring.size]
            val startKey = "${start.longitude}:${start.latitude}"
            val endKey = "${end.longitude}:${end.latitude}"
            val key = if (startKey < endKey) {
                BoundaryKey(startKey, endKey)
            } else {
                BoundaryKey(endKey, startKey)
            }
            segments.putIfAbsent(key, BoundarySegment(start, end))
        }
    }

    return segments.values.toList()
}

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
private fun MapLegend() {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.Small)) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(ComponentSize.LegendHeight)
                .clip(androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Pill))
                .background(Brush.horizontalGradient(listOf(Bad, Warning, Good)))
        )
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            indexLevels.forEach { level ->
                Column {
                    Text(
                        text = "${level.min}–${level.max}",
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
    }
}

@Composable
private fun BottomNavigation(selectedTab: Int, onTabSelected: (Int) -> Unit) {
    val tabs = listOf("Karta", "Kommuner", "Metodik")
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surface)
            .border(1.dp, MaterialTheme.colorScheme.outline)
            .navigationBarsPadding()
            .padding(vertical = Spacing.Small),
        horizontalArrangement = Arrangement.SpaceEvenly
    ) {
        tabs.forEachIndexed { index, label ->
            val selected = selectedTab == index
            Column(
                modifier = Modifier
                    .clip(androidx.compose.foundation.shape.RoundedCornerShape(CornerRadius.Medium))
                    .clickable { onTabSelected(index) }
                    .padding(horizontal = Spacing.Large, vertical = Spacing.XSmall),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                    color = if (selected) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (selected) {
                    Box(
                        modifier = Modifier
                            .padding(top = Spacing.XSmall)
                            .width(20.dp)
                            .height(2.dp)
                            .background(MaterialTheme.colorScheme.onSurface)
                    )
                }
            }
        }
    }
}
