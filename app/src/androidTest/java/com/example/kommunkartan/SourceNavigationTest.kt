package com.example.kommunkartan

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.espresso.Espresso
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.domain.model.*
import com.example.kommunkartan.ui.sources.SourceFlowScreen
import com.example.kommunkartan.ui.theme.KommunkartanTheme
import org.junit.Rule
import org.junit.Test

class SourceNavigationTest {
    @get:Rule val compose = createComposeRule()
    private val municipality = MunicipalityScore(MunicipalityCode("1280"), "Malmö", AiReadinessIndex(0))
    private val source = MunicipalSource("fixture", municipality.municipalityCode, title = "Testkälla")
    private val repository = MunicipalSourceRepository(listOf(source))

    @Test fun selectsTheStableIdAndReturnsToTheCorrectList() {
        compose.setContent { KommunkartanTheme { SourceFlowScreen(municipality, repository) } }
        compose.onNodeWithContentDescription("Visa källdetaljer: Testkälla").performScrollTo().performClick()
        compose.onNodeWithText("Käll-ID: fixture").performScrollTo().assertExists()
        compose.onNodeWithText("Till källor – Malmö").performClick()
        compose.onNodeWithText("Källor – Malmö").assertExists()
    }

    @Test fun systemBackReturnsFromDirectDetailToList() {
        compose.setContent { KommunkartanTheme { SourceFlowScreen(municipality, repository, source.id) } }
        Espresso.pressBack()
        compose.onNodeWithText("Källor – Malmö").assertExists()
    }

    @Test fun invalidSourceIdHasAnExitToTheList() {
        compose.setContent { KommunkartanTheme { SourceFlowScreen(municipality, repository, "missing") } }
        compose.onNodeWithText("Källan kunde inte hittas för den här kommunen.").assertExists()
        compose.onNodeWithText("Till källor – Malmö").performClick()
        compose.onNodeWithText("Källor – Malmö").assertExists()
    }

    @Test fun selectedSourceSurvivesSavedStateRestoration() {
        val restoration = StateRestorationTester(compose)
        restoration.setContent { KommunkartanTheme { SourceFlowScreen(municipality, repository) } }
        compose.onNodeWithContentDescription("Visa källdetaljer: Testkälla").performScrollTo().performClick()
        restoration.emulateSavedInstanceStateRestore()
        compose.onNodeWithText("Käll-ID: fixture").performScrollTo().assertExists()
    }
}
