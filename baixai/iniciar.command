#!/usr/bin/env bash
# Inicia o Baixaí no Mac ou Linux. Na primeira vez, instala tudo num ambiente isolado (.venv).
set -e
cd "$(dirname "$0")"
if [ ! -d .venv ]; then
  echo "Primeira vez: instalando o Baixaí (leva uns minutos)..."
  python3 -m venv .venv || { echo "Instale o Python 3.10+ (https://www.python.org/downloads/)"; exit 1; }
fi
.venv/bin/python -m pip install -q --upgrade pip
.venv/bin/python -m pip install -q --upgrade -r requirements.txt
exec .venv/bin/python run.py "$@"
