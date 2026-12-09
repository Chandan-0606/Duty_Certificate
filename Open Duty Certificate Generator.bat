@echo off
cd /d "%~dp0"
start "" /b node server.js
timeout /t 1 /nobreak >nul
start "" "http://localhost:3456/"
