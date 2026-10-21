package com.example.kommunkartan

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.MunicipalityCode
import com.example.kommunkartan.ui.sources.SourceMetadata
import com.example.kommunkartan.ui.theme.KommunkartanTheme
import org.junit.Rule
import org.junit.Test

class DemoSourcesTest {
    @get:Rule val compose = createComposeRule()

    @Test fun demoMetadataDisplaysItsFictionalDataNotice() {
        val source = MunicipalSource("demo-malmo", MunicipalityCode("1280"), title = "Demokälla", isDemo = true)
        compose.setContent { KommunkartanTheme { SourceMetadata(source) } }
        compose.onNodeWithText("Demonstrationsdata").assertExists()
        compose.onNodeWithText("Fiktiv källa", substring = true).assertExists()
    }
}
