package com.example.kommunkartan.ui.methodology

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.kommunkartan.domain.model.MaturityLevel
import com.example.kommunkartan.ui.theme.Accent
import com.example.kommunkartan.ui.theme.Bad
import com.example.kommunkartan.ui.theme.CornerRadius
import com.example.kommunkartan.ui.theme.Good
import com.example.kommunkartan.ui.theme.Spacing
import com.example.kommunkartan.ui.theme.Warning

/** The methodology tab explains how the app's AI-readiness index is structured. */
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
                text = "Poängen summeras till ett index mellan 0 och 100. Indexet visar vilken mognadsnivå kommunen befinner sig på.",
                modifier = Modifier.fillMaxWidth(),
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        item { CriteriaCard() }
        item { MaturityLevelsCard() }
        item { DataSourcesCard() }
        item { Spacer(Modifier.height(Spacing.XXLarge)) }
    }
}

private data class MethodologyCriterion(
    val number: String,
    val title: String,
    val description: String,
    val maximumPoints: Int
)

private val methodologyCriteria = listOf(
    MethodologyCriterion("01", "Kommunal AI-policy", "Antagen policy eller riktlinje för hur AI får användas i verksamheten.", 15),
    MethodologyCriterion("02", "Formell AI-styrning & strategi", "Utsedd ansvarig, styrgrupp eller strategi med mål och uppföljning.", 20),
    MethodologyCriterion("03", "Konkreta verksamhetsnära piloter", "Pågående eller genomförda piloter där AI används i kommunens egen verksamhet.", 25),
    MethodologyCriterion("04", "Medborgarnära tjänster", "AI-stöd i tjänster som invånare använder direkt, till exempel chatt eller e-tjänster.", 20),
    MethodologyCriterion("05", "Öppna data & API:er", "Publicerade datamängder och API:er enligt öppna standarder.", 20)
)

@Composable
private fun CriteriaCard() {
    MethodologyCard(title = "Kriterier", trailingLabel = "MAX 100 P") {
        methodologyCriteria.forEachIndexed { index, criterion ->
            if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
            Column(modifier = Modifier.padding(vertical = Spacing.Medium)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(text = criterion.number, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(Spacing.Medium))
                    Text(text = criterion.title, modifier = Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                    Text(
                        text = "${criterion.maximumPoints} P",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Spacer(Modifier.height(Spacing.XSmall))
                Text(
                    text = criterion.description,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
private fun MaturityLevelsCard() {
    MethodologyCard(title = "Mognadsnivåer") {
        MaturityLevel.entries.forEachIndexed { index, level ->
            if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
            Row(
                modifier = Modifier.padding(vertical = Spacing.Medium),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(12.dp)
                        .clip(RoundedCornerShape(CornerRadius.Small))
                        .background(maturityColor(level))
                )
                Spacer(Modifier.width(Spacing.Medium))
                Text(
                    text = "Nivå ${index + 1} · ${level.label}",
                    modifier = Modifier.weight(1f),
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "${level.minimumScore}–${level.maximumScore} P",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
private fun DataSourcesCard() {
    MethodologyCard(title = "Datakällor") {
        DataSource(
            title = "Kommungränser",
            description = "Öppen GeoJSON från okfse/sweden-geojson, filtrerad till Skåne län. Kartfilen är inbäddad i appen för att fungera utan uppkoppling."
        )
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
        DataSource(
            title = "Indexpoäng",
            description = "Den versionshanterade filen municipality_scores.json (version 1) är inbäddad i appen. Den innehåller kommun och totalpoäng, men ännu inte kriteriepoäng eller evidens per kommun."
        )
    }
}

@Composable
private fun DataSource(title: String, description: String) {
    Column(modifier = Modifier.padding(vertical = Spacing.Medium)) {
        Text(text = title, style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(Spacing.XSmall))
        Text(
            text = description,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}

@Composable
private fun MethodologyCard(
    title: String,
    trailingLabel: String? = null,
    content: @Composable () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(CornerRadius.Card),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(modifier = Modifier.padding(Spacing.Large)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(text = title, modifier = Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
                trailingLabel?.let {
                    Text(
                        text = it,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            Spacer(Modifier.height(Spacing.Small))
            content()
        }
    }
}

private fun maturityColor(level: MaturityLevel): Color = when (level) {
    MaturityLevel.LOW -> Bad
    MaturityLevel.INITIAL -> Warning
    MaturityLevel.PILOT -> Accent
    MaturityLevel.ESTABLISHED -> Good
}
