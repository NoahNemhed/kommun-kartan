package com.example.kommunkartan.domain.model

import kotlin.math.roundToInt

/** Explicit per-criterion values, independent of source/evidence relationships. */
data class CriterionAssessment(val points: Map<String, Int>, val isDemo: Boolean = false) {
    init {
        require(points.keys.all { id -> aiCriteria.any { it.number == id } })
        require(aiCriteria.all { criterion -> points[criterion.number]?.let { it in 0..criterion.maximumPoints } != false })
    }
}

data class MunicipalityAnalysis(
    val municipality: MunicipalityScore,
    val municipalities: List<MunicipalityScore>,
    val assessment: CriterionAssessment? = null,
    val neighborCodes: Set<String> = emptySet()
) {
    val ranked = municipalities.sortedWith(compareByDescending<MunicipalityScore> { it.readinessIndex.totalScore }.thenBy { it.municipalityCode.value })
    val rank: Int = ranked.indexOfFirst { it.municipalityCode == municipality.municipalityCode } + 1
    val average: Int = municipalities.takeIf { it.isNotEmpty() }?.map { it.readinessIndex.totalScore }?.average()?.roundToInt() ?: 0
    val difference: Int = municipality.readinessIndex.totalScore - average
    val levelNumber: Int = municipality.readinessIndex.maturityLevel.ordinal + 1
    val neighbors: List<MunicipalityScore> = ranked.filter { it.municipalityCode == municipality.municipalityCode || it.municipalityCode.value in neighborCodes }
    val previous: MunicipalityScore? = ranked.getOrNull(rank - 2)
    val next: MunicipalityScore? = ranked.getOrNull(rank)

    fun rankOf(score: MunicipalityScore): Int = ranked.indexOfFirst { it.municipalityCode == score.municipalityCode } + 1
    val strongest: AiCriterion? get() = knownCriteria().maxByOrNull { assessment!!.points.getValue(it.number).toDouble() / it.maximumPoints }
    val weakest: AiCriterion? get() = knownCriteria().minByOrNull { assessment!!.points.getValue(it.number).toDouble() / it.maximumPoints }
    private fun knownCriteria() = aiCriteria.takeIf { criteria ->
        criteria.all { assessment?.points?.containsKey(it.number) == true }
    } ?: emptyList()
}
