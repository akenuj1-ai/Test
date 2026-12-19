package app.baixai.ui

import android.Manifest
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import app.baixai.DownloadItem
import app.baixai.Downloads
import app.baixai.MainViewModel
import app.baixai.Quality
import app.baixai.R
import app.baixai.Status
import app.baixai.UiState
import app.baixai.VideoInfo
import coil.compose.AsyncImage
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

// ======================================================================== tela

/** Tudo que a tela pode pedir. Separado do ViewModel para dar para desenhar a tela em testes. */
class Actions(
    val onInput: (String) -> Unit = {},
    val onPaste: () -> Unit = {},
    val onGo: () -> Unit = {},
    val onQuality: (String) -> Unit = {},
    val onItem: (Int) -> Unit = {},
    val onH264: (Boolean) -> Unit = {},
    val onDownload: () -> Unit = {},
    val onCloseResult: () -> Unit = {},
    val onCancel: (DownloadItem) -> Unit = {},
    val onRemove: (DownloadItem) -> Unit = {},
    val onOpen: (DownloadItem) -> Unit = {},
    val onShare: (DownloadItem) -> Unit = {},
    val onRetry: (DownloadItem) -> Unit = {},
    val onClearFinished: () -> Unit = {},
    val onUpdateEngine: () -> Unit = {},
)

@Composable
fun MainScreen(vm: MainViewModel) {
    val state by vm.state.collectAsState()
    val downloads by vm.downloads.collectAsState()
    val version by vm.engineVersion.collectAsState()
    val context = LocalContext.current
    val focus = LocalFocusManager.current
    val snackbar = remember { SnackbarHostState() }
    val listState = rememberLazyListState()
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) { vm.messages.collect { snackbar.currentSnackbarData?.dismiss(); snackbar.showSnackbar(it) } }

    // Permissões pedidas no primeiro download: notificação (13+) e armazenamento (até o 9).
    val needed = buildList {
        if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
        if (Build.VERSION.SDK_INT < 29) add(Manifest.permission.WRITE_EXTERNAL_STORAGE)
    }
    val permLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { res ->
        val storageOk = Build.VERSION.SDK_INT >= 29 || res[Manifest.permission.WRITE_EXTERNAL_STORAGE] == true ||
            granted(context, Manifest.permission.WRITE_EXTERNAL_STORAGE)
        if (storageOk) {
            vm.download(context)
            scope.launch { listState.animateScrollToItem(0) }
        } else Toast.makeText(context, "Sem permissão de armazenamento não dá para salvar o vídeo.", Toast.LENGTH_LONG).show()
    }

    val actions = remember(vm) {
        Actions(
            onInput = vm::onInput,
            onPaste = {
                val clip = (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).primaryClip
                val text = clip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString()
                if (text.isNullOrBlank()) scope.launch { snackbar.showSnackbar("A área de transferência está vazia.") }
                else { vm.onShared(text); focus.clearFocus() }
            },
            onGo = { focus.clearFocus(); vm.analyze() },
            onQuality = vm::selectQuality,
            onItem = vm::selectItem,
            onH264 = vm::setPreferH264,
            onDownload = {
                val missing = needed.filterNot { granted(context, it) }
                if (missing.isEmpty()) {
                    vm.download(context)
                    scope.launch { listState.animateScrollToItem(0) }
                } else permLauncher.launch(missing.toTypedArray())
            },
            onCloseResult = vm::clearResult,
            onCancel = { Downloads.cancel(it.id) },
            onRemove = { Downloads.remove(it.id) },
            onOpen = { open(context, it) },
            onShare = { share(context, it) },
            onRetry = { vm.retry(context, it); scope.launch { listState.animateScrollToItem(0) } },
            onClearFinished = { Downloads.clearFinished() },
            onUpdateEngine = vm::updateEngine,
        )
    }
    MainContent(state, downloads, version, actions, snackbar, listState)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainContent(
    state: UiState,
    downloads: List<DownloadItem>,
    version: String?,
    actions: Actions,
    snackbar: SnackbarHostState = remember { SnackbarHostState() },
    listState: LazyListState = rememberLazyListState(),
    settingsOpen: Boolean = false,
) {
    var showSettings by remember { mutableStateOf(settingsOpen) }
    val infoUrl = state.info?.url
    LaunchedEffect(infoUrl, state.loading) {
        if (infoUrl != null || state.loading) listState.animateScrollToItem(2)
    }
    Box(
        Modifier
            .fillMaxSize()
            .background(C.bg)
            .drawBehind {
                drawCircle(
                    Brush.radialGradient(listOf(C.pink.copy(alpha = .30f), Color.Transparent),
                        center = Offset(size.width * .2f, size.width * .25f), radius = size.width * .75f),
                    radius = size.width * .75f, center = Offset(size.width * .2f, size.width * .25f),
                )
                drawCircle(
                    Brush.radialGradient(listOf(C.violet.copy(alpha = .34f), Color.Transparent),
                        center = Offset(size.width * .85f, size.width * .15f), radius = size.width * .8f),
                    radius = size.width * .8f, center = Offset(size.width * .85f, size.width * .15f),
                )
            },
    ) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize().imePadding(),
            contentPadding = PaddingValues(start = 18.dp, end = 18.dp, bottom = 40.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            item { Header(onSettings = { showSettings = true }) }
            item { Hero(state, actions.onInput, actions.onPaste, actions.onGo) }
            if (state.loading) item { SkeletonCard() }
            state.info?.let { info ->
                item(key = "result-${info.url}") {
                    ResultCard(info, state, actions.onQuality, actions.onItem, actions.onH264, actions.onDownload, actions.onCloseResult)
                }
            }
            if (downloads.isNotEmpty()) {
                item {
                    Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        SectionLabel("Downloads", Modifier.weight(1f))
                        if (downloads.any { !it.active }) {
                            Text("Limpar", color = C.muted, fontSize = 14.sp,
                                modifier = Modifier.clip(RoundedCornerShape(8.dp))
                                    .clickable(onClick = actions.onClearFinished).padding(8.dp))
                        }
                    }
                }
                items(downloads, key = { it.id }) { d ->
                    DownloadRow(d,
                        onCancel = { actions.onCancel(d) },
                        onRemove = { actions.onRemove(d) },
                        onOpen = { actions.onOpen(d) },
                        onShare = { actions.onShare(d) },
                        onRetry = { actions.onRetry(d) },
                    )
                }
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(12.dp))
    }

    if (showSettings) {
        ModalBottomSheet(
            onDismissRequest = { showSettings = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = C.sheet,
        ) { Settings(version, state, actions.onUpdateEngine, actions.onH264) }
    }
}

private fun granted(context: Context, perm: String) =
    ContextCompat.checkSelfPermission(context, perm) == PackageManager.PERMISSION_GRANTED

private fun open(context: Context, d: DownloadItem) {
    val uri = d.savedUri?.let(Uri::parse) ?: return
    try {
        context.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, d.mime)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
    } catch (_: Exception) {
        Toast.makeText(context, "O arquivo não foi encontrado (talvez tenha sido apagado).", Toast.LENGTH_LONG).show()
    }
}

private fun share(context: Context, d: DownloadItem) {
    val uri = d.savedUri?.let(Uri::parse) ?: return
    val send = Intent(Intent.ACTION_SEND).setType(d.mime ?: "video/*")
        .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    context.startActivity(Intent.createChooser(send, "Compartilhar"))
}

// ======================================================================== topo

@Composable
private fun Header(onSettings: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().statusBarsPadding().padding(top = 8.dp).height(52.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(32.dp).clip(RoundedCornerShape(9.dp)).background(C.grad), contentAlignment = Alignment.Center) {
            Icon(R.drawable.ic_download, 18.dp, Color.White)
        }
        Spacer(Modifier.width(10.dp))
        Text("Baixaí", color = C.text, fontSize = 21.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.4).sp,
            modifier = Modifier.weight(1f))
        Box(
            Modifier.size(42.dp).clip(CircleShape).background(C.card).border(1.dp, C.line, CircleShape).clickable(onClick = onSettings),
            contentAlignment = Alignment.Center,
        ) { Icon(R.drawable.ic_settings, 21.dp, C.muted) }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Hero(state: UiState, onInput: (String) -> Unit, onPaste: () -> Unit, onGo: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Column {
            Text("Cole o link.", color = C.text, fontSize = 38.sp, lineHeight = 40.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-1.2).sp)
            Text("Baixe o vídeo.", fontSize = 38.sp, lineHeight = 42.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-1.2).sp,
                style = TextStyle(brush = C.grad))
        }
        Text("YouTube, X, TikTok sem marca d'água, Instagram, Facebook e mais de mil sites.",
            color = C.muted, fontSize = 15.sp, lineHeight = 21.sp)

        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(C.card)
                .border(1.dp, C.line, RoundedCornerShape(18.dp)).padding(start = 16.dp, end = 8.dp, top = 8.dp, bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(R.drawable.ic_link, 20.dp, C.muted)
            Spacer(Modifier.width(10.dp))
            Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                if (state.input.isEmpty()) Text("https://…", color = Color(0xFF66667A), fontSize = 16.sp)
                BasicTextField(
                    value = state.input,
                    onValueChange = onInput,
                    singleLine = true,
                    textStyle = TextStyle(color = C.text, fontSize = 16.sp),
                    cursorBrush = SolidColor(C.violet),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go, autoCorrectEnabled = false),
                    keyboardActions = KeyboardActions(onGo = { onGo() }),
                    modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
                )
            }
            if (state.input.isNotEmpty()) {
                Box(Modifier.size(38.dp).clip(RoundedCornerShape(12.dp)).background(C.card2).clickable { onInput("") },
                    contentAlignment = Alignment.Center) { Icon(R.drawable.ic_close, 16.dp, C.muted) }
                Spacer(Modifier.width(8.dp))
            }
            Box(
                Modifier.height(38.dp).clip(RoundedCornerShape(12.dp)).background(C.violet.copy(alpha = .22f))
                    .clickable(onClick = onPaste).padding(horizontal = 14.dp),
                contentAlignment = Alignment.Center,
            ) { Text("Colar", color = C.lilac, fontWeight = FontWeight.SemiBold, fontSize = 15.sp) }
        }

        GradientButton("Buscar vídeo", loading = state.loading, onClick = onGo)

        FlowRow(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            listOf("YouTube", "X / Twitter", "TikTok", "Instagram", "Facebook", "Reddit", "Vimeo", "Twitch", "+ 1000").forEach {
                Text(it, color = C.muted, fontSize = 12.5.sp,
                    modifier = Modifier.clip(CircleShape).border(1.dp, C.line, CircleShape).padding(horizontal = 11.dp, vertical = 6.dp))
            }
        }
    }
}

// ======================================================================== resultado

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ResultCard(
    info: VideoInfo,
    state: UiState,
    onQuality: (String) -> Unit,
    onItem: (Int) -> Unit,
    onH264: (Boolean) -> Unit,
    onDownload: () -> Unit,
    onClose: () -> Unit,
) {
    AnimatedVisibility(visible = true, enter = fadeIn() + slideInVertically { it / 8 }) {
        Card {
            Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(16.dp)).background(Color.Black)) {
                AsyncImage(
                    model = info.thumbnail, contentDescription = null, contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize(),
                )
                Pill(info.site, Modifier.align(Alignment.TopStart).padding(10.dp))
                info.duration?.let { Pill(fmtDur(it), Modifier.align(Alignment.BottomEnd).padding(10.dp)) }
                Box(
                    Modifier.align(Alignment.TopEnd).padding(10.dp).size(30.dp).clip(CircleShape)
                        .background(Color.Black.copy(alpha = .6f)).clickable(onClick = onClose),
                    contentAlignment = Alignment.Center,
                ) { Icon(R.drawable.ic_close, 14.dp, Color.White) }
            }
            Column(Modifier.padding(horizontal = 2.dp)) {
                Text(info.title, color = C.text, fontSize = 18.sp, lineHeight = 23.sp, fontWeight = FontWeight.Bold,
                    maxLines = 2, overflow = TextOverflow.Ellipsis)
                info.uploader?.let { Text(it, color = C.muted, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp)) }
            }

            info.entries?.let { entries ->
                SectionLabel("Este post tem ${entries.size} vídeos — escolha um")
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(entries, key = { it.index }) { e ->
                        val sel = state.item == e.index
                        Box(
                            Modifier.size(92.dp).clip(RoundedCornerShape(12.dp)).background(Color(0xFF15151F))
                                .border(2.dp, if (sel) C.violet else Color.Transparent, RoundedCornerShape(12.dp))
                                .clickable { onItem(e.index) },
                        ) {
                            AsyncImage(e.thumbnail ?: info.thumbnail, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                            Text("${e.index}", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                                modifier = Modifier.align(Alignment.BottomStart).padding(6.dp).clip(RoundedCornerShape(6.dp))
                                    .background(Color.Black.copy(alpha = .6f)).padding(horizontal = 6.dp, vertical = 2.dp))
                        }
                    }
                }
            }

            SectionLabel("Qualidade")
            FlowRow(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                maxItemsInEachRow = 3,
            ) {
                info.qualities.forEach { q -> QualityChip(q, q.id == state.quality, Modifier.weight(1f)) { onQuality(q.id) } }
                // completa a última linha para os botões terem a mesma largura
                repeat((3 - info.qualities.size % 3) % 3) { Spacer(Modifier.weight(1f)) }
            }

            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0x09FFFFFF))
                    .border(1.dp, C.line, RoundedCornerShape(16.dp)).clickable { onH264(!state.preferH264 ) }
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text("Máxima compatibilidade", color = C.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    Text("Prefere MP4 H.264, que abre em qualquer app (inclusive WhatsApp).",
                        color = C.muted, fontSize = 12.5.sp, lineHeight = 17.sp)
                }
                Spacer(Modifier.width(10.dp))
                Switch(
                    checked = state.preferH264, onCheckedChange = onH264,
                    colors = SwitchDefaults.colors(checkedTrackColor = C.ok, checkedThumbColor = Color.White,
                        uncheckedTrackColor = Color(0xFF3A3A4A), uncheckedThumbColor = Color.White, uncheckedBorderColor = Color.Transparent),
                )
            }

            GradientButton("Baixar", icon = R.drawable.ic_download, height = 58.dp, onClick = onDownload)
        }
    }
}

@Composable
private fun QualityChip(q: Quality, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Column(
        modifier
            .clip(shape)
            .then(
                if (selected) Modifier.background(Color(0xFF1B1630)).border(1.5.dp, C.grad, shape)
                else Modifier.background(Color(0x0AFFFFFF)).border(1.5.dp, C.line, shape)
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 10.dp),
    ) {
        Text(q.label, color = C.text, fontSize = 17.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.3).sp)
        Text(q.detail, color = C.muted, fontSize = 11.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(q.sizeBytes?.let { "~" + fmtBytes(it) } ?: " ", color = Color(0xFFC8C8DA), fontSize = 12.sp)
    }
}

@Composable
private fun SkeletonCard() {
    val t = rememberInfiniteTransition(label = "sk")
    val a by t.animateFloat(.05f, .12f, infiniteRepeatable(tween(700, easing = LinearEasing), RepeatMode.Reverse), label = "a")
    val c = Color.White.copy(alpha = a)
    Card {
        Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(16.dp)).background(c))
        Box(Modifier.fillMaxWidth(.8f).height(16.dp).clip(RoundedCornerShape(8.dp)).background(c))
        Box(Modifier.fillMaxWidth(.5f).height(16.dp).clip(RoundedCornerShape(8.dp)).background(c))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            repeat(3) { Box(Modifier.weight(1f).height(64.dp).clip(RoundedCornerShape(14.dp)).background(c)) }
        }
    }
}

// ======================================================================== downloads

@Composable
private fun DownloadRow(
    d: DownloadItem,
    onCancel: () -> Unit,
    onRemove: () -> Unit,
    onOpen: () -> Unit,
    onShare: () -> Unit,
    onRetry: () -> Unit,
) {
    val progress by animateFloatAsState(d.progress, tween(400), label = "p")
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Color(0x09FFFFFF))
            .border(1.dp, C.line, RoundedCornerShape(18.dp))
            .clickable(enabled = d.status == Status.DONE, onClick = onOpen)
            .padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(width = 72.dp, height = 50.dp).clip(RoundedCornerShape(10.dp)).background(Color(0xFF1A1A26)),
                contentAlignment = Alignment.Center) {
                AsyncImage(d.thumbnail, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                when (d.status) {
                    Status.DONE -> Box(Modifier.size(24.dp).clip(CircleShape).background(Color.Black.copy(alpha = .55f)),
                        contentAlignment = Alignment.Center) { Icon(R.drawable.ic_play, 12.dp, Color.White) }
                    else -> {}
                }
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(d.title, color = C.text, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                val color = when (d.status) { Status.DONE -> C.ok; Status.ERROR -> C.bad; else -> C.muted }
                val line = when (d.status) {
                    Status.DONE -> listOfNotNull("Salvo na galeria", d.sizeBytes?.let(::fmtBytes)).joinToString(" · ")
                    Status.ERROR -> d.error ?: "Não deu certo"
                    Status.CANCELED -> "Cancelado"
                    else -> d.message
                }
                Text(line, color = color, fontSize = 12.5.sp, lineHeight = 16.sp,
                    maxLines = if (d.status == Status.ERROR) 3 else 1, overflow = TextOverflow.Ellipsis)
                val meta = if (d.active && d.stats.isNotBlank()) d.stats
                else listOf(d.site, d.qualityLabel).filter { it.isNotBlank() }.joinToString(" · ")
                Text(meta, color = C.muted.copy(alpha = .7f), fontSize = 11.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Spacer(Modifier.width(6.dp))
            when {
                d.active -> SmallAction(R.drawable.ic_close, onCancel)
                d.status == Status.DONE -> SmallAction(R.drawable.ic_share, onShare)
                d.status == Status.ERROR -> SmallAction(R.drawable.ic_refresh, onRetry)
                else -> SmallAction(R.drawable.ic_trash, onRemove)
            }
        }
        if (d.active) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.weight(1f).height(6.dp).clip(CircleShape).background(Color.White.copy(alpha = .08f))) {
                    if (d.status == Status.QUEUED || (d.progress == 0f)) IndeterminateBar()
                    else Box(Modifier.fillMaxWidth(progress.coerceIn(0f, 1f)).height(6.dp).clip(CircleShape).background(C.grad))
                }
                Spacer(Modifier.width(10.dp))
                Text("${(progress * 100).roundToInt()}%", color = C.text, fontSize = 12.5.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.width(38.dp), textAlign = TextAlign.End)
            }
        }
    }
}

@Composable
private fun IndeterminateBar() {
    val t = rememberInfiniteTransition(label = "ind")
    val x by t.animateFloat(-0.35f, 1f, infiniteRepeatable(tween(1100, easing = LinearEasing)), label = "x")
    Box(Modifier.fillMaxSize().drawBehind {
        val w = size.width * .35f
        drawRect(C.grad, topLeft = Offset(size.width * x, 0f), size = size.copy(width = w))
    })
}

@Composable
private fun SmallAction(icon: Int, onClick: () -> Unit) {
    Box(Modifier.size(40.dp).clip(CircleShape).background(C.card2).clickable(onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(icon, 18.dp, C.text)
    }
}

// ======================================================================== configurações

@Composable
private fun Settings(version: String?, state: UiState, onUpdate: () -> Unit, onH264: (Boolean) -> Unit) {
    Column(
        Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 20.dp).padding(bottom = 20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Text("Configurações", color = C.text, fontSize = 22.sp, fontWeight = FontWeight.Bold)

        InfoBox {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(8.dp).clip(CircleShape).background(if (version != null) C.ok else C.muted))
                Spacer(Modifier.width(8.dp))
                Text(if (version != null) "Motor yt-dlp $version" else "Preparando o motor…", color = C.text, fontSize = 14.sp,
                    modifier = Modifier.weight(1f))
            }
            Text("Atualiza sozinho uma vez por dia. Se algum site parar de funcionar, toque em atualizar.",
                color = C.muted, fontSize = 13.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 6.dp))
        }
        GradientButton(if (state.updating) "Atualizando…" else "Atualizar motor agora", loading = state.updating,
            icon = R.drawable.ic_refresh, onClick = onUpdate)

        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Color(0x09FFFFFF)).padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Máxima compatibilidade (H.264)", color = C.text, fontSize = 15.sp, modifier = Modifier.weight(1f))
            Switch(state.preferH264, onH264, colors = SwitchDefaults.colors(checkedTrackColor = C.ok, checkedThumbColor = Color.White))
        }

        InfoBox {
            Text("Onde ficam os arquivos", color = C.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            Text("Vídeos: Filmes/Baixaí — aparecem na Galeria.\nÁudios: Música/Baixaí.",
                color = C.muted, fontSize = 13.5.sp, lineHeight = 19.sp, modifier = Modifier.padding(top = 6.dp))
        }
        InfoBox {
            Text("Dicas", color = C.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            Text(
                "• No app do vídeo, toque em Compartilhar → Baixaí: nem precisa copiar o link.\n" +
                    "• Dá para baixar vários ao mesmo tempo e sair do app; o progresso fica na notificação.\n" +
                    "• Baixe apenas conteúdo que você tem direito de salvar.",
                color = C.muted, fontSize = 13.5.sp, lineHeight = 19.sp, modifier = Modifier.padding(top = 6.dp),
            )
        }
    }
}

// ======================================================================== peças

@Composable
private fun Card(content: @Composable () -> Unit) {
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(C.card)
            .border(1.dp, C.line, RoundedCornerShape(22.dp)).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) { content() }
}

@Composable
private fun InfoBox(content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Color(0x09FFFFFF)).padding(14.dp)) { content() }
}

@Composable
private fun GradientButton(
    text: String,
    loading: Boolean = false,
    icon: Int? = null,
    height: Dp = 54.dp,
    onClick: () -> Unit,
) {
    Box(
        Modifier.fillMaxWidth().height(height).clip(RoundedCornerShape(16.dp)).background(C.grad)
            .clickable(enabled = !loading, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        if (loading) CircularProgressIndicator(color = Color.White, strokeWidth = 3.dp, modifier = Modifier.size(24.dp))
        else Row(verticalAlignment = Alignment.CenterVertically) {
            if (icon != null) { Icon(icon, 22.dp, Color.White); Spacer(Modifier.width(10.dp)) }
            Text(text, color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun Pill(text: String, modifier: Modifier = Modifier) {
    Text(text, color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold,
        modifier = modifier.clip(RoundedCornerShape(9.dp)).background(Color.Black.copy(alpha = .62f)).padding(horizontal = 9.dp, vertical = 5.dp))
}

@Composable
private fun SectionLabel(text: String, modifier: Modifier = Modifier) {
    Text(text.uppercase(), color = C.muted, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp, modifier = modifier)
}

@Composable
private fun Icon(res: Int, size: Dp, tint: Color) {
    Image(painterResource(res), null, Modifier.size(size), colorFilter = ColorFilter.tint(tint))
}

private fun fmtBytes(n: Long): String {
    var v = n.toDouble()
    val u = listOf("B", "KB", "MB", "GB")
    var i = 0
    while (v >= 1024 && i < u.size - 1) { v /= 1024; i++ }
    return if (v >= 100 || i == 0) "${v.roundToInt()} ${u[i]}" else "%.1f %s".format(v, u[i]).replace('.', ',')
}

private fun fmtDur(s: Double): String {
    val t = s.roundToInt()
    val h = t / 3600; val m = (t % 3600) / 60; val sec = t % 60
    return if (h > 0) "%d:%02d:%02d".format(h, m, sec) else "%d:%02d".format(m, sec)
}
