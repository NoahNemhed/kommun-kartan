package com.example.kommunkartan.data

import com.example.kommunkartan.data.remote.KommunkartanApi
import com.example.kommunkartan.data.remote.MunicipalitiesResponse
import com.example.kommunkartan.domain.model.AiReadinessIndex
import com.example.kommunkartan.domain.model.CriterionAssessment
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.MunicipalityCode
import com.example.kommunkartan.domain.model.MunicipalityScore

/** Everything the screens show per municipality: total, points per criterion and sources. */
data class MunicipalityIndex(
    val scores: List<MunicipalityScore>,
    val assessments: Map<String, CriterionAssessment>,
    val sources: MunicipalSourceRepository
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

/** Maps the API response (version 1) to domain models. */
fun MunicipalitiesResponse.toMunicipalityIndex(): MunicipalityIndex {
    require(version == 1) { "Unsupported municipality schema version." }
    return MunicipalityIndex(
        scores = municipalities.map { entry ->
            MunicipalityScore(
                municipalityCode = MunicipalityCode(entry.municipalityCode),
                municipalityName = entry.municipalityName,
                readinessIndex = AiReadinessIndex(entry.totalScore)
            )
        },
        assessments = municipalities.associate { it.municipalityCode to CriterionAssessment(it.points) },
        sources = MunicipalSourceRepository(municipalities.flatMap { entry ->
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
