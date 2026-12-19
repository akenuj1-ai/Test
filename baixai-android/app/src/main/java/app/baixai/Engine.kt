package app.baixai

import android.content.Context
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import kotlin.math.max
import kotlin.math.min

/**
 * Motor de download: yt-dlp (Python embutido) + ffmpeg + QuickJS, tudo dentro do APK.
 */
object Engine {
    private val ready = CompletableDeferred<Unit>()
    private val _version = MutableStateFlow<String?>(null)
    val version: StateFlow<String?> = _version

    private val commonHeights = intArrayOf(4320, 2160, 1440, 1080, 720, 480, 360, 240, 144)

    /** Descompacta o Python/ffmpeg na primeira execução (alguns segundos). */
    fun init(context: Context) {
        try {
            YoutubeDL.getInstance().init(context)
            FFmpeg.getInstance().init(context)
            ready.complete(Unit)
            _version.value = YoutubeDL.getInstance().versionName(context) ?: try {
                YoutubeDL.getInstance().execute(YoutubeDLRequest(emptyList<String>()).addOption("--version"), null, null).out.trim()
            } catch (_: Exception) { "embutido" }
        } catch (e: Throwable) {
            ready.completeExceptionally(e)
        }
    }

    suspend fun awaitReady() {
        try {
            ready.await()
        } catch (e: Throwable) {
            throw UserError("Não consegui iniciar o motor de download: ${e.message}")
        }
    }

    /** Atualiza o yt-dlp. Retorna true se baixou uma versão nova. */
    suspend fun update(context: Context): Boolean = withContext(Dispatchers.IO) {
        awaitReady()
        val status = YoutubeDL.getInstance().updateYoutubeDL(context, YoutubeDL.UpdateChannel.STABLE)
        _version.value = YoutubeDL.getInstance().versionName(context) ?: YoutubeDL.getInstance().version(context)
        status == YoutubeDL.UpdateStatus.DONE
    }

    // ------------------------------------------------------------------ link

    fun extractUrl(text: String?): String? {
        if (text.isNullOrBlank()) return null
        val m = Regex("""https?://[^\s<>"]+""", RegexOption.IGNORE_CASE).find(text)
        if (m != null) return m.value.trimEnd(')', '.', ',', ';', '!', '?', '"', '\'', '»', '”')
        val t = text.trim()
        if (!t.contains(' ') && t.contains('.') && !t.contains("://")) return "https://$t"
        return null
    }

    fun validate(raw: String): String {
        val url = extractUrl(raw) ?: throw UserError("Isso não parece um link. Copie o endereço do vídeo e cole aqui.")
        val host = try { URI(url).host } catch (_: Exception) { null }
        if (host.isNullOrBlank()) throw UserError("Isso não parece um link. Copie o endereço do vídeo e cole aqui.")
        return url
    }

    // ------------------------------------------------------------------ análise

    suspend fun analyze(raw: String): VideoInfo = withContext(Dispatchers.IO) {
        val url = validate(raw)
        awaitReady()
        val req = YoutubeDLRequest(url)
            .addOption("-J")
            .addOption("--no-playlist")
            .addOption("--playlist-items", "1:20")
            .addOption("--no-warnings")
            .addOption("--socket-timeout", "20")
        val out = try {
            YoutubeDL.getInstance().execute(req, null, null).out
        } catch (e: Exception) {
            throw UserError(friendlyError(e.message ?: ""))
        }
        val json = try { JSONObject(out) } catch (_: Exception) { throw UserError("Não encontrei nenhum vídeo neste link.") }
        parseInfo(url, json)
    }

    internal fun parseInfo(url: String, root: JSONObject): VideoInfo {
        val rawEntries = root.optJSONArray("entries")
        val isList = root.optString("_type") == "playlist" || rawEntries != null
        val first: JSONObject
        var entries: List<Entry>? = null
        if (isList) {
            val list = (0 until (rawEntries?.length() ?: 0)).mapNotNull { rawEntries!!.optJSONObject(it) }
            if (list.isEmpty()) throw UserError("Não encontrei nenhum vídeo neste link.")
            first = list[0]
            if (list.size > 1) {
                entries = list.mapIndexed { i, e ->
                    Entry(i + 1, e.str("title") ?: "Vídeo ${i + 1}", e.str("thumbnail"), e.dbl("duration"))
                }
            }
        } else first = root

        if (first.optBoolean("is_live")) throw UserError("Transmissões ao vivo em andamento não podem ser baixadas.")
        val qualities = qualities(first)
        if (qualities.isEmpty()) throw UserError("Esse post não tem vídeo nem áudio para baixar.")

        val title = (if (entries != null) root.str("title") else null) ?: first.str("title") ?: "Vídeo"
        return VideoInfo(
            url = url,
            title = title,
            uploader = first.str("uploader") ?: first.str("channel") ?: first.str("creator"),
            duration = first.dbl("duration"),
            thumbnail = first.str("thumbnail") ?: root.str("thumbnail"),
            site = siteName(first.str("extractor_key") ?: root.str("extractor_key")),
            qualities = qualities,
            entries = entries,
        )
    }

    private fun qualities(info: JSONObject): List<Quality> {
        val arr: JSONArray = info.optJSONArray("formats") ?: JSONArray().put(info)
        val formats = (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }
            .filter { !(it.str("format_note") ?: "").contains("watermark", true) }

        fun hasVideo(f: JSONObject) = f.str("vcodec").let { it != null && it != "none" } ||
            (f.str("vcodec") == null && f.has("height") && !f.isNull("height"))
        // codec ausente = desconhecido (ex.: trilhas de áudio HLS do X), não "sem áudio"
        fun hasAudio(f: JSONObject) = f.str("acodec") != "none"
        fun size(f: JSONObject): Long? = (f.dbl("filesize") ?: f.dbl("filesize_approx"))?.toLong()

        val audioOnly = formats.filter { it.str("vcodec") == "none" && hasAudio(it) }
        val bestAudio = audioOnly.maxByOrNull { it.dbl("abr") ?: it.dbl("tbr") ?: 0.0 }
        val audioSize = bestAudio?.let { size(it) }
        val streams = if (audioOnly.isNotEmpty()) 2 else 1

        data class Acc(var size: Long? = null, var fps: Int = 0)
        val byHeight = sortedMapOf<Int, Acc>(compareByDescending { it })
        for (f in formats) {
            if (!hasVideo(f)) continue
            val h = f.dbl("height")?.toInt() ?: continue
            val w = f.dbl("width")?.toInt()
            val side = if (w != null && w > 0) min(h, w) else h
            val q = commonHeights.reversed().firstOrNull { it >= side * 0.92 } ?: side
            val acc = byHeight.getOrPut(q) { Acc() }
            acc.fps = max(acc.fps, f.dbl("fps")?.toInt() ?: 0)
            size(f)?.let { s ->
                val total = s + if (hasAudio(f)) 0 else (audioSize ?: 0)
                acc.size = max(acc.size ?: 0, total)
            }
        }

        val out = mutableListOf<Quality>()
        for ((h, acc) in byHeight) {
            val label = when (h) { 4320 -> "8K"; 2160 -> "4K"; 1440 -> "2K"; else -> "${h}p" }
            val name = when (h) { 4320 -> "8K"; 2160 -> "Ultra HD"; 1440 -> "Quad HD"; 1080 -> "Full HD"; 720 -> "HD"; else -> "SD" }
            out += Quality(h.toString(), label, name + if (acc.fps > 30) " · ${acc.fps}fps" else "", acc.size, streams)
        }
        if (out.isEmpty() && formats.any { hasVideo(it) || it.str("vcodec") == null }) {
            out += Quality("best", "Melhor", "qualidade original", null, streams)
        }
        if (audioOnly.isNotEmpty() || formats.any { hasAudio(it) }) {
            out += Quality("audio", "Áudio", "M4A", audioSize, 1)
        }
        return out
    }

    fun siteName(key: String?): String = when (key) {
        null, "", "Generic" -> "Web"
        "Youtube", "YoutubeTab" -> "YouTube"
        "Twitter" -> "X"
        "TikTok" -> "TikTok"
        "Instagram" -> "Instagram"
        "Facebook" -> "Facebook"
        "Reddit" -> "Reddit"
        "Vimeo" -> "Vimeo"
        "TwitchVod", "TwitchClips", "Twitch" -> "Twitch"
        "ArchiveOrg" -> "Archive.org"
        else -> key.removeSuffix("IE")
    }

    // ------------------------------------------------------------------ download

    /** Monta o comando do yt-dlp para a qualidade escolhida. */
    fun downloadRequest(url: String, qualityId: String, preferH264: Boolean, item: Int?, outDir: String): YoutubeDLRequest {
        val nowm = "[format_note!*=watermark]"
        val req = YoutubeDLRequest(url)
            .addOption("-o", "$outDir/media.%(ext)s")
            .addOption("--no-mtime")
            .addOption("--no-warnings")
            .addOption("--newline")
            .addOption("--socket-timeout", "20")
            .addOption("--retries", "5")
            .addOption("--fragment-retries", "5")
            .addOption("-N", "4")
        if (item != null) req.addOption("--playlist-items", item.toString()) else req.addOption("--no-playlist")

        if (qualityId == "audio") {
            req.addOption("-f", "ba[ext=m4a]$nowm/ba$nowm/ba/b")
                .addOption("-S", "acodec:aac")
                .addOption("-x")
                .addOption("--audio-format", "m4a")
        } else {
            val sort = mutableListOf<String>()
            if (qualityId.all { it.isDigit() }) sort += "res:$qualityId"
            if (preferH264) sort += listOf("vcodec:h264", "acodec:aac")
            req.addOption("-f", "bv*$nowm+ba$nowm/b$nowm/bv*+ba/b")
                .addOption("--merge-output-format", "mp4")
            if (sort.isNotEmpty()) req.addOption("-S", sort.joinToString(","))
        }
        return req
    }

    data class Progress(val percent: Float, val size: String?, val speed: String?)

    private val progressLine =
        Regex("""^\[download]\s+([\d.]+)%(?:\s+of\s+~?\s*([\d.]+\s*[KMGT]?i?B))?(?:.*?\bat\s+([\d.]+\s*[KMGT]?i?B/s))?""")

    /** Lê uma linha "[download]  45.3% of ~ 12.00MiB at 1.20MiB/s ETA 00:10" do yt-dlp. */
    internal fun parseProgress(line: String): Progress? {
        val m = progressLine.find(line.trim()) ?: return null
        val pct = m.groupValues[1].toFloatOrNull() ?: return null
        fun unit(s: String) = s.replace("iB", "B").replace(Regex("""(\d)([KMGT]?B)"""), "$1 $2")
        return Progress(
            percent = pct.coerceIn(0f, 100f),
            size = m.groupValues[2].takeIf { it.isNotBlank() }?.let(::unit),
            speed = m.groupValues[3].takeIf { it.isNotBlank() && !it.startsWith("0.00") }?.let(::unit),
        )
    }

    // ------------------------------------------------------------------ erros

    fun friendlyError(raw: String): String {
        val msg = raw.replace(Regex("\u001B\\[[0-9;]*m"), "")
        val low = msg.lowercase()
        return when {
            "sign in to confirm" in low || "not a bot" in low ->
                "O YouTube pediu verificação. Tente de novo em alguns minutos ou atualize o motor nas configurações."
            "private" in low && ("video" in low || "account" in low) -> "Este vídeo é privado."
            "login" in low || "log in" in low || "cookies" in low || "authentication" in low ->
                "Este site exige login para ver o vídeo."
            "unsupported url" in low -> "Não encontrei nenhum vídeo neste link."
            "no video" in low || "no media" in low -> "Esse post não tem vídeo (talvez seja só foto ou texto)."
            "geo" in low && ("restrict" in low || "block" in low || "country" in low) ->
                "Este vídeo está bloqueado no seu país."
            "429" in low || "too many requests" in low -> "O site está limitando os pedidos. Espere alguns minutos."
            "unable to download" in low && ("resolve" in low || "network" in low || "connection" in low || "timed out" in low) ->
                "Sem internet ou o site não respondeu."
            "404" in low || "not found" in low || "does not exist" in low || "unavailable" in low ->
                "Vídeo não encontrado ou removido."
            "no space" in low -> "Sem espaço no celular."
            else -> {
                val line = msg.lines().map { it.trim() }.lastOrNull { it.startsWith("ERROR:") }
                    ?: msg.lines().map { it.trim() }.lastOrNull { it.isNotEmpty() } ?: "erro desconhecido"
                "Não consegui baixar: ${line.removePrefix("ERROR:").trim().take(200)}"
            }
        }
    }
}

private fun JSONObject.str(key: String): String? =
    if (has(key) && !isNull(key)) optString(key).takeIf { it.isNotBlank() } else null

private fun JSONObject.dbl(key: String): Double? =
    if (has(key) && !isNull(key)) optDouble(key).takeIf { !it.isNaN() } else null
