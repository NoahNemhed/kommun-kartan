package com.example.kommunkartan.ui.map

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import kotlin.math.roundToInt

/** Example scores copied from the approved web mock-up; replace with verified data later. */
data class MunicipalityIndex(val name: String, val score: Int)

data class IndexLevel(val label: String, val min: Int, val max: Int)

val indexLevels = listOf(
    IndexLevel(label = "Låg", min = 0, max = 24),
    IndexLevel(label = "Initial", min = 25, max = 49),
    IndexLevel(label = "Pilot", min = 50, max = 74),
    IndexLevel(label = "Etablerad", min = 75, max = 100)
)

private val municipalityIndexes = listOf(
    MunicipalityIndex("Bjuv", 31), MunicipalityIndex("Bromölla", 27),
    MunicipalityIndex("Burlöv", 55), MunicipalityIndex("Båstad", 44),
    MunicipalityIndex("Eslöv", 49), MunicipalityIndex("Helsingborg", 78),
    MunicipalityIndex("Hässleholm", 46), MunicipalityIndex("Höganäs", 57),
    MunicipalityIndex("Hörby", 29), MunicipalityIndex("Höör", 38),
    MunicipalityIndex("Klippan", 24), MunicipalityIndex("Kristianstad", 61),
    MunicipalityIndex("Kävlinge", 53), MunicipalityIndex("Landskrona", 50),
    MunicipalityIndex("Lomma", 64), MunicipalityIndex("Lund", 82),
    MunicipalityIndex("Malmö", 88), MunicipalityIndex("Osby", 21),
    MunicipalityIndex("Perstorp", 12), MunicipalityIndex("Simrishamn", 36),
    MunicipalityIndex("Sjöbo", 26), MunicipalityIndex("Skurup", 33),
    MunicipalityIndex("Staffanstorp", 59), MunicipalityIndex("Svalöv", 22),
    MunicipalityIndex("Svedala", 41), MunicipalityIndex("Tomelilla", 48),
    MunicipalityIndex("Trelleborg", 52), MunicipalityIndex("Vellinge", 58),
    MunicipalityIndex("Ystad", 45), MunicipalityIndex("Åstorp", 30),
    MunicipalityIndex("Ängelholm", 63), MunicipalityIndex("Örkelljunga", 18),
    MunicipalityIndex("Östra Göinge", 19)
)

private val indexByName = municipalityIndexes.associateBy { it.name }

val averageMunicipalityScore: Int = municipalityIndexes.map { it.score }.average().roundToInt()
val highestMunicipalityIndex: MunicipalityIndex = municipalityIndexes.maxBy { it.score }
val lowestMunicipalityIndex: MunicipalityIndex = municipalityIndexes.minBy { it.score }

fun municipalityIndexFor(name: String): MunicipalityIndex =
    indexByName[name] ?: MunicipalityIndex(name = name, score = 0)

fun indexLevelFor(score: Int): IndexLevel =
    indexLevels.firstOrNull { score <= it.max } ?: indexLevels.last()

fun indexColorFor(score: Int): Color {
    val clampedScore = score.coerceIn(0, 100)
    val stops = listOf(
        0 to Color(0xFFB91C1C),
        25 to Color(0xFFEA580C),
        50 to Color(0xFFEAB308),
        75 to Color(0xFF65A30D),
        100 to Color(0xFF15803D)
    )
    val endIndex = (clampedScore / 25).coerceAtMost(stops.lastIndex - 1)
    val (startScore, startColor) = stops[endIndex]
    val (endScore, endColor) = stops[endIndex + 1]
    val progress = (clampedScore - startScore).toFloat() / (endScore - startScore)
    return lerp(startColor, endColor, progress)
}
