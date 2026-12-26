@echo off
cd /d "%~dp0"
set PORT=8000
where py >nul 2>nul && (set PY=py) || (set PY=python)
echo Starting MARS Lab preview on http://localhost:%PORT%  (close this window to stop)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%/index.html"
%PY% -m http.server %PORT%
if errorlevel 1 (echo. & echo Could not start the server. Is port %PORT% in use, or is Python missing? & pause)
