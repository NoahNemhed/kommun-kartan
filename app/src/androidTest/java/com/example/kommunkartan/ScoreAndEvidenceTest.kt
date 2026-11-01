package com.example.kommunkartan

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.domain.model.CriterionAssessment
import com.example.kommunkartan.domain.model.CriterionEvidence
import com.example.kommunkartan.domain.model.EvidenceQuote
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.MunicipalityCode
import com.example.kommunkartan.ui.municipalities.MunicipalitiesTab
import com.example.kommunkartan.ui.sources.KommunkartanApp
import com.example.kommunkartan.ui.theme.KommunkartanTheme
import org.junit.Rule
import org.junit.Test

/** AP-28 (municipality without a score) and AP-32 (evidence per criterion). */
class ScoreAndEvidenceTest {
    @get:Rule val compose = createComposeRule()
    private val sources = MunicipalSourceRepository(listOf(
        MunicipalSource("1280-policy", MunicipalityCode("1280"), title = "Riktlinjer för AI", criterionIds = setOf("01"))
    ))
    private val assessments = mapOf("1280" to CriterionAssessment(mapOf("01" to 15, "02" to 0, "03" to 0, "04" to 0, "05" to 0)))
    private val evidence = mapOf("1280" to mapOf(
        "01" to CriterionEvidence("Riktlinjer antagna av kommunstyrelsen.", listOf(EvidenceQuote("1280-policy", "Kommunstyrelsen antog riktlinjer"))),
        "02" to CriterionEvidence("Ingen strategi hittades.", emptyList())
    ))

    @Test fun municipalityWithoutScoreIsShownAsMissingNeverAsZero() {
        val withoutHorby = TestData.municipalities.filterNot { it.municipalityName == "Hörby" }
        val map = TestData.viewModel(scores = withoutHorby)
        compose.setContent { KommunkartanTheme(darkTheme = false) { KommunkartanApp(map = map) } }
        compose.onNodeWithText("av 33").assertExists()
        compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("Grått: poäng saknas"))

        compose.onNode(hasSetTextAction()).performTextInput("Hörby")
        compose.onNodeWithText("Hörby · poäng saknas").performClick()
        compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("Poäng saknas"))
        compose.onNodeWithText("Ingen rang · kod 1266").assertExists()
        compose.onNodeWithText("Öppna kommunanalys").assertDoesNotExist()

        compose.onNode(hasText("Kommuner") and hasClickAction()).performClick()
        compose.onNodeWithText("1 saknar poäng", substring = true).assertExists()
        compose.onNodeWithTag("municipality-list").performScrollToNode(hasText("SAKNAR POÄNG"))
        compose.onNodeWithTag("municipality-list").performScrollToNode(hasText("Hörby"))
        compose.onNode(hasText("Hörby") and hasClickAction()).assertDoesNotExist()
    }

    @Test fun criterionEvidenceShowsRationaleQuotesAndOpensTheSource() {
        compose.setContent {
            KommunkartanTheme(darkTheme = false) {
                MunicipalitiesTab(TestData.municipalities, assessments = assessments, sourceRepository = sources, evidence = evidence)
            }
        }
        compose.onNodeWithTag("municipality-list").performScrollToNode(hasText("Malmö") and hasClickAction())
        compose.onNode(hasText("Malmö") and hasClickAction()).performClick()

        val profile = compose.onNodeWithTag("municipality-profile")
        profile.performScrollToNode(hasText("Visa underlag (inga citat)"))
        compose.onNodeWithText("Visa underlag (inga citat)").performClick()
        compose.onNodeWithText("Inga verifierade citat belägger formell AI-styrning & strategi.").assertExists()

        profile.performScrollToNode(hasText("Visa underlag (1 citat)"))
        compose.onNodeWithText("Visa underlag (1 citat)").performClick()
        compose.onNodeWithText("Riktlinjer antagna av kommunstyrelsen.").assertExists()
        compose.onNodeWithText("”Kommunstyrelsen antog riktlinjer”").assertExists()
        profile.performScrollToNode(hasText("Källa: Riktlinjer för AI →"))
        compose.onNodeWithText("Källa: Riktlinjer för AI →").performClick()

        compose.onNodeWithText("KÄLLDETALJER · Malmö").assertExists()
        compose.onNodeWithText("Till källor – Malmö").assertExists()
    }

    @Test fun analysisScreenLinksAQuoteToItsSource() {
        val map = TestData.viewModel(assessments = assessments, sources = sources, evidence = evidence)
        compose.setContent { KommunkartanTheme(darkTheme = false) { KommunkartanApp(map = map) } }
        compose.onNode(hasSetTextAction()).performTextInput("Malmö")
        compose.onNode(hasText("Malmö") and hasClickAction() and !hasSetTextAction()).performClick()
        val analysis = compose.onNodeWithTag("municipality-analysis")
        analysis.performScrollToNode(hasText("Visa underlag (1 citat)"))
        compose.onNodeWithText("Visa underlag (1 citat)").performClick()
        analysis.performScrollToNode(hasText("Källa: Riktlinjer för AI →"))
        compose.onNodeWithText("Källa: Riktlinjer för AI →").performClick()
        compose.onNodeWithText("KÄLLDETALJER · Malmö").assertExists()
    }

    @Test fun noEvidenceSectionWithoutEvidenceFromTheBackend() {
        compose.setContent {
            KommunkartanTheme(darkTheme = false) { MunicipalitiesTab(TestData.municipalities, assessments = assessments, sourceRepository = sources) }
        }
        compose.onNodeWithTag("municipality-list").performScrollToNode(hasText("Malmö") and hasClickAction())
        compose.onNode(hasText("Malmö") and hasClickAction()).performClick()
        compose.onNodeWithTag("municipality-profile").performScrollToNode(hasText("15/15"))
        compose.onNodeWithText("Visa underlag", substring = true).assertDoesNotExist()
    }
}
