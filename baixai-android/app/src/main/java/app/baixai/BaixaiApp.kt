package app.baixai

import android.app.Application
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class BaixaiApp : Application() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onCreate() {
        super.onCreate()
        Downloads.init(this)
        scope.launch {
            Engine.init(this@BaixaiApp)
            autoUpdate()
        }
    }

    /** Sites mudam o tempo todo: atualiza o yt-dlp sozinho uma vez por dia. */
    private suspend fun autoUpdate() {
        val prefs = getSharedPreferences("engine", MODE_PRIVATE)
        val last = prefs.getLong("lastUpdateCheck", 0)
        if (System.currentTimeMillis() - last < 24 * 3600 * 1000L) return
        try {
            Engine.update(this)
            prefs.edit().putLong("lastUpdateCheck", System.currentTimeMillis()).apply()
        } catch (_: Exception) {
            // sem internet ou limite da API do GitHub: tenta de novo na próxima abertura
        }
    }
}
