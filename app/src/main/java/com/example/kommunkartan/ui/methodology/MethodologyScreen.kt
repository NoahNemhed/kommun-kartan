package com.example.kommunkartan.ui.methodology

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.example.kommunkartan.ui.theme.Spacing
import androidx.compose.material3.MaterialTheme

/** The methodology tab. Individual explanatory cards are added in subsequent steps. */
@Composable
fun MethodologyScreen(innerPadding: PaddingValues) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(innerPadding)
            .padding(horizontal = Spacing.ScreenHorizontal),
        verticalArrangement = Arrangement.spacedBy(Spacing.Large)
    ) {
        item { Spacer(Modifier.height(Spacing.XSmall)) }
        item {
            Text(
                text = "ÖPPEN METODIK · V1.0",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.primary
            )
        }
        item {
            Text(
                text = "Så räknas indexet",
                style = MaterialTheme.typography.headlineLarge
            )
        }
        item {
            Text(
                text = "Här beskriver vi hur AI-mognadsindexet är uppbyggt, vilka underlag som används och hur resultaten kan tolkas.",
                modifier = Modifier.fillMaxWidth(),
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        item { Spacer(Modifier.height(Spacing.XXLarge)) }
    }
}
