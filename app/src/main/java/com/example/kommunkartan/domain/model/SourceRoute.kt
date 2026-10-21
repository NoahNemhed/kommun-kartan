package com.example.kommunkartan.domain.model

import java.net.URI
import java.net.URLDecoder
import java.net.URLEncoder

data class SourceRoute(val municipalityCode: MunicipalityCode, val sourceId: String? = null) {
    fun toUri(): String = "kommunkartan://kommuner/${municipalityCode.value}/kallor" +
        (sourceId?.let { "/" + URLEncoder.encode(it, "UTF-8").replace("+", "%20") } ?: "")

    companion object {
        fun parse(value: String?): SourceRoute? = runCatching {
            val uri = URI(value ?: return null)
            if (uri.scheme != "kommunkartan" || uri.host != "kommuner" || uri.rawUserInfo != null || uri.port != -1 || uri.query != null || uri.fragment != null) return null
            val segments = uri.rawPath.split('/').drop(1)
            if (segments.size !in 2..3 || segments[1] != "kallor") return null
            val code = MunicipalityCode(segments[0])
            val id = segments.getOrNull(2)?.let { URLDecoder.decode(it.replace("+", "%2B"), "UTF-8") }
            if (id != null && id.isBlank()) return null
            SourceRoute(code, id)
        }.getOrNull()
    }
}
