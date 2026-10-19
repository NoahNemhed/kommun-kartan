package com.example.kommunkartan

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.platform.app.InstrumentationRegistry
import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.domain.model.MunicipalityCode
import com.example.kommunkartan.ui.sources.SourceMetadata
import com.example.kommunkartan.ui.theme.KommunkartanTheme
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.net.URI

class DemoSourcesTest {
    @get:Rule val compose = createComposeRule()

    private fun demoRepository() = MunicipalSourceRepository.load(
        InstrumentationRegistry.getInstrumentation().targetContext.assets
    )

    @Test fun debugAssetsContainOnlyClearlyFlaggedDemoSources() {
        val repository = demoRepository()
        assertEquals(4, repository.sources.size)
        assertTrue(repository.sources.all { it.isDemo })
        assertTrue(repository.sources.mapNotNull { it.url }.all { URI(it).host == "example.org" })
        assertEquals(2, repository.forMunicipality(MunicipalityCode("1280")).size)
        assertEquals(2, repository.forMunicipality(MunicipalityCode("1281")).size)
        assertTrue(repository.forMunicipality(MunicipalityCode("1260")).isEmpty())
    }

    @Test fun demoMetadataDisplaysItsFictionalDataNotice() {
        val source = demoRepository().sources.first()
        compose.setContent { KommunkartanTheme { SourceMetadata(source) } }
        compose.onNodeWithText("Demonstrationsdata").assertExists()
        compose.onNodeWithText("Fiktiv källa", substring = true).assertExists()
    }
}
