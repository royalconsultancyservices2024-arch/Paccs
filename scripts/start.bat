@echo off
SETLOCAL EnableDelayedExpansion

TITLE PACCS KCC Loan Management System - Server
cd /d "%~dp0.."

echo ========================================================
echo   PACCS KCC Loan Management System - Windows Startup
echo ========================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js 20 LTS or newer from https://nodejs.org/
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo Installing npm dependencies...
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo [ERROR] Failed to install dependencies.
        pause
        exit /b 1
    )
)

echo Building production bundle...
call npm run build
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Build failed.
    pause
    exit /b 1
)

echo.
echo Starting PACCS KCC Server on http://localhost:3000 ...
echo Keep this window open while using the application.
echo Use scripts\stop.bat or press Ctrl+C to stop the server.
echo.

set PORT=3000
start "" "http://localhost:3000"
call npm run preview -- --port 3000 --host 127.0.0.1

ENDLOCAL
