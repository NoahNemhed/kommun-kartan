package com.example.kommunkartan

import com.example.kommunkartan.data.MunicipalSourceRepository
import com.example.kommunkartan.data.MunicipalityIndex
import com.example.kommunkartan.data.MunicipalityIndexRepository
import com.example.kommunkartan.domain.model.AiReadinessIndex
import com.example.kommunkartan.domain.model.CriterionAssessment
import com.example.kommunkartan.domain.model.CriterionEvidence
import com.example.kommunkartan.domain.model.MunicipalityCode
import com.example.kommunkartan.domain.model.MunicipalityScore
import com.example.kommunkartan.ui.map.MapViewModel

/** Fixed municipality data for UI tests, so they never call the backend. */
object TestData {
    val municipalities: List<MunicipalityScore> = listOf(
        Triple("1260", "Bjuv", 31),
        Triple("1272", "Bromölla", 27),
        Triple("1231", "Burlöv", 55),
        Triple("1278", "Båstad", 44),
        Triple("1285", "Eslöv", 49),
        Triple("1283", "Helsingborg", 78),
        Triple("1293", "Hässleholm", 46),
        Triple("1284", "Höganäs", 57),
        Triple("1266", "Hörby", 29),
        Triple("1267", "Höör", 38),
        Triple("1276", "Klippan", 24),
        Triple("1290", "Kristianstad", 61),
        Triple("1261", "Kävlinge", 53),
        Triple("1282", "Landskrona", 50),
        Triple("1262", "Lomma", 64),
        Triple("1281", "Lund", 82),
        Triple("1280", "Malmö", 88),
        Triple("1273", "Osby", 21),
        Triple("1275", "Perstorp", 12),
        Triple("1291", "Simrishamn", 36),
        Triple("1265", "Sjöbo", 26),
        Triple("1264", "Skurup", 33),
        Triple("1230", "Staffanstorp", 59),
        Triple("1214", "Svalöv", 22),
        Triple("1263", "Svedala", 41),
        Triple("1270", "Tomelilla", 48),
        Triple("1287", "Trelleborg", 52),
        Triple("1233", "Vellinge", 58),
        Triple("1286", "Ystad", 45),
        Triple("1277", "Åstorp", 30),
        Triple("1292", "Ängelholm", 63),
        Triple("1257", "Örkelljunga", 18),
        Triple("1256", "Östra Göinge", 19)
    ).map { (code, name, score) -> MunicipalityScore(MunicipalityCode(code), name, AiReadinessIndex(score)) }

    /**
     * Create this outside setContent: the ViewModel writes its state when created, so
     * building it during composition makes every recomposition create a new one.
     */
    fun viewModel(
        assessments: Map<String, CriterionAssessment> = emptyMap(),
        sources: MunicipalSourceRepository = MunicipalSourceRepository(emptyList()),
        scores: List<MunicipalityScore> = municipalities,
        evidence: Map<String, Map<String, CriterionEvidence>> = emptyMap()
    ) = MapViewModel(FakeMunicipalityIndexRepository(MunicipalityIndex(scores, assessments, sources, evidence)))
}

class FakeMunicipalityIndexRepository(private val index: MunicipalityIndex) : MunicipalityIndexRepository {
    override suspend fun getMunicipalityIndex() = index
}
