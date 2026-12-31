@echo off
chcp 65001 >nul
title Lepas Petik Tautan
cd /d "%~dp0"
set "PY=%~dp0mesin\Scripts\python.exe"
if not exist "%PY%" set "PY=%~dp0..\PetikPC\mesin\venv\Scripts\python.exe"
"%PY%" -I tautan.py --lepas
echo.
echo   Petik Tautan sudah dimatikan dan dilepas dari Windows.
echo   Folder ini sekarang aman untuk dihapus.
echo.
pause >nul
