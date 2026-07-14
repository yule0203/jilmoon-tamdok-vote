@echo off
echo Starting Voting App...

if not exist node_modules (
    echo.
    echo Installing packages...
    call npm install
)

echo.
echo Starting Backend Server...
start "Backend" cmd /k "npm run server"

echo.
echo Starting Frontend Server...
start "Frontend" cmd /k "npm run dev"

echo.
echo ========================================================
echo Servers are running. Do not close the two new black windows.
echo Open this address in your browser:
echo http://localhost:5173
echo ========================================================
pause
