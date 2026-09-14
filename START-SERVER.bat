@echo off
setlocal
cd /d "%~dp0portfolio-backend"

echo ========================================
echo  Thisara Portfolio Server
echo ========================================
echo.

if not exist node_modules (
    echo Installing Node.js packages...
    call npm install
    if errorlevel 1 (
        echo.
        echo npm install failed. Make sure Node.js and npm are installed.
        pause
        exit /b 1
    )
)

if not exist node_modules\msnodesqlv8 (
    echo Trying to install SQL Server Windows Authentication driver...
    call npm install msnodesqlv8 --save-optional
    if errorlevel 1 (
        echo SQL driver install was not available. The server will use JSON fallback storage.
    )
)

echo.
echo Starting server...
start "" "http://localhost:3000"
call npm start

pause
