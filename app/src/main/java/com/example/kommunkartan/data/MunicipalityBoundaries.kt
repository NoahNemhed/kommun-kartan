package com.example.kommunkartan.data

import android.content.res.AssetManager
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/** Municipality borders from the bundled skane.geojson, used to find neighbours. */
class MunicipalityBoundaries(private val boundaries: Map<String, Set<String>>) {
    /** Same shared-boundary-vertex rule used by the supplied mockup, on existing GeoJSON. */
    fun neighborCodes(code: String): Set<String> {
        val current = boundaries[code] ?: return emptySet()
        return boundaries.filter { (other, vertices) -> other != code && vertices.count { it in current } >= 2 }.keys
    }

    companion object {
        fun load(assets: AssetManager): MunicipalityBoundaries {
            val geometry = JSONObject(assets.open("skane.geojson").bufferedReader().use { it.readText() }).getJSONArray("features")
            val boundaries = (0 until geometry.length()).associate { index ->
                val feature = geometry.getJSONObject(index)
                val vertices = mutableSetOf<String>()
                collectVertices(feature.getJSONObject("geometry").getJSONArray("coordinates"), vertices)
                feature.getJSONObject("properties").getString("kommunkod") to vertices.toSet()
            }
            return MunicipalityBoundaries(boundaries)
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
