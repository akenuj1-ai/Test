package app.baixai.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color

object C {
    val bg = Color(0xFF0B0B12)
    val sheet = Color(0xFF15151F)
    val card = Color(0x0EFFFFFF)
    val card2 = Color(0x14FFFFFF)
    val line = Color(0x1AFFFFFF)
    val text = Color(0xFFF4F4F8)
    val muted = Color(0xFF9A9AB0)
    val pink = Color(0xFFFF4D8D)
    val violet = Color(0xFF7C5CFF)
    val lilac = Color(0xFFCFC4FF)
    val ok = Color(0xFF34D399)
    val bad = Color(0xFFFF5D5D)
    val grad = Brush.linearGradient(listOf(pink, violet))
}

@Composable
fun BaixaiTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = C.violet,
            secondary = C.pink,
            background = C.bg,
            surface = C.sheet,
            onSurface = C.text,
            onBackground = C.text,
            surfaceContainerLow = C.sheet,
        ),
        content = content,
    )
}
