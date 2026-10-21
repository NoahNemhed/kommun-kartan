package com.example.kommunkartan.data.remote

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LocalNetworkAccessTest {
    @Test
    fun `the emulator host and private networks are local`() {
        listOf("10.0.2.2", "192.168.1.23", "172.16.0.5", "172.31.255.1", "169.254.1.1", "laptop.local")
            .forEach { assertTrue(it, LocalNetworkAccess.isLocalAddress(it)) }
    }

    @Test
    fun `loopback and public hosts are not local`() {
        listOf("localhost", "127.0.0.1", "172.32.0.1", "kommunkartan.onrender.com", "8.8.8.8", null)
            .forEach { assertFalse(it.toString(), LocalNetworkAccess.isLocalAddress(it)) }
    }
}
