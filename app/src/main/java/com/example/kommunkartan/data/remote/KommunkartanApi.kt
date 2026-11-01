package com.example.kommunkartan.data.remote

import com.example.kommunkartan.BuildConfig
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import retrofit2.http.GET

/** The backend's app API: Gemini classifications reformatted for the app. */
interface KommunkartanApi {
    @GET("api/app/municipalities")
    suspend fun getMunicipalities(): MunicipalitiesResponse

    companion object {
        private val json = Json { ignoreUnknownKeys = true }

        fun create(baseUrl: String = BuildConfig.API_BASE_URL): KommunkartanApi = Retrofit.Builder()
            .baseUrl(baseUrl)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
            .create(KommunkartanApi::class.java)
    }
}

@Serializable
data class MunicipalitiesResponse(
    val version: Int,
    val municipalities: List<MunicipalityDto>
)

@Serializable
data class MunicipalityDto(
    val municipalityCode: String,
    val municipalityName: String,
    // Null when the municipality has no score; it is then shown as missing.
    val totalScore: Int? = null,
    val classifiedAt: String? = null,
    val points: Map<String, Int> = emptyMap(),
    // Absent from older backends; the app then shows no evidence section.
    val criteria: Map<String, CriterionEvidenceDto> = emptyMap(),
    val sources: List<SourceDto> = emptyList()
)

@Serializable
data class CriterionEvidenceDto(
    val rationale: String? = null,
    val quotes: List<QuoteDto> = emptyList()
)

@Serializable
data class QuoteDto(
    val sourceId: String? = null,
    val quote: String? = null
)

@Serializable
data class SourceDto(
    val id: String,
    val title: String? = null,
    val type: String? = null,
    val publicationDate: String? = null,
    val url: String? = null,
    val criterionIds: List<String> = emptyList(),
    val evidence: String? = null,
    val snippet: String? = null
)
