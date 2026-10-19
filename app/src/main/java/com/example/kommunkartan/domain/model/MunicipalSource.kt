package com.example.kommunkartan.domain.model

/** A source ID is supplied by the data publisher and must survive record reordering. */
data class MunicipalSource(
    val id: String,
    val municipalityCode: MunicipalityCode,
    val title: String? = null,
    val type: String? = null,
    val publicationDate: String? = null,
    val url: String? = null,
    val criterionIds: Set<String> = emptySet(),
    val evidence: String? = null,
    val snippet: String? = null,
    val isDemo: Boolean = false
) {
    init { require(id.isNotBlank()) { "A source requires a stable ID." } }

    val displayTitle: String get() = title?.takeIf { it.isNotBlank() } ?: "Källa utan titel"
    // No source taxonomy is defined in the existing data: preserve publisher labels.
    val displayType: String get() = type?.takeIf { it.isNotBlank() } ?: "Typ saknas"
}
