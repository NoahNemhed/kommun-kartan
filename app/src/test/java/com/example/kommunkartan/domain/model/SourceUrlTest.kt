package com.example.kommunkartan.domain.model

import org.junit.Assert.*
import org.junit.Test

class SourceUrlTest {
    @Test fun allowsExplicitWebDocuments() {
        assertEquals("https://example.org/document", validSourceUrl(" https://example.org/document "))
        assertNotNull(validSourceUrl("http://example.org"))
    }
    @Test fun rejectsUnsafeAndMalformedUrls() {
        listOf(null, "", "javascript:alert(1)", "file:///secret", "content://source/1",
            "https:///missing-host", "//example.org", "https://user:pass@example.org",
            "https://example.org:99999", "https://example.org/a b").forEach {
            assertNull("Unexpected valid URL: $it", validSourceUrl(it))
        }
    }
}
