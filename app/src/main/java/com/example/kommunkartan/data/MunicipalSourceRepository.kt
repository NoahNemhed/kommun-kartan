package com.example.kommunkartan.data

import com.example.kommunkartan.domain.model.MunicipalSource
import com.example.kommunkartan.domain.model.MunicipalityCode

/** The cited sources of every municipality, as served by the backend. */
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
}
