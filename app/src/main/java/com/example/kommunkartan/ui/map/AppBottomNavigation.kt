package com.example.kommunkartan.ui.map

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Same 22dp outlined icons and compact labels as the mockup's mobile bar. */
@Composable
fun AppBottomNavigation(selectedTab: Int, onTabSelected: (Int) -> Unit) {
    Row(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surface)
        .border(1.dp, MaterialTheme.colorScheme.outline).navigationBarsPadding().padding(horizontal = 8.dp, vertical = 6.dp)) {
        listOf("Karta", "Kommuner", "Metodik").forEachIndexed { index, label ->
            val color = if (index == selectedTab) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant
            Column(Modifier.weight(1f).heightIn(min = 48.dp).selectable(index == selectedTab, role = Role.Tab, onClick = { onTabSelected(index) })
                .padding(4.dp, 6.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Canvas(Modifier.size(22.dp)) {
                    scale(size.width / 24f, size.height / 24f, pivot = Offset.Zero) {
                        val stroke = if (index == selectedTab) 2.3f else 1.8f
                        when (index) {
                            0 -> {
                                val path = Path().apply {
                                    moveTo(3f,6f); lineTo(9f,3f); lineTo(15f,6f); lineTo(21f,3f)
                                    lineTo(21f,18f); lineTo(15f,21f); lineTo(9f,18f); lineTo(3f,21f); close()
                                    moveTo(9f,3f); lineTo(9f,18f); moveTo(15f,6f); lineTo(15f,21f)
                                }
                                drawPath(path,color,style = Stroke(stroke, cap = StrokeCap.Round))
                            }
                            1 -> listOf(5f to 10f,12f to 4f,19f to 13f).forEach { (x,y) -> drawLine(color,Offset(x,y),Offset(x,20f),stroke,StrokeCap.Round) }
                            2 -> {
                                drawCircle(color,9f,Offset(12f,12f),style = Stroke(stroke))
                                drawLine(color,Offset(12f,11f),Offset(12f,17f),stroke,StrokeCap.Round)
                                drawCircle(color,1f,Offset(12f,7.5f))
                            }
                        }
                    }
                }
                Text(label, color = color, fontSize = 11.sp, lineHeight = 16.sp)
            }
        }
    }
}
