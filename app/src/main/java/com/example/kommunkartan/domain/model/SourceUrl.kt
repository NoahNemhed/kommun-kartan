package com.example.kommunkartan.domain.model

import java.net.URI

/** Only explicit HTTP(S) documents; reject executable schemes and embedded credentials. */
fun validSourceUrl(value: String?): String? {
    val text = value?.trim()?.takeIf { it.isNotEmpty() } ?: return null
    val uri = runCatching { URI(text) }.getOrNull() ?: return null
    return text.takeIf {
        uri.scheme?.lowercase() in setOf("https", "http") &&
            !uri.host.isNullOrBlank() && uri.rawUserInfo == null &&
            (uri.port == -1 || uri.port in 1..65535)
    }
}
