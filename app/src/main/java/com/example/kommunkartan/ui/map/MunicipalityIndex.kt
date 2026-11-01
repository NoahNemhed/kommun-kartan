package com.example.kommunkartan.ui.map

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/** A municipality without a score: neutral grey, deliberately outside the index scale. */
@Composable
fun noScoreColor(): Color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.35f)

/** Visual representation of AP-24's 0–100 index. */
fun indexColorFor(score: Int): Color = indexColorFor(score.toFloat())

/** Match the reference's interpolation of the sRGB channels, including fractional bars. */
fun indexColorFor(score: Float): Color {
    val clampedScore = score.coerceIn(0f, 100f)
    val stops = listOf(
        0 to Color(0xFFB91C1C),
        25 to Color(0xFFEA580C),
        50 to Color(0xFFEAB308),
        75 to Color(0xFF65A30D),
        100 to Color(0xFF15803D)
    )
    val endIndex = (clampedScore / 25).toInt().coerceAtMost(stops.lastIndex - 1)
    val (startScore, startColor) = stops[endIndex]
    val (endScore, endColor) = stops[endIndex + 1]
    val progress = (clampedScore - startScore).toFloat() / (endScore - startScore)
    return Color(
        red = startColor.red + (endColor.red - startColor.red) * progress,
        green = startColor.green + (endColor.green - startColor.green) * progress,
        blue = startColor.blue + (endColor.blue - startColor.blue) * progress
    )
}
