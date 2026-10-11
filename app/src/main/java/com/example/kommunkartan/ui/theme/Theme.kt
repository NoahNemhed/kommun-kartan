package com.example.kommunkartan.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

private val LightColorScheme = lightColorScheme(
    primary = Accent,
    onPrimary = Surface,
    primaryContainer = GoodContainer,
    onPrimaryContainer = Accent,
    secondary = Muted,
    onSecondary = Surface,
    tertiary = Warning,
    onTertiary = Surface,
    error = Bad,
    onError = Surface,
    errorContainer = BadContainer,
    onErrorContainer = Bad,
    background = Background,
    onBackground = Ink,
    surface = Surface,
    onSurface = Ink,
    surfaceVariant = SurfaceMuted,
    onSurfaceVariant = Muted,
    outline = Outline
)

private val DarkColorScheme = darkColorScheme(
    primary = Good,
    onPrimary = DarkBackground,
    primaryContainer = Accent,
    onPrimaryContainer = DarkInk,
    secondary = DarkMuted,
    onSecondary = DarkBackground,
    tertiary = Warning,
    onTertiary = DarkBackground,
    error = Bad,
    onError = DarkBackground,
    background = DarkBackground,
    onBackground = DarkInk,
    surface = DarkSurface,
    onSurface = DarkInk,
    surfaceVariant = DarkSurfaceMuted,
    onSurfaceVariant = DarkMuted,
    outline = DarkOutline
)

@Composable
fun KommunkartanTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme

    MaterialTheme(
        colorScheme = colorScheme,
        typography = KommunkartanTypography,
        content = content
    )
}
