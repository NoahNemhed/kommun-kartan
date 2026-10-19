package com.example.kommunkartan

import android.os.Bundle
import android.content.Intent
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.Composable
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
                KommunkartanApp(incomingLink, onLinkHandled = { incomingLink = null })
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        incomingLink = intent.dataString
    }
}

@Preview(showBackground = true, showSystemUi = true)
@Composable
fun MapScreenPreview() {
    KommunkartanTheme {
        MapScreen()
    }
}
