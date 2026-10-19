package com.example.kommunkartan

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import com.example.kommunkartan.data.AssetMunicipalityScoreRepository
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.domain.model.CriterionAssessment
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.MunicipalityCode
import com.example.kommunkartan.ui.municipalities.MunicipalitiesTab
import com.example.kommunkartan.ui.sources.KommunkartanApp
import com.example.kommunkartan.ui.theme.KommunkartanTheme
import org.junit.Rule
import org.junit.Test

class MunicipalitiesTabTest {
    @get:Rule val compose = createComposeRule()
    private val municipalities by lazy {
        AssetMunicipalityScoreRepository(InstrumentationRegistry.getInstrumentation().targetContext.assets).getMunicipalityScores()
    }
    private val sources = MunicipalSourceRepository(listOf(
        MunicipalSource("fixture-malmo", MunicipalityCode("1280"), title = "Testkälla Malmö")
    ))
    private val malmoAssessment = CriterionAssessment(mapOf("01" to 13, "02" to 16, "03" to 19, "04" to 20, "05" to 20))

    private fun showTab(assessments: Map<String, CriterionAssessment>?, repository: MunicipalSourceRepository?) {
        compose.setContent { KommunkartanTheme(darkTheme = false) { MunicipalitiesTab(municipalities, assessments = assessments, sourceRepository = repository) } }
    }

    private fun openMunicipality(name: String) {
        compose.onNodeWithTag("municipality-list").performScrollToNode(hasText(name) and hasClickAction())
        compose.onNode(hasText(name) and hasClickAction()).performClick()
    }

    @Test fun kommunerTabListsMunicipalitiesAndOpensDetailsSourcesAndBack() {
        compose.setContent { KommunkartanTheme(darkTheme = false) { KommunkartanApp() } }
        compose.onNode(hasText("Kommuner") and hasClickAction()).performClick()
        compose.onNodeWithText("Alla kommuner").assertExists()
        compose.onNodeWithText("33 kommuner", substring = true).assertExists()
        openMunicipality("Malmö")
        compose.onNodeWithText("KOMMUN · KOD 1280").assertExists()
        compose.onNodeWithText("88").assertExists()
        compose.onNodeWithText("Plats 1 av 33 i Skåne").assertExists()
        compose.onNodeWithTag("municipality-profile").performScrollToNode(hasText("Visa källor"))
        compose.onNodeWithText("Visa källor").performClick()
        compose.onNodeWithText("Källor – Malmö").assertExists()
        compose.onNodeWithText("Till Malmö").performClick()
        compose.onNodeWithText("Visa källor").assertIsDisplayed()
        compose.onNodeWithTag("municipality-profile").performScrollToIndex(0)
        compose.onNodeWithText("← Alla kommuner").performClick()
        compose.onNodeWithText("Alla kommuner").assertExists()
    }

    @Test fun searchFiltersTheRankedList() {
        showTab(emptyMap(), sources)
        compose.onNode(hasSetTextAction()).performTextInput("lun")
        compose.onNode(hasText("Lund") and hasClickAction()).assertExists()
        compose.onNode(hasText("#2")).assertExists()
        compose.onNode(hasText("Malmö") and hasClickAction()).assertDoesNotExist()
        compose.onNode(hasSetTextAction()).performTextReplacement("xyz")
        compose.onNodeWithText("Inga kommuner matchar sökningen.").assertExists()
    }

    @Test fun detailsShowNameIndexAndCriterionResults() {
        showTab(mapOf("1280" to malmoAssessment), sources)
        openMunicipality("Malmö")
        compose.onNodeWithText("Malmö").assertExists()
        compose.onNodeWithText("Nivå 4 · Etablerad").assertExists()
        compose.onNodeWithTag("municipality-profile").performScrollToNode(hasText("13/15"))
        compose.onNodeWithText("13/15").assertExists()
        compose.onNodeWithText("88/100 P").assertExists()
        compose.onAllNodesWithText("Uppfyllt").assertCountEquals(3)
        compose.onNodeWithTag("missing-information").assertDoesNotExist()
    }

    @Test fun municipalityWithoutCriteriaOrSourcesExplainsWhatIsMissing() {
        showTab(emptyMap(), sources)
        openMunicipality("Bjuv")
        compose.onNodeWithTag("missing-information").assertExists()
        compose.onNodeWithText("• Kriterieresultat saknas för Bjuv", substring = true).assertExists()
        compose.onNodeWithText("• Inga källor är registrerade för Bjuv ännu.").assertExists()
        compose.onNodeWithTag("municipality-profile").performScrollToNode(hasText("–/15"))
        compose.onNodeWithText("0/15").assertDoesNotExist()
        compose.onNodeWithText("0 AV 5 BEDÖMDA").assertExists()
        compose.onNodeWithTag("municipality-profile").performScrollToNode(hasText("Visa källor"))
        compose.onNodeWithText("Visa källor").assertIsEnabled()
    }

    @Test fun unreadableDataIsReportedAndSourcesAreNotOffered() {
        showTab(null, null)
        openMunicipality("Lund")
        compose.onNodeWithText("• Kriterieresultaten kunde inte läsas in.").assertExists()
        compose.onNodeWithText("• Källorna kunde inte läsas in.").assertExists()
        compose.onNodeWithTag("municipality-profile").performScrollToNode(hasText("Visa källor"))
        compose.onNodeWithText("Visa källor").assertIsNotEnabled()
    }
}
