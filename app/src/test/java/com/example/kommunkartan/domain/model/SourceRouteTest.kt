package com.example.kommunkartan.domain.model

import org.junit.Assert.*
import org.junit.Test

class SourceRouteTest {
    @Test fun roundTripsStableIdsAndMunicipalityContext() {
        listOf(null, "fixture", "id / +å?#").forEach { id ->
            val route = SourceRoute(MunicipalityCode("1280"), id)
            assertEquals(route, SourceRoute.parse(route.toUri()))
        }
    }
    @Test fun rejectsInvalidRoutesWithoutThrowing() {
        listOf(null, "", "https://kommuner/1280/kallor", "kommunkartan://kommuner/xx/kallor",
            "kommunkartan://kommuner/1280/kallor/", "kommunkartan://kommuner/1280/kallor/x/extra",
            "kommunkartan://kommuner/1280/kallor?source=x").forEach { assertNull(SourceRoute.parse(it)) }
    }
}
