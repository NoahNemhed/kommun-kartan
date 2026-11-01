package com.example.kommunkartan.domain.model

/** How well a municipality meets one criterion. MISSING means no assessment exists, not zero points. */
enum class CriterionStatus(val label: String) {
    MET("Uppfyllt"),
    PARTIAL("Delvis"),
    NOT_MET("Ej uppfyllt"),
    MISSING("Saknas")
}

/**
 * One criterion's result. Null points are kept as missing and never shown as 0.
 * Null [evidence] means none was served, not that the criterion has none.
 */
data class CriterionResult(val criterion: AiCriterion, val points: Int?, val evidence: CriterionEvidence? = null) {
    val ratio: Float? get() = points?.let { it.toFloat() / criterion.maximumPoints }

    // Same thresholds as the map's municipality analysis.
    val status: CriterionStatus
        get() = when (val value = ratio) {
            null -> CriterionStatus.MISSING
            else -> when {
                value >= .85f -> CriterionStatus.MET
                value >= .35f -> CriterionStatus.PARTIAL
                else -> CriterionStatus.NOT_MET
            }
        }
}

/**
 * Everything the Kommuner tab shows for one municipality.
 *
 * [assessment] is null when no criterion values exist for the municipality.
 * [criteriaLoaded] and a null [sourceCount] separate data that could not be read
 * from data that is simply missing, so the screen never presents either as a result.
 */
data class MunicipalityProfile(
    val municipality: MunicipalityScore,
    val rank: Int,
    val municipalityCount: Int,
    val assessment: CriterionAssessment?,
    val sourceCount: Int?,
    val criteriaLoaded: Boolean = true,
    val evidence: Map<String, CriterionEvidence>? = null
) {
    val criteria: List<CriterionResult> =
        aiCriteria.map { CriterionResult(it, assessment?.points?.get(it.number), evidence?.get(it.number)) }

    val assessedCriteriaCount: Int = criteria.count { it.points != null }

    /** Only a complete assessment has a sum; a partial one would understate the index. */
    val criteriaTotal: Int? =
        if (assessedCriteriaCount == criteria.size) criteria.sumOf { it.points ?: 0 } else null

    val levelNumber: Int = municipality.readinessIndex.maturityLevel.ordinal + 1

    val hasMissingInformation: Boolean =
        !criteriaLoaded || assessedCriteriaCount < criteria.size || sourceCount == null || sourceCount == 0

    companion object {
        fun create(
            municipality: MunicipalityScore,
            municipalities: List<MunicipalityScore>,
            assessments: Map<String, CriterionAssessment>?,
            sourceCount: Int?,
            evidence: Map<String, Map<String, CriterionEvidence>> = emptyMap()
        ): MunicipalityProfile {
            val ranked = municipalities.rankedByIndex()
            return MunicipalityProfile(
                municipality = municipality,
                rank = ranked.indexOfFirst { it.municipalityCode == municipality.municipalityCode } + 1,
                municipalityCount = ranked.size,
                assessment = assessments?.get(municipality.municipalityCode.value),
                sourceCount = sourceCount,
                criteriaLoaded = assessments != null,
                evidence = evidence[municipality.municipalityCode.value]
            )
        }
    }
}

/** Highest index first; ties keep a stable order by code, as in [MunicipalityAnalysis]. */
fun List<MunicipalityScore>.rankedByIndex(): List<MunicipalityScore> =
    sortedWith(compareByDescending<MunicipalityScore> { it.readinessIndex.totalScore }.thenBy { it.municipalityCode.value })
