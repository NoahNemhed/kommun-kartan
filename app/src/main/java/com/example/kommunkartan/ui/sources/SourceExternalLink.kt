package com.example.kommunkartan.ui.sources

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.material3.Text
import androidx.compose.material3.OutlinedButton
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Modifier
import com.example.kommunkartan.ui.theme.CornerRadius
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import com.example.kommunkartan.domain.model.validSourceUrl

/** Native equivalent of a secure external link: no WebView, referrer or URI grants. */
@Composable
fun SourceExternalLink(url: String?, label: String = "Öppna källa i webbläsaren") {
    val context = LocalContext.current
    val safeUrl = validSourceUrl(url)
    if (safeUrl == null) {
        Text(if (url.isNullOrBlank()) "Originallänk saknas" else "Originallänken är ogiltig")
    } else {
        OutlinedButton(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(CornerRadius.Large), onClick = {
            try {
                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(safeUrl)).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_DOCUMENT)
                })
            } catch (_: ActivityNotFoundException) {
                Toast.makeText(context, "Ingen webbläsare kunde öppna källan.", Toast.LENGTH_LONG).show()
            } catch (_: SecurityException) {
                Toast.makeText(context, "Källan kunde inte öppnas.", Toast.LENGTH_LONG).show()
            }
        }) { Text(label) }
    }
}
