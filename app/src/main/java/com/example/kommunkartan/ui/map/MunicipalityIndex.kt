package com.example.kommunkartan.ui.map

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp

/** Visual representation of AP-24's 0–100 index. */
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
