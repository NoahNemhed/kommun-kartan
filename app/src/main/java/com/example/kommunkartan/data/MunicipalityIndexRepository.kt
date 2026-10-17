package com.example.kommunkartan.data

import android.content.res.AssetManager
import com.example.kommunkartan.domain.model.AiReadinessIndex
import com.example.kommunkartan.domain.model.MunicipalityCode
import com.example.kommunkartan.domain.model.MunicipalityScore
import org.json.JSONObject

interface MunicipalityIndexRepository {
    fun getMunicipalityScores(): List<MunicipalityScore>
}

/**
 * Loads the app's versioned score data from the APK asset bundle.
 *
 * AP-57 deliberately chooses a bundled asset: the map works offline and score
 * updates remain a release-controlled change until a remote data source is scoped.
 */
class AssetMunicipalityScoreRepository(
    private val assetManager: AssetManager
) : MunicipalityIndexRepository {
    override fun getMunicipalityScores(): List<MunicipalityScore> =
        assetManager.open(AssetFileName).bufferedReader().use { reader ->
            MunicipalityScoreJsonParser.parse(reader.readText())
        }

    private companion object {
        const val AssetFileName = "municipality_scores.json"
    }
}

/** Parses the bundled AP-57 score schema into domain models. */
object MunicipalityScoreJsonParser {
    fun parse(json: String): List<MunicipalityScore> {
        val scores = JSONObject(json).getJSONArray("scores")
        return List(scores.length()) { index ->
            scores.getJSONObject(index).let { entry ->
                toMunicipalityScore(
                    municipalityCode = entry.getString("municipalityCode"),
                    municipalityName = entry.getString("municipalityName"),
                    totalScore = entry.getInt("totalScore")
                )
            }
        }
    }

    internal fun toMunicipalityScore(
        municipalityCode: String,
        municipalityName: String,
        totalScore: Int
    ) = MunicipalityScore(
        municipalityCode = MunicipalityCode(municipalityCode),
        municipalityName = municipalityName,
        readinessIndex = AiReadinessIndex(totalScore)
    )
}
