"""Motor de download do Baixaí: yt-dlp + ffmpeg, com tarefas em segundo plano.

Fluxo:
  1. ``analyze(url)`` lê os metadados (título, capa, qualidades) sem baixar.
  2. ``JobManager.start(...)`` cria uma tarefa que baixa, junta áudio+vídeo e,
     se preciso, converte para H.264/AAC (o formato que o iPhone salva no app
     Fotos). O progresso é consultado por ``JobManager.get``.
"""

from __future__ import annotations

import ipaddress
import os
import re
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import unicodedata
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlparse

import yt_dlp
from yt_dlp.utils import DownloadError

# --------------------------------------------------------------------------
# Configuração (variáveis de ambiente)
# --------------------------------------------------------------------------

DATA_DIR = Path(os.environ.get("BAIXAI_DATA_DIR") or Path(tempfile.gettempdir()) / "baixai")
JOB_TTL = int(os.environ.get("BAIXAI_JOB_TTL", "3600"))  # segundos até apagar o arquivo
MAX_CONCURRENT = int(os.environ.get("BAIXAI_MAX_CONCURRENT", "2"))
MAX_FILESIZE_MB = int(os.environ.get("BAIXAI_MAX_FILESIZE_MB", "0"))  # 0 = sem limite
COOKIES_FILE = os.environ.get("BAIXAI_COOKIES_FILE") or None
ALLOW_PRIVATE = os.environ.get("BAIXAI_ALLOW_PRIVATE_URLS", "") == "1"

# Codecs que o iPhone reproduz e salva no Fotos sem conversão.
IOS_VIDEO = ("avc1", "avc", "h264", "hvc1", "hev1", "hevc", "h265")
IOS_AUDIO = ("mp4a", "aac")

COMMON_HEIGHTS = (4320, 2160, 1440, 1080, 720, 480, 360, 240, 144)


class UserFacingError(Exception):
    """Erro com mensagem em português pronta para aparecer no app."""


# --------------------------------------------------------------------------
# Utilidades
# --------------------------------------------------------------------------

def _ffmpeg_path() -> str | None:
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:  # fallback: binário embutido no pacote imageio-ffmpeg
        import imageio_ffmpeg  # type: ignore

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


FFMPEG = _ffmpeg_path()


def validate_url(raw: str) -> str:
    url = (raw or "").strip()
    # Muita gente cola o texto inteiro do "Compartilhar" ("Olha isso https://...").
    m = re.search(r"https?://\S+", url)
    if m:
        url = m.group(0).rstrip(").,;!?\"'»”")
    elif url and "://" not in url and "." in url and " " not in url:
        url = "https://" + url
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise UserFacingError("Isso não parece um link. Copie o endereço do vídeo e cole aqui.")
    if not ALLOW_PRIVATE and _is_private_host(parsed.hostname):
        raise UserFacingError("Endereços da rede local não são permitidos.")
    return url


def _is_private_host(host: str) -> bool:
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror:
        return False  # o yt-dlp vai reclamar com uma mensagem melhor
    for info in infos:
        try:
            ip = ipaddress.ip_address(info[4][0])
        except ValueError:
            continue
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            return True
    return False


def safe_filename(title: str, ext: str) -> str:
    title = unicodedata.normalize("NFC", title or "video")
    title = re.sub(r"[\\/:*?\"<>|\x00-\x1f#%]+", " ", title)
    title = re.sub(r"\s+", " ", title).strip(" .") or "video"
    return f"{title[:90].rstrip()}.{ext}"


def _codec_ok(codec: str | None, allowed: tuple[str, ...]) -> bool:
    return bool(codec) and codec.lower().split(".")[0] in allowed


def _friendly_error(exc: Exception) -> str:
    msg = re.sub(r"\x1b\[[0-9;]*m", "", str(exc))
    low = msg.lower()
    if "sign in to confirm" in low or "not a bot" in low:
        return ("O YouTube bloqueou este servidor (acontece com servidores na nuvem). "
                "Rode o Baixaí no seu computador de casa ou configure um arquivo de cookies.")
    if "private" in low and ("video" in low or "account" in low):
        return "Este vídeo é privado."
    if "login" in low or "log in" in low or "cookies" in low or "authentication" in low:
        return "Este site exige login para ver o vídeo. Configure um arquivo de cookies no servidor."
    if "unsupported url" in low:
        return "Não encontrei nenhum vídeo neste link."
    if "no video" in low or "no media" in low:
        return "Esse post não tem vídeo (talvez seja só foto ou texto)."
    if "geo" in low and ("restrict" in low or "block" in low or "country" in low):
        return "Este vídeo está bloqueado para a região do servidor."
    if "403" in low or "forbidden" in low:
        return ("O site bloqueou o download (erro 403), mesmo tentando de 3 jeitos diferentes. "
                "Pode ser vídeo que exige login (configure cookies), restrito à região ou uma mudança "
                "no site: reinicie o Baixaí para atualizar o motor e tente de novo.")
    if "429" in low or "too many requests" in low:
        return "O site está limitando os pedidos. Espere alguns minutos e tente de novo."
    if "404" in low or "not found" in low or "does not exist" in low or "unavailable" in low:
        return "Vídeo não encontrado ou removido."
    if "live" in low and ("event" in low or "stream" in low):
        return "Transmissões ao vivo em andamento não podem ser baixadas."
    if "max_filesize" in low or "larger than max" in low:
        return "Arquivo maior que o limite configurado no servidor."
    first = msg.replace("ERROR: ", "").strip().splitlines()[0] if msg.strip() else "erro desconhecido"
    return f"Não consegui baixar: {first[:220]}"


class _QuietLogger:
    """Engole as mensagens do yt-dlp; os erros chegam como exceções."""

    def debug(self, msg: str) -> None: ...
    def info(self, msg: str) -> None: ...
    def warning(self, msg: str) -> None: ...
    def error(self, msg: str) -> None: ...


# --------------------------------------------------------------------------
# Erro 403 (Forbidden): tentativas alternativas
# --------------------------------------------------------------------------

MAX_ATTEMPTS = 3
MOBILE_UA = ("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 "
             "(KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")

try:  # disfarce de navegador (TLS igual ao do Chrome); vem do pacote curl_cffi
    from yt_dlp.networking.impersonate import ImpersonateTarget

    with yt_dlp.YoutubeDL({"quiet": True}) as _probe:
        HAS_IMPERSONATE = bool(_probe._get_available_impersonate_targets())
except Exception:  # noqa: BLE001
    ImpersonateTarget = None  # type: ignore
    HAS_IMPERSONATE = False


def is_forbidden(exc: BaseException | str) -> bool:
    msg = str(exc).lower()
    return "403" in msg or "forbidden" in msg


def _is_youtube(url: str) -> bool:
    host = (urlparse(url).hostname or "").lower()
    return host.endswith(("youtube.com", "youtu.be", "youtube-nocookie.com"))


def retry_opts(url: str, attempt: int) -> dict:
    """Opções extras para a tentativa N (0 = normal). Cada uma muda o "jeito" de pedir o vídeo."""
    if attempt <= 0:
        return {}
    opts: dict = {
        "concurrent_fragment_downloads": 1,    # alguns CDNs barram várias conexões
        "source_address": "0.0.0.0",           # força IPv4 (há sites que barram IPv6)
        "http_chunk_size": 10 * 1024 * 1024,   # pedaços menores: evita 403 no meio do download
    }
    if _is_youtube(url):
        clients = ["tv", "mweb", "web_safari"] if attempt == 1 else ["default", "android_vr", "tv_simply"]
        opts["extractor_args"] = {"youtube": {"player_client": clients}}
        return opts
    headers = {"Referer": url}                  # muitos sites barram vídeo sem "de onde veio"
    if attempt == 1 and HAS_IMPERSONATE and ImpersonateTarget:
        opts["impersonate"] = ImpersonateTarget("chrome")
    else:
        headers["User-Agent"] = MOBILE_UA
    opts["http_headers"] = headers
    return opts


def _base_opts() -> dict:
    opts: dict = {
        "logger": _QuietLogger(),
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "noplaylist": True,
        "socket_timeout": 20,
        "retries": 5,
        "fragment_retries": 5,
        "concurrent_fragment_downloads": 4,
        "geo_bypass": True,
        "cachedir": str(DATA_DIR / "cache"),
    }
    if FFMPEG:
        opts["ffmpeg_location"] = FFMPEG
    if COOKIES_FILE and Path(COOKIES_FILE).is_file():
        opts["cookiefile"] = COOKIES_FILE
    if MAX_FILESIZE_MB > 0:
        opts["max_filesize"] = MAX_FILESIZE_MB * 1024 * 1024
    return opts


# --------------------------------------------------------------------------
# Análise do link
# --------------------------------------------------------------------------

def _format_size(f: dict, duration: float | None = None, estimate: bool = False) -> float | None:
    size = f.get("filesize") or f.get("filesize_approx")
    if not size and estimate and duration and f.get("tbr"):
        size = f["tbr"] * 1000 / 8 * duration  # costuma superestimar; só para o progresso
    return size


def _summarize(info: dict) -> dict:
    formats = info.get("formats") or [info]
    duration = info.get("duration")
    usable = [f for f in formats if "watermark" not in (f.get("format_note") or "").lower()]

    # acodec ausente = desconhecido (ex.: trilhas de áudio HLS do X), não "sem áudio"
    audio_only = [f for f in usable if f.get("vcodec") == "none" and f.get("acodec") != "none"]
    best_audio = max(audio_only, key=lambda f: f.get("abr") or f.get("tbr") or 0, default=None)
    audio_size = _format_size(best_audio, duration) if best_audio else None

    by_height: dict[int, dict] = {}
    for f in usable:
        if f.get("vcodec") == "none":
            continue
        h = f.get("height")
        w = f.get("width")
        if not h:
            continue
        # vídeo vertical (TikTok, Shorts): a "qualidade" é o lado menor
        q = min(h, w) if w else h
        q = next((c for c in reversed(COMMON_HEIGHTS) if c >= q * 0.92), q)
        entry = by_height.setdefault(q, {"height": q, "native": False, "size": None, "fps": 0})
        native = _codec_ok(f.get("vcodec"), IOS_VIDEO)
        entry["native"] = entry["native"] or native
        entry["fps"] = max(entry["fps"], int(f.get("fps") or 0))
        size = _format_size(f, duration)
        if size:
            has_audio = f.get("acodec") not in (None, "none")
            total = size + (0 if has_audio else (audio_size or 0))
            entry["size"] = max(entry["size"] or 0, total)

    qualities = []
    for h in sorted(by_height, reverse=True):
        e = by_height[h]
        label = {4320: "8K", 2160: "4K", 1440: "2K"}.get(h, f"{h}p")
        name = {4320: "8K", 2160: "Ultra HD", 1440: "Quad HD", 1080: "Full HD", 720: "HD"}.get(h, "SD")
        qualities.append({
            "id": str(h),
            "label": label,
            "detail": name + (f" · {e['fps']}fps" if e["fps"] > 30 else ""),
            "height": h,
            "size": int(e["size"]) if e["size"] else None,
            "needs_convert": not e["native"],
            "badge": None,
        })

    if not qualities and any(f.get("vcodec") != "none" for f in usable):
        qualities.append({"id": "best", "label": "Melhor", "detail": "qualidade original",
                          "height": None, "size": None, "needs_convert": False, "badge": None})

    has_audio = bool(audio_only) or any(f.get("acodec") not in (None, "none") for f in usable)
    if has_audio:
        qualities.append({"id": "audio", "label": "Áudio", "detail": "M4A",
                          "height": None, "size": int(audio_size) if audio_size else None,
                          "needs_convert": False, "badge": None})

    return {
        "title": info.get("title") or info.get("fulltitle") or "Vídeo",
        "uploader": info.get("uploader") or info.get("channel") or info.get("creator"),
        "duration": duration,
        "thumbnail": info.get("thumbnail"),
        "site": info.get("extractor_key") or info.get("ie_key") or info.get("extractor"),
        "webpage_url": info.get("webpage_url") or info.get("original_url"),
        "is_live": bool(info.get("is_live")),
        "qualities": qualities,
    }


def analyze(url: str) -> dict:
    url = validate_url(url)
    info = None
    for attempt in range(MAX_ATTEMPTS):
        opts = _base_opts() | {"skip_download": True, "noplaylist": True} | retry_opts(url, attempt)
        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                info = ydl.extract_info(url, download=False)
            break
        except DownloadError as exc:
            if is_forbidden(exc) and attempt + 1 < MAX_ATTEMPTS:
                continue
            raise UserFacingError(_friendly_error(exc)) from exc
    if not info:
        raise UserFacingError("Não encontrei nenhum vídeo neste link.")

    entries = None
    if info.get("_type") == "playlist" or info.get("entries") is not None:
        raw = [e for e in (info.get("entries") or []) if e]
        if not raw:
            raise UserFacingError("Não encontrei nenhum vídeo neste link.")
        entries = [{
            "index": i + 1,
            "title": e.get("title") or f"Vídeo {i + 1}",
            "thumbnail": e.get("thumbnail"),
            "duration": e.get("duration"),
        } for i, e in enumerate(raw[:50])]
        first = raw[0]
        summary = _summarize(first)
        if info.get("title") and len(raw) > 1:
            summary["title"] = info["title"]
        summary["thumbnail"] = summary["thumbnail"] or info.get("thumbnail")
    else:
        summary = _summarize(info)

    if summary["is_live"]:
        raise UserFacingError("Transmissões ao vivo em andamento não podem ser baixadas.")
    if not summary["qualities"]:
        raise UserFacingError("Esse post não tem vídeo nem áudio para baixar.")

    summary["url"] = url
    summary["entries"] = entries if entries and len(entries) > 1 else None
    return summary


# --------------------------------------------------------------------------
# Tarefas de download
# --------------------------------------------------------------------------

@dataclass
class Job:
    id: str
    url: str
    quality: str
    ios_compat: bool
    item: int | None
    status: str = "queued"          # queued | downloading | processing | converting | done | error
    progress: float = 0.0           # 0..1
    speed: float | None = None      # bytes/s
    eta: float | None = None
    downloaded: int = 0
    total: int | None = None
    message: str = "Na fila…"
    error: str | None = None
    title: str | None = None
    filename: str | None = None
    path: Path | None = None
    filesize: int | None = None
    mime: str = "video/mp4"
    created: float = field(default_factory=time.time)
    finished: float | None = None
    cancel: threading.Event = field(default_factory=threading.Event)

    def public(self) -> dict:
        return {
            "id": self.id,
            "status": self.status,
            "progress": round(self.progress, 4),
            "speed": self.speed,
            "eta": self.eta,
            "downloaded": self.downloaded,
            "total": self.total,
            "message": self.message,
            "error": self.error,
            "title": self.title,
            "filename": self.filename,
            "filesize": self.filesize,
            "mime": self.mime,
        }


class Cancelled(Exception):
    pass


class JobManager:
    def __init__(self) -> None:
        self.jobs: dict[str, Job] = {}
        self.lock = threading.Lock()
        self.slots = threading.Semaphore(MAX_CONCURRENT)
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        threading.Thread(target=self._janitor, daemon=True).start()

    # -- API pública -------------------------------------------------------

    def start(self, url: str, quality: str, ios_compat: bool = True, item: int | None = None) -> Job:
        url = validate_url(url)
        if not re.fullmatch(r"best|audio|\d{3,4}", quality or ""):
            raise UserFacingError("Qualidade inválida.")
        job = Job(id=uuid.uuid4().hex[:16], url=url, quality=quality, ios_compat=ios_compat, item=item)
        with self.lock:
            self.jobs[job.id] = job
        threading.Thread(target=self._run, args=(job,), daemon=True).start()
        return job

    def get(self, job_id: str) -> Job | None:
        return self.jobs.get(job_id)

    def cancel(self, job_id: str) -> bool:
        job = self.jobs.get(job_id)
        if not job:
            return False
        job.cancel.set()
        return True

    # -- execução ----------------------------------------------------------

    def _run(self, job: Job) -> None:
        workdir = DATA_DIR / job.id
        try:
            with self.slots:
                if job.cancel.is_set():
                    raise Cancelled()
                workdir.mkdir(parents=True, exist_ok=True)
                self._download(job, workdir)
            job.status = "done"
            job.progress = 1.0
            job.message = "Pronto!"
        except Cancelled:
            job.status = "error"
            job.error = "Download cancelado."
            shutil.rmtree(workdir, ignore_errors=True)
        except UserFacingError as exc:
            job.status = "error"
            job.error = str(exc)
            shutil.rmtree(workdir, ignore_errors=True)
        except DownloadError as exc:
            job.status = "error"
            job.error = "Download cancelado." if job.cancel.is_set() else _friendly_error(exc)
            shutil.rmtree(workdir, ignore_errors=True)
        except Exception as exc:  # noqa: BLE001
            job.status = "error"
            job.error = _friendly_error(exc)
            shutil.rmtree(workdir, ignore_errors=True)
        finally:
            job.finished = time.time()
            job.speed = job.eta = None

    def _format_options(self, job: Job) -> dict:
        nowm = "[format_note!*=watermark]"
        if job.quality == "audio":
            fmt = f"ba[ext=m4a]{nowm}/ba[acodec^=mp4a]{nowm}/ba{nowm}/ba/b"
            return {"format": fmt, "format_sort": ["acodec:aac", "abr"]}
        sort: list[str] = []
        if job.quality.isdigit():
            sort.append(f"res:{job.quality}")
        if job.ios_compat:
            # Na mesma resolução, prefere H.264 + AAC (dispensa conversão).
            sort += ["vcodec:h264", "acodec:aac"]
        return {
            "format": f"bv*{nowm}+ba{nowm}/b{nowm}/bv*+ba/b",
            "format_sort": sort,
            "merge_output_format": "mp4" if job.ios_compat else "mp4/mkv",
        }

    def _download(self, job: Job, workdir: Path) -> None:
        job.status = "downloading"
        job.message = "Preparando…"

        state = {"done_bytes": 0, "files": {}, "expected": 0, "streams": 1, "finished": set()}

        def hook(d: dict) -> None:
            if job.cancel.is_set():
                raise Cancelled()
            fname = d.get("filename") or d.get("tmpfilename") or "?"
            if d["status"] == "downloading":
                got = d.get("downloaded_bytes") or 0
                tot = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                state["files"][fname] = (got, tot)
                downloaded = sum(g for g, _ in state["files"].values())
                expected = max(state["expected"], sum(t for _, t in state["files"].values()))
                if expected:
                    frac = downloaded / expected
                else:
                    idx = len(state["finished"])
                    frac = (idx + (got / tot if tot else 0)) / state["streams"]
                job.progress = max(job.progress, min(frac, 0.99) * 0.92)
                job.downloaded = downloaded
                job.total = int(expected) if expected else None
                job.speed = d.get("speed")
                job.eta = d.get("eta")
                label = "áudio" if state["streams"] > 1 and len(state["finished"]) >= 1 else "vídeo"
                job.message = "Baixando áudio…" if job.quality == "audio" else f"Baixando {label}…"
            elif d["status"] == "finished":
                state["finished"].add(fname)
                got = d.get("total_bytes") or d.get("downloaded_bytes") or 0
                state["files"][fname] = (got, got)

        def pp_hook(d: dict) -> None:
            if job.cancel.is_set():
                raise Cancelled()
            if d.get("status") == "started":
                name = d.get("postprocessor") or ""
                job.status = "processing"
                job.speed = job.eta = None
                job.progress = max(job.progress, 0.93)
                job.message = {
                    "Merger": "Juntando vídeo e áudio…",
                    "FFmpegExtractAudio": "Extraindo áudio…",
                    "MoveFiles": "Finalizando…",
                }.get(name, "Processando…")

        for attempt in range(MAX_ATTEMPTS):
            try:
                info = self._attempt(job, workdir, state, hook, pp_hook, attempt)
                break
            except Cancelled:
                raise
            except DownloadError as exc:
                if job.cancel.is_set():
                    raise Cancelled() from exc
                if not is_forbidden(exc) or attempt + 1 >= MAX_ATTEMPTS:
                    raise
                # 403: limpa e tenta de outro jeito
                for p in workdir.iterdir():
                    shutil.rmtree(p, ignore_errors=True) if p.is_dir() else p.unlink(missing_ok=True)
                state.update(files={}, finished=set(), expected=0)
                job.status, job.progress, job.downloaded, job.total = "downloading", 0.0, 0, None
                job.message = f"O site recusou (403). Tentando de outro jeito ({attempt + 2}/{MAX_ATTEMPTS})…"

        files = [p for p in workdir.iterdir() if p.is_file() and p.suffix not in (".part", ".ytdl", ".json")]
        if not files:
            raise UserFacingError("O download terminou sem gerar arquivo.")
        media = max(files, key=lambda p: p.stat().st_size)

        if job.quality == "audio":
            media = self._ensure_audio(job, media, info)
        elif job.ios_compat:
            media = self._ensure_ios(job, media, info)

        ext = media.suffix.lstrip(".").lower() or "mp4"
        job.path = media
        job.filename = safe_filename(job.title or "video", ext)
        job.filesize = media.stat().st_size
        job.mime = {
            "mp4": "video/mp4", "m4a": "audio/mp4", "mp3": "audio/mpeg", "webm": "video/webm",
            "mkv": "video/x-matroska", "mov": "video/quicktime", "opus": "audio/ogg", "ogg": "audio/ogg",
        }.get(ext, "application/octet-stream")

    def _attempt(self, job: Job, workdir: Path, state: dict, hook, pp_hook, attempt: int) -> dict:
        opts = _base_opts() | self._format_options(job) | {
            "outtmpl": {"default": str(workdir / "media.%(ext)s")},
            "progress_hooks": [hook],
            "postprocessor_hooks": [pp_hook],
            "writethumbnail": False,
            "noplaylist": True,
        } | retry_opts(job.url, attempt)
        if job.item:
            opts["playlist_items"] = str(job.item)
            opts["noplaylist"] = False

        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(job.url, download=False)
            if info and info.get("entries") is not None:
                entries = [e for e in info["entries"] if e]
                if not entries:
                    raise UserFacingError("Não encontrei nenhum vídeo neste link.")
                info = entries[0]
            if not info:
                raise UserFacingError("Não encontrei nenhum vídeo neste link.")
            job.title = info.get("title") or "video"
            requested = info.get("requested_formats") or [info]
            state["streams"] = len(requested)
            duration = info.get("duration")
            sizes = [_format_size(f, duration, estimate=True) or 0 for f in requested]
            if all(sizes):
                state["expected"] = sum(sizes)
            return ydl.process_ie_result(info, download=True)

    # -- conversões --------------------------------------------------------

    def _codecs(self, info: dict) -> tuple[str | None, str | None]:
        req = info.get("requested_formats")
        if req:
            v = next((f.get("vcodec") for f in req if f.get("vcodec") not in (None, "none")), None)
            a = next((f.get("acodec") for f in req if f.get("acodec") not in (None, "none")), None)
            return v, a
        return info.get("vcodec"), info.get("acodec")

    def _ensure_ios(self, job: Job, media: Path, info: dict) -> Path:
        vcodec, acodec = self._codecs(info)
        has_audio = acodec not in (None, "none")
        video_ok = _codec_ok(vcodec, IOS_VIDEO)
        audio_ok = (not has_audio) or _codec_ok(acodec, IOS_AUDIO)
        if video_ok and audio_ok and media.suffix.lower() == ".mp4":
            return media
        if not FFMPEG:
            return media  # sem ffmpeg, entrega o que tiver

        out = media.with_name("ios.mp4")
        args = [FFMPEG, "-hide_banner", "-y", "-i", str(media)]
        if video_ok:
            args += ["-c:v", "copy"]
            job.message = "Ajustando para o iPhone…"
        else:
            args += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                     "-pix_fmt", "yuv420p", "-profile:v", "high"]
            job.message = "Convertendo para o iPhone…"
        args += ["-c:a", "copy"] if audio_ok else ["-c:a", "aac", "-b:a", "192k"]
        if not video_ok and job.quality.isdigit():
            pass  # mantém a resolução escolhida
        args += ["-movflags", "+faststart", "-map", "0:v:0?", "-map", "0:a:0?",
                 "-progress", "pipe:1", "-nostats", str(out)]
        job.status = "converting"
        self._run_ffmpeg(job, args, info.get("duration"))
        media.unlink(missing_ok=True)
        return out

    def _ensure_audio(self, job: Job, media: Path, info: dict) -> Path:
        _, acodec = self._codecs(info)
        if not acodec or acodec == "none":
            acodec = info.get("acodec")
        if _codec_ok(acodec, IOS_AUDIO) and media.suffix.lower() in (".m4a", ".mp4"):
            if media.suffix.lower() == ".mp4" and info.get("vcodec") in (None, "none"):
                target = media.with_suffix(".m4a")
                media.rename(target)
                return target
            if media.suffix.lower() == ".m4a":
                return media
        if not FFMPEG:
            return media
        out = media.with_name("audio.m4a")
        job.status = "converting"
        job.message = "Convertendo áudio…"
        a_args = ["-c:a", "copy"] if _codec_ok(acodec, IOS_AUDIO) else ["-c:a", "aac", "-b:a", "192k"]
        args = [FFMPEG, "-hide_banner", "-y", "-i", str(media), "-vn", *a_args,
                "-movflags", "+faststart", "-progress", "pipe:1", "-nostats", str(out)]
        self._run_ffmpeg(job, args, info.get("duration"))
        media.unlink(missing_ok=True)
        return out

    def _run_ffmpeg(self, job: Job, args: list[str], duration: float | None) -> None:
        start = job.progress
        proc = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        tail: list[str] = []

        def drain_err() -> None:
            assert proc.stderr
            for line in proc.stderr:
                tail.append(line)
                del tail[:-20]

        threading.Thread(target=drain_err, daemon=True).start()
        assert proc.stdout
        for line in proc.stdout:
            if job.cancel.is_set():
                proc.kill()
                raise Cancelled()
            if line.startswith("out_time_us=") and duration:
                try:
                    secs = int(line.split("=", 1)[1]) / 1_000_000
                except ValueError:
                    continue
                frac = max(0.0, min(secs / duration, 1.0))
                job.progress = max(job.progress, start + (0.995 - start) * frac)
        proc.wait()
        if proc.returncode != 0:
            raise UserFacingError("Falha ao converter o vídeo: " + "".join(tail[-3:]).strip()[:200])

    # -- limpeza -----------------------------------------------------------

    def _janitor(self) -> None:
        while True:
            time.sleep(60)
            now = time.time()
            with self.lock:
                expired = [j for j in self.jobs.values() if j.finished and now - j.finished > JOB_TTL]
                for j in expired:
                    self.jobs.pop(j.id, None)
            for j in expired:
                shutil.rmtree(DATA_DIR / j.id, ignore_errors=True)
            # pastas órfãs de execuções anteriores
            for p in DATA_DIR.iterdir() if DATA_DIR.exists() else []:
                if p.is_dir() and p.name != "cache" and p.name not in self.jobs:
                    try:
                        if now - p.stat().st_mtime > JOB_TTL:
                            shutil.rmtree(p, ignore_errors=True)
                    except OSError:
                        pass
