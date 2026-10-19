package com.example.kommunkartan.data

import android.content.res.AssetManager
import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.MunicipalityCode
import org.json.JSONObject

/** Shares the score repository's versioned, offline asset architecture. */
class MunicipalSourceRepository(val sources: List<MunicipalSource>) {
    init {
        require(sources.map { it.id }.distinct().size == sources.size) {
            "Source IDs must be unique."
        }
    }

    fun forMunicipality(code: MunicipalityCode): List<MunicipalSource> =
        sources.filter { it.municipalityCode == code }

    fun find(code: MunicipalityCode, sourceId: String): MunicipalSource? =
        sources.firstOrNull { it.id == sourceId && it.municipalityCode == code }

    companion object {
        fun load(assets: AssetManager): MunicipalSourceRepository {
            val json = assets.open("municipality_sources.json").bufferedReader().use { it.readText() }
            return fromJson(json)
        }

        fun fromJson(json: String): MunicipalSourceRepository {
            val root = JSONObject(json)
            require(root.getInt("version") == 1) { "Unsupported source schema version." }
            val records = root.getJSONArray("sources")
            return MunicipalSourceRepository(List(records.length()) { index ->
                val entry = records.getJSONObject(index)
                MunicipalSource(
                    id = entry.getString("id"),
                    municipalityCode = MunicipalityCode(entry.getString("municipalityCode")),
                    title = entry.optionalText("title"),
                    type = entry.optionalText("type"),
                    publicationDate = entry.optionalText("publicationDate"),
                    url = entry.optionalText("url"),
                    criterionIds = entry.optJSONArray("criterionIds")?.let { ids ->
                        (0 until ids.length()).map { ids.getString(it) }.toSet()
                    } ?: emptySet(),
                    evidence = entry.optionalText("evidence"),
                    snippet = entry.optionalText("snippet"),
                    isDemo = entry.optBoolean("demo", false)
                )
            })
        }
    }
}

internal fun JSONObject.optionalText(key: String): String? =
    if (isNull(key)) null else optString(key).trim().takeIf { it.isNotEmpty() }
