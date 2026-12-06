@echo off
cd /d "%~dp0app"
title Vachari - Test am PC
echo.
echo   Vachari laeuft jetzt im Browser:  http://localhost:8770
echo   Zum Beenden einfach dieses schwarze Fenster schliessen.
echo.
start "" /min cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:8770/"
where py >nul 2>nul
if %errorlevel%==0 (
  py -m http.server 8770 --bind 127.0.0.1
) else (
  python -m http.server 8770 --bind 127.0.0.1
)
echo.
echo   Der Server wurde beendet. Falls oben ein Fehler steht: Ist Python installiert?
pause
