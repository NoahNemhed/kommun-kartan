package com.example.kommunkartan.data.remote

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.example.kommunkartan.BuildConfig
import java.net.URI

/**
 * Android 17 (API 37) blocks connections to local-network addresses, such as the
 * development machine at 10.0.2.2, unless the app holds ACCESS_LOCAL_NETWORK.
 * Only debug builds declare it; a public backend (Render) needs no permission.
 */
object LocalNetworkAccess {
    const val PERMISSION = "android.permission.ACCESS_LOCAL_NETWORK"
    private const val ANDROID_17 = 37

    fun isRequired(context: Context, baseUrl: String = BuildConfig.API_BASE_URL): Boolean =
        Build.VERSION.SDK_INT >= ANDROID_17 &&
            isLocalAddress(URI(baseUrl).host) &&
            ContextCompat.checkSelfPermission(context, PERMISSION) != PackageManager.PERMISSION_GRANTED

    /** Private IPv4 ranges and mDNS names; loopback is not part of the local network. */
    fun isLocalAddress(host: String?): Boolean {
        if (host == null) return false
        if (host.endsWith(".local")) return true
        val octets = host.split('.').map { it.toIntOrNull() ?: return false }
        if (octets.size != 4) return false
        val (first, second) = octets
        return first == 10 || (first == 192 && second == 168) || (first == 172 && second in 16..31) || (first == 169 && second == 254)
    }
}
