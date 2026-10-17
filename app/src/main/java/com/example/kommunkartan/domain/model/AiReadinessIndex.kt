package com.example.kommunkartan.domain.model

/**
 * The 0–100 value used to communicate a municipality's overall AI readiness.
 *
 * AP-24 defines the score as an aggregate index. Individual criteria and their
 * evidence belong to later cards and are deliberately not modelled here.
 */
data class AiReadinessIndex(val totalScore: Int) {
    init {
        require(totalScore in MinimumScore..MaximumScore) {
            "An AI readiness index must be between $MinimumScore and $MaximumScore."
        }
    }

    val maturityLevel: MaturityLevel
        get() = MaturityLevel.forScore(totalScore)

    companion object {
        const val MinimumScore = 0
        const val MaximumScore = 100
    }
}

/** Four maturity bands shown to people using the map. */
enum class MaturityLevel(
    val label: String,
    val minimumScore: Int,
    val maximumScore: Int
) {
    LOW(label = "Låg", minimumScore = 0, maximumScore = 24),
    INITIAL(label = "Initial", minimumScore = 25, maximumScore = 49),
    PILOT(label = "Pilot", minimumScore = 50, maximumScore = 74),
    ESTABLISHED(label = "Etablerad", minimumScore = 75, maximumScore = 100);

    companion object {
        fun forScore(score: Int): MaturityLevel =
            entries.firstOrNull { score in it.minimumScore..it.maximumScore }
                ?: throw IllegalArgumentException("An AI readiness index must be between 0 and 100.")
    }
}
