package com.example.kommunkartan.data

import com.example.kommunkartan.data.remote.KommunkartanApi
import com.example.kommunkartan.data.remote.MunicipalitiesResponse
import com.example.kommunkartan.domain.model.AiReadinessIndex
import com.example.kommunkartan.domain.model.CriterionAssessment
import com.example.kommunkartan.domain.model.CriterionEvidence
import com.example.kommunkartan.domain.model.EvidenceQuote
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.MunicipalityCode
import com.example.kommunkartan.domain.model.MunicipalityScore
import com.example.kommunkartan.domain.model.aiCriteria

/**
 * Everything the screens show per municipality: total, points per criterion and sources.
 * [evidence] is keyed by municipality code, then criterion ID.
 */
data class MunicipalityIndex(
    val scores: List<MunicipalityScore>,
    val assessments: Map<String, CriterionAssessment>,
    val sources: MunicipalSourceRepository,
    val evidence: Map<String, Map<String, CriterionEvidence>> = emptyMap()
)

interface MunicipalityIndexRepository {
    suspend fun getMunicipalityIndex(): MunicipalityIndex
}

/** Loads the classified municipalities from the backend. */
class RemoteMunicipalityIndexRepository(
    private val api: KommunkartanApi = KommunkartanApi.create()
) : MunicipalityIndexRepository {
    override suspend fun getMunicipalityIndex(): MunicipalityIndex = api.getMunicipalities().toMunicipalityIndex()
}

/**
 * Maps the API response (version 1) to domain models. One bad record never fails the
 * whole load: a municipality without a valid total is left out and shown as having no
 * score, and unknown criterion IDs or impossible points are shown as missing.
 */
fun MunicipalitiesResponse.toMunicipalityIndex(): MunicipalityIndex {
    require(version == 1) { "Unsupported municipality schema version." }
    val scored = municipalities.filter { it.totalScore in AiReadinessIndex.MinimumScore..AiReadinessIndex.MaximumScore }
    return MunicipalityIndex(
        scores = scored.map { entry ->
            MunicipalityScore(
                municipalityCode = MunicipalityCode(entry.municipalityCode),
                municipalityName = entry.municipalityName,
                readinessIndex = AiReadinessIndex(entry.totalScore!!)
            )
        },
        assessments = scored.associate { it.municipalityCode to CriterionAssessment(it.points.filter { (id, points) -> isPossible(id, points) }) },
        evidence = scored.filter { it.criteria.isNotEmpty() }.associate { entry ->
            entry.municipalityCode to entry.criteria.filterKeys { id -> aiCriteria.any { it.number == id } }.mapValues { (_, criterion) ->
                CriterionEvidence(
                    rationale = criterion.rationale.clean(),
                    quotes = criterion.quotes.mapNotNull { quote ->
                        val sourceId = quote.sourceId.clean() ?: return@mapNotNull null
                        quote.quote.clean()?.let { EvidenceQuote(sourceId, it) }
                    }
                )
            }
        },
        sources = MunicipalSourceRepository(scored.flatMap { entry ->
            entry.sources.map { source ->
                MunicipalSource(
                    id = source.id,
                    municipalityCode = MunicipalityCode(entry.municipalityCode),
                    title = source.title.clean(),
                    type = source.type.clean(),
                    publicationDate = source.publicationDate.clean(),
                    url = source.url.clean(),
                    criterionIds = source.criterionIds.toSet(),
                    evidence = source.evidence.clean(),
                    snippet = source.snippet.clean()
                )
            }
        })
    )
}

private fun String?.clean(): String? = this?.trim()?.takeIf { it.isNotEmpty() }

private fun isPossible(criterionId: String, points: Int): Boolean =
    aiCriteria.any { it.number == criterionId && points in 0..it.maximumPoints }
