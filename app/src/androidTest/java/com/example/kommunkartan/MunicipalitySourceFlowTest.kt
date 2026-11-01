package com.example.kommunkartan

import android.app.Activity
import android.app.Instrumentation
import android.content.Intent
import android.content.IntentFilter
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import com.example.kommunkartan.data.*
import com.example.kommunkartan.domain.model.*
import com.example.kommunkartan.ui.sources.KommunkartanApp
import com.example.kommunkartan.ui.theme.KommunkartanTheme
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test

class MunicipalitySourceFlowTest {
    @get:Rule val compose = createComposeRule()
    private val repository = MunicipalSourceRepository(listOf(
        MunicipalSource("fixture-malmo", MunicipalityCode("1280"), title = "Testkälla Malmö",
            type = "Testdokument", publicationDate = "2024-02-29", url = "https://example.org/fixture-malmo",
            criterionIds = setOf("01", "05"), evidence = "Testevidens Malmö", snippet = "Testutdrag Malmö"),
        MunicipalSource("fixture-lund", MunicipalityCode("1281"), title = "Testkälla Lund",
            url = "https://example.org/fixture-lund", criterionIds = setOf("03"), evidence = "Testevidens Lund")
    ))

    private fun start() {
        val map = TestData.viewModel(sources = repository)
        compose.setContent { KommunkartanTheme { KommunkartanApp(map = map) } }
    }

    private fun openMunicipality(name: String) {
        compose.onNode(hasSetTextAction()).performTextClearance()
        compose.onNode(hasSetTextAction()).performTextInput(name)
        compose.onNode(hasText(name) and hasClickAction() and !hasSetTextAction()).performScrollTo().performClick()
        compose.onNodeWithTag("municipality-analysis").performScrollToNode(hasText("Visa källor"))
        compose.onNodeWithText("Visa källor").performScrollTo().performClick()
    }

    @Test fun malmoAndLundFlowShowsOnlyTheirOwnSourcesAndReturns() {
        start()
        listOf("Malmö" to "fixture-malmo", "Lund" to "fixture-lund").forEach { (name, id) ->
            openMunicipality(name)
            compose.onNodeWithText("Källor – $name").assertExists()
            compose.onNodeWithContentDescription("Visa källdetaljer: Testkälla $name").performScrollTo().performClick()
            compose.onNodeWithText("Käll-ID: $id").performScrollTo().assertExists()
            compose.onNodeWithText("Testevidens $name").performScrollTo().assertExists()
            compose.onNodeWithText(if (name == "Malmö") "01 · Kommunal AI-policy" else "03 · Konkreta verksamhetsnära piloter").performScrollTo().assertExists()
            compose.onNodeWithText("Till källor – $name").performClick()
            compose.onNodeWithText("Till kommunanalys – $name").performClick()
            compose.onNodeWithTag("municipality-analysis").performScrollToNode(hasText("Visa källor"))
        compose.onNodeWithText("Visa källor").performScrollTo().assertExists()
            compose.onNodeWithTag("municipality-analysis").performScrollToIndex(0)
            compose.onNodeWithText("Till kartan").performClick()
        }
    }

    @Test fun originalUrlUsesTheExternalBrowserIntent() {
        start()
        openMunicipality("Malmö")
        compose.onNodeWithContentDescription("Visa källdetaljer: Testkälla Malmö").performScrollTo().performClick()
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val filter = IntentFilter(Intent.ACTION_VIEW).apply {
            addDataScheme("https")
            addCategory(Intent.CATEGORY_BROWSABLE)
        }
        val monitor = instrumentation.addMonitor(filter, Instrumentation.ActivityResult(Activity.RESULT_OK, null), true)
        try {
            compose.onNodeWithText("Öppna originalkälla").performScrollTo().performClick()
            compose.runOnIdle { assertEquals(1, monitor.hits) }
        } finally { instrumentation.removeMonitor(monitor) }
    }

    @Test fun municipalityWithNoSourcesCanReturnToItsAnalysis() {
        start()
        openMunicipality("Bjuv")
        compose.onNodeWithText("Inga källor har registrerats för Bjuv.").assertExists()
        compose.onNodeWithText("Till kommunanalys – Bjuv").performClick()
        compose.onNodeWithText("KOMMUNANALYS · KOD 1260").assertExists()
    }

    @Test fun mapAndMethodologyRemainAvailable() {
        start()
        compose.onNodeWithText("Kommunkartan").assertExists()
        compose.onNodeWithText("Metodik").performClick()
        compose.onNodeWithText("Så räknas indexet").assertExists()
        compose.onNodeWithText("Karta").performClick()
        compose.onNode(hasSetTextAction()).assertExists()
    }
}
