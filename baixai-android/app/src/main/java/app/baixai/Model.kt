package app.baixai

/** Uma opção de qualidade mostrada ao usuário. `id` é "best", "audio" ou a altura ("1080"). */
data class Quality(
    val id: String,
    val label: String,
    val detail: String,
    val sizeBytes: Long?,
    val streams: Int,
)

data class Entry(val index: Int, val title: String, val thumbnail: String?, val duration: Double?)

data class VideoInfo(
    val url: String,
    val title: String,
    val uploader: String?,
    val duration: Double?,
    val thumbnail: String?,
    val site: String,
    val qualities: List<Quality>,
    val entries: List<Entry>?,
)

enum class Status { QUEUED, DOWNLOADING, PROCESSING, SAVING, DONE, ERROR, CANCELED }

data class DownloadItem(
    val id: String,
    val url: String,
    val title: String,
    val thumbnail: String?,
    val site: String,
    val qualityId: String,
    val qualityLabel: String,
    val createdAt: Long = System.currentTimeMillis(),
    val status: Status = Status.QUEUED,
    val progress: Float = 0f,          // 0..1
    val message: String = "Na fila…",
    val stats: String = "",
    val error: String? = null,
    val savedUri: String? = null,      // content:// do arquivo salvo
    val mime: String? = null,
    val sizeBytes: Long? = null,
) {
    val active get() = status == Status.QUEUED || status == Status.DOWNLOADING ||
        status == Status.PROCESSING || status == Status.SAVING
}

class UserError(message: String) : Exception(message)
