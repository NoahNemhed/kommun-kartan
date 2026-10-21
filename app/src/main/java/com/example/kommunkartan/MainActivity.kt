package com.example.kommunkartan

import android.os.Bundle
import android.content.Intent
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.kommunkartan.data.remote.LocalNetworkAccess
import com.example.kommunkartan.ui.map.MapViewModel
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateOf
import com.example.kommunkartan.ui.sources.KommunkartanApp
import androidx.compose.ui.tooling.preview.Preview
import com.example.kommunkartan.ui.theme.KommunkartanTheme
import com.example.kommunkartan.ui.map.MapScreen

class MainActivity : ComponentActivity() {
    private var incomingLink by mutableStateOf<String?>(null)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) incomingLink = intent?.dataString
        enableEdgeToEdge()
        setContent {
            KommunkartanTheme {
                val map: MapViewModel = viewModel()
                RequestLocalNetworkAccess(onGranted = map::loadMunicipalities)
                KommunkartanApp(incomingLink, onLinkHandled = { incomingLink = null }, map = map)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        incomingLink = intent.dataString
    }
}

/** Asks for local-network access when the backend runs on the development machine. */
@Composable
private fun RequestLocalNetworkAccess(onGranted: () -> Unit) {
    val context = LocalContext.current
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) onGranted()
    }
    LaunchedEffect(Unit) {
        if (LocalNetworkAccess.isRequired(context)) launcher.launch(LocalNetworkAccess.PERMISSION)
    }
}

@Preview(showBackground = true, showSystemUi = true)
@Composable
fun MapScreenPreview() {
    KommunkartanTheme {
        MapScreen()
    }
}
