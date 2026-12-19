package app.baixai

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import com.yausername.youtubedl_android.YoutubeDL
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID
import kotlin.math.max

/**
 * Fila de downloads. Vive enquanto o processo do app viver; o [DownloadService]
 * mantém o processo vivo (serviço em primeiro plano) enquanto houver downloads ativos.
 */
object Downloads {
    private val _items = MutableStateFlow<List<DownloadItem>>(emptyList())
    val items: StateFlow<List<DownloadItem>> = _items

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val slots = Semaphore(2)
    private val jobs = mutableMapOf<String, Job>()
    private lateinit var app: Context

    fun init(context: Context) {
        app = context.applicationContext
        _items.value = loadHistory()
    }

    data class Request(val info: VideoInfo, val quality: Quality, val preferH264: Boolean, val item: Int?)

    fun start(context: Context, r: Request): DownloadItem {
        val entry = r.item?.let { i -> r.info.entries?.firstOrNull { it.index == i } }
        val item = DownloadItem(
            id = UUID.randomUUID().toString().take(12),
            url = r.info.url,
            title = entry?.title?.takeIf { r.info.entries != null && it.isNotBlank() } ?: r.info.title,
            thumbnail = entry?.thumbnail ?: r.info.thumbnail,
            site = r.info.site,
            qualityId = r.quality.id,
            qualityLabel = r.quality.label,
        )
        _items.update { listOf(item) + it }
        DownloadService.ensureRunning(context)
        jobs[item.id] = scope.launch { slots.withPermit { run(item.id, r) } }
        return item
    }

    fun cancel(id: String) {
        YoutubeDL.getInstance().destroyProcessById(id)
        jobs.remove(id)?.cancel()
        set(id) { it.copy(status = Status.CANCELED, message = "Cancelado", stats = "") }
        File(app.cacheDir, "dl/$id").deleteRecursively()
        persist()
    }

    fun remove(id: String) {
        val item = _items.value.firstOrNull { it.id == id } ?: return
        if (item.active) cancel(id)
        _items.update { list -> list.filterNot { it.id == id } }
        persist()
    }

    fun clearFinished() {
        _items.update { list -> list.filter { it.active } }
        persist()
    }

    val hasActive get() = _items.value.any { it.active }

    // ------------------------------------------------------------------ execução

    private fun set(id: String, f: (DownloadItem) -> DownloadItem) {
        _items.update { list -> list.map { if (it.id == id) f(it) else it } }
    }

    private suspend fun run(id: String, r: Request) {
        val outDir = File(app.cacheDir, "dl/$id").apply { deleteRecursively(); mkdirs() }
        try {
            Engine.awaitReady()
            set(id) { it.copy(status = Status.DOWNLOADING, message = "Preparando…") }
            val streams = r.quality.streams
            var stream = 0
            var best = 0f
            for (attempt in 0 until Engine.MAX_ATTEMPTS) {
                val req = Engine.downloadRequest(r.info.url, r.quality.id, r.preferH264, r.item, outDir.absolutePath, attempt)
                try {
                    YoutubeDL.getInstance().execute(req, id) { _, _, line ->
                        when {
                            line.startsWith("[download] Destination:") -> stream++
                            line.startsWith("[Merger]") -> set(id) {
                                it.copy(status = Status.PROCESSING, message = "Juntando vídeo e áudio…", stats = "", progress = max(it.progress, 0.95f))
                            }
                            line.startsWith("[ExtractAudio]") -> set(id) {
                                it.copy(status = Status.PROCESSING, message = "Extraindo áudio…", stats = "", progress = max(it.progress, 0.95f))
                            }
                            line.startsWith("[download]") -> {
                                val p = Engine.parseProgress(line) ?: return@execute
                                val idx = (stream.coerceAtLeast(1) - 1).coerceAtMost(streams - 1)
                                val frac = ((idx + p.percent / 100f) / streams) * 0.95f
                                best = max(best, frac)
                                val stats = listOfNotNull(p.size, p.speed).joinToString(" · ")
                                val what = when {
                                    r.quality.id == "audio" -> "Baixando áudio…"
                                    streams > 1 && idx >= 1 -> "Baixando áudio…"
                                    else -> "Baixando vídeo…"
                                }
                                set(id) { it.copy(status = Status.DOWNLOADING, progress = best, message = what, stats = stats) }
                            }
                        }
                    }
                    break
                } catch (e: YoutubeDL.CanceledException) {
                    throw e
                } catch (e: Exception) {
                    if (e is kotlinx.coroutines.CancellationException) throw e
                    if (!Engine.isForbidden(e.message) || attempt + 1 >= Engine.MAX_ATTEMPTS) throw e
                    // 403: apaga o que veio pela metade e tenta de outro jeito
                    outDir.listFiles()?.forEach { it.deleteRecursively() }
                    stream = 0; best = 0f
                    val next = attempt + 2
                    if (next == Engine.MAX_ATTEMPTS) {
                        // última tentativa: antes, garante o motor mais novo (sites mudam e o yt-dlp corrige rápido)
                        set(id) { it.copy(status = Status.DOWNLOADING, progress = 0f, stats = "",
                            message = "O site recusou (403). Atualizando o motor…") }
                        Engine.updateIfStale(app, 3600 * 1000L)
                    }
                    set(id) { it.copy(status = Status.DOWNLOADING, progress = 0f, stats = "",
                        message = "O site recusou (403). Tentando de outro jeito ($next/${Engine.MAX_ATTEMPTS})…") }
                }
            }

            val media = outDir.listFiles()
                ?.filter { it.isFile && it.extension !in setOf("part", "ytdl", "json", "jpg", "webp", "png") }
                ?.maxByOrNull { it.length() }
                ?: throw UserError("O download terminou sem gerar arquivo.")

            set(id) { it.copy(status = Status.SAVING, message = "Salvando na galeria…", stats = "", progress = 0.98f) }
            val title = _items.value.firstOrNull { it.id == id }?.title ?: "video"
            val (uri, mime) = saveToGallery(media, title)
            set(id) {
                it.copy(status = Status.DONE, progress = 1f, message = "Salvo na galeria", stats = "",
                    savedUri = uri.toString(), mime = mime, sizeBytes = media.length())
            }
            Notifications.done(app, _items.value.first { it.id == id })
        } catch (e: YoutubeDL.CanceledException) {
            set(id) { it.copy(status = Status.CANCELED, message = "Cancelado", stats = "") }
        } catch (e: kotlinx.coroutines.CancellationException) {
            set(id) { it.copy(status = Status.CANCELED, message = "Cancelado", stats = "") }
            throw e
        } catch (e: UserError) {
            fail(id, e.message ?: "Erro")
        } catch (e: Exception) {
            fail(id, Engine.friendlyError(e.message ?: e.toString()))
        } finally {
            outDir.deleteRecursively()
            jobs.remove(id)
            persist()
            DownloadService.refresh(app)
        }
    }

    private fun fail(id: String, message: String) {
        set(id) { it.copy(status = Status.ERROR, error = message, message = "Não deu certo", stats = "") }
        _items.value.firstOrNull { it.id == id }?.let { Notifications.failed(app, it) }
    }

    // ------------------------------------------------------------------ galeria

    private fun safeName(title: String, ext: String): String {
        val clean = title.replace(Regex("""[\\/:*?"<>|\x00-\x1f#%]+"""), " ")
            .replace(Regex("\\s+"), " ").trim(' ', '.').ifBlank { "video" }
        return "${clean.take(90).trimEnd()}.$ext"
    }

    private fun mimeOf(ext: String) = when (ext.lowercase()) {
        "mp4" -> "video/mp4"; "m4a" -> "audio/mp4"; "mp3" -> "audio/mpeg"; "webm" -> "video/webm"
        "mkv" -> "video/x-matroska"; "mov" -> "video/quicktime"; "opus", "ogg" -> "audio/ogg"
        else -> "application/octet-stream"
    }

    /** Copia para Filmes/Baixaí (vídeo) ou Música/Baixaí (áudio) e devolve a URI. */
    private fun saveToGallery(file: File, title: String): Pair<Uri, String> {
        val ext = file.extension.ifBlank { "mp4" }
        val mime = mimeOf(ext)
        val isAudio = mime.startsWith("audio/")
        val name = safeName(title, ext)
        val resolver = app.contentResolver

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val collection = if (isAudio) MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
            else MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                put(MediaStore.MediaColumns.MIME_TYPE, mime)
                put(MediaStore.MediaColumns.RELATIVE_PATH,
                    (if (isAudio) Environment.DIRECTORY_MUSIC else Environment.DIRECTORY_MOVIES) + "/Baixaí")
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val uri = resolver.insert(collection, values) ?: throw UserError("Não consegui salvar na galeria.")
            try {
                resolver.openOutputStream(uri)!!.use { out -> file.inputStream().use { it.copyTo(out) } }
                values.clear()
                values.put(MediaStore.MediaColumns.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
            } catch (e: Exception) {
                resolver.delete(uri, null, null)
                throw UserError(if ("ENOSPC" in (e.message ?: "")) "Sem espaço no celular." else "Não consegui salvar na galeria.")
            }
            return uri to mime
        }

        @Suppress("DEPRECATION")
        val dir = File(Environment.getExternalStoragePublicDirectory(
            if (isAudio) Environment.DIRECTORY_MUSIC else Environment.DIRECTORY_MOVIES), "Baixaí")
        dir.mkdirs()
        var target = File(dir, name)
        var n = 1
        while (target.exists()) target = File(dir, name.substringBeforeLast('.') + " ($n)." + ext).also { n++ }
        file.copyTo(target)
        MediaScannerConnection.scanFile(app, arrayOf(target.absolutePath), arrayOf(mime), null)
        return FileProvider.getUriForFile(app, "${app.packageName}.files", target) to mime
    }

    // ------------------------------------------------------------------ histórico

    private val prefs get() = app.getSharedPreferences("history", Context.MODE_PRIVATE)

    private fun persist() {
        val arr = JSONArray()
        _items.value.filter { !it.active && it.status != Status.CANCELED }.take(40).forEach { d ->
            arr.put(JSONObject().apply {
                put("id", d.id); put("url", d.url); put("title", d.title); put("thumb", d.thumbnail ?: "")
                put("site", d.site); put("qid", d.qualityId); put("ql", d.qualityLabel); put("at", d.createdAt)
                put("status", d.status.name); put("error", d.error ?: ""); put("uri", d.savedUri ?: "")
                put("mime", d.mime ?: ""); put("size", d.sizeBytes ?: -1)
            })
        }
        prefs.edit().putString("items", arr.toString()).apply()
    }

    private fun loadHistory(): List<DownloadItem> = try {
        val arr = JSONArray(prefs.getString("items", "[]"))
        (0 until arr.length()).map { i ->
            val o = arr.getJSONObject(i)
            DownloadItem(
                id = o.getString("id"), url = o.getString("url"), title = o.getString("title"),
                thumbnail = o.optString("thumb").ifBlank { null }, site = o.optString("site"),
                qualityId = o.optString("qid"), qualityLabel = o.optString("ql"), createdAt = o.optLong("at"),
                status = Status.valueOf(o.optString("status", "DONE")), progress = 1f,
                message = if (o.optString("status") == "DONE") "Salvo na galeria" else "Não deu certo",
                error = o.optString("error").ifBlank { null }, savedUri = o.optString("uri").ifBlank { null },
                mime = o.optString("mime").ifBlank { null }, sizeBytes = o.optLong("size").takeIf { it > 0 },
            )
        }
    } catch (_: Exception) { emptyList() }
}
