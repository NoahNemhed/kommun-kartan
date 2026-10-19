package com.example.kommunkartan.domain.model

/** A source ID is supplied by the data publisher and must survive record reordering. */
data class MunicipalSource(
    val id: String,
    val municipalityCode: MunicipalityCode
) {
    init { require(id.isNotBlank()) { "A source requires a stable ID." } }
}
