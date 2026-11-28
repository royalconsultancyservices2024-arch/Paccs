@echo off
SETLOCAL

echo Stopping PACCS KCC server on port 3000 (if running)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3000" ^| findstr "LISTENING"') do (
    echo Terminating process PID %%a...
    taskkill /F /PID %%a >nul 2>nul
)

echo Done.
pause
ENDLOCAL
