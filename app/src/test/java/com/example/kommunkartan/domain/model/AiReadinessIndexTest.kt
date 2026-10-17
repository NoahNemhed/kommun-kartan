package com.example.kommunkartan.domain.model

import org.junit.Assert.assertEquals
import org.junit.Test

class AiReadinessIndexTest {
    @Test
    fun `maps the documented score boundaries to maturity levels`() {
        assertEquals(MaturityLevel.LOW, AiReadinessIndex(0).maturityLevel)
        assertEquals(MaturityLevel.LOW, AiReadinessIndex(24).maturityLevel)
        assertEquals(MaturityLevel.INITIAL, AiReadinessIndex(25).maturityLevel)
        assertEquals(MaturityLevel.PILOT, AiReadinessIndex(50).maturityLevel)
        assertEquals(MaturityLevel.ESTABLISHED, AiReadinessIndex(75).maturityLevel)
        assertEquals(MaturityLevel.ESTABLISHED, AiReadinessIndex(100).maturityLevel)
    }

    @Test(expected = IllegalArgumentException::class)
    fun `rejects scores below zero`() {
        AiReadinessIndex(-1)
    }

    @Test(expected = IllegalArgumentException::class)
    fun `rejects scores above one hundred`() {
        AiReadinessIndex(101)
    }
}
