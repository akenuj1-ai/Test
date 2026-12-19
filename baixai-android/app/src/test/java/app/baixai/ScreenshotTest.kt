package app.baixai

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import app.baixai.ui.Actions
import app.baixai.ui.BaixaiTheme
import app.baixai.ui.MainContent
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Desenha as telas do app (sem celular) e grava PNGs em build/screenshots. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], application = android.app.Application::class, qualifiers = "w393dp-h852dp-xxhdpi")
class ScreenshotTest {
    @get:Rule val compose = createComposeRule()

    private val info = VideoInfo(
        url = "https://x.com/SpaceX/status/1732824684683784516",
        title = "SpaceX - At dawn from the gateway to Mars, the launch of Starship’s second flight test",
        uploader = "SpaceX", duration = 114.0, thumbnail = null, site = "X",
        qualities = listOf(
            Quality("1080", "1080p", "Full HD", 148_000_000, 2),
            Quality("720", "720p", "HD", 31_000_000, 2),
            Quality("360", "360p", "SD", 11_000_000, 2),
            Quality("audio", "Áudio", "M4A", 1_800_000, 1),
        ),
        entries = null,
    )

    private val downloads = listOf(
        DownloadItem("a", "u", "Scramble up ur name & I’ll try to guess it", null, "TikTok", "720", "720p",
            status = Status.DOWNLOADING, progress = 0.62f, message = "Baixando vídeo…", stats = "12.3 MB · 2.1 MB/s"),
        DownloadItem("b", "u", "Big Buck Bunny", null, "Archive.org", "360", "360p",
            status = Status.DONE, progress = 1f, message = "Salvo na galeria", sizeBytes = 52_800_000),
        DownloadItem("c", "u", "Vídeo privado", null, "YouTube", "1080", "1080p",
            status = Status.ERROR, error = "Este vídeo é privado."),
    )

    private fun shot(name: String, state: UiState, list: List<DownloadItem> = emptyList(), settings: Boolean = false, scrollTo: Int = 0) {
        compose.setContent {
            val ls = androidx.compose.foundation.lazy.rememberLazyListState(scrollTo)
            BaixaiTheme { MainContent(state, list, "2026.12.12", Actions(), listState = ls, settingsOpen = settings) }
        }
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screenshots/$name.png")
    }

    @Test fun inicio() = shot("1-inicio", UiState())
    @Test fun carregando() = shot("2-carregando", UiState(input = "https://x.com/SpaceX/status/1732824684683784516", loading = true))
    @Test fun resultado() = shot("3-resultado", UiState(input = "", info = info, quality = "1080"), scrollTo = 2)
    @Test fun variosVideos() = shot("6-varios", UiState(info = info.copy(entries = listOf(
        Entry(1, "Vídeo 1", null, 10.0), Entry(2, "Vídeo 2", null, 12.0), Entry(3, "Vídeo 3", null, 8.0))), quality = "720", item = 2), scrollTo = 2)
    @Test fun downloads() = shot("4-downloads", UiState(), downloads)
    @Test fun configuracoes() = shot("5-config", UiState(), settings = true)
}
