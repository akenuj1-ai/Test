package app.baixai

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.sample
import kotlinx.coroutines.launch

/** Mantém os downloads rodando com a tela apagada ou com o app em segundo plano. */
class DownloadService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var watcher: Job? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        Notifications.ensureChannels(this)
        val n = Notifications.progress(this, Downloads.items.value.filter { it.active })
        ServiceCompat.startForeground(
            this, Notifications.ID_PROGRESS, n,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0,
        )
        if (watcher == null) {
            @OptIn(kotlinx.coroutines.FlowPreview::class)
            watcher = scope.launch {
                Downloads.items.sample(700).collectLatest { list ->
                    val active = list.filter { it.active }
                    if (active.isEmpty()) {
                        ServiceCompat.stopForeground(this@DownloadService, ServiceCompat.STOP_FOREGROUND_REMOVE)
                        stopSelf()
                    } else if (Notifications.allowed(this@DownloadService)) {
                        NotificationManagerCompat.from(this@DownloadService)
                            .notify(Notifications.ID_PROGRESS, Notifications.progress(this@DownloadService, active))
                    }
                }
            }
        }
        return START_NOT_STICKY
    }

    override fun onTimeout(startId: Int, fgsType: Int) {
        // Android 15+: limite diário para serviços de sincronização.
        Downloads.items.value.filter { it.active }.forEach { Downloads.cancel(it.id) }
        stopSelf()
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    companion object {
        fun ensureRunning(context: Context) {
            ContextCompat.startForegroundService(context, Intent(context, DownloadService::class.java))
        }

        fun refresh(context: Context) {
            if (!Downloads.hasActive) {
                NotificationManagerCompat.from(context).cancel(Notifications.ID_PROGRESS)
            }
        }
    }
}

object Notifications {
    const val ID_PROGRESS = 1
    private const val CH_PROGRESS = "progress"
    private const val CH_DONE = "done"

    fun allowed(context: Context) = Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    fun ensureChannels(context: Context) {
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH_PROGRESS, "Downloads em andamento", NotificationManager.IMPORTANCE_LOW))
        nm.createNotificationChannel(NotificationChannel(CH_DONE, "Downloads concluídos", NotificationManager.IMPORTANCE_DEFAULT))
    }

    private fun openApp(context: Context) = PendingIntent.getActivity(
        context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    fun progress(context: Context, active: List<DownloadItem>): Notification {
        val first = active.firstOrNull()
        val title = when {
            first == null -> "Baixaí"
            active.size > 1 -> "Baixando ${active.size} vídeos"
            else -> first.title
        }
        val pct = ((first?.progress ?: 0f) * 100).toInt()
        return NotificationCompat.Builder(context, CH_PROGRESS)
            .setSmallIcon(R.drawable.ic_download)
            .setContentTitle(title)
            .setContentText(listOfNotNull(first?.message, first?.stats?.takeIf { it.isNotBlank() }).joinToString(" · "))
            .setProgress(100, pct, first == null || first.status == Status.QUEUED)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setContentIntent(openApp(context))
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build()
    }

    fun done(context: Context, item: DownloadItem) {
        if (!allowed(context)) return
        val uri = item.savedUri?.let(Uri::parse) ?: return
        val view = Intent(Intent.ACTION_VIEW).setDataAndType(uri, item.mime)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        val pi = PendingIntent.getActivity(context, item.id.hashCode(), view,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(context, CH_DONE)
            .setSmallIcon(R.drawable.ic_check)
            .setContentTitle("Download concluído")
            .setContentText(item.title)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .build()
        try { NotificationManagerCompat.from(context).notify(item.id.hashCode(), n) } catch (_: SecurityException) {}
    }

    fun failed(context: Context, item: DownloadItem) {
        if (!allowed(context)) return
        val n = NotificationCompat.Builder(context, CH_DONE)
            .setSmallIcon(R.drawable.ic_alert)
            .setContentTitle("Não deu para baixar")
            .setContentText(item.error ?: item.title)
            .setStyle(NotificationCompat.BigTextStyle().bigText("${item.title}\n${item.error ?: ""}"))
            .setContentIntent(openApp(context))
            .setAutoCancel(true)
            .build()
        try { NotificationManagerCompat.from(context).notify(item.id.hashCode(), n) } catch (_: SecurityException) {}
    }
}
