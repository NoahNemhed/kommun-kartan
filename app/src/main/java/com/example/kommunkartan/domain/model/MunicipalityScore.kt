package com.example.kommunkartan.domain.model

/** Stable four-digit code used to associate a score with a municipality. */
@JvmInline
value class MunicipalityCode(val value: String) {
    init {
        require(value.matches(Regex("\\d{4}"))) {
            "A municipality code must contain exactly four digits."
        }
    }
}

/**
 * AP-56's score data model.
 *
 * The aggregate index is defined in AP-24. Per-criterion scores and source
 * evidence will be added only when their respective classification cards land.
 */
data class MunicipalityScore(
    val municipalityCode: MunicipalityCode,
    val municipalityName: String,
    val readinessIndex: AiReadinessIndex
) {
    init {
        require(municipalityName.isNotBlank()) {
            "A municipality score requires a municipality name."
        }
    }
}
