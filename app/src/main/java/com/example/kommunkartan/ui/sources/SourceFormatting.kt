package com.example.kommunkartan.ui.sources

import java.text.ParsePosition
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/** Accept only complete ISO dates; never guess a missing day or month. API 24 safe. */
fun formatSourceDate(value: String?): String {
    if (value.isNullOrBlank()) return "Publiceringsdatum saknas"
    if (!value.matches(Regex("\\d{4}-\\d{2}-\\d{2}"))) return "Publiceringsdatum är ogiltigt"
    val parser = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply {
        isLenient = false
        timeZone = TimeZone.getTimeZone("UTC")
    }
    val position = ParsePosition(0)
    val date = parser.parse(value, position)
    if (date == null || position.index != value.length) return "Publiceringsdatum är ogiltigt"
    return SimpleDateFormat("d MMMM yyyy", Locale.forLanguageTag("sv-SE")).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }.format(date)
}
