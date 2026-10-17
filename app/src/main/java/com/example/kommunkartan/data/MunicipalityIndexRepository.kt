package com.example.kommunkartan.data

import com.example.kommunkartan.domain.model.AiReadinessIndex
import com.example.kommunkartan.domain.model.MunicipalityCode
import com.example.kommunkartan.domain.model.MunicipalityScore

interface MunicipalityIndexRepository {
    fun getMunicipalityScores(): List<MunicipalityScore>
}

/**
 * Temporary reference data from the approved mock-up.
 *
 * AP-57 will replace this with the application's actual municipality data source.
 */
class MockMunicipalityIndexRepository : MunicipalityIndexRepository {
    override fun getMunicipalityScores(): List<MunicipalityScore> = scores

    private companion object {
        val scores = listOf(
            score("1260", "Bjuv", 31), score("1272", "Bromölla", 27),
            score("1231", "Burlöv", 55), score("1278", "Båstad", 44),
            score("1285", "Eslöv", 49), score("1283", "Helsingborg", 78),
            score("1293", "Hässleholm", 46), score("1284", "Höganäs", 57),
            score("1266", "Hörby", 29), score("1267", "Höör", 38),
            score("1276", "Klippan", 24), score("1290", "Kristianstad", 61),
            score("1261", "Kävlinge", 53), score("1282", "Landskrona", 50),
            score("1262", "Lomma", 64), score("1281", "Lund", 82),
            score("1280", "Malmö", 88), score("1273", "Osby", 21),
            score("1275", "Perstorp", 12), score("1291", "Simrishamn", 36),
            score("1265", "Sjöbo", 26), score("1264", "Skurup", 33),
            score("1230", "Staffanstorp", 59), score("1214", "Svalöv", 22),
            score("1263", "Svedala", 41), score("1270", "Tomelilla", 48),
            score("1287", "Trelleborg", 52), score("1233", "Vellinge", 58),
            score("1286", "Ystad", 45), score("1277", "Åstorp", 30),
            score("1292", "Ängelholm", 63), score("1257", "Örkelljunga", 18),
            score("1256", "Östra Göinge", 19)
        )

        private fun score(code: String, name: String, totalScore: Int) = MunicipalityScore(
            municipalityCode = MunicipalityCode(code),
            municipalityName = name,
            readinessIndex = AiReadinessIndex(totalScore)
        )
    }
}
