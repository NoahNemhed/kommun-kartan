package com.example.kommunkartan

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.assertHasClickAction
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.domain.model.*
import com.example.kommunkartan.ui.sources.SourceDetailScreen
import com.example.kommunkartan.ui.theme.KommunkartanTheme
import org.junit.Rule
import org.junit.Test

class SourceDetailTest {
    @get:Rule val compose = createComposeRule()
    private val municipality = MunicipalityScore(MunicipalityCode("1280"), "Malmö", AiReadinessIndex(0))

    @Test fun originalDocumentHasTheRequestedAccessibleButton() {
        val source = MunicipalSource("fixture", municipality.municipalityCode, url = "https://example.org/fixture")
        compose.setContent { KommunkartanTheme {
            SourceDetailScreen(municipality, source.id, MunicipalSourceRepository(listOf(source)))
        } }
        compose.onNodeWithText("Öppna originalkälla").performScrollTo().assertHasClickAction()
    }

    @Test fun displaysOnlyRegisteredCriteriaWithTheirDescriptions() {
        val source = MunicipalSource("fixture", municipality.municipalityCode, criterionIds = setOf("01", "05"))
        compose.setContent { KommunkartanTheme {
            SourceDetailScreen(municipality, source.id, MunicipalSourceRepository(listOf(source)))
        } }
        compose.onNodeWithText("01 · Kommunal AI-policy").performScrollTo().assertExists()
        compose.onNodeWithText(aiCriteria.first().description).performScrollTo().assertExists()
        compose.onNodeWithText("05 · Öppna data & API:er").performScrollTo().assertExists()
        compose.onNodeWithText("02 · Formell AI-styrning & strategi").assertDoesNotExist()
    }

    @Test fun displaysEvidenceAndSnippetVerbatim() {
        val source = MunicipalSource("fixture", municipality.municipalityCode,
            evidence = "Syntetisk testevidens", snippet = "Syntetiskt testutdrag")
        compose.setContent { KommunkartanTheme {
            SourceDetailScreen(municipality, source.id, MunicipalSourceRepository(listOf(source)))
        } }
        compose.onNodeWithText("Syntetisk testevidens").performScrollTo().assertExists()
        compose.onNodeWithText("Syntetiskt testutdrag").performScrollTo().assertExists()
    }

    @Test fun displaysSourceMetadata() {
        val source = MunicipalSource("fixture", municipality.municipalityCode,
            title = "Testkälla", type = "Testtyp", publicationDate = "2024-02-29")
        compose.setContent { KommunkartanTheme {
            SourceDetailScreen(municipality, source.id, MunicipalSourceRepository(listOf(source)))
        } }
        compose.onNodeWithText("Testkälla").assertExists()
        compose.onNodeWithText("Testtyp").assertExists()
        compose.onNodeWithText("29 februari 2024").performScrollTo().assertExists()
    }

    @Test fun wrongMunicipalityDoesNotExposeTheSource() {
        val source = MunicipalSource("fixture", MunicipalityCode("1281"), title = "Annan kommuns källa")
        compose.setContent { KommunkartanTheme {
            SourceDetailScreen(municipality, source.id, MunicipalSourceRepository(listOf(source)))
        } }
        compose.onNodeWithText("Källan kunde inte hittas för den här kommunen.").assertExists()
        compose.onNodeWithText("Annan kommuns källa").assertDoesNotExist()
    }
}
