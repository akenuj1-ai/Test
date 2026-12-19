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
        Engine.updateIfStale(this, 24 * 3600 * 1000L)
    }
}
