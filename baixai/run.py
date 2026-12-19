"""Inicia o Baixaí.

    python run.py            # rede local + link HTTPS público (recomendado p/ iPhone)
    python run.py --local    # só rede local (Wi-Fi de casa), sem túnel
    python run.py --porta 9000

O link HTTPS vem de um túnel gratuito da Cloudflare (trycloudflare.com): ele
funciona fora de casa, no 4G, e libera os recursos do iPhone que exigem HTTPS
(botão "Colar" e "Salvar no app Fotos"). O endereço muda a cada vez que você
inicia o servidor — é só escanear o QR code de novo.
"""

from __future__ import annotations

import argparse
import os
import secrets
import socket
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

# Executáveis instalados no venv (deno, usado pelo yt-dlp no YouTube) precisam estar no PATH.
os.environ["PATH"] = os.pathsep.join([str(Path(sys.executable).parent), os.environ.get("PATH", "")])


def lan_ip() -> str | None:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def print_qr(url: str) -> None:
    try:
        import qrcode  # type: ignore
    except ImportError:
        return
    qr = qrcode.QRCode(border=2)
    qr.add_data(url)
    qr.make(fit=True)
    qr.print_ascii(invert=True)


def load_password(use_tunnel: bool) -> str:
    pw = os.environ.get("BAIXAI_PASSWORD", "")
    if pw or not use_tunnel:
        return pw
    # Com link público, sempre há senha. Ela fica salva para não mudar toda vez.
    f = ROOT / ".senha"
    if f.exists():
        pw = f.read_text().strip()
    if not pw:
        pw = secrets.token_urlsafe(6)
        f.write_text(pw + "\n")
    return pw


def banner(title: str, url: str, password: str) -> None:
    full = f"{url}/#key={password}" if password else url
    print("\n" + "═" * 64)
    print(f"  {title}")
    print(f"  {url}")
    if password:
        print(f"  Senha: {password}")
    print("═" * 64)
    print("  Aponte a câmera do iPhone para o QR code (já entra com a senha):\n")
    print_qr(full)


def start_tunnel(port: int, password: str) -> None:
    try:
        from pycloudflared import try_cloudflare  # type: ignore
    except ImportError:
        print("! pycloudflared não instalado — rodando só na rede local.")
        return
    try:
        urls = try_cloudflare(port=port, verbose=False)
    except Exception as exc:  # noqa: BLE001
        print(f"! Não consegui abrir o túnel HTTPS ({exc}). Use o endereço da rede local.")
        return
    time.sleep(2)
    banner("Link HTTPS (funciona em qualquer lugar):", urls.tunnel.rstrip("/"), password)
    print("  No iPhone: abra o link no Safari → Compartilhar → Adicionar à Tela de Início.\n")


def main() -> None:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")  # consoles antigos do Windows
        except Exception:  # noqa: BLE001
            pass
    ap = argparse.ArgumentParser(description="Servidor do Baixaí")
    ap.add_argument("--porta", type=int, default=int(os.environ.get("PORT", "8000")))
    ap.add_argument("--local", action="store_true", help="não abre o túnel HTTPS")
    args = ap.parse_args()

    use_tunnel = not args.local and os.environ.get("BAIXAI_TUNNEL", "1") != "0"
    password = load_password(use_tunnel)
    if password:
        os.environ["BAIXAI_PASSWORD"] = password

    import uvicorn

    from server.app import app

    ip = lan_ip()
    if ip:
        banner("Rede local (mesmo Wi-Fi):", f"http://{ip}:{args.porta}", password)
    if use_tunnel:
        threading.Thread(target=start_tunnel, args=(args.porta, password), daemon=True).start()

    uvicorn.run(app, host="0.0.0.0", port=args.porta, log_level="warning")


if __name__ == "__main__":
    main()
