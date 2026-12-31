@echo off
chcp 65001 >nul
title Petik Tautan
cd /d "%~dp0"
echo.
echo   Petik Tautan mengambil video dari tautan untuk website Petik.
echo   Layanan ini hanya bisa dipakai dari komputer ini.
echo.
set "VENV=%~dp0mesin"
if exist "%~dp0..\PetikPC\mesin\venv\Scripts\yt-dlp.exe" if not exist "%VENV%\siap.txt" set "VENV=%~dp0..\PetikPC\mesin\venv"
set "PY=%VENV%\Scripts\python.exe"
if exist "%VENV%\Scripts\yt-dlp.exe" goto siap

echo   Menyiapkan untuk pertama kali, sekitar 150 MB. Sekali saja.
set "DASAR="
for %%V in (3.13 3.12 3.11 3.10) do if not defined DASAR py -%%V -c "" >nul 2>nul && set "DASAR=py -%%V"
if not defined DASAR python -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>nul && set "DASAR=python"
if not defined DASAR (
  echo.
  echo   Python belum ada di PC ini. Pasang dulu dari python.org,
  echo   centang "Add python.exe to PATH", lalu buka berkas ini lagi.
  goto gagal
)
%DASAR% -m venv "%VENV%"
if errorlevel 1 goto gagal
"%PY%" -m pip --disable-pip-version-check install --no-cache-dir -q "yt-dlp[default]" imageio-ffmpeg deno
if errorlevel 1 goto gagal
echo siap> "%VENV%\siap.txt"

:siap
"%PY%" -I tautan.py --pasang
start "" "%VENV%\Scripts\pythonw.exe" -I "%~dp0tautan.py"
"%PY%" -I tautan.py --cek
if errorlevel 1 goto gagal
echo   Sudah menyala. Kembali ke website Petik, videonya langsung diambil.
echo.
echo   Lain kali cukup tekan tombol Nyalakan di website. Layanan mati sendiri
echo   setelah 3 jam tidak dipakai. Jangan pindahkan folder ini. Kalau
echo   terpaksa dipindah, buka berkas ini sekali lagi.
echo.
timeout /t 12 >nul
exit /b 0

:gagal
echo.
echo   Belum berhasil. Baca pesan di atas, lalu coba lagi.
pause >nul
exit /b 1
