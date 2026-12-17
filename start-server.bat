@echo off
REM STUDYBUD Web: start a local server and open the app (Windows).
cd /d "%~dp0"
where py >nul 2>nul && (start "" http://localhost:8080 & py -m http.server 8080 & goto :eof)
where python >nul 2>nul && (start "" http://localhost:8080 & python -m http.server 8080 & goto :eof)
where npx >nul 2>nul && (start "" http://localhost:8080 & npx --yes serve -l 8080 . & goto :eof)
echo Python or Node.js is required. Install Python from https://www.python.org/downloads/ (tick "Add python.exe to PATH") and run this file again.
pause
