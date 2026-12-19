@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Baixai
where py >nul 2>nul && (set PY=py -3) || (set PY=python)
if not exist .venv (
  echo Primeira vez: instalando o Baixai ^(leva uns minutos^)...
  %PY% -m venv .venv || (echo. & echo Instale o Python em https://www.python.org/downloads/ marcando "Add python.exe to PATH". & pause & exit /b 1)
)
.venv\Scripts\python -m pip install -q --upgrade pip
.venv\Scripts\python -m pip install -q --upgrade -r requirements.txt
.venv\Scripts\python run.py %*
pause
