"""Servidor HTTP do Baixaí: API de download + o app web (PWA)."""

from __future__ import annotations

import asyncio
import hmac
import os
from pathlib import Path
from urllib.parse import quote

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import downloader
from .downloader import JobManager, UserFacingError

WEB_DIR = Path(__file__).resolve().parent.parent / "web"
PASSWORD = os.environ.get("BAIXAI_PASSWORD", "")

app = FastAPI(title="Baixaí", docs_url=None, redoc_url=None)
jobs = JobManager()


def check_auth(x_baixai_key: str | None = Header(default=None), key: str | None = Query(default=None)) -> None:
    if not PASSWORD:
        return
    given = x_baixai_key or key or ""
    if not hmac.compare_digest(given.encode(), PASSWORD.encode()):
        raise HTTPException(status_code=401, detail="Senha do servidor incorreta.")


@app.exception_handler(UserFacingError)
async def user_error(_: Request, exc: UserFacingError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": str(exc)})


class AnalyzeIn(BaseModel):
    url: str


class JobIn(BaseModel):
    url: str
    quality: str = "best"
    ios_compat: bool = True
    item: int | None = None


@app.get("/api/status")
def status() -> dict:
    import yt_dlp

    return {
        "ok": True,
        "password_required": bool(PASSWORD),
        "ffmpeg": bool(downloader.FFMPEG),
        "yt_dlp": yt_dlp.version.__version__,
    }


@app.post("/api/auth", dependencies=[Depends(check_auth)])
def auth() -> dict:
    return {"ok": True}


@app.post("/api/analyze", dependencies=[Depends(check_auth)])
async def analyze(body: AnalyzeIn) -> dict:
    return await asyncio.to_thread(downloader.analyze, body.url)


@app.post("/api/jobs", dependencies=[Depends(check_auth)])
def create_job(body: JobIn) -> dict:
    job = jobs.start(body.url, body.quality, body.ios_compat, body.item)
    return job.public()


@app.get("/api/jobs/{job_id}", dependencies=[Depends(check_auth)])
def job_status(job_id: str) -> dict:
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(404, "Download não encontrado (talvez já tenha expirado).")
    return job.public()


@app.delete("/api/jobs/{job_id}", dependencies=[Depends(check_auth)])
def cancel_job(job_id: str) -> dict:
    return {"ok": jobs.cancel(job_id)}


@app.get("/api/jobs/{job_id}/file", dependencies=[Depends(check_auth)])
def job_file(job_id: str, inline: bool = False) -> FileResponse:
    job = jobs.get(job_id)
    if not job or job.status != "done" or not job.path or not job.path.exists():
        raise HTTPException(404, "Arquivo não disponível.")
    name = job.filename or job.path.name
    ascii_name = name.encode("ascii", "ignore").decode() or f"video{job.path.suffix}"
    ascii_name = ascii_name.replace('"', "")
    disp = "inline" if inline else "attachment"
    return FileResponse(
        job.path,
        media_type=job.mime,
        headers={
            "Content-Disposition": f"{disp}; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(name)}",
            "Cache-Control": "private, max-age=3600",
        },
    )


@app.middleware("http")
async def no_cache_shell(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path in ("/", "/index.html", "/sw.js") or path.endswith(".webmanifest"):
        response.headers["Cache-Control"] = "no-cache"
    return response


app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="web")
