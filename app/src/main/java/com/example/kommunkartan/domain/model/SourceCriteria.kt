package com.example.kommunkartan.domain.model

/** Relationships are explicit data, never inferred from scores, titles or URLs. */
data class SourceCriteria(val supported: List<AiCriterion>, val unknownIds: Set<String>)

fun MunicipalSource.resolveCriteria(): SourceCriteria = SourceCriteria(
    supported = aiCriteria.filter { it.number in criterionIds },
    unknownIds = criterionIds - aiCriteria.map { it.number }.toSet()
)
