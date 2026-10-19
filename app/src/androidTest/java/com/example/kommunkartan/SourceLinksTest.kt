package com.example.kommunkartan

import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.MunicipalityCode
import com.example.kommunkartan.ui.sources.SourceCriteriaSection
import com.example.kommunkartan.ui.sources.SourceExternalLink
import com.example.kommunkartan.ui.theme.KommunkartanTheme
import org.junit.Rule
import org.junit.Test

class SourceLinksTest {
    @get:Rule val compose = createComposeRule()

    @Test fun validLinkHasAnAccessibleAction() {
        compose.setContent { KommunkartanTheme { SourceExternalLink("https://example.org/fixture") } }
        compose.onNodeWithText("Öppna källa i webbläsaren").assertHasClickAction()
    }

    @Test fun unsafeLinkHasNoOpenAction() {
        compose.setContent { KommunkartanTheme { SourceExternalLink("javascript:alert(1)") } }
        compose.onNodeWithText("Originallänken är ogiltig").assertExists()
        compose.onNodeWithText("Öppna källa i webbläsaren").assertDoesNotExist()
    }

    @Test fun missingRelationshipsHaveAnHonestMessage() {
        compose.setContent { KommunkartanTheme {
            SourceCriteriaSection(MunicipalSource("fixture", MunicipalityCode("1280")))
        } }
        compose.onNodeWithText("Ingen kriteriekoppling har registrerats.").assertExists()
    }
}
