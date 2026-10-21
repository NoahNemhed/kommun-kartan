package com.example.kommunkartan.ui.sources

import org.junit.Assert.*
import org.junit.Test

class SourceFormattingTest {
    @Test fun formatsCompleteDatesInSwedish() {
        assertEquals("29 februari 2024", formatSourceDate("2024-02-29"))
    }
    @Test fun doesNotInventOrRollOverDates() {
        assertEquals("Publiceringsdatum saknas", formatSourceDate(null))
        listOf("2023-02-29", "2024-13-01", "2024", "2024-01-01extra").forEach {
            assertEquals("Publiceringsdatum är ogiltigt", formatSourceDate(it))
        }
    }
}
