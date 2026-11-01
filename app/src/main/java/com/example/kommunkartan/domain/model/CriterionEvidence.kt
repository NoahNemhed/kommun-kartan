package com.example.kommunkartan.domain.model

/**
 * Why one criterion got its points: the assessment's rationale and the quotes
 * verified against the cited sources. No quotes means no evidence was found.
 */
data class CriterionEvidence(val rationale: String?, val quotes: List<EvidenceQuote>)

/** A quote names its source by the stable source ID, never by title or URL. */
data class EvidenceQuote(val sourceId: String, val quote: String) {
    init { require(sourceId.isNotBlank() && quote.isNotBlank()) { "A quote requires a source and text." } }
}
