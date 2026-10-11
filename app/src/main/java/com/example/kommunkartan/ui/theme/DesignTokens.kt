package com.example.kommunkartan.ui.theme

import androidx.compose.ui.unit.dp

/** Shared layout values. Use these instead of literal dp values in screens and components. */
object Spacing {
    val None = 0.dp
    val XSmall = 4.dp
    val Small = 8.dp
    val Medium = 12.dp
    val Large = 16.dp
    val XLarge = 20.dp
    val XXLarge = 24.dp
    val XXXLarge = 32.dp
    val ScreenHorizontal = 16.dp
    val ScreenTop = 20.dp
    val BottomNavigationClearance = 100.dp
}

/** Shared corner radii for cards, fields, buttons, and status chips. */
object CornerRadius {
    val Small = 6.dp
    val Medium = 10.dp
    val Large = 12.dp
    val Card = 18.dp
    val Pill = 999.dp
}

/** Shared component dimensions. */
object ComponentSize {
    val TouchTarget = 48.dp
    // Material text fields need a 56 dp target for centred text and touch accessibility.
    val SearchFieldHeight = 56.dp
    val MapHeight = 380.dp
    val MapHeightExpanded = 520.dp
    val LegendHeight = 8.dp
}
