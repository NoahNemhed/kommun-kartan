package com.example.kommunkartan

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import com.example.kommunkartan.domain.model.*
import com.example.kommunkartan.ui.sources.MunicipalityDetailScreen
import com.example.kommunkartan.ui.theme.KommunkartanTheme
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class MunicipalitySourcesTest {
    @get:Rule val compose = createComposeRule()
    private val municipality = MunicipalityScore(MunicipalityCode("1280"), "Malmö", AiReadinessIndex(0))

    @Test fun emptyMunicipalityStillHasExactlyOneWorkingSourcesButton() {
        var opened = false
        compose.setContent { KommunkartanTheme {
            MunicipalityDetailScreen(municipality, 0, onShowSources = { opened = true }, onBack = {})
        } }
        compose.onNodeWithTag("municipality-analysis").performScrollToNode(hasText("Visa källor"))
        compose.onNodeWithText("Inga källdokument är kopplade till Malmö ännu.").performScrollTo().assertExists()
        compose.onAllNodesWithText("Visa källor").assertCountEquals(1)
        compose.onNodeWithText("Visa källor").performScrollTo().performClick()
        compose.runOnIdle { assertTrue(opened) }
    }

    @Test fun dataLoadFailureIsNotReportedAsAnEmptyDataset() {
        compose.setContent { KommunkartanTheme {
            MunicipalityDetailScreen(municipality, null, onShowSources = {}, onBack = {})
        } }
        compose.onNodeWithTag("municipality-analysis").performScrollToNode(hasText("Visa källor"))
        compose.onNodeWithText("Antal källor kunde inte läsas in.").performScrollTo().assertExists()
        compose.onNodeWithText("Inga källdokument är kopplade till Malmö ännu.").assertDoesNotExist()
    }
}
