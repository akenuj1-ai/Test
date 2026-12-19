package app.baixai

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class UiState(
    val input: String = "",
    val loading: Boolean = false,
    val info: VideoInfo? = null,
    val quality: String? = null,
    val item: Int? = null,
    val preferH264: Boolean = true,
    val updating: Boolean = false,
)

class MainViewModel(app: Application) : AndroidViewModel(app) {
    private val prefs = app.getSharedPreferences("settings", Context.MODE_PRIVATE)
    private val _state = MutableStateFlow(UiState(preferH264 = prefs.getBoolean("h264", true)))
    val state: StateFlow<UiState> = _state
    private val _messages = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val messages: SharedFlow<String> = _messages
    val downloads = Downloads.items
    val engineVersion = Engine.version
    private var analyzeJob: Job? = null

    fun onInput(text: String) = _state.update { it.copy(input = text) }

    fun onShared(text: String?) {
        val url = Engine.extractUrl(text) ?: return
        _state.update { it.copy(input = url) }
        analyze()
    }

    fun analyze() {
        val input = _state.value.input
        if (input.isBlank()) return
        analyzeJob?.cancel()
        _state.update { it.copy(loading = true, info = null) }
        analyzeJob = viewModelScope.launch {
            try {
                val info = Engine.analyze(input)
                val video = info.qualities.filter { it.id != "audio" }
                val def = video.firstOrNull { it.id.toIntOrNull()?.let { h -> h <= 1080 } == true }
                    ?: video.firstOrNull() ?: info.qualities.first()
                _state.update {
                    it.copy(loading = false, info = info, quality = def.id, item = if (info.entries != null) 1 else null)
                }
            } catch (e: UserError) {
                _state.update { it.copy(loading = false) }
                _messages.emit(e.message ?: "Erro")
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false) }
                _messages.emit(Engine.friendlyError(e.message ?: e.toString()))
            }
        }
    }

    fun selectQuality(id: String) = _state.update { it.copy(quality = id) }
    fun selectItem(i: Int) = _state.update { it.copy(item = i) }

    fun setPreferH264(v: Boolean) {
        prefs.edit().putBoolean("h264", v).apply()
        _state.update { it.copy(preferH264 = v) }
    }

    fun download(context: Context) {
        val s = _state.value
        val info = s.info ?: return
        val q = info.qualities.firstOrNull { it.id == s.quality } ?: return
        Downloads.start(context, Downloads.Request(info, q, s.preferH264, s.item))
        _state.update { it.copy(info = null, input = "") }
        _messages.tryEmit("Download iniciado. Pode sair do app que ele continua.")
    }

    fun clearResult() = _state.update { it.copy(info = null, input = "") }

    fun retry(context: Context, item: DownloadItem) {
        Downloads.remove(item.id)
        _state.update { it.copy(input = item.url) }
        analyze()
    }

    fun updateEngine() {
        if (_state.value.updating) return
        _state.update { it.copy(updating = true) }
        viewModelScope.launch {
            val msg = try {
                if (Engine.update(getApplication())) "Motor atualizado para ${Engine.version.value}!"
                else "O motor já está na versão mais nova."
            } catch (e: Exception) {
                "Não consegui atualizar agora. Verifique a internet."
            }
            _state.update { it.copy(updating = false) }
            _messages.emit(msg)
        }
    }
}
