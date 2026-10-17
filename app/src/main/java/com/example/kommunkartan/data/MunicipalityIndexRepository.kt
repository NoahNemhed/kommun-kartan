package com.example.kommunkartan.data

import com.example.kommunkartan.domain.model.AiReadinessIndex

/** A municipality paired with its aggregate AI readiness index. */
data class MunicipalityReadiness(
    val name: String,
    val index: AiReadinessIndex
)

interface MunicipalityIndexRepository {
    fun getMunicipalityIndexes(): List<MunicipalityReadiness>
}

/**
 * Temporary reference data from the approved mock-up.
 *
 * AP-56 and AP-57 will replace this with the application's actual municipality
 * data source. Keeping it behind the repository boundary avoids encoding that
 * future loading decision into the UI or domain model.
 */
class MockMunicipalityIndexRepository : MunicipalityIndexRepository {
    override fun getMunicipalityIndexes(): List<MunicipalityReadiness> = scores.map { (name, score) ->
        MunicipalityReadiness(name = name, index = AiReadinessIndex(score))
    }

    private companion object {
        val scores = listOf(
            "Bjuv" to 31, "Bromölla" to 27, "Burlöv" to 55, "Båstad" to 44,
            "Eslöv" to 49, "Helsingborg" to 78, "Hässleholm" to 46, "Höganäs" to 57,
            "Hörby" to 29, "Höör" to 38, "Klippan" to 24, "Kristianstad" to 61,
            "Kävlinge" to 53, "Landskrona" to 50, "Lomma" to 64, "Lund" to 82,
            "Malmö" to 88, "Osby" to 21, "Perstorp" to 12, "Simrishamn" to 36,
            "Sjöbo" to 26, "Skurup" to 33, "Staffanstorp" to 59, "Svalöv" to 22,
            "Svedala" to 41, "Tomelilla" to 48, "Trelleborg" to 52, "Vellinge" to 58,
            "Ystad" to 45, "Åstorp" to 30, "Ängelholm" to 63, "Örkelljunga" to 18,
            "Östra Göinge" to 19
        )
    }
}
