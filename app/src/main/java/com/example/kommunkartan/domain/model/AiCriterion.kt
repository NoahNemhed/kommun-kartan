package com.example.kommunkartan.domain.model

data class AiCriterion(
    val number: String,
    val title: String,
    val description: String,
    val maximumPoints: Int
)

val aiCriteria = listOf(
    AiCriterion("01", "Kommunal AI-policy", "Antagen policy eller riktlinje för hur AI får användas i verksamheten.", 15),
    AiCriterion("02", "Formell AI-styrning & strategi", "Utsedd ansvarig, styrgrupp eller strategi med mål och uppföljning.", 20),
    AiCriterion("03", "Konkreta verksamhetsnära piloter", "Pågående eller genomförda piloter där AI används i kommunens egen verksamhet.", 25),
    AiCriterion("04", "Medborgarnära tjänster", "AI-stöd i tjänster som invånare använder direkt, till exempel chatt eller e-tjänster.", 20),
    AiCriterion("05", "Öppna data & API:er", "Publicerade datamängder och API:er enligt öppna standarder.", 20)
)


