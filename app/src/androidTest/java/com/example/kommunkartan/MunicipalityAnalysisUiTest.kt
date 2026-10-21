package com.example.kommunkartan

import android.graphics.Bitmap
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import com.example.kommunkartan.data.AssetMunicipalityScoreRepository
import com.example.kommunkartan.data.MunicipalityAnalysisRepository
import com.example.kommunkartan.domain.model.MunicipalityAnalysis
import com.example.kommunkartan.ui.map.AppBottomNavigation
import com.example.kommunkartan.ui.sources.MunicipalityDetailScreen
import com.example.kommunkartan.ui.theme.KommunkartanTheme
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File

class MunicipalityAnalysisUiTest {
    @get:Rule val compose = createComposeRule()
    private val context get() = InstrumentationRegistry.getInstrumentation().targetContext

    private fun analysis(): MunicipalityAnalysis {
        val municipalities = AssetMunicipalityScoreRepository(context.assets).getMunicipalityScores()
        val repository = MunicipalityAnalysisRepository.load(context.assets)
        return MunicipalityAnalysis(municipalities.first { it.municipalityCode.value=="1280" },municipalities,
            repository.assessments["1280"], repository.neighborCodes("1280"))
    }

    private fun show(analysis: MunicipalityAnalysis, fontScale: Float = 1f, onChange: (String) -> Unit = {}) {
        compose.setContent {
            val density = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(density.density,fontScale)) {
            KommunkartanTheme(darkTheme=false) {
            Scaffold(bottomBar={ AppBottomNavigation(0,{}) }) { padding ->
                MunicipalityDetailScreen(analysis.municipality,2,{}, {},padding,analysis,onChange)
            }
        } } }
    }

    @Test fun demoAnalysisMatchesReferenceValuesAndCapturesTheScreen() {
        val analysis = analysis()
        assertEquals(44,analysis.average)
        assertEquals(44,analysis.difference)
        assertEquals(5,analysis.neighborCodes.size)
        assertEquals(setOf("1262","1230","1233","1231","1263"),analysis.neighborCodes)
        show(analysis)
        compose.onNodeWithText("+44").assertExists()
        compose.onNodeWithText("Nivå 4: Etablerad").assertExists()
        compose.onNodeWithText("Granskningskriterier").assertExists()
        compose.onNodeWithText("13/15").assertExists()
        compose.onNodeWithText("Exempeldata").assertExists()
        val image = compose.onRoot().captureToImage().asAndroidBitmap()
        File(context.getExternalFilesDir(null),"analysis-preview.png").outputStream().use { image.compress(Bitmap.CompressFormat.PNG,100,it) }
    }

    @Test fun missingCriterionDataDoesNotRenderFakePointsOrStrengths() {
        show(analysis().copy(assessment=null))
        compose.onNodeWithText("13/15").assertDoesNotExist()
        compose.onNodeWithText("–/15").assertExists()
        compose.onNodeWithText("Starkast inom",substring=true).assertDoesNotExist()
        compose.onNodeWithText("Exempeldata").assertDoesNotExist()
    }

    @Test fun demoAssetMatchesEveryTotalWithoutLeakingIntoTheMainData() {
        val scores = AssetMunicipalityScoreRepository(context.assets).getMunicipalityScores()
        val repository = MunicipalityAnalysisRepository.load(context.assets)
        assertEquals(33,repository.assessments.size)
        scores.forEach { score ->
            val assessment = repository.assessments.getValue(score.municipalityCode.value)
            assertTrue(assessment.isDemo)
            assertEquals(score.readinessIndex.totalScore,assessment.points.values.sum())
        }
    }

    @Test fun municipalityPickerReportsTheStableMunicipalityCode() {
        var selected: String? = null
        show(analysis(),onChange={ selected=it })
        compose.onNodeWithText("Malmö  ⌄").performClick()
        compose.onNodeWithText("Lund").performScrollTo().performClick()
        compose.runOnIdle { assertEquals("1281",selected) }
    }

    @Test fun largeTextKeepsTheSourceActionReachable() {
        show(analysis(),fontScale=1.6f)
        compose.onNodeWithTag("municipality-analysis").performScrollToNode(hasText("Visa källor"))
        compose.onNodeWithText("Visa källor").assertHasClickAction().assertIsDisplayed()
    }
}
