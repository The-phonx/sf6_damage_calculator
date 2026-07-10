@echo off
setlocal

cd /d "%~dp0"

set "PORT=%~1"
if "%PORT%"=="" set "PORT=3000"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-static-preview.ps1" -Port "%PORT%"

if errorlevel 1 pause
