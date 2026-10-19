package com.example.kommunkartan.data

import android.content.res.AssetManager
import com.example.kommunkartan.domain.model.CriterionAssessment
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

class MunicipalityAnalysisRepository(
    val assessments: Map<String, CriterionAssessment>,
    private val boundaries: Map<String, Set<String>>
) {
    /** Same shared-boundary-vertex rule used by the supplied mockup, on existing GeoJSON. */
    fun neighborCodes(code: String): Set<String> {
        val current = boundaries[code] ?: return emptySet()
        return boundaries.filter { (other, vertices) -> other != code && vertices.count { it in current } >= 2 }.keys
    }

    companion object {
        fun load(assets: AssetManager): MunicipalityAnalysisRepository {
            val criteriaRoot = JSONObject(assets.open("municipality_criteria.json").bufferedReader().use { it.readText() })
            require(criteriaRoot.getInt("version") == 1)
            val records = criteriaRoot.getJSONArray("records")
            val assessments = (0 until records.length()).associate { index ->
                val record = records.getJSONObject(index)
                val values = record.getJSONObject("points")
                record.getString("municipalityCode") to CriterionAssessment(
                    values.keys().asSequence().associateWith { values.getInt(it) },
                    record.optBoolean("demo", false)
                )
            }
            val geometry = JSONObject(assets.open("skane.geojson").bufferedReader().use { it.readText() }).getJSONArray("features")
            val boundaries = (0 until geometry.length()).associate { index ->
                val feature = geometry.getJSONObject(index)
                val vertices = mutableSetOf<String>()
                collectVertices(feature.getJSONObject("geometry").getJSONArray("coordinates"), vertices)
                feature.getJSONObject("properties").getString("kommunkod") to vertices.toSet()
            }
            return MunicipalityAnalysisRepository(assessments, boundaries)
        }

        private fun collectVertices(array: JSONArray, vertices: MutableSet<String>) {
            if (array.length() >= 2 && array.opt(0) is Number && array.opt(1) is Number) {
                vertices.add(String.format(Locale.ROOT, "%.5f,%.5f", array.getDouble(0), array.getDouble(1)))
            } else {
                for (index in 0 until array.length()) array.optJSONArray(index)?.let { collectVertices(it, vertices) }
            }
        }
    }
}
